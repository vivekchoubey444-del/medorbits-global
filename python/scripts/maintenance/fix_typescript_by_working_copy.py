#!/usr/bin/env python3
"""
===============================================================================
MEDORBITS GLOBAL
Component      : Repository Maintenance
Directory      : /python/scripts/maintenance/
Filename       : fix_typescript_by_working_copy.py
Version        : 2.0.0
Policy         : Isolated working-copy repair; authorized atomic replacement
Classification : Internal Repository Maintenance Utility
Encoding       : UTF-8
Line Endings   : LF
===============================================================================

1. PURPOSE
   Create an isolated working copy of TypeScript and TSX files, apply
   deterministic formatting repairs, inspect the repaired copies, and
   optionally commit verified changes to the original repository.

2. AUTOMATED OPERATIONS
   - Discover .ts, .tsx, .mts and .cts files.
   - Reject symlink files and symlink directory components.
   - Validate strict UTF-8 encoding.
   - Remove UTF-8 BOM markers.
   - Normalize CRLF and CR line endings to LF.
   - Remove trailing spaces and tabs.
   - Ensure one final newline for non-empty files.
   - Detect merge conflict markers.
   - Detect suspicious NUL characters.
   - Create an isolated working copy.
   - Verify working-copy checksums.
   - Create and verify backups before committing.
   - Produce a structured JSON execution report.

3. SECURITY AND PERMISSION POLICY
   - Dry-run is the default.
   - Original files are never edited during staging.
   - --apply is required to authorize repository modifications.
   - Work directory and backup directory must be outside the repository.
   - Existing permission bits are preserved.
   - No ownership changes or privilege escalation.
   - No network access, subprocess execution or package installation.
   - No automatic execution of TypeScript or JavaScript.
   - .medorbits-local-agent is excluded and never inspected.

4. IMPLEMENTATION RESPONSIBILITY
   This utility performs conservative text-level repairs only.
   It does not perform TypeScript AST transformations, dependency updates,
   semantic refactoring, compilation or automatic import reconstruction.

5. CHANGE HISTORY
   2.0.0 - Added isolated working-copy staging, integrity checks,
           conservative TypeScript formatting repairs, verified backups,
           explicit commit authorization and JSON reporting.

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


APPLICATION_NAME = "MedOrbits TypeScript Working-Copy Repair"
APPLICATION_VERSION = "2.0.0"

TYPESCRIPT_EXTENSIONS = {
    ".ts",
    ".tsx",
    ".mts",
    ".cts",
}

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

CONFLICT_MARKERS = (
    re.compile(r"(?m)^<<<<<<<(?: .*)?$"),
    re.compile(r"(?m)^=======$"),
    re.compile(r"(?m)^>>>>>>>(?: .*)?$"),
)

SECRET_LIKE_PATTERNS = (
    re.compile(
        r"(?i)\b(?:api[_-]?key|secret|password|access[_-]?token)"
        r"\s*[:=]\s*['\"][^'\"]{8,}['\"]"
    ),
)


class RepairError(Exception):
    """Base exception for controlled repair failures."""


class ValidationError(RepairError):
    """Raised when a path, file or working copy is invalid."""


class BackupError(RepairError):
    """Raised when a backup cannot be created or verified."""


@dataclass
class FileResult:
    path: str
    status: str
    original_sha256: str | None = None
    working_sha256: str | None = None
    committed_sha256: str | None = None
    fixes: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)
    permission_mode: str | None = None
    backup_path: str | None = None


@dataclass
class Statistics:
    discovered: int = 0
    staged: int = 0
    changed: int = 0
    unchanged: int = 0
    committed: int = 0
    skipped: int = 0
    failed: int = 0
    warnings: int = 0
    results: list[FileResult] = field(default_factory=list)

    def add(self, result: FileResult) -> None:
        self.results.append(result)

        if result.status == "changed":
            self.changed += 1
        elif result.status == "unchanged":
            self.unchanged += 1
        elif result.status == "committed":
            self.committed += 1
        elif result.status == "skipped":
            self.skipped += 1
        elif result.status == "failed":
            self.failed += 1

        self.warnings += len(result.warnings)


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
                f"Symlink component is not permitted: {current}"
            )


def is_within(path: Path, parent: Path) -> bool:
    try:
        path.relative_to(parent)
        return True
    except ValueError:
        return False


def validate_repository_root(root: Path) -> Path:
    root = absolute_path(root)
    reject_symlink_components(root)

    if not root.exists() or not root.is_dir():
        raise ValidationError(
            f"Repository root is missing or invalid: {root}"
        )

    return root


def validate_external_directory(
    repository_root: Path,
    directory: Path,
    label: str,
) -> Path:
    directory = absolute_path(directory)
    reject_symlink_components(directory)

    if is_within(directory, repository_root):
        raise ValidationError(
            f"{label} must be outside the repository root."
        )

    if is_within(repository_root, directory):
        raise ValidationError(
            f"Repository root cannot be inside the {label}."
        )

    return directory


def ensure_directory(path: Path) -> None:
    reject_symlink_components(path)

    if path.exists():
        if not path.is_dir():
            raise ValidationError(
                f"Expected a directory: {path}"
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


def discover_typescript_files(root: Path) -> list[Path]:
    files: list[Path] = []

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

            if candidate.suffix.lower() not in TYPESCRIPT_EXTENSIONS:
                continue

            try:
                metadata = os.lstat(candidate)
            except OSError:
                continue

            if stat.S_ISREG(metadata.st_mode):
                files.append(candidate)

            if len(files) > MAX_FILES:
                raise ValidationError(
                    f"Discovery exceeded maximum file count: {MAX_FILES}"
                )

    return sorted(files)


def read_source_file(path: Path) -> tuple[bytes, str, os.stat_result]:
    reject_symlink_components(path)

    metadata = os.lstat(path)

    if stat.S_ISLNK(metadata.st_mode):
        raise ValidationError("Symlink files are not permitted.")

    if not stat.S_ISREG(metadata.st_mode):
        raise ValidationError("Target is not a regular file.")

    if metadata.st_size > MAX_FILE_SIZE:
        raise ValidationError(
            f"File exceeds maximum size of {MAX_FILE_SIZE} bytes."
        )

    if not has_read_permission(metadata):
        raise ValidationError("File has no read permission bits.")

    raw = path.read_bytes()

    if b"\x00" in raw:
        raise ValidationError("NUL byte detected; file rejected.")

    try:
        content = raw.decode("utf-8", errors="strict")
    except UnicodeDecodeError as exc:
        raise ValidationError(
            f"Invalid UTF-8 at byte offset {exc.start}."
        ) from exc

    return raw, content, metadata


def repair_typescript_formatting(
    content: str,
) -> tuple[str, list[str]]:
    fixes: list[str] = []
    repaired = content

    if repaired.startswith("\ufeff"):
        repaired = repaired[1:]
        fixes.append("Removed UTF-8 BOM.")

    if "\r\n" in repaired or "\r" in repaired:
        repaired = repaired.replace("\r\n", "\n").replace("\r", "\n")
        fixes.append("Normalized line endings to LF.")

    lines = repaired.split("\n")
    cleaned_lines = [line.rstrip(" \t") for line in lines]

    if cleaned_lines != lines:
        repaired = "\n".join(cleaned_lines)
        fixes.append("Removed trailing spaces and tabs.")

    if repaired and not repaired.endswith("\n"):
        repaired += "\n"
        fixes.append("Added final newline.")

    if repaired.endswith("\n\n"):
        repaired = repaired.rstrip("\n") + "\n"
        fixes.append("Removed excessive final blank lines.")

    return repaired, fixes


def inspect_typescript_content(content: str) -> list[str]:
    warnings: list[str] = []

    for pattern in CONFLICT_MARKERS:
        if pattern.search(content):
            warnings.append(
                "Possible unresolved Git merge-conflict marker detected."
            )
            break

    for pattern in SECRET_LIKE_PATTERNS:
        if pattern.search(content):
            warnings.append(
                "Possible hard-coded credential pattern detected; "
                "manual review required."
            )
            break

    if not content.strip():
        warnings.append("TypeScript file is empty.")

    return warnings


def write_new_file(
    target: Path,
    payload: bytes,
    mode: int,
) -> None:
    reject_symlink_components(target)

    ensure_directory(target.parent)

    if target.exists():
        raise ValidationError(
            f"Working-copy destination already exists: {target}"
        )

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{target.name}.",
        suffix=".stage.tmp",
        dir=str(target.parent),
    )

    temporary = Path(temporary_name)

    try:
        with os.fdopen(descriptor, "wb") as stream:
            stream.write(payload)
            stream.flush()
            os.fsync(stream.fileno())

        os.chmod(temporary, mode)

        if sha256_file(temporary) != sha256_bytes(payload):
            raise RepairError(
                "Working-copy temporary checksum verification failed."
            )

        os.link(temporary, target)
        temporary.unlink()

        if sha256_file(target) != sha256_bytes(payload):
            raise RepairError(
                "Working-copy checksum verification failed."
            )

    finally:
        temporary.unlink(missing_ok=True)


def create_working_copy(
    source: Path,
    staged: Path,
    original_mode: int,
) -> None:
    raw, _, _ = read_source_file(source)
    write_new_file(staged, raw, original_mode)


def create_verified_backup(
    source: Path,
    backup: Path,
    expected_hash: str,
    original_mode: int,
) -> None:
    reject_symlink_components(backup)
    ensure_directory(backup.parent)

    if backup.exists():
        raise BackupError(
            f"Backup already exists; refusing overwrite: {backup}"
        )

    if sha256_file(source) != expected_hash:
        raise BackupError(
            "Original source changed before backup creation."
        )

    raw = source.read_bytes()

    if sha256_bytes(raw) != expected_hash:
        raise BackupError("Source checksum mismatch during backup.")

    write_new_file(
        target=backup,
        payload=raw,
        mode=original_mode,
    )

    if sha256_file(backup) != expected_hash:
        raise BackupError("Final backup checksum verification failed.")


def commit_working_copy(
    original: Path,
    staged: Path,
    backup: Path,
    expected_original_hash: str,
    expected_staged_hash: str,
    original_mode: int,
) -> None:
    """
    Commit one staged file after integrity checks.

    Each file is committed atomically. The entire repository is not a single
    transaction: if a later file fails, earlier committed files remain
    committed and their backups remain available.
    """
    reject_symlink_components(original)
    reject_symlink_components(staged)

    original_metadata = os.lstat(original)

    if not stat.S_ISREG(original_metadata.st_mode):
        raise ValidationError("Original is no longer a regular file.")

    if stat.S_ISLNK(original_metadata.st_mode):
        raise ValidationError("Original became a symlink.")

    if not has_write_permission(original_metadata):
        raise ValidationError(
            "Original file has no write permission bits."
        )

    if sha256_file(original) != expected_original_hash:
        raise ValidationError(
            "Original file changed after working-copy creation."
        )

    if sha256_file(staged) != expected_staged_hash:
        raise ValidationError(
            "Staged file changed after validation."
        )

    staged_bytes = staged.read_bytes()

    create_verified_backup(
        source=original,
        backup=backup,
        expected_hash=expected_original_hash,
        original_mode=original_mode,
    )

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{original.name}.",
        suffix=".commit.tmp",
        dir=str(original.parent),
    )

    temporary = Path(temporary_name)

    try:
        with os.fdopen(descriptor, "wb") as stream:
            stream.write(staged_bytes)
            stream.flush()
            os.fsync(stream.fileno())

        os.chmod(temporary, original_mode)

        if sha256_file(temporary) != expected_staged_hash:
            raise RepairError(
                "Commit temporary file checksum verification failed."
            )

        if sha256_file(original) != expected_original_hash:
            raise ValidationError(
                "Original changed before atomic replacement."
            )

        os.replace(temporary, original)

        if sha256_file(original) != expected_staged_hash:
            raise RepairError(
                "Post-commit checksum verification failed."
            )

        if sha256_file(backup) != expected_original_hash:
            raise BackupError(
                "Backup integrity verification failed after commit."
            )

    finally:
        temporary.unlink(missing_ok=True)


def prepare_file(
    original: Path,
    staged: Path,
    root: Path,
) -> FileResult:
    relative = original.relative_to(root)
    result = FileResult(
        path=str(relative),
        status="unchanged",
    )

    try:
        raw, content, metadata = read_source_file(original)

        result.original_sha256 = sha256_bytes(raw)
        result.permission_mode = stat.filemode(metadata.st_mode)

        repaired, fixes = repair_typescript_formatting(content)

        result.fixes = fixes
        result.warnings = inspect_typescript_content(repaired)

        repaired_bytes = repaired.encode("utf-8")
        result.working_sha256 = sha256_bytes(repaired_bytes)

        write_new_file(
            target=staged,
            payload=repaired_bytes,
            mode=stat.S_IMODE(metadata.st_mode),
        )

        result.status = (
            "changed" if repaired_bytes != raw else "unchanged"
        )

    except Exception as exc:
        result.status = "failed"
        result.errors.append(
            f"{type(exc).__name__}: {exc}"
        )

    return result


def create_report(
    root: Path,
    work_root: Path,
    backup_root: Path | None,
    statistics: Statistics,
    apply: bool,
) -> dict[str, Any]:
    return {
        "application": APPLICATION_NAME,
        "version": APPLICATION_VERSION,
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "repository_root": str(root),
        "working_copy": str(work_root),
        "backup_directory": str(backup_root) if backup_root else None,
        "mode": "apply" if apply else "dry-run",
        "statistics": {
            "discovered": statistics.discovered,
            "staged": statistics.staged,
            "changed": statistics.changed,
            "unchanged": statistics.unchanged,
            "committed": statistics.committed,
            "skipped": statistics.skipped,
            "failed": statistics.failed,
            "warnings": statistics.warnings,
        },
        "files": [
            asdict(result)
            for result in statistics.results
        ],
    }


def write_report(report: dict[str, Any], path: Path) -> None:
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
            "Repair TypeScript files using an isolated working-copy workflow."
        )
    )

    parser.add_argument(
        "--root",
        default=".",
        help="Repository root; defaults to current directory.",
    )

    parser.add_argument(
        "--work-dir",
        required=True,
        help="New or empty working-copy directory outside the repository.",
    )

    parser.add_argument(
        "--backup-dir",
        help="Backup directory outside the repository; required with --apply.",
    )

    parser.add_argument(
        "--apply",
        action="store_true",
        help="Authorize committing verified working-copy changes.",
    )

    parser.add_argument(
        "--report",
        help="Optional JSON report path.",
    )

    parser.add_argument(
        "--max-files",
        type=int,
        default=MAX_FILES,
        help="Maximum number of discovered TypeScript files.",
    )

    return parser.parse_args()


def run() -> int:
    arguments = parse_arguments()

    try:
        if arguments.max_files < 1:
            raise ValidationError("--max-files must be greater than zero.")

        root = validate_repository_root(Path(arguments.root))

        work_root = validate_external_directory(
            root,
            Path(arguments.work_dir),
            "Working-copy directory",
        )

        if work_root.exists():
            if not work_root.is_dir():
                raise ValidationError(
                    "Working-copy path exists and is not a directory."
                )

            if any(work_root.iterdir()):
                raise ValidationError(
                    "Working-copy directory must be empty. "
                    "Use a new directory for each run."
                )
        else:
            ensure_directory(work_root)

        backup_root: Path | None = None

        if arguments.apply:
            if not arguments.backup_dir:
                raise ValidationError(
                    "--backup-dir is required with --apply."
                )

            backup_root = validate_external_directory(
                root,
                Path(arguments.backup_dir),
                "Backup directory",
            )

            if backup_root == work_root:
                raise ValidationError(
                    "Working-copy and backup directories must be different."
                )

            ensure_directory(backup_root)

        elif arguments.backup_dir:
            backup_root = validate_external_directory(
                root,
                Path(arguments.backup_dir),
                "Backup directory",
            )

        files = discover_typescript_files(root)

        if len(files) > arguments.max_files:
            raise ValidationError(
                f"Discovered {len(files)} files; limit is "
                f"{arguments.max_files}."
            )

        statistics = Statistics(discovered=len(files))

        print(f"{APPLICATION_NAME} v{APPLICATION_VERSION}")
        print(f"Repository : {root}")
        print(f"Working    : {work_root}")
        print(f"Mode       : {'APPLY' if arguments.apply else 'DRY-RUN'}")
        print(f"Files      : {len(files)}")
        print("-" * 78)

        staged_records: list[
            tuple[Path, Path, FileResult, int]
        ] = []

        for original in files:
            relative = original.relative_to(root)
            staged = work_root / relative

            result = prepare_file(
                original=original,
                staged=staged,
                root=root,
            )

            statistics.staged += (
                1 if result.status in {"changed", "unchanged"} else 0
            )

            statistics.add(result)

            if result.status == "failed":
                print(
                    f"[FAILED] {result.path}: "
                    f"{'; '.join(result.errors)}"
                )
                continue

            metadata = os.lstat(original)

            staged_records.append(
                (original, staged, result, stat.S_IMODE(metadata.st_mode))
            )

            if result.status == "changed":
                print(
                    f"[STAGED] {result.path}: "
                    f"{', '.join(result.fixes)}"
                )
            else:
                print(f"[UNCHANGED] {result.path}")

            for warning in result.warnings:
                print(f"[WARNING] {result.path}: {warning}")

        if arguments.apply:
            print("-" * 78)
            print("COMMITTING VERIFIED WORKING-COPY FILES")

            for original, staged, result, original_mode in staged_records:
                if result.status != "changed":
                    continue

                relative = original.relative_to(root)
                backup = backup_root / relative

                try:
                    commit_working_copy(
                        original=original,
                        staged=staged,
                        backup=backup,
                        expected_original_hash=result.original_sha256,
                        expected_staged_hash=result.working_sha256,
                        original_mode=original_mode,
                    )

                    result.status = "committed"
                    result.committed_sha256 = result.working_sha256
                    result.backup_path = str(backup)

                    print(f"[COMMITTED] {result.path}")

                except Exception as exc:
                    result.status = "failed"
                    result.errors.append(
                        f"Commit {type(exc).__name__}: {exc}"
                    )
                    print(f"[FAILED] {result.path}: {exc}")

        print("-" * 78)
        print("SUMMARY")
        print(f"Discovered : {statistics.discovered}")
        print(f"Staged     : {statistics.staged}")
        print(f"Changed    : {statistics.changed}")
        print(f"Unchanged  : {statistics.unchanged}")
        print(f"Committed  : {statistics.committed}")
        print(f"Failed     : {statistics.failed}")
        print(f"Warnings   : {statistics.warnings}")

        if arguments.report:
            report = create_report(
                root=root,
                work_root=work_root,
                backup_root=backup_root,
                statistics=statistics,
                apply=arguments.apply,
            )

            write_report(report, Path(arguments.report))
            print(f"Report     : {arguments.report}")

        print(f"Working copy retained at: {work_root}")

        if statistics.failed:
            return 2

        return 0

    except (RepairError, OSError) as exc:
        print(
            f"[FATAL] {type(exc).__name__}: {exc}",
            file=sys.stderr,
        )
        return 2


if __name__ == "__main__":
    raise SystemExit(run())


# END OF FILE
# MedOrbits Global | Repository Maintenance | Version 2.0.0
