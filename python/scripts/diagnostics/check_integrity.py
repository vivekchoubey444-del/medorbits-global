#!/usr/bin/env python3
"""
Application : MedOrbits
File        : python/scripts/diagnostics/check_integrity.py
Version     : 2.0.0
Purpose     : Repository and application integrity diagnostics.

Capabilities:
    - Validate repository directory structure.
    - Detect missing required files and directories.
    - Detect unexpected empty files.
    - Detect broken symbolic links.
    - Detect duplicate files using SHA-256 checksums.
    - Validate JSON configuration and data files.
    - Validate Python source syntax.
    - Detect suspicious filename patterns.
    - Inspect file readability and permissions.
    - Detect oversized files.
    - Generate JSON, CSV and console reports.
    - Support CI-friendly exit codes.

Security:
    - Read-only filesystem inspection.
    - Does not modify or delete repository files.
    - Does not follow symbolic links outside the project root.
    - Does not expose file contents in reports.
    - Does not execute inspected Python files.
    - Does not follow links into excluded dependency directories.

Limitations:
    - Duplicate checks compare file contents, not application meaning.
    - JSON validation does not establish schema compatibility.
    - Python syntax validation does not establish runtime correctness.
    - Empty files may be intentional, including repository markers.
    - Integrity checks do not replace version-control or backup validation.
"""

from __future__ import annotations

import argparse
import ast
import csv
import hashlib
import json
import logging
import os
import re
import stat
import sys

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional


APP_NAME = "MedOrbits"
SCRIPT_VERSION = "2.0.0"

DEFAULT_MAX_FILE_SIZE_MB = 100

DEFAULT_EXCLUDED_DIRECTORIES = {
    ".git",
    ".hg",
    ".svn",
    ".venv",
    "venv",
    "node_modules",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    "dist",
    "build",
}

DEFAULT_EXCLUDED_FILES = {
    ".DS_Store",
    "Thumbs.db",
}

DEFAULT_REQUIRED_DIRECTORIES = [
    "python",
    "python/config",
    "python/src",
    "python/scripts",
    "python/scripts/diagnostics",
    "python/tests",
    "python/logs",
    "python/reports",
]

DEFAULT_REQUIRED_FILES = [
    "python/scripts/diagnostics/check_integrity.py",
]

DEFAULT_OPTIONAL_FILES = [
    "requirements.txt",
    "pyproject.toml",
    ".gitignore",
    ".env.example",
]

JSON_EXTENSIONS = {
    ".json",
}

PYTHON_EXTENSIONS = {
    ".py",
}

TEXT_EXTENSIONS = {
    ".txt",
    ".md",
    ".json",
    ".yaml",
    ".yml",
    ".toml",
    ".ini",
    ".cfg",
    ".xml",
    ".csv",
    ".py",
    ".js",
    ".ts",
    ".html",
    ".css",
    ".sql",
    ".sh",
}

SUSPICIOUS_FILENAME_PATTERNS = [
    r"^\.env$",
    r"^\.env\..+$",
    r"^id_rsa$",
    r"^id_ed25519$",
    r".*\.pem$",
    r".*\.key$",
    r".*credentials.*",
    r".*password.*",
]

LOGGER = logging.getLogger("medorbits.integrity.diagnostics")


# ----------------------------------------------
# Data models
# ----------------------------------------------

@dataclass
class Finding:
    category: str
    severity: str
    message: str
    path: Optional[str] = None
    details: dict[str, Any] = field(default_factory=dict)


@dataclass
class FileRecord:
    path: str
    size_bytes: int
    sha256: Optional[str]
    extension: str
    readable: bool
    symbolic_link: bool = False


