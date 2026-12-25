#!/usr/bin/env python3
"""
===============================================================================
MEDORBITS GLOBAL
Component      : Repository Maintenance
Directory      : /python/scripts/maintenance/
Filename       : fix_repository_with_markdown_files.py
Version        : 2.0.0
Policy         : Automated audit; explicit authorization for modifications
Classification : Internal Repository Maintenance Utility
Encoding       : UTF-8
Line Endings   : LF
===============================================================================

1. PURPOSE
   Automatically audit and repair Markdown files throughout the repository.

2. AUTOMATED OPERATIONS
   - Discover Markdown files recursively.
   - Validate UTF-8 encoding.
   - Remove UTF-8 byte-order marks.
   - Remove trailing whitespace.
   - Ensure one final newline.
   - Normalize line endings to LF.
   - Detect empty Markdown files.
   - Detect duplicate headings.
   - Check local Markdown links and heading anchors.
   - Report unreadable and non-writable files.
   - Generate a structured JSON report.

3. PERMISSION AND SECURITY POLICY
   - Dry-run is the default.
   - File modifications require --apply.
   - Existing file permission bits are preserved.
   - No recursive chmod or permission escalation.
   - No automatic ownership changes.
   - Symlinks are excluded and rejected.
   - Backups are created before modifications.
   - Backups are verified using SHA-256.
   - Repository files are not executed.
   - No network access or subprocess execution.
   - The .medorbits-local-agent directory is excluded.

4. IMPLEMENTATION RESPONSIBILITY
   This utility performs deterministic Markdown maintenance.
   It does not rewrite prose, alter document meaning, or automatically
   repair ambiguous links.

5. CHANGE HISTORY
   2.0.0 - Automated Markdown discovery, formatting repairs, link validation,
           permission checks, verified backups and JSON reporting.

===============================================================================
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import stat
import sys
import tempfile

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlsplit


APPLICATION_NAME = "MedOrbits Markdown Repository Maintenance"
APPLICATION_VERSION = "2.0.0"

MARKDOWN_EXTENSIONS = {".md", ".markdown", ".mdown", ".mkd"}

EXCLUDED_DIRECTORIES = {
    ".git",
    ".hg",
    ".svn",
    ".idea",
    ".vscode",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".venv",
    "venv",
    "node_modules",
    "dist",
    "build",
    "coverage",
    ".next",
    ".nuxt",
    ".medorbits-local-agent",
}

MAX_FILE_SIZE = 32 * 1024 * 1024
MAX_FILES = 100_000

LINK_PATTERN = re.compile(
    r"(?<!!)\[[^\]]*\]\((?:<([^>]+)>|([^)\s]+))(?:\s+[^)]*)?\)"
)

REFERENCE_LINK_PATTERN = re.compile(
    r"^\s*\[[^\]]+\]:\s*(?:<([^>]+)>|(\S+))",
    re.MULTILINE,
)

ATX_HEADING_PATTERN = re.compile(
    r"^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$",
    re.MULTILINE,
)

HTML_HEADING_ID_PATTERN = re.compile(
    r"<(?:h[1-6])\b[^>]*\bid\s*=\s*['\"]([^'\"]+)['\"]",
    re.IGNORECASE,
)

HTML_ID_PATTERN = re.compile(
    r"\bid\s*=\s*['\"]([^'\"]+)['\"]",
    re.IGNORECASE,
)


class MaintenanceError(Exception):
    """Base exception for maintenance operations."""


class ValidationError(MaintenanceError):
    """Invalid path, file or configuration."""


class BackupError(MaintenanceError):
    """Backup creation or verification failed."""


@dataclass
class FileResult:
    path: str
    status: str
    original_sha256: str | None = None
    final_sha256: str | None = None
    fixes: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)
    readable: bool = False
    writable: bool = False
    permission_mode: str | None = None


@dataclass
class Statistics:
    discovered: int = 0
    scanned: int = 0
    changed: int = 0
    unchanged: int = 0
    skipped: int = 0
    failed: int = 0
    empty_files: int = 0
    broken_links: int = 0
    duplicate_headings: int = 0
    fixes: int = 0
    results: list[FileResult] = field(default_factory=list)

    def add(self, result: FileResult) -> None:
        self.results.append(result)

        if result.status == "changed":
            self.changed += 1
        elif result.status == "unchanged":
            self.unchanged += 1
        elif result.status == "skipped":
            self.skipped += 1
        elif result.status == "failed":
            self.failed += 1

        self.fixes += len(result.fixes)


def utc_timestamp() -> str:
    return datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open("rb") as stream:
        while True:
            chunk = stream.read(1024 * 1024)
            if not chunk:
                break
            digest.update(chunk)

    return digest.hexdigest()


def absolute_path(path: Path) -> Path:
    return Path(os.path.abspath(path))


def reject_symlink_components(path: Path) -> None:
    """
    Reject symlink components in an existing path hierarchy.

    This is a defensive check. It does not eliminate filesystem race
    conditions caused by concurrent external processes.
    """
    path = absolute_path(path)
    current = Path(path.anchor)

    for component in path.parts[1:]:
        current = current / component

        try:
            metadata = os.lstat(current)
        except FileNotFoundError:
            continue

        if stat.S_ISLNK(metadata.st_mode):
            raise ValidationError(
                f"Symlink path component is not permitted: {current}"
            )


def validate_repository_root(root: Path) -> Path:
    root = absolute_path(root)
    reject_symlink_components(root)

    if not root.exists() or not root.is_dir():
        raise ValidationError(
            f"Repository root is missing or is not a directory: {root}"
        )

    return root


def validate_backup_root(root: Path, backup_root: Path) -> Path:
    backup_root = absolute_path(backup_root)
    reject_symlink_components(backup_root)

    try:
        backup_root.relative_to(root)
        raise ValidationError(
            "Backup directory must be outside the repository."
        )
    except ValueError:
        pass

    try:
        root.relative_to(backup_root)
        raise ValidationError(
            "Repository root cannot be inside the backup directory."
        )
    except ValueError:
        pass

    return backup_root


def ensure_directory(path: Path) -> None:
    reject_symlink_components(path)

    if path.exists():
        if not path.is_dir():
            raise ValidationError(
                f"Expected directory but found another object: {path}"
            )
        return

    path.mkdir(parents=True, exist_ok=True)
    reject_symlink_components(path)


def has_read_permission(metadata: os.stat_result) -> bool:
    return bool(
        metadata.st_mode
        & (stat.S_IRUSR | stat.S_IRGRP | stat.S_IROTH)
    )


def has_write_permission(metadata: os.stat_result) -> bool:
    return bool(
        metadata.st_mode
        & (stat.S_IWUSR | stat.S_IWGRP | stat.S_IWOTH)
    )


def permission_string(metadata: os.stat_result) -> str:
    return stat.filemode(metadata.st_mode)


def discover_markdown_files(root: Path) -> list[Path]:
    discovered: list[Path] = []

    for current_root, directories, filenames in os.walk(
        root,
        topdown=True,
        followlinks=False,
    ):
        current = Path(current_root)
        safe_directories: list[str] = []

        for directory_name in directories:
            if directory_name in EXCLUDED_DIRECTORIES:
                continue

            candidate = current / directory_name

            try:
                metadata = os.lstat(candidate)
            except OSError:
                continue

            if stat.S_ISDIR(metadata.st_mode):
                safe_directories.append(directory_name)

        directories[:] = safe_directories

        for filename in filenames:
            candidate = current / filename

            if candidate.suffix.lower() not in MARKDOWN_EXTENSIONS:
                continue

            try:
                metadata = os.lstat(candidate)
            except OSError:
                continue

            if stat.S_ISREG(metadata.st_mode):
                discovered.append(candidate)

            if len(discovered) > MAX_FILES:
                raise ValidationError(
                    f"Markdown discovery exceeded {MAX_FILES} files."
                )

    return sorted(discovered)


def read_markdown(path: Path) -> tuple[bytes, str, os.stat_result]:
    reject_symlink_components(path)

    metadata = os.lstat(path)

    if stat.S_ISLNK(metadata.st_mode):
        raise ValidationError("Symlink files are not permitted.")

    if not stat.S_ISREG(metadata.st_mode):
        raise ValidationError("Target is not a regular file.")

    if metadata.st_size > MAX_FILE_SIZE:
        raise ValidationError(
            f"File exceeds maximum permitted size: {MAX_FILE_SIZE} bytes."
        )

    if not has_read_permission(metadata):
        raise ValidationError("File has no read permission bits.")

    raw = path.read_bytes()

    try:
        content = raw.decode("utf-8", errors="strict")
    except UnicodeDecodeError as exc:
        raise ValidationError(
            f"Invalid UTF-8 at byte offset {exc.start}."
        ) from exc

    return raw, content, metadata


def remove_code_fence_regions(content: str) -> str:
    """
    Return text with fenced code blocks replaced by blank lines.

    This prevents headings and link-like text inside ordinary fenced code
    examples from being treated as actual document structure.
    """
    output: list[str] = []
    fence_character: str | None = None
    fence_length = 0

    for line in content.splitlines():
        stripped = line.lstrip()

        if fence_character is None:
            match = re.match(r"(`{3,}|~{3,})", stripped)

            if match:
                fence = match.group(1)
                fence_character = fence[0]
                fence_length = len(fence)
                output.append("")
                continue

            output.append(line)
            continue

        closing = re.match(
            rf"^ {0,3}{re.escape(fence_character)}"
            rf"{{{fence_length},}}\s*$",
            stripped,
        )

        output.append("")

        if closing:
            fence_character = None
            fence_length = 0

    return "\n".join(output)


def repair_markdown_formatting(content: str) -> tuple[str, list[str]]:
    fixes: list[str] = []
    repaired = content

    if repaired.startswith("\ufeff"):
        repaired = repaired.lstrip("\ufeff")
        fixes.append("Removed UTF-8 BOM.")

    if "\r\n" in repaired or "\r" in repaired:
        repaired = repaired.replace("\r\n", "\n").replace("\r", "\n")
        fixes.append("Normalized line endings to LF.")

    lines = repaired.split("\n")
    cleaned_lines: list[str] = []

    for line in lines:
        cleaned = line.rstrip(" \t")

        if cleaned != line:
            cleaned_lines.append(cleaned)
        else:
            cleaned_lines.append(line)

    if cleaned_lines != lines:
        repaired = "\n".join(cleaned_lines)
        fixes.append("Removed trailing spaces and tabs.")

    if repaired and not repaired.endswith("\n"):
        repaired += "\n"
        fixes.append("Added final newline.")

    if repaired.endswith("\n\n"):
        repaired = repaired.rstrip("\n") + "\n"
        fixes.append("Reduced multiple final blank lines to one newline.")

    return repaired, fixes


def slugify_heading(heading: str) -> str:
    """
    Approximate GitHub-style heading anchor generation.

    This is intentionally conservative and may differ from some Markdown
    renderers, especially where plugins customize heading identifiers.
    """
    heading = re.sub(r"`([^`]*)`", r"\1", heading)
    heading = re.sub(r"<[^>]+>", "", heading)
    heading = heading.strip().lower()
    heading = re.sub(r"[^\w\- ]", "", heading, flags=re.UNICODE)
    heading = re.sub(r"\s+", "-", heading)
    return heading.strip("-")


def extract_heading_anchors(content: str) -> tuple[set[str], int]:
    content_without_fences = remove_code_fence_regions(content)

    anchors: set[str] = set()
    heading_counts: dict[str, int] = {}
    duplicate_count = 0

    for match in ATX_HEADING_PATTERN.finditer(content_without_fences):
        heading_text = match.group(2).strip()
        base = slugify_heading(heading_text)

        if not base:
            continue

        count = heading_counts.get(base, 0)

        if count:
            duplicate_count += 1
            anchor = f"{base}-{count}"
        else:
            anchor = base

        heading_counts[base] = count + 1
        anchors.add(anchor)

    for match in HTML_HEADING_ID_PATTERN.finditer(content_without_fences):
        anchors.add(match.group(1))

    for match in HTML_ID_PATTERN.finditer(content_without_fences):
        anchors.add(match.group(1))

    return anchors, duplicate_count


def extract_markdown_links(content: str) -> list[str]:
    content_without_fences = remove_code_fence_regions(content)
    links: list[str] = []

    for match in LINK_PATTERN.finditer(content_without_fences):
        destination = match.group(1) or match.group(2)

        if destination:
            links.append(destination.strip())

    for match in REFERENCE_LINK_PATTERN.finditer(content_without_fences):
        destination = match.group(1) or match.group(2)

        if destination:
            links.append(destination.strip())

    return links


def validate_internal_links(
    markdown_path: Path,
    repository_root: Path,
    content: str,
) -> list[str]:
    warnings: list[str] = []

    source_anchors, _ = extract_heading_anchors(content)

    for destination in extract_markdown_links(content):
        if not destination:
            continue

        if destination.startswith(("http://", "https://", "mailto:", "tel:")):
            continue

        if destination.startswith("//"):
            continue

        parsed = urlsplit(destination)

        if parsed.scheme or parsed.netloc:
            continue

        decoded_path = unquote(parsed.path)
        decoded_fragment = unquote(parsed.fragment)

        if not decoded_path:
            if decoded_fragment and decoded_fragment not in source_anchors:
                warnings.append(
                    f"Missing local heading anchor: #{decoded_fragment}"
                )
            continue

        target = (markdown_path.parent / decoded_path).resolve(strict=False)

        try:
            target.relative_to(repository_root)
        except ValueError:
            warnings.append(
                f"Link resolves outside repository: {destination}"
            )
            continue

        try:
            reject_symlink_components(target)
        except ValidationError:
            warnings.append(
                f"Link traverses a symlink: {destination}"
            )
            continue

        if not target.exists():
            warnings.append(f"Broken local link: {destination}")
            continue

        if target.is_dir():
            index_candidates = (
                target / "README.md",
                target / "index.md",
            )

            if not any(candidate.is_file() for candidate in index_candidates):
                warnings.append(
                    f"Directory link has no README.md or index.md: {destination}"
                )

        if decoded_fragment and target.is_file():
            if target.suffix.lower() in MARKDOWN_EXTENSIONS:
                try:
                    target_content = target.read_text(encoding="utf-8")
                    target_anchors, _ = extract_heading_anchors(target_content)

                    if decoded_fragment not in target_anchors:
                        warnings.append(
                            f"Missing heading anchor in {destination}"
                        )
                except (OSError, UnicodeDecodeError):
                    warnings.append(
                        f"Could not inspect link target: {destination}"
                    )

    return warnings


def create_backup(
    source: Path,
    backup_root: Path,
    repository_root: Path,
    expected_hash: str,
) -> Path:
    relative = source.relative_to(repository_root)
    backup_path = backup_root / relative

    ensure_directory(backup_path.parent)
    reject_symlink_components(backup_path)

    if backup_path.exists():
        raise BackupError(
            f"Backup already exists; refusing overwrite: {backup_path}"
        )

    if sha256_file(source) != expected_hash:
        raise BackupError("Source changed before backup creation.")

    original_mode = stat.S_IMODE(os.lstat(source).st_mode)

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{backup_path.name}.",
        suffix=".backup.tmp",
        dir=str(backup_path.parent),
    )

    temporary = Path(temporary_name)

    try:
        with os.fdopen(descriptor, "wb") as output:
            with source.open("rb") as input_stream:
                while True:
                    chunk = input_stream.read(1024 * 1024)

                    if not chunk:
                        break

                    output.write(chunk)

            output.flush()
            os.fsync(output.fileno())

        os.chmod(temporary, original_mode)

        if sha256_file(temporary) != expected_hash:
            raise BackupError("Temporary backup checksum mismatch.")

        os.link(temporary, backup_path)
        temporary.unlink()

        if sha256_file(backup_path) != expected_hash:
            raise BackupError("Final backup checksum mismatch.")

        return backup_path

    except Exception:
        temporary.unlink(missing_ok=True)
        raise


def atomic_write(
    target: Path,
    payload: bytes,
    expected_hash: str,
    original_mode: int,
) -> None:
    reject_symlink_components(target)

    metadata = os.lstat(target)

    if not stat.S_ISREG(metadata.st_mode):
        raise ValidationError("Target is no longer a regular file.")

    if stat.S_ISLNK(metadata.st_mode):
        raise ValidationError("Target became a symlink.")

    if not has_write_permission(metadata):
        raise ValidationError(
            "Target has no write permission bits; refusing modification."
        )

    if sha256_file(target) != expected_hash:
        raise ValidationError(
            "Target changed after inspection; refusing modification."
        )

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{target.name}.",
        suffix=".markdown.tmp",
        dir=str(target.parent),
    )

    temporary = Path(temporary_name)

    try:
        with os.fdopen(descriptor, "wb") as stream:
            stream.write(payload)
            stream.flush()
            os.fsync(stream.fileno())

        os.chmod(temporary, original_mode)

        if sha256_file(temporary) != sha256_bytes(payload):
            raise MaintenanceError("Temporary output checksum mismatch.")

        if sha256_file(target) != expected_hash:
            raise ValidationError(
                "Target changed before atomic replacement."
            )

        os.replace(temporary, target)

        if sha256_file(target) != sha256_bytes(payload):
            raise MaintenanceError(
                "Post-write checksum verification failed."
            )

    finally:
        temporary.unlink(missing_ok=True)


def inspect_file(
    path: Path,
    root: Path,
    apply: bool,
    backup_root: Path | None,
) -> FileResult:
    relative = str(path.relative_to(root))

    result = FileResult(
        path=relative,
        status="unchanged",
    )

    try:
        raw, content, metadata = read_markdown(path)

        result.readable = True
        result.writable = has_write_permission(metadata)
        result.permission_mode = permission_string(metadata)
        result.original_sha256 = sha256_bytes(raw)

        if not content.strip():
            result.warnings.append("Markdown file is empty.")

        repaired, fixes = repair_markdown_formatting(content)
        result.fixes = fixes

        _, duplicate_count = extract_heading_anchors(repaired)

        if duplicate_count:
            result.warnings.append(
                f"Detected {duplicate_count} duplicate heading(s)."
            )

        result.warnings.extend(
            validate_internal_links(
                markdown_path=path,
                repository_root=root,
                content=repaired,
            )
        )

        if repaired == content:
            result.status = "unchanged"
            result.final_sha256 = result.original_sha256
            return result

        repaired_bytes = repaired.encode("utf-8")
        result.final_sha256 = sha256_bytes(repaired_bytes)

        if not apply:
            result.status = "changed"
            result.warnings.append(
                "Dry-run: proposed repairs were not written."
            )
            return result

        if not result.writable:
            result.status = "failed"
            result.errors.append(
                "File is not writable according to its permission bits."
            )
            return result

        if backup_root is None:
            raise ValidationError(
                "Backup directory is required in apply mode."
            )

        backup_path = create_backup(
            source=path,
            backup_root=backup_root,
            repository_root=root,
            expected_hash=result.original_sha256,
        )

        atomic_write(
            target=path,
            payload=repaired_bytes,
            expected_hash=result.original_sha256,
            original_mode=stat.S_IMODE(metadata.st_mode),
        )

        if sha256_file(backup_path) != result.original_sha256:
            raise BackupError(
                "Backup verification failed after modification."
            )

        result.status = "changed"
        result.warnings.append(
            f"Applied successfully. Backup: {backup_path}"
        )

    except Exception as exc:
        result.status = "failed"
        result.errors.append(f"{type(exc).__name__}: {exc}")

    return result


def create_report(
    root: Path,
    statistics: Statistics,
    apply: bool,
    backup_root: Path | None,
) -> dict[str, Any]:
    return {
        "application": APPLICATION_NAME,
        "version": APPLICATION_VERSION,
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "repository_root": str(root),
        "mode": "apply" if apply else "dry-run",
        "backup_directory": str(backup_root) if backup_root else None,
        "statistics": {
            "discovered": statistics.discovered,
            "scanned": statistics.scanned,
            "changed": statistics.changed,
            "unchanged": statistics.unchanged,
            "skipped": statistics.skipped,
            "failed": statistics.failed,
            "fixes": statistics.fixes,
            "empty_files": statistics.empty_files,
            "broken_links": statistics.broken_links,
            "duplicate_headings": statistics.duplicate_headings,
        },
        "files": [asdict(result) for result in statistics.results],
    }


def write_json_report(report: dict[str, Any], path: Path) -> None:
    path = absolute_path(path)
    reject_symlink_components(path)
    ensure_directory(path.parent)

    if path.exists():
        raise ValidationError(
            f"Report already exists; refusing overwrite: {path}"
        )

    payload = (
        json.dumps(
            report,
            ensure_ascii=False,
            indent=2,
            sort_keys=True,
        )
        + "\n"
    ).encode("utf-8")

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{path.name}.",
        suffix=".tmp",
        dir=str(path.parent),
    )

    temporary = Path(temporary_name)

    try:
        with os.fdopen(descriptor, "wb") as stream:
            stream.write(payload)
            stream.flush()
            os.fsync(stream.fileno())

        os.link(temporary, path)
        temporary.unlink()

    finally:
        temporary.unlink(missing_ok=True)


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Automatically audit and safely repair repository Markdown files."
        )
    )

    parser.add_argument(
        "--root",
        default=".",
        help="Repository root. Defaults to current working directory.",
    )

    parser.add_argument(
        "--apply",
        action="store_true",
        help="Authorize automatic Markdown formatting repairs.",
    )

    parser.add_argument(
        "--backup-dir",
        help="Backup directory outside the repository; required with --apply.",
    )

    parser.add_argument(
        "--report",
        help="Optional JSON report path. Must not already exist.",
    )

    parser.add_argument(
        "--strict-links",
        action="store_true",
        help="Return a non-zero exit code when broken local links are found.",
    )

    parser.add_argument(
        "--strict-headings",
        action="store_true",
        help="Return a non-zero exit code when duplicate headings are found.",
    )

    return parser.parse_args()


def run() -> int:
    arguments = parse_arguments()

    try:
        root = validate_repository_root(Path(arguments.root))

        if arguments.apply and not arguments.backup_dir:
            raise ValidationError(
                "--backup-dir is required when --apply is specified."
            )

        backup_root: Path | None = None

        if arguments.backup_dir:
            backup_root = validate_backup_root(
                root,
                Path(arguments.backup_dir),
            )

            if arguments.apply:
                ensure_directory(backup_root)

        files = discover_markdown_files(root)

        statistics = Statistics(discovered=len(files))

        print(f"{APPLICATION_NAME} v{APPLICATION_VERSION}")
        print(f"Repository : {root}")
        print(f"Markdown   : {len(files)} file(s)")
        print(f"Mode       : {'APPLY' if arguments.apply else 'DRY-RUN'}")
        print(f"Backups    : {backup_root or 'Not configured'}")
        print("-" * 78)

        for path in files:
            statistics.scanned += 1

            result = inspect_file(
                path=path,
                root=root,
                apply=arguments.apply,
                backup_root=backup_root,
            )

            statistics.add(result)

            if any("empty" in warning.lower() for warning in result.warnings):
                statistics.empty_files += 1

            if any(
                "broken local link" in warning.lower()
                or "missing local heading anchor" in warning.lower()
                for warning in result.warnings
            ):
                statistics.broken_links += 1

            if any(
                "duplicate heading" in warning.lower()
                for warning in result.warnings
            ):
                statistics.duplicate_headings += 1

            if result.status == "changed":
                action = "REPAIRED" if arguments.apply else "WOULD REPAIR"
                print(
                    f"[{action}] {result.path}: "
                    f"{', '.join(result.fixes)}"
                )

            elif result.status == "failed":
                print(f"[FAILED] {result.path}: {'; '.join(result.errors)}")

            elif result.status == "unchanged":
                print(f"[OK] {result.path}")

        print("-" * 78)
        print("SUMMARY")
        print(f"Discovered         : {statistics.discovered}")
        print(f"Scanned            : {statistics.scanned}")
        print(f"Changed            : {statistics.changed}")
        print(f"Unchanged          : {statistics.unchanged}")
        print(f"Skipped            : {statistics.skipped}")
        print(f"Failed             : {statistics.failed}")
        print(f"Formatting fixes   : {statistics.fixes}")
        print(f"Empty files        : {statistics.empty_files}")
        print(f"Broken links       : {statistics.broken_links}")
        print(f"Duplicate headings : {statistics.duplicate_headings}")

        if arguments.report:
            report = create_report(
                root=root,
                statistics=statistics,
                apply=arguments.apply,
                backup_root=backup_root,
            )

            write_json_report(report, Path(arguments.report))
            print(f"Report             : {arguments.report}")

        if statistics.failed:
            return 2

        if arguments.strict_links and statistics.broken_links:
            return 3

        if arguments.strict_headings and statistics.duplicate_headings:
            return 4

        return 0

    except (MaintenanceError, OSError) as exc:
        print(
            f"[FATAL] {type(exc).__name__}: {exc}",
            file=sys.stderr,
        )
        return 2


if __name__ == "__main__":
    raise SystemExit(run())


# END OF FILE
# MedOrbits Global | Repository Maintenance | Version 2.0.0
