#!/usr/bin/env python3
# =============================================================================
# MEDORBITS GLOBAL
# File: scripts/validate-assets-data.py
# Version: 2.0.0
# Policy: MO-ASSET-001
#
# PURPOSE
#   Read, create, update and validate repository assets and data.
#
# FEATURES
#   - Read text and binary assets.
#   - Create new asset and data files.
#   - Update existing asset and data files.
#   - Copy binary assets without corruption.
#   - Validate JSON files.
#   - Detect missing local asset references.
#   - Detect empty files and duplicate filenames.
#   - Atomic file writes.
#   - Repository path and symlink protection.
#   - Dry-run support.
#   - JSON reporting.
#
# REQUIREMENTS
#   Python >= 3.12
#
# SAFETY
#   - Writes are restricted to the repository.
#   - Existing files require explicit overwrite permission.
#   - No automatic deletion.
#   - No dependency installation.
# =============================================================================

from __future__ import annotations

import argparse
import base64
import json
import os
import re
import shutil
import sys
import tempfile

from collections import defaultdict
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlsplit


VERSION = “2.0.0”
POLICY = “MO-ASSET-001”

ROOT = Path(__file__).resolve().parent.parent

DEFAULT_ASSET_DIRS = (“assets”, “public”)
DEFAULT_DATA_DIRS = (“data”,)

IGNORED_DIRS = {
    “.git”,
    “.next”,
    “.nuxt”,
    “.cache”,
    “node_modules”,
    “dist”,
    “build”,
    “coverage”,
    “__pycache__”,
    “.venv”,
    “venv”,
}

IGNORED_FILES = {“.DS_Store”, “Thumbs.db”}

TEXT_EXTENSIONS = {
    “.html”, “.htm”, “.css”, “.js”, “.mjs”, “.cjs”,
    “.ts”, “.tsx”, “.jsx”, “.json”, “.xml”, “.svg”,
    “.txt”, “.md”, “.yaml”, “.yml”, “.csv”,
}