@dataclass
class IntegrityResult:
    application: str = APP_NAME
    version: str = SCRIPT_VERSION
    checked_at: str = ""
    project_root: str = ""
    files_scanned: int = 0
    directories_scanned: int = 0
    total_bytes_scanned: int = 0
    findings: list[Finding] = field(default_factory=list)
    files: list[FileRecord] = field(default_factory=list)
    duplicate_groups: list[list[str]] = field(default_factory=list)
    error: Optional[str] = None

    def add(
        self,
        category: str,
        severity: str,
        message: str,
        path: Optional[str] = None,
        details: Optional[dict[str, Any]] = None,
    ) -> None:
        self.findings.append(
            Finding(
                category=category,
                severity=severity,
                message=message,
                path=path,
                details=details or {},
            )
        )


# ----------------------------------------------
# Logging
# ----------------------------------------------

def configure_logging(verbose: bool = False) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)s | %(levelname)s | %(message)s",
    )


# ----------------------------------------------
# General utilities
# ----------------------------------------------

def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def safe_relative_path(path: Path, root: Path) -> str:
    try:
        return str(
            path.relative_to(root)
        ).replace("\\", "/")
    except ValueError:
        return "[outside project root]"


def is_inside_root(path: Path, root: Path) -> bool:
    try:
        path.resolve(strict=False).relative_to(
            root.resolve()
        )
        return True
    except (ValueError, OSError, RuntimeError):
        return False


def format_bytes(value: int) -> str:
    size = float(value)

    for unit in ("B", "KB", "MB", "GB", "TB"):
        if size < 1024:
            return f"{size:.2f} {unit}"

        size /= 1024

    return f"{size:.2f} PB"


def calculate_sha256(
    path: Path,
    chunk_size: int = 1024 * 1024,
) -> str:

    digest = hashlib.sha256()

    with path.open("rb") as file:
        while True:
            chunk = file.read(chunk_size)

            if not chunk:
                break

            digest.update(chunk)

    return digest.hexdigest()


# ----------------------------------------------
# Required structure validation
# ----------------------------------------------

def check_required_directories(
    root: Path,
    required_directories: list[str],
    result: IntegrityResult,
) -> None:

    for relative_path in required_directories:
        path = root / relative_path

        if not path.exists():
            result.add(
                "structure",
                "ERROR",
                "Required directory is missing.",
                relative_path,
            )

        elif not path.is_dir():
            result.add(
                "structure",
                "ERROR",
                "Expected directory but found another filesystem object.",
                relative_path,
            )

        else:
            result.add(
                "structure",
                "INFO",
                "Required directory exists.",
                relative_path,
            )


def check_required_files(
    root: Path,
    required_files: list[str],
    result: IntegrityResult,
) -> None:

    for relative_path in required_files:
        path = root / relative_path

        if not path.exists():
            result.add(
                "structure",
                "ERROR",
                "Required file is missing.",
                relative_path,
            )

        elif not path.is_file():
            result.add(
                "structure",
                "ERROR",
                "Expected file but found another filesystem object.",
                relative_path,
            )

        elif not os.access(path, os.R_OK):
            result.add(
                "filesystem",
                "ERROR",
                "Required file is not readable.",
                relative_path,
            )

        else:
            result.add(
                "structure",
                "INFO",
                "Required file exists and is readable.",
                relative_path,
            )


def check_optional_files(
    root: Path,
    optional_files: list[str],
    result: IntegrityResult,
) -> None:

    for relative_path in optional_files:
        path = root / relative_path

        if path.exists() and path.is_file():
            result.add(
                "structure",
                "INFO",
                "Optional file exists.",
                relative_path,
            )


# ----------------------------------------------
# Symbolic link validation
# ----------------------------------------------

def check_symbolic_link(
    path: Path,
    root: Path,
    result: IntegrityResult,
) -> None:

    relative = safe_relative_path(path, root)

    try:
        target = path.resolve(strict=False)

        if not path.exists():
            result.add(
                "filesystem",
                "ERROR",
                "Broken symbolic link detected.",
                relative,
            )
            return

        if not is_inside_root(target, root):
            result.add(
                "security",
                "WARNING",
                "Symbolic link points outside the project root.",
                relative,
                {"target": str(target)},
            )
            return

        result.add(
            "filesystem",
            "INFO",
            "Symbolic link target is available.",
            relative,
        )

    except (OSError, RuntimeError) as exc:
        result.add(
            "filesystem",
            "ERROR",
            "Could not resolve symbolic link.",
            relative,
            {"error": str(exc)},
        )


