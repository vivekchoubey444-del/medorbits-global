#!/usr/bin/env python3
"""
===============================================================================
MEDORBITS GLOBAL
Component      : Repository Data Maintenance
Directory      : /python/scripts/maintenance/
Filename       : reapir_data_errors.py
Version        : 3.0.0
Policy         : Isolated working-copy repair; verified and authorized commit
Classification : Internal Repository Maintenance Utility
Encoding       : UTF-8
Line Endings   : LF
===============================================================================

1. PURPOSE
   Automatically inspect supported repository data files, identify structural
   errors, repair safe formatting defects in an isolated working copy, and
   optionally commit verified repairs to the original repository.

2. SUPPORTED FORMATS
   - JSON: strict parsing, duplicate-key detection and safe formatting repair.
   - CSV: strict parsing, row-width diagnostics and safe line-ending repair.
   - TSV: strict parsing, row-width diagnostics and safe line-ending repair.
   - YAML/YML: safe parsing when PyYAML is installed.
   - TOML: validation using Python 3.11+ tomllib.

3. AUTOMATED OPERATIONS
   - Recursive data-file discovery.
   - UTF-8 validation.
   - BOM removal.
   - CRLF/CR to LF normalization.
   - Final newline normalization.
   - JSON duplicate-key and non-standard number detection.
   - CSV/TSV structural validation.
   - YAML and TOML syntax validation where supported.
   - Isolated working-copy creation.
   - SHA-256 integrity verification.
   - Verified backups before original-file replacement.
   - JSON execution reports and JSONL history.
   - Optional daily user-level cron scheduling.

4. SECURITY AND PERMISSION POLICY
   - Dry-run is the default.
   - Original files are not modified during staging.
   - --apply is required to commit repairs.
   - Working-copy and backup directories must be outside the repository.
   - Existing file permission bits are preserved.
   - No ownership changes or permission escalation.
   - No chmod 777 or recursive permission changes.
   - Symlink files and directories are rejected or excluded.
   - No network access or execution of repository data.
   - No automatic replacement of ambiguous or malformed data.
   - .medorbits-local-agent is excluded.

5. IMPLEMENTATION RESPONSIBILITY
   This utility repairs deterministic encoding and line-ending defects.
   It does not infer missing values, delete records, invent fields, resolve
   conflicting records, or rewrite malformed data based on assumptions.

6. CHANGE HISTORY
   3.0.0 - Added isolated data-file repair, multi-format validation,
           integrity verification, backup management and daily scheduling.

===============================================================================
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
import shutil
import stat
import subprocess
import sys
import tempfile

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


APPLICATION_NAME = "MedOrbits Repository Data Repair"
APPLICATION_VERSION = "3.0.0"

SUPPORTED_EXTENSIONS = {
    ".json",
    ".csv",
    ".tsv",
    ".yaml",
    ".yml",
    ".toml",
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

MAX_FILE_SIZE = 64 * 1024 * 1024
MAX_FILES = 100_000

CRON_MARKER = "# MEDORBITS_DATA_REPAIR"


class DataRepairError(Exception):
    """Base exception for controlled data repair failures."""


class ValidationError(DataRepairError):
    """Raised when input or repository validation fails."""


class BackupError(DataRepairError):
    """Raised when backup creation or verification fails."""


@dataclass
class FileResult:
    path: str
    format: str
    status: str = "unchanged"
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


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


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
                f"Symlink path component is not permitted: {current}"
            )


def is_within(path: Path, parent: Path) -> bool:
    try:
        path.relative_to(parent)
        return True
    except ValueError:
        return False


def validate_root(path: Path) -> Path:
    path = absolute_path(path)
    reject_symlink_components(path)

    if not path.exists() or not path.is_dir():
        raise ValidationError(f"Invalid repository root: {path}")

    return path


def validate_external_directory(
    root: Path,
    path: Path,
    label: str,
) -> Path:
    path = absolute_path(path)
    reject_symlink_components(path)

    if is_within(path, root):
        raise ValidationError(
            f"{label} must be outside the repository."
        )

    if is_within(root, path):
        raise ValidationError(
            f"Repository cannot be inside the {label}."
        )

    return path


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


def discover_data_files(root: Path) -> list[Path]:
    files: list[Path] = []

    for current_root, directories, filenames in os.walk(
        root,
        topdown=True,
        followlinks=False,
    ):
        current = Path(current_root)
        safe_directories: list[str] = []

        for name in directories:
            if name in EXCLUDED_DIRECTORIES:
                continue

            candidate = current / name

            try:
                metadata = os.lstat(candidate)
            except OSError:
                continue

            if stat.S_ISDIR(metadata.st_mode):
                safe_directories.append(name)

        directories[:] = safe_directories

        for filename in filenames:
            candidate = current / filename

            if candidate.suffix.lower() not in SUPPORTED_EXTENSIONS:
                continue

            try:
                metadata = os.lstat(candidate)
            except OSError:
                continue

            if stat.S_ISREG(metadata.st_mode):
                files.append(candidate)

            if len(files) > MAX_FILES:
                raise ValidationError(
                    f"Maximum discovered file count exceeded: {MAX_FILES}"
                )

    return sorted(files)


def read_data_file(path: Path) -> tuple[bytes, str, os.stat_result]:
    reject_symlink_components(path)
    metadata = os.lstat(path)

    if not stat.S_ISREG(metadata.st_mode):
        raise ValidationError("Target is not a regular file.")

    if stat.S_ISLNK(metadata.st_mode):
        raise ValidationError("Symlink files are not permitted.")

    if metadata.st_size > MAX_FILE_SIZE:
        raise ValidationError(
            f"File exceeds maximum size of {MAX_FILE_SIZE} bytes."
        )

    if not (
        metadata.st_mode
        & (stat.S_IRUSR | stat.S_IRGRP | stat.S_IROTH)
    ):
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


def reject_duplicate_json_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise ValidationError(
                f"Duplicate JSON object key: {key!r}"
            )
        result[key] = value

    return result


def reject_nonstandard_json_number(value: str) -> None:
    raise ValidationError(
        f"Non-standard JSON numeric constant: {value}"
    )


def validate_json(content: str) -> None:
    try:
        json.loads(
            content,
            object_pairs_hook=reject_duplicate_json_keys,
            parse_constant=reject_nonstandard_json_number,
        )
    except json.JSONDecodeError as exc:
        raise ValidationError(
            f"JSON syntax error at line {exc.lineno}, "
            f"column {exc.colno}: {exc.msg}"
        ) from exc


def validate_delimited_file(
    content: str,
    delimiter: str,
) -> list[str]:
    warnings: list[str] = []

    try:
        reader = csv.reader(
            content.splitlines(),
            delimiter=delimiter,
            strict=True,
        )

        rows = list(reader)

    except csv.Error as exc:
        raise ValidationError(
            f"Delimited file parsing failed: {exc}"
        ) from exc

    if not rows:
        warnings.append("Delimited file contains no records.")
        return warnings

    widths = [len(row) for row in rows]

    expected_width = widths[0]

    if expected_width == 0:
        warnings.append("First record contains no columns.")

    inconsistent = [
        index + 1
        for index, width in enumerate(widths)
        if width != expected_width
    ]

    if inconsistent:
        sample = ", ".join(str(number) for number in inconsistent[:20])
        warnings.append(
            f"Inconsistent column count. Expected {expected_width}; "
            f"affected record lines: {sample}."
        )

    return warnings


def validate_yaml(content: str) -> list[str]:
    try:
        import yaml
    except ImportError:
        return [
            "YAML validation unavailable: install PyYAML to enable "
            "safe YAML parsing."
        ]

    try:
        list(yaml.safe_load_all(content))
    except yaml.YAMLError as exc:
        raise ValidationError(
            f"YAML parsing failed: {exc}"
        ) from exc

    return []


def validate_toml(content: str) -> None:
    if sys.version_info < (3, 11):
        raise ValidationError(
            "TOML validation requires Python 3.11+ (tomllib)."
        )

    import tomllib

    try:
        tomllib.loads(content)
    except tomllib.TOMLDecodeError as exc:
        raise ValidationError(
            f"TOML parsing failed: {exc}"
        ) from exc


def validate_data_content(
    path: Path,
    content: str,
) -> list[str]:
    suffix = path.suffix.lower()

    if suffix == ".json":
        validate_json(content)
        return []

    if suffix == ".csv":
        return validate_delimited_file(content, ",")

    if suffix == ".tsv":
        return validate_delimited_file(content, "\t")

    if suffix in {".yaml", ".yml"}:
        return validate_yaml(content)

    if suffix == ".toml":
        validate_toml(content)
        return []

    raise ValidationError(
        f"Unsupported data format: {suffix}"
    )


def repair_safe_formatting(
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

    if repaired and not repaired.endswith("\n"):
        repaired += "\n"
        fixes.append("Added final newline.")

    return repaired, fixes


def create_new_verified_file(
    target: Path,
    payload: bytes,
    mode: int,
) -> None:
    reject_symlink_components(target)
    ensure_directory(target.parent)

    if target.exists():
        raise ValidationError(
            f"Destination already exists: {target}"
        )

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{target.name}.",
        suffix=".tmp",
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
            raise DataRepairError(
                "Temporary file checksum verification failed."
            )

        os.link(temporary, target)
        temporary.unlink()

        if sha256_file(target) != sha256_bytes(payload):
            raise DataRepairError(
                "Final file checksum verification failed."
            )

    finally:
        temporary.unlink(missing_ok=True)


def create_backup(
    source: Path,
    backup: Path,
    expected_hash: str,
    original_mode: int,
) -> None:
    reject_symlink_components(backup)
    ensure_directory(backup.parent)

    if backup.exists():
        raise BackupError(
            f"Backup already exists: {backup}"
        )

    if sha256_file(source) != expected_hash:
        raise BackupError(
            "Original file changed before backup creation."
        )

    payload = source.read_bytes()

    if sha256_bytes(payload) != expected_hash:
        raise BackupError("Original source checksum mismatch.")

    create_new_verified_file(
        target=backup,
        payload=payload,
        mode=original_mode,
    )

    if sha256_file(backup) != expected_hash:
        raise BackupError("Backup checksum verification failed.")


def commit_staged_file(
    original: Path,
    staged: Path,
    backup: Path,
    original_hash: str,
    staged_hash: str,
    original_mode: int,
) -> None:
    reject_symlink_components(original)
    reject_symlink_components(staged)

    metadata = os.lstat(original)

    if not stat.S_ISREG(metadata.st_mode):
        raise ValidationError("Original is no longer a regular file.")

    if not (
        metadata.st_mode
        & (stat.S_IWUSR | stat.S_IWGRP | stat.S_IWOTH)
    ):
        raise ValidationError(
            "Original file has no write permission bits."
        )

    if sha256_file(original) != original_hash:
        raise ValidationError(
            "Original file changed after staging."
        )

    if sha256_file(staged) != staged_hash:
        raise ValidationError(
            "Working-copy file changed after validation."
        )

    payload = staged.read_bytes()

    create_backup(
        source=original,
        backup=backup,
        expected_hash=original_hash,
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
            stream.write(payload)
            stream.flush()
            os.fsync(stream.fileno())

        os.chmod(temporary, original_mode)

        if sha256_file(temporary) != staged_hash:
            raise DataRepairError(
                "Commit temporary checksum mismatch."
            )

        if sha256_file(original) != original_hash:
            raise ValidationError(
                "Original file changed immediately before commit."
            )

        os.replace(temporary, original)

        if sha256_file(original) != staged_hash:
            raise DataRepairError(
                "Committed file checksum verification failed."
            )

        if sha256_file(backup) != original_hash:
            raise BackupError(
                "Backup integrity verification failed."
            )

    finally:
        temporary.unlink(missing_ok=True)


def process_file(
    original: Path,
    staged: Path,
    root: Path,
) -> tuple[FileResult, int]:
    relative = original.relative_to(root)

    result = FileResult(
        path=str(relative),
        format=original.suffix.lower().lstrip("."),
    )

    original_mode = 0

    try:
        raw, content, metadata = read_data_file(original)
        original_mode = stat.S_IMODE(metadata.st_mode)

        result.original_sha256 = sha256_bytes(raw)
        result.permission_mode = stat.filemode(metadata.st_mode)

        # Validate the original before attempting safe formatting repair.
        # Invalid or ambiguous data is preserved and reported.
        validate_data_content(original, content)

        repaired, fixes = repair_safe_formatting(content)

        # Validate the repaired output as well.
        result.warnings = validate_data_content(original, repaired)
        result.fixes = fixes

        payload = repaired.encode("utf-8")
        result.working_sha256 = sha256_bytes(payload)

        create_new_verified_file(
            target=staged,
            payload=payload,
            mode=original_mode,
        )

        if payload == raw:
            result.status = "unchanged"
        else:
            result.status = "changed"

    except Exception as exc:
        result.status = "failed"
        result.errors.append(
            f"{type(exc).__name__}: {exc}"
        )

    return result, original_mode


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
        "timestamp_utc": utc_now(),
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
        "files": [asdict(item) for item in statistics.results],
    }


def write_report(report: dict[str, Any], path: Path) -> None:
    path = absolute_path(path)
    reject_symlink_components(path)
    ensure_directory(path.parent)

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

        os.replace(temporary, path)

    finally:
        temporary.unlink(missing_ok=True)


def append_history(path: Path, report: dict[str, Any]) -> None:
    path = absolute_path(path)
    reject_symlink_components(path)
    ensure_directory(path.parent)

    descriptor = os.open(
        path,
        os.O_CREAT | os.O_APPEND | os.O_WRONLY,
        0o600,
    )

    try:
        line = json.dumps(
            report,
            ensure_ascii=False,
            sort_keys=True,
        ) + "\n"

        os.write(descriptor, line.encode("utf-8"))
        os.fsync(descriptor)
    finally:
        os.close(descriptor)


def read_crontab() -> str:
    executable = shutil.which("crontab")

    if not executable:
        raise ValidationError(
            "crontab is unavailable on this operating system."
        )

    result = subprocess.run(
        [executable, "-l"],
        stdin=subprocess.DEVNULL,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        shell=False,
        check=False,
    )

    if result.returncode != 0:
        if "no crontab" in result.stderr.lower():
            return ""

        raise ValidationError(
            f"Unable to read user crontab: {result.stderr.strip()}"
        )

    return result.stdout


def install_daily_schedule(
    script: Path,
    root: Path,
    work_root: Path,
    backup_root: Path,
    hour: int,
    minute: int,
    apply: bool,
    log_path: Path,
) -> None:
    if not 0 <= hour <= 23:
        raise ValidationError("Hour must be between 0 and 23.")

    if not 0 <= minute <= 59:
        raise ValidationError("Minute must be between 0 and 59.")

    crontab = shutil.which("crontab")

    if not crontab:
        raise ValidationError("crontab command not found.")

    existing = read_crontab()

    if CRON_MARKER in existing:
        raise ValidationError(
            "A MedOrbits data-repair schedule already exists."
        )

    script = script.resolve(strict=True)
    root = root.resolve(strict=True)
    python = Path(sys.executable).resolve(strict=True)

    command = [
        str(python),
        str(script),
        "--root",
        str(root),
        "--work-dir",
        str(work_root),
        "--backup-dir",
        str(backup_root),
        "--log",
        str(log_path),
    ]

    if apply:
        command.append("--apply")

    escaped = " ".join(
        "'" + value.replace("'", "'\\''") + "'"
        for value in command
    )

    entry = (
        f"{minute} {hour} * * * {escaped} "
        f"{CRON_MARKER}"
    )

    updated = existing.rstrip("\n")

    if updated:
        updated += "\n"

    updated += entry + "\n"

    result = subprocess.run(
        [crontab, "-"],
        input=updated,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        shell=False,
        check=False,
    )

    if result.returncode != 0:
        raise ValidationError(
            f"Failed to install schedule: {result.stderr.strip()}"
        )


def remove_daily_schedule() -> None:
    crontab = shutil.which("crontab")

    if not crontab:
        raise ValidationError("crontab command not found.")

    existing = read_crontab()

    updated_lines = [
        line for line in existing.splitlines()
        if CRON_MARKER not in line
    ]

    updated = "\n".join(updated_lines)

    if updated:
        updated += "\n"

    result = subprocess.run(
        [crontab, "-"],
        input=updated,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        shell=False,
        check=False,
    )

    if result.returncode != 0:
        raise ValidationError(
            f"Failed to remove schedule: {result.stderr.strip()}"
        )


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Audit and repair repository data files using isolated copies."
        )
    )

    parser.add_argument(
        "--root",
        default=".",
        help="Repository root.",
    )

    parser.add_argument(
        "--work-dir",
        required=True,
        help="Empty working-copy directory outside the repository.",
    )

    parser.add_argument(
        "--backup-dir",
        help="Backup directory outside the repository.",
    )

    parser.add_argument(
        "--apply",
        action="store_true",
        help="Commit validated working-copy changes.",
    )

    parser.add_argument(
        "--report",
        help="JSON report destination.",
    )

    parser.add_argument(
        "--log",
        help="JSONL execution history destination.",
    )

    parser.add_argument(
        "--install-daily",
        action="store_true",
        help="Install daily user-level cron schedule.",
    )

    parser.add_argument(
        "--daily-apply",
        action="store_true",
        help="Authorize daily data repairs.",
    )

    parser.add_argument(
        "--hour",
        type=int,
        default=2,
        help="Daily schedule hour, local machine time.",
    )

    parser.add_argument(
        "--minute",
        type=int,
        default=45,
        help="Daily schedule minute.",
    )

    parser.add_argument(
        "--remove-daily",
        action="store_true",
        help="Remove the daily data-repair schedule.",
    )

    return parser.parse_args()


def main() -> int:
    arguments = parse_arguments()

    try:
        root = validate_root(Path(arguments.root))

        work_root = validate_external_directory(
            root,
            Path(arguments.work_dir),
            "Working-copy directory",
        )

        if arguments.apply and not arguments.backup_dir:
            raise ValidationError(
                "--backup-dir is required with --apply."
            )

        backup_root: Path | None = None

        if arguments.backup_dir:
            backup_root = validate_external_directory(
                root,
                Path(arguments.backup_dir),
                "Backup directory",
            )

            if backup_root == work_root:
                raise ValidationError(
                    "Working-copy and backup directories must differ."
                )

        if arguments.install_daily:
            if backup_root is None:
                raise ValidationError(
                    "--backup-dir is required for daily scheduling."
                )

            install_daily_schedule(
                script=Path(__file__),
                root=root,
                work_root=work_root,
                backup_root=backup_root,
                hour=arguments.hour,
                minute=arguments.minute,
                apply=arguments.daily_apply,
                log_path=(
                    Path(arguments.log)
                    if arguments.log
                    else Path.home()
                    / ".medorbits"
                    / "data-repair-history.jsonl"
                ),
            )

            print(
                f"Daily data-repair schedule installed at "
                f"{arguments.hour:02d}:{arguments.minute:02d}."
            )
            print(f"Daily apply enabled: {arguments.daily_apply}")
            return 0

        if arguments.remove_daily:
            remove_daily_schedule()
            print("Daily data-repair schedule removed.")
            return 0

        if work_root.exists():
            if not work_root.is_dir():
                raise ValidationError(
                    "Working-copy path is not a directory."
                )

            if any(work_root.iterdir()):
                raise ValidationError(
                    "Working-copy directory must be empty. "
                    "Use a fresh directory for each execution."
                )
        else:
            ensure_directory(work_root)

        if arguments.apply:
            ensure_directory(backup_root)

        files = discover_data_files(root)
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

            result, original_mode = process_file(
                original=original,
                staged=staged,
                root=root,
            )

            statistics.add(result)

            if result.status == "failed":
                print(
                    f"[FAILED] {result.path}: "
                    f"{'; '.join(result.errors)}"
                )
                continue

            statistics.staged += 1
            staged_records.append(
                (original, staged, result, original_mode)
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
            print("COMMITTING VERIFIED DATA REPAIRS")

            for original, staged, result, original_mode in staged_records:
                if result.status != "changed":
                    continue

                backup = backup_root / original.relative_to(root)

                try:
                    commit_staged_file(
                        original=original,
                        staged=staged,
                        backup=backup,
                        original_hash=result.original_sha256,
                        staged_hash=result.working_sha256,
                        original_mode=original_mode,
                    )

                    result.status = "committed"
                    result.committed_sha256 = result.working_sha256
                    result.backup_path = str(backup)

                    print(f"[COMMITTED] {result.path}")

                except Exception as exc:
                    result.status = "failed"
                    result.errors.append(
                        f"{type(exc).__name__}: {exc}"
                    )
                    print(f"[FAILED] {result.path}: {exc}")

        report = create_report(
            root=root,
            work_root=work_root,
            backup_root=backup_root,
            statistics=statistics,
            apply=arguments.apply,
        )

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
            write_report(report, Path(arguments.report))
            print(f"Report     : {arguments.report}")

        if arguments.log:
            append_history(Path(arguments.log), report)
            print(f"History    : {arguments.log}")

        print(f"Working copy retained: {work_root}")

        return 2 if statistics.failed else 0

    except (DataRepairError, OSError) as exc:
        print(
            f"[FATAL] {type(exc).__name__}: {exc}",
            file=sys.stderr,
        )
        return 2


if __name__ == "__main__":
    raise SystemExit(main())


# END OF FILE
# MedOrbits Global | Repository Data Maintenance | Version 3.0.0