ASSET_PATTERN = re.compile(
    r”””(?:src|href|poster)\s*=\s*[“’]([^”’#]+)[“’]”””,
    re.IGNORECASE,
)

CSS_URL_PATTERN = re.compile(
    r”””url\(\s*[“’]?([^”’()]+?)[“’]?\s*\)”””,
    re.IGNORECASE,
)


@dataclass
class Issue:
    category: str
    file: str
    message: str
    severity: str = “error”


@dataclass
class ValidationReport:
    version: str = VERSION
    policy: str = POLICY
    scanned_files: int = 0
    scanned_assets: int = 0
    scanned_data: int = 0
    valid_json: int = 0
    invalid_json: int = 0
    empty_files: int = 0
    missing_assets: int = 0
    duplicate_filenames: int = 0
    issues: list[Issue] = field(default_factory=list)

    @property
    def errors(self) -> int:
        return sum(
            item.severity == “error”
            for item in self.issues
        )

    @property
    def warnings(self) -> int:
        return sum(
            item.severity == “warning”
            for item in self.issues
        )


def relative_path(path: Path) -> str:
    try:
        return path.relative_to(ROOT).as_posix()
    except ValueError:
        return str(path)


def add_issue(
    report: ValidationReport,
    category: str,
    file: Path,
    message: str,
    severity: str = “error”,
) -> None:
    report.issues.append(
        Issue(
            category=category,
            file=relative_path(file),
            message=message,
            severity=severity,
        )
    )


def resolve_safe_path(value: str) -> Path:
    if not value or “\0” in value:
        raise ValueError(“Invalid file path.”)

    candidate = Path(value)

    if not candidate.is_absolute():
        candidate = ROOT / candidate

    candidate = candidate.absolute()

    if not candidate.is_relative_to(ROOT):
        raise ValueError(
            “File path must remain inside the repository.”
        )

    current = ROOT

    for part in candidate.relative_to(ROOT).parts:
        current = current / part

        if current.is_symlink():
            raise ValueError(
                f”Symbolic links are not permitted: {relative_path(current)}”
            )

    return candidate


def validate_directory(
    relative: str,
    label: str,
    report: ValidationReport,
) -> Path | None:
    try:
        directory = resolve_safe_path(relative)
    except ValueError as error:
        add_issue(
            report,
            “directory”,
            ROOT / relative,
            str(error),
        )
        return None

    if not directory.exists():
        add_issue(
            report,
            “directory”,
            directory,
            f”{label} directory does not exist.”,
            “warning”,
        )
        return None

    if not directory.is_dir():
        add_issue(
            report,
            “directory”,
            directory,
            f”{label} path is not a directory.”,
        )
        return None

    return directory


def iter_files(directory: Path):
    for current, directories, filenames in os.walk(
        directory,
        followlinks=False,
    ):
        current_path = Path(current)

        directories[:] = [
            name
            for name in directories
            if name not in IGNORED_DIRS
            and not (current_path / name).is_symlink()
        ]

        for filename in filenames:
            if filename in IGNORED_FILES:
                continue

            file_path = current_path / filename

            if file_path.is_symlink():
                continue

            if file_path.is_file():
                yield file_path


def atomic_write(
    destination: Path,
    content: bytes,
    overwrite: bool = False,
) -> None:
    “””
    Write bytes using a temporary file and atomic replacement.

    The temporary file is created in the destination directory
    so that replacement normally remains on the same filesystem.
    “””

    destination = resolve_safe_path(str(destination))

    parent = destination.parent

    if not parent.exists():
        raise FileNotFoundError(
            f”Parent directory does not exist: {relative_path(parent)}”
        )

    if not parent.is_dir():
        raise ValueError(“Destination parent is not a directory.”)

    if destination.exists() and not overwrite:
        raise FileExistsError(
            f”File already exists: {relative_path(destination)}”
        )

    if destination.exists() and not destination.is_file():
        raise ValueError(“Destination must be a regular file.”)

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=“.medorbits-write-“,
        suffix=“.tmp”,
        dir=parent,
    )

    temporary = Path(temporary_name)

    try:
        with os.fdopen(descriptor, “wb”) as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        if os.name != “nt”:
            os.chmod(temporary, 0o600)

        # Recheck destination before replacement.
        resolve_safe_path(str(destination))

        if destination.exists() and not overwrite:
            raise FileExistsError(
                f”File already exists: {relative_path(destination)}”
            )

        if destination.exists():
            os.replace(temporary, destination)
        else:
            try:
                os.link(temporary, destination)
                temporary.unlink()
            except FileExistsError:
                raise FileExistsError(
                    f”File already exists: {relative_path(destination)}”
                )

    finally:
        try:
            temporary.unlink(missing_ok=True)
        except OSError:
            pass


def read_file(
    source: str,
    encoding: str = “utf-8”,
    binary: bool = False,
) -> bytes | str:
    file_path = resolve_safe_path(source)

    if not file_path.exists() or not file_path.is_file():
        raise FileNotFoundError(
            f”File does not exist: {source}”
        )

    content = file_path.read_bytes()

    if binary:
        return content

    return content.decode(encoding)


def write_file(
    destination: str,
    content: bytes,
    overwrite: bool = False,
    dry_run: bool = False,
) -> dict[str, Any]:
    file_path = resolve_safe_path(destination)

    exists = file_path.exists()

    if exists and not overwrite:
        raise FileExistsError(
            f”File already exists: {destination}. Use —overwrite.”
        )

    if dry_run:
        return {
            “operation”: “update” if exists else “create”,
            “path”: relative_path(file_path),
            “sizeBytes”: len(content),
            “dryRun”: True,
            “written”: False,
        }

    atomic_write(
        file_path,
        content,
        overwrite=overwrite,
    )

    return {
        “operation”: “update” if exists else “create”,
        “path”: relative_path(file_path),
        “sizeBytes”: len(content),
        “dryRun”: False,
        “written”: True,
    }


def copy_file(
    source: str,
    destination: str,
    overwrite: bool = False,
    dry_run: bool = False,
) -> dict[str, Any]:
    source_path = resolve_safe_path(source)

    if not source_path.exists() or not source_path.is_file():
        raise FileNotFoundError(
            f”Source file does not exist: {source}”
        )

    content = source_path.read_bytes()

    return write_file(
        destination,
        content,
        overwrite=overwrite,
        dry_run=dry_run,
    )


def validate_empty_files(
    files: list[Path],
    report: ValidationReport,
) -> None:
    for file_path in files:
        try:
            if file_path.stat().st_size == 0:
                report.empty_files += 1

                add_issue(
                    report,
                    “empty-file”,
                    file_path,
                    “File is empty.”,
                    “warning”,
                )
        except OSError:
            add_issue(
                report,
                “filesystem”,
                file_path,
                “Unable to inspect file metadata.”,
            )


def validate_json_files(
    files: list[Path],
    report: ValidationReport,
    strict: bool = False,
) -> None:
    for file_path in files:
        if file_path.suffix.lower() != “.json”:
            continue

        try:
            with file_path.open(
                “r”,
                encoding=“utf-8”,
            ) as handle:
                json.load(
                    handle,
                    object_pairs_hook=(
                        reject_duplicate_keys if strict else None
                    ),
                )

            report.valid_json += 1

        except json.JSONDecodeError as error:
            report.invalid_json += 1

            add_issue(
                report,
                “json”,
                file_path,
                f”Invalid JSON at line {error.lineno}, “
                f”column {error.colno}: {error.msg}”,
            )

        except UnicodeDecodeError:
            report.invalid_json += 1

            add_issue(
                report,
                “json-encoding”,
                file_path,
                “JSON file is not valid UTF-8.”,
            )

        except ValueError as error:
            report.invalid_json += 1

            add_issue(
                report,
                “json”,
                file_path,
                str(error),
            )

        except OSError:
            report.invalid_json += 1

            add_issue(
                report,
                “filesystem”,
                file_path,
                “Unable to read JSON file.”,
            )


def reject_duplicate_keys(pairs):
    result = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(
                f”Duplicate JSON object key: {key}”
            )

        result[key] = value

    return result


def collect_filenames(
    files: list[Path],
    report: ValidationReport,
) -> None:
    names: dict[str, list[Path]] = defaultdict(list)

    for file_path in files:
        names[file_path.name.casefold()].append(file_path)

    for filename, matches in names.items():
        if len(matches) < 2:
            continue

        report.duplicate_filenames += 1

        for file_path in matches:
            add_issue(
                report,
                “duplicate-filename”,
                file_path,
                f”Filename appears {len(matches)} times: {filename}”,
                “warning”,
            )


def extract_references(content: str):
    for match in ASSET_PATTERN.finditer(content):
        yield match.group(1).strip()

    for match in CSS_URL_PATTERN.finditer(content):
        yield match.group(1).strip()


def is_external_reference(reference: str) -> bool:
    parsed = urlsplit(reference)

    return (
        bool(parsed.scheme)
        or reference.startswith(“//“)
        or reference.startswith(“#”)
        or reference.startswith((“data:”, “blob:”, “mailto:”, “tel:”))
    )


def resolve_asset_reference(
    reference: str,
    source_file: Path,
) -> Path | None:
    reference = unquote(reference.strip())

    if not reference or is_external_reference(reference):
        return None

    parsed = urlsplit(reference)
    clean_path = parsed.path

    if not clean_path:
        return None

    candidate = (
        ROOT / clean_path.lstrip(“/“)
        if clean_path.startswith(“/“)
        else source_file.parent / clean_path
    )

    resolved = candidate.resolve(strict=False)

    if not resolved.is_relative_to(ROOT):
        raise ValueError(
            “Asset reference escapes repository root.”
        )

    return resolved


def validate_asset_references(
    files: list[Path],
    report: ValidationReport,
) -> None:
    for source_file in files:
        if source_file.suffix.lower() not in {
            “.html”, “.htm”, “.css”
        }:
            continue

        try:
            content = source_file.read_text(
                encoding=“utf-8”
            )
        except (OSError, UnicodeDecodeError):
            continue

        for reference in extract_references(content):
            if reference.startswith((“?”, “#”)):
                continue

            try:
                target = resolve_asset_reference(
                    reference,
                    source_file,
                )
            except ValueError:
                report.missing_assets += 1

                add_issue(
                    report,
                    “unsafe-reference”,
                    source_file,
                    “Resource reference escapes repository root.”,
                )
                continue

            if target is not None and not target.exists():
                report.missing_assets += 1

                add_issue(
                    report,
                    “missing-asset”,
                    source_file,
                    f”Referenced resource does not exist: {reference}”,
                    “warning”,
                )


def scan_repository(
    asset_dirs: tuple[str, ...],
    data_dirs: tuple[str, ...],
    strict: bool = False,
) -> ValidationReport:
    report = ValidationReport()

    asset_files: list[Path] = []
    data_files: list[Path] = []

    for name in asset_dirs:
        directory = validate_directory(
            name,
            “Asset”,
            report,
        )

        if directory:
            asset_files.extend(iter_files(directory))

    for name in data_dirs:
        directory = validate_directory(
            name,
            “Data”,
            report,
        )

        if directory:
            data_files.extend(iter_files(directory))

    asset_files = list(dict.fromkeys(asset_files))
    data_files = list(dict.fromkeys(data_files))

    all_files = list(dict.fromkeys(asset_files + data_files))

    report.scanned_files = len(all_files)
    report.scanned_assets = len(asset_files)
    report.scanned_data = len(data_files)

    validate_empty_files(all_files, report)
    validate_json_files(data_files, report, strict)
    collect_filenames(all_files, report)
    validate_asset_references(all_files, report)

    return report


def format_text_report(report: ValidationReport) -> str:
    lines = [
        “=“ * 68,
        “MEDORBITS GLOBAL ASSET AND DATA VALIDATION”,
        “=“ * 68,
        f”Version:          {report.version}”,
        f”Policy:           {report.policy}”,
        f”Scanned files:    {report.scanned_files}”,
        f”Scanned assets:   {report.scanned_assets}”,
        f”Scanned data:     {report.scanned_data}”,
        f”Valid JSON:       {report.valid_json}”,
        f”Invalid JSON:     {report.invalid_json}”,
        f”Empty files:      {report.empty_files}”,
        f”Missing assets:   {report.missing_assets}”,
        f”Duplicate names:  {report.duplicate_filenames}”,
        f”Errors:           {report.errors}”,
        f”Warnings:         {report.warnings}”,
        “-“ * 68,
    ]

    if report.issues:
        for issue in report.issues:
            lines.append(
                f”[{issue.severity.upper()}] “
                f”{issue.category}: {issue.file}”
            )
            lines.append(f”  {issue.message}”)
    else:
        lines.append(“No issues detected.”)

    lines.extend([
        “-“ * 68,
        “RESULT: “ + (“FAIL” if report.errors else “PASS”),
        “=“ * 68,
    ])

    return “\n”.join(lines)


def report_to_json(report: ValidationReport) -> dict[str, Any]:
    return {
        “version”: report.version,
        “policy”: report.policy,
        “summary”: {
            “scannedFiles”: report.scanned_files,
            “scannedAssets”: report.scanned_assets,
            “scannedData”: report.scanned_data,
            “validJson”: report.valid_json,
            “invalidJson”: report.invalid_json,
            “emptyFiles”: report.empty_files,
            “missingAssets”: report.missing_assets,
            “duplicateFilenames”: report.duplicate_filenames,
            “errors”: report.errors,
            “warnings”: report.warnings,
        },
        “result”: “FAIL” if report.errors else “PASS”,
        “issues”: [
            asdict(issue)
            for issue in report.issues
        ],
    }


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=“MedOrbits asset and data read/write validator.”
    )

    operations = parser.add_mutually_exclusive_group()

    operations.add_argument(
        “—read”,
        metavar=“PATH”,
        help=“Read a repository file.”,
    )

    operations.add_argument(
        “—write”,
        metavar=“PATH”,
        help=“Create or update a repository file.”,
    )

    operations.add_argument(
        “—copy”,
        metavar=“SOURCE”,
        help=“Copy a repository file to —destination.”,
    )

    parser.add_argument(
        “—destination”,
        help=“Destination path for —copy.”,
    )

    parser.add_argument(
        “—content”,
        help=“Text content for —write.”,
    )

    parser.add_argument(
        “—source”,
        help=“Read write content from a source file.”,
    )

    parser.add_argument(
        “—stdin”,
        action=“store_true”,
        help=“Read write content from standard input.”,
    )

    parser.add_argument(
        “—binary”,
        action=“store_true”,
        help=“Read or write binary content using Base64.”,
    )

    parser.add_argument(
        “—encoding”,
        default=“utf-8”,
        help=“Text encoding (default: utf-8).”,
    )

    parser.add_argument(
        “—overwrite”,
        action=“store_true”,
        help=“Allow updating an existing file.”,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Preview write or copy operations.”,
    )

    parser.add_argument(
        “—assets”,
        nargs=“+”,
        default=list(DEFAULT_ASSET_DIRS),
    )

    parser.add_argument(
        “—data”,
        nargs=“+”,
        default=list(DEFAULT_DATA_DIRS),
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Reject duplicate JSON keys and fail on warnings.”,
    )

    parser.add_argument(
        “—json”,
        action=“store_true”,
        help=“Print JSON output.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=VERSION,
    )

    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()

    try:
        if args.read:
            content = read_file(
                args.read,
                encoding=args.encoding,
                binary=args.binary,
            )

            if args.binary:
                output = base64.b64encode(content).decode(“ascii”)
            else:
                output = content

            if args.json:
                print(json.dumps({
                    “ok”: True,
                    “operation”: “read”,
                    “path”: args.read,
                    “content”: output,
                    “encoding”: “base64” if args.binary else args.encoding,
                }, indent=2))
            else:
                sys.stdout.write(
                    output if isinstance(output, str) else str(output)
                )
                if not args.binary and output and not output.endswith(“\n”):
                    print()

            return 0

        if args.write:
            if args.source and args.stdin:
                parser.error(“—source and —stdin cannot be combined.”)

            if args.source:
                content = read_file(
                    args.source,
                    binary=args.binary,
                    encoding=args.encoding,
                )

                if args.binary:
                    payload = content
                else:
                    payload = content.encode(args.encoding)

            elif args.stdin:
                if args.binary:
                    payload = sys.stdin.buffer.read()
                else:
                    payload = sys.stdin.read().encode(args.encoding)

            elif args.content is not None:
                if args.binary:
                    try:
                        payload = base64.b64decode(
                            args.content,
                            validate=True,
                        )
                    except ValueError:
                        raise ValueError(
                            “—content with —binary must be valid Base64.”
                        )
                else:
                    payload = args.content.encode(args.encoding)

            else:
                parser.error(
                    “—write requires —content, —source or —stdin.”
                )

            result = write_file(
                args.write,
                payload,
                overwrite=args.overwrite,
                dry_run=args.dry_run,
            )

            print(json.dumps(result, indent=2))
            return 0

        if args.copy:
            if not args.destination:
                parser.error(“—copy requires —destination.”)

            result = copy_file(
                args.copy,
                args.destination,
                overwrite=args.overwrite,
                dry_run=args.dry_run,
            )

            print(json.dumps(result, indent=2))
            return 0

        report = scan_repository(
            tuple(args.assets),
            tuple(args.data),
            strict=args.strict,
        )

        if args.json:
            print(json.dumps(
                report_to_json(report),
                indent=2,
            ))
        else:
            print(format_text_report(report))

        if report.errors:
            return 1

        if args.strict and report.warnings:
            return 1

        return 0

    except (OSError, ValueError, UnicodeError) as error:
        if args.json:
            print(json.dumps({
                “ok”: False,
                “error”: str(error),
            }, indent=2))
        else:
            print(
                f”[ERROR] {error}”,
                file=sys.stderr,
            )

        return 1


if __name__ == “__main__”:
    raise SystemExit(main())