# ----------------------------------------------
# File permissions
# ----------------------------------------------

def check_file_permissions(
    path: Path,
    root: Path,
    result: IntegrityResult,
) -> None:

    relative = safe_relative_path(path, root)

    try:
        mode = stat.S_IMODE(path.stat().st_mode)

        if not os.access(path, os.R_OK):
            result.add(
                "filesystem",
                "ERROR",
                "File is not readable.",
                relative,
            )
            return

        if os.name == "posix" and mode & stat.S_IWOTH:
            result.add(
                "security",
                "WARNING",
                "File is writable by other users.",
                relative,
                {"mode": oct(mode)},
            )

    except OSError as exc:
        result.add(
            "filesystem",
            "WARNING",
            "Could not inspect file permissions.",
            relative,
            {"error": str(exc)},
        )


# ----------------------------------------------
# File size validation
# ----------------------------------------------

def check_file_size(
    path: Path,
    root: Path,
    maximum_size_bytes: int,
    result: IntegrityResult,
) -> None:

    try:
        size = path.stat().st_size

        if size > maximum_size_bytes:
            result.add(
                "files",
                "WARNING",
                "File exceeds the configured size threshold.",
                safe_relative_path(path, root),
                {
                    "size_bytes": size,
                    "size": format_bytes(size),
                    "maximum_bytes": maximum_size_bytes,
                },
            )

    except OSError as exc:
        result.add(
            "filesystem",
            "ERROR",
            "Could not inspect file size.",
            safe_relative_path(path, root),
            {"error": str(exc)},
        )


# ----------------------------------------------
# JSON validation
# ----------------------------------------------

def validate_json_file(
    path: Path,
    root: Path,
    result: IntegrityResult,
) -> None:

    relative = safe_relative_path(path, root)

    try:
        with path.open(
            "r",
            encoding="utf-8-sig",
        ) as file:
            json.load(file)

        result.add(
            "json",
            "INFO",
            "JSON syntax is valid.",
            relative,
        )

    except json.JSONDecodeError as exc:
        result.add(
            "json",
            "ERROR",
            "Invalid JSON syntax.",
            relative,
            {
                "line": exc.lineno,
                "column": exc.colno,
                "message": exc.msg,
            },
        )

    except UnicodeDecodeError as exc:
        result.add(
            "json",
            "ERROR",
            "JSON file contains invalid UTF-8 text.",
            relative,
            {"error": str(exc)},
        )

    except OSError as exc:
        result.add(
            "json",
            "ERROR",
            "Could not read JSON file.",
            relative,
            {"error": str(exc)},
        )


# ----------------------------------------------
# Python syntax validation
# ----------------------------------------------

def validate_python_file(
    path: Path,
    root: Path,
    result: IntegrityResult,
) -> None:

    relative = safe_relative_path(path, root)

    try:
        source = path.read_text(
            encoding="utf-8-sig"
        )

        ast.parse(
            source,
            filename=relative,
        )

        result.add(
            "python",
            "INFO",
            "Python source syntax is valid.",
            relative,
        )

    except SyntaxError as exc:
        result.add(
            "python",
            "ERROR",
            "Python syntax error detected.",
            relative,
            {
                "line": exc.lineno,
                "offset": exc.offset,
                "message": exc.msg,
            },
        )

    except UnicodeDecodeError as exc:
        result.add(
            "python",
            "ERROR",
            "Python file contains invalid UTF-8 text.",
            relative,
            {"error": str(exc)},
        )

    except OSError as exc:
        result.add(
            "python",
            "ERROR",
            "Could not read Python source file.",
            relative,
            {"error": str(exc)},
        )


# ----------------------------------------------
# Filename security checks
# ----------------------------------------------

def check_filename(
    path: Path,
    root: Path,
    result: IntegrityResult,
) -> None:

    filename = path.name

    for pattern in SUSPICIOUS_FILENAME_PATTERNS:
        if re.fullmatch(
            pattern,
            filename,
            flags=re.IGNORECASE,
        ):
            result.add(
                "security",
                "WARNING",
                "Potentially sensitive filename detected.",
                safe_relative_path(path, root),
                {
                    "filename": filename,
                    "note": "Verify repository exclusion and access controls.",
                },
            )
            break


# ----------------------------------------------
# Repository scanning
# ----------------------------------------------

def scan_repository(
    root: Path,
    excluded_directories: set[str],
    excluded_files: set[str],
    maximum_size_bytes: int,
    result: IntegrityResult,
) -> None:

    checksum_groups: dict[str, list[str]] = {}

    for current_root, directories, filenames in os.walk(
        root,
        topdown=True,
        followlinks=False,
    ):

        current_path = Path(current_root)

        directories[:] = sorted(
            directory
            for directory in directories
            if directory not in excluded_directories
            and not directory.startswith(".cache")
        )

        result.directories_scanned += 1

        for directory in list(directories):
            directory_path = current_path / directory

            if directory_path.is_symlink():
                check_symbolic_link(
                    directory_path,
                    root,
                    result,
                )

                directories.remove(directory)

        for filename in sorted(filenames):
            path = current_path / filename

            if filename in excluded_files:
                continue

            relative = safe_relative_path(path, root)

            if path.is_symlink():
                check_symbolic_link(
                    path,
                    root,
                    result,
                )
                continue

            if not path.is_file():
                continue

            if not is_inside_root(path, root):
                result.add(
                    "security",
                    "WARNING",
                    "File resolves outside project root and was skipped.",
                    relative,
                )
                continue

            result.files_scanned += 1

            try:
                size = path.stat().st_size
                result.total_bytes_scanned += size

                check_file_size(
                    path,
                    root,
                    maximum_size_bytes,
                    result,
                )

                check_file_permissions(
                    path,
                    root,
                    result,
                )

                check_filename(
                    path,
                    root,
                    result,
                )

                if size == 0:
                    if filename == ".gitkeep":
                        result.add(
                            "files",
                            "INFO",
                            "Empty repository marker file detected.",
                            relative,
                        )
                    else:
                        result.add(
                            "files",
                            "WARNING",
                            "Empty file detected.",
                            relative,
                        )

                suffix = path.suffix.lower()

                if suffix in JSON_EXTENSIONS:
                    validate_json_file(
                        path,
                        root,
                        result,
                    )

                elif suffix in PYTHON_EXTENSIONS:
                    validate_python_file(
                        path,
                        root,
                        result,
                    )

                digest = calculate_sha256(path)

                record = FileRecord(
                    path=relative,
                    size_bytes=size,
                    sha256=digest,
                    extension=suffix,
                    readable=True,
                    symbolic_link=False,
                )

                result.files.append(record)

                checksum_groups.setdefault(
                    digest,
                    [],
                ).append(relative)

            except OSError as exc:
                result.add(
                    "filesystem",
                    "ERROR",
                    "File inspection failed.",
                    relative,
                    {"error": str(exc)},
                )

    for paths in checksum_groups.values():
        if len(paths) > 1:
            result.duplicate_groups.append(paths)

            result.add(
                "duplicates",
                "WARNING",
                "Files with identical SHA-256 content detected.",
                details={
                    "files": paths,
                    "count": len(paths),
                },
            )


# ----------------------------------------------
# Integrity orchestration
# ----------------------------------------------

def run_integrity_checks(
    root: Path,
    required_directories: list[str],
    required_files: list[str],
    optional_files: list[str],
    excluded_directories: set[str],
    excluded_files: set[str],
    maximum_size_bytes: int,
) -> IntegrityResult:

    result = IntegrityResult(
        checked_at=datetime.now(timezone.utc).isoformat(),
        project_root=str(root),
    )

    check_required_directories(
        root,
        required_directories,
        result,
    )

    check_required_files(
        root,
        required_files,
        result,
    )

    check_optional_files(
        root,
        optional_files,
        result,
    )

    scan_repository(
        root=root,
        excluded_directories=excluded_directories,
        excluded_files=excluded_files,
        maximum_size_bytes=maximum_size_bytes,
        result=result,
    )

    return result


# ----------------------------------------------
# Report utilities
# ----------------------------------------------

def result_to_dict(
    result: IntegrityResult,
) -> dict[str, Any]:
    return asdict(result)


def summarize_result(
    result: IntegrityResult,
) -> dict[str, int]:

    summary = {
        "INFO": 0,
        "WARNING": 0,
        "ERROR": 0,
        "CRITICAL": 0,
    }

    for finding in result.findings:
        severity = finding.severity.upper()

        if severity in summary:
            summary[severity] += 1

    return summary


# ----------------------------------------------
# Console reporting
# ----------------------------------------------

def print_console_report(
    result: IntegrityResult,
) -> None:

    print()
    print("=" * 76)
    print(f"{APP_NAME} REPOSITORY INTEGRITY DIAGNOSTICS")
    print("=" * 76)

    print(f"Version             : {result.version}")
    print(f"Checked at          : {result.checked_at}")
    print(f"Project root        : {result.project_root}")
    print(f"Files scanned       : {result.files_scanned}")
    print(f"Directories scanned : {result.directories_scanned}")
    print(
        f"Total scanned       : "
        f"{format_bytes(result.total_bytes_scanned)}"
    )

    print("-" * 76)
    print("FINDINGS")
    print("-" * 76)

    if not result.findings:
        print("No findings recorded.")

    for finding in result.findings:
        location = (
            f" [{finding.path}]"
            if finding.path
            else ""
        )

        print(
            f"[{finding.severity}] "
            f"{finding.category}: "
            f"{finding.message}{location}"
        )

        if finding.details:
            print(
                "  Details: "
                + json.dumps(
                    finding.details,
                    default=str,
                    ensure_ascii=True,
                )
            )

    print("-" * 76)
    print("DUPLICATE FILE GROUPS")

    if not result.duplicate_groups:
        print("No duplicate file groups detected.")

    for index, group in enumerate(
        result.duplicate_groups,
        start=1,
    ):
        print(f"Group {index}:")

        for path in group:
            print(f"  - {path}")

    print("-" * 76)
    print("SUMMARY")

    for severity, count in summarize_result(result).items():
        print(f"{severity:<10}: {count}")

    print("=" * 76)


# ----------------------------------------------
# JSON report
# ----------------------------------------------

def write_json_report(
    result: IntegrityResult,
    output_path: Path,
) -> None:

    output_path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    payload = {
        "application": APP_NAME,
        "script": "check_integrity.py",
        "version": SCRIPT_VERSION,
        "generated_at": utc_now(),
        "summary": summarize_result(result),
        "result": result_to_dict(result),
    }

    with output_path.open(
        "w",
        encoding="utf-8",
    ) as file:
        json.dump(
            payload,
            file,
            indent=4,
            ensure_ascii=True,
        )

    LOGGER.info(
        "JSON report written: %s",
        output_path,
    )


# ----------------------------------------------
# CSV report
# ----------------------------------------------

def write_csv_report(
    result: IntegrityResult,
    output_path: Path,
) -> None:

    output_path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    with output_path.open(
        "w",
        encoding="utf-8",
        newline="",
    ) as file:

        writer = csv.DictWriter(
            file,
            fieldnames=[
                "checked_at",
                "category",
                "severity",
                "message",
                "path",
                "details",
            ],
        )

        writer.writeheader()

        for finding in result.findings:
            writer.writerow(
                {
                    "checked_at": result.checked_at,
                    "category": finding.category,
                    "severity": finding.severity,
                    "message": finding.message,
                    "path": finding.path or "",
                    "details": json.dumps(
                        finding.details,
                        default=str,
                    ),
                }
            )

    LOGGER.info(
        "CSV report written: %s",
        output_path,
    )


# ----------------------------------------------
# Exit-code evaluation
# ----------------------------------------------

def evaluate_exit_code(
    result: IntegrityResult,
    strict: bool = False,
) -> int:

    severities = {
        finding.severity.upper()
        for finding in result.findings
    }

    if "CRITICAL" in severities or "ERROR" in severities:
        return 2

    if strict and "WARNING" in severities:
        return 1

    return 0


# ----------------------------------------------
# Command-line interface
# ----------------------------------------------

def build_argument_parser() -> argparse.ArgumentParser:

    parser = argparse.ArgumentParser(
        description=(
            "MedOrbits repository integrity diagnostics."
        )
    )

    parser.add_argument(
        "--path",
        default=".",
        help="Repository root directory.",
    )

    parser.add_argument(
        "--max-file-size-mb",
        type=float,
        default=DEFAULT_MAX_FILE_SIZE_MB,
        help="Maximum file size before warning, in MB.",
    )

    parser.add_argument(
        "--exclude-dir",
        action="append",
        default=[],
        help="Additional directory name to exclude.",
    )

    parser.add_argument(
        "--exclude-file",
        action="append",
        default=[],
        help="Additional filename to exclude.",
    )

    parser.add_argument(
        "--format",
        choices=["console", "json", "csv", "all"],
        default="console",
        help="Report output format.",
    )

    parser.add_argument(
        "--output",
        help="Output file path for JSON or CSV report.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Return warning exit code when warnings are detected.",
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable debug logging.",
    )

    return parser


# ----------------------------------------------
# Main entry point
# ----------------------------------------------

def main() -> int:

    parser = build_argument_parser()
    args = parser.parse_args()

    configure_logging(args.verbose)

    root = Path(args.path).resolve()

    if not root.exists() or not root.is_dir():
        LOGGER.error(
            "Repository root does not exist or is not a directory."
        )
        return 2

    if args.max_file_size_mb <= 0:
        LOGGER.error(
            "Maximum file size must be greater than zero."
        )
        return 2

    maximum_size_bytes = int(
        args.max_file_size_mb * 1024 * 1024
    )

    excluded_directories = (
        DEFAULT_EXCLUDED_DIRECTORIES
        | set(args.exclude_dir)
    )

    excluded_files = (
        DEFAULT_EXCLUDED_FILES
        | set(args.exclude_file)
    )

    result = run_integrity_checks(
        root=root,
        required_directories=DEFAULT_REQUIRED_DIRECTORIES,
        required_files=DEFAULT_REQUIRED_FILES,
        optional_files=DEFAULT_OPTIONAL_FILES,
        excluded_directories=excluded_directories,
        excluded_files=excluded_files,
        maximum_size_bytes=maximum_size_bytes,
    )

    if args.format in {"console", "all"}:
        print_console_report(result)

    if args.format == "json":
        output = (
            Path(args.output).resolve()
            if args.output
            else root / "python/reports/integrity/integrity-report.json"
        )

        write_json_report(
            result,
            output,
        )

    elif args.format == "csv":
        output = (
            Path(args.output).resolve()
            if args.output
            else root / "python/reports/integrity/integrity-report.csv"
        )

        write_csv_report(
            result,
            output,
        )

    elif args.format == "all":
        report_directory = (
            root / "python/reports/integrity"
        )

        write_json_report(
            result,
            report_directory / "integrity-report.json",
        )

        write_csv_report(
            result,
            report_directory / "integrity-report.csv",
        )

    return evaluate_exit_code(
        result,
        strict=args.strict,
    )


if __name__ == "__main__":
    sys.exit(main())
