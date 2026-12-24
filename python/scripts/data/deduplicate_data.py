#!/usr/bin/env python3
"""
MedOrbits Global -- Governed Data Deduplication Utility
======================================================

Repository path:
    /python/scripts/data/deduplicate_data.py

Purpose:
    Safely detect and deduplicate JSON, JSONL/NDJSON, CSV and plain-text
    files within an explicitly selected repository area.

Governance alignment:
    - Registry-compatible resource identity: repository-relative POSIX paths.
    - Dry-run is the default; --apply is required for file mutation.
    - Symlinks are never followed.
    - Repository root and target containment are verified.
    - Existing files are backed up before replacement by default.
    - Writes use same-directory temporary files and atomic replacement.
    - Per-file exclusive locks prevent concurrent utility runs.
    - Each result records before/after SHA-256 and operation status.
    - No automatic deletion of files or directories.
    - Report output is prevented from colliding with input files.
    - Registry/Database integration is not assumed or silently performed.

Supported formats:
    .json .jsonl .ndjson .csv .txt

Python:
    3.9+

Dependencies:
    Python standard library only.

Examples:
    python /python/scripts/data/deduplicate_data.py --path data --recursive
    python /python/scripts/data/deduplicate_data.py --path data --recursive --apply
    python /python/scripts/data/deduplicate_data.py --path data/students.json --fields email,application_id
    python /python/scripts/data/deduplicate_data.py --path data --recursive --strategy keep-last --apply
    python /python/scripts/data/deduplicate_data.py --path data --recursive --report-format json --output reports/deduplication.json

Important:
    --apply is required to modify source files. Without it, the utility
    performs a preview only. Review the preview and backup policy first.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import logging
import os
import shutil
import sys
import tempfile
import time
import uuid

from collections.abc import Mapping, Sequence
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

LOGGER = logging.getLogger("medorbits.deduplicate")

SUPPORTED_EXTENSIONS = {".json", ".jsonl", ".ndjson", ".csv", ".txt"}
DEFAULT_EXCLUDES = {
    ".git", ".hg", ".svn", "node_modules", "__pycache__", ".venv", "venv",
    "backups", "logs", "cache", "tmp", "temp", "dist", "build",
    ".next", ".nuxt", "coverage",
}
DEFAULT_MAX_FILE_SIZE = 100 * 1024 * 1024
DEFAULT_MAX_FILES = 100_000
DEFAULT_MAX_RECORDS = 1_000_000
LOCK_SUFFIX = ".medorbits-deduplicate.lock"


class DeduplicationError(Exception):
    """Base deduplication exception."""


class DataReadError(DeduplicationError):
    """Raised when source data cannot be read safely."""


class DataWriteError(DeduplicationError):
    """Raised when a source or report cannot be written safely."""


class UnsupportedFormatError(DeduplicationError):
    """Raised for unsupported data formats."""


@dataclass
class FileResult:
    file: str
    format: str
    status: str
    original_records: int = 0
    remaining_records: int = 0
    removed_records: int = 0
    duplicate_groups: int = 0
    bytes_before: int = 0
    bytes_after: int = 0
    sha256_before: Optional[str] = None
    sha256_after: Optional[str] = None
    backup: Optional[str] = None
    error: Optional[str] = None


@dataclass
class DeduplicationReport:
    generated_at: str
    run_id: str
    correlation_id: str
    root: str
    target: str
    apply_mode: bool
    strategy: str
    normalize: bool
    comparison_fields: list[str]
    files_scanned: int
    files_changed: int
    files_failed: int
    files_skipped: int
    records_scanned: int
    records_removed: int
    results: list[FileResult]


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def configure_logging(verbose: bool = False) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)s | %(levelname)s | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def reject_duplicate_json_keys(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f"Duplicate JSON key: {key!r}")
        result[key] = value
    return result


def canonicalize(value: Any, normalize: bool = False) -> Any:
    """Create a deterministic JSON-compatible comparison structure."""
    if isinstance(value, Mapping):
        return {
            str(key): canonicalize(value[key], normalize)
            for key in sorted(value, key=str)
        }
    if isinstance(value, (list, tuple)):
        return [canonicalize(item, normalize) for item in value]
    if isinstance(value, str) and normalize:
        return value.strip().casefold()
    return value


def record_fingerprint(
    record: Any,
    fields: Optional[Sequence[str]] = None,
    normalize: bool = False,
) -> str:
    if fields:
        if not isinstance(record, Mapping):
            raise DeduplicationError(
                "Comparison fields require object/dictionary records."
            )
        missing = [field for field in fields if field not in record]
        if missing:
            raise DeduplicationError(
                "Record is missing comparison field(s): " + ", ".join(missing)
            )
        record = {field: record[field] for field in fields}

    canonical = canonicalize(record, normalize)
    try:
        serialized = json.dumps(
            canonical, ensure_ascii=False, sort_keys=True,
            separators=(",", ":"), allow_nan=False,
        )
    except (TypeError, ValueError) as exc:
        raise DeduplicationError(
            f"Record cannot be represented for stable comparison: {exc}"
        ) from exc
    return hashlib.sha256(serialized.encode("utf-8")).hexdigest()


def deduplicate_records(
    records: Sequence[Any],
    strategy: str = "keep-first",
    fields: Optional[Sequence[str]] = None,
    normalize: bool = False,
) -> tuple[list[Any], int, int]:
    if strategy not in {"keep-first", "keep-last"}:
        raise DeduplicationError(f"Unsupported strategy: {strategy}")

    fingerprints = [
        record_fingerprint(record, fields=fields, normalize=normalize)
        for record in records
    ]
    counts: dict[str, int] = {}
    for fingerprint in fingerprints:
        counts[fingerprint] = counts.get(fingerprint, 0) + 1
    duplicate_groups = sum(count > 1 for count in counts.values())

    if strategy == "keep-first":
        seen: set[str] = set()
        unique: list[Any] = []
        for record, fingerprint in zip(records, fingerprints):
            if fingerprint not in seen:
                seen.add(fingerprint)
                unique.append(record)
    else:
        last_positions = {
            fingerprint: index
            for index, fingerprint in enumerate(fingerprints)
        }
        unique = [
            record for index, record in enumerate(records)
            if last_positions[fingerprints[index]] == index
        ]

    return unique, len(records) - len(unique), duplicate_groups


def deduplicate_text(
    lines: Sequence[str],
    strategy: str = "keep-first",
    normalize: bool = False,
) -> tuple[list[str], int, int]:
    keys = [line.strip().casefold() if normalize else line for line in lines]
    counts: dict[str, int] = {}
    for key in keys:
        counts[key] = counts.get(key, 0) + 1
    duplicate_groups = sum(count > 1 for count in counts.values())

    if strategy == "keep-first":
        seen: set[str] = set()
        unique = []
        for line, key in zip(lines, keys):
            if key not in seen:
                seen.add(key)
                unique.append(line)
    elif strategy == "keep-last":
        last_positions = {key: index for index, key in enumerate(keys)}
        unique = [
            line for index, line in enumerate(lines)
            if last_positions[keys[index]] == index
        ]
    else:
        raise DeduplicationError(f"Unsupported strategy: {strategy}")

    return unique, len(lines) - len(unique), duplicate_groups


def read_json(path: Path) -> tuple[Any, str]:
    try:
        with path.open("r", encoding="utf-8-sig") as handle:
            data = json.load(handle, object_pairs_hook=reject_duplicate_json_keys)
    except (OSError, UnicodeError, json.JSONDecodeError, ValueError) as exc:
        raise DataReadError(f"Unable to read JSON: {exc}") from exc

    if isinstance(data, list):
        return data, "array"
    if isinstance(data, dict):
        return data, "object"
    raise DataReadError("JSON root must be an array or object.")


def read_jsonl(path: Path, max_records: int) -> list[Any]:
    records: list[Any] = []
    try:
        with path.open("r", encoding="utf-8-sig") as handle:
            for line_number, line in enumerate(handle, start=1):
                if not line.strip():
                    continue
                try:
                    records.append(json.loads(
                        line, object_pairs_hook=reject_duplicate_json_keys
                    ))
                except (json.JSONDecodeError, ValueError) as exc:
                    raise DataReadError(
                        f"Invalid JSON at line {line_number}: {exc}"
                    ) from exc
                if len(records) > max_records:
                    raise DataReadError(
                        f"Record count exceeds configured limit ({max_records})."
                    )
    except OSError as exc:
        raise DataReadError(f"Unable to read JSONL: {exc}") from exc
    return records


def read_csv(path: Path, max_records: int) -> tuple[list[dict[str, Any]], list[str]]:
    try:
        with path.open("r", encoding="utf-8-sig", newline="") as handle:
            reader = csv.DictReader(handle, strict=True)
            if not reader.fieldnames:
                raise DataReadError("CSV file does not contain a header row.")
            headers = list(reader.fieldnames)
            if any(header is None or not header.strip() for header in headers):
                raise DataReadError("CSV contains an empty header.")
            if len(headers) != len(set(headers)):
                raise DataReadError("CSV contains duplicate header names.")

            records: list[dict[str, Any]] = []
            for row_number, row in enumerate(reader, start=2):
                if None in row:
                    raise DataReadError(
                        f"CSV row {row_number} contains extra values."
                    )
                if any(value is None for value in row.values()):
                    raise DataReadError(
                        f"CSV row {row_number} has fewer values than its header."
                    )
                records.append(dict(row))
                if len(records) > max_records:
                    raise DataReadError(
                        f"Record count exceeds configured limit ({max_records})."
                    )
            return records, headers
    except (OSError, UnicodeError, csv.Error) as exc:
        raise DataReadError(f"Unable to read CSV: {exc}") from exc


def read_text(path: Path, max_records: int) -> tuple[list[str], str]:
    try:
        with path.open("r", encoding="utf-8-sig", newline="") as handle:
            content = handle.read()
    except (OSError, UnicodeError) as exc:
        raise DataReadError(f"Unable to read text file: {exc}") from exc

    # Preserve the original newline convention when writing the deduplicated file.
    newline = "\r\n" if "\r\n" in content else "\n"
    lines = content.splitlines()
    if len(lines) > max_records:
        raise DataReadError(
            f"Record count exceeds configured limit ({max_records})."
        )
    return lines, newline


def _fsync_directory(directory: Path) -> None:
    if not hasattr(os, "O_DIRECTORY"):
        return
    descriptor = None
    try:
        descriptor = os.open(str(directory), os.O_RDONLY | os.O_DIRECTORY)
        os.fsync(descriptor)
    except OSError:
        LOGGER.debug("Directory fsync unavailable for %s.", directory)
    finally:
        if descriptor is not None:
            os.close(descriptor)


def atomic_write(path: Path, writer) -> None:
    """Write through a same-directory temporary file and atomically replace."""
    if path.is_symlink():
        raise DataWriteError("Refusing to replace a symbolic link.")
    descriptor = None
    temporary: Optional[Path] = None
    try:
        descriptor, temporary_name = tempfile.mkstemp(
            prefix=f".{path.name}.", suffix=".tmp", dir=str(path.parent)
        )
        temporary = Path(temporary_name)
        with os.fdopen(descriptor, "w", encoding="utf-8", newline="") as handle:
            descriptor = None
            writer(handle)
            handle.flush()
            os.fsync(handle.fileno())

        if path.is_symlink():
            raise DataWriteError("Destination became a symbolic link.")
        if path.exists() and not path.is_file():
            raise DataWriteError("Destination exists and is not a regular file.")
        os.replace(temporary, path)
        temporary = None
        _fsync_directory(path.parent)
    except OSError as exc:
        raise DataWriteError(f"Atomic write failed: {exc}") from exc
    finally:
        if descriptor is not None:
            os.close(descriptor)
        if temporary is not None:
            try:
                temporary.unlink(missing_ok=True)
            except OSError:
                LOGGER.warning("Could not remove temporary file %s", temporary)


def write_json(path: Path, data: Any) -> None:
    def writer(handle):
        json.dump(data, handle, indent=2, ensure_ascii=False, allow_nan=False)
        handle.write("\n")
    atomic_write(path, writer)


def write_jsonl(path: Path, records: Sequence[Any]) -> None:
    def writer(handle):
        for record in records:
            handle.write(json.dumps(
                record, ensure_ascii=False, separators=(",", ":"), allow_nan=False
            ))
            handle.write("\n")
    atomic_write(path, writer)


def write_csv(path: Path, records: Sequence[Mapping[str, Any]], headers: Sequence[str]) -> None:
    def writer(handle):
        output = csv.DictWriter(
            handle, fieldnames=list(headers), extrasaction="ignore",
            lineterminator="\r\n",
        )
        output.writeheader()
        output.writerows(records)
    atomic_write(path, writer)


def write_text(path: Path, lines: Sequence[str], newline: str) -> None:
    def writer(handle):
        for line in lines:
            handle.write(line)
            handle.write(newline)
    atomic_write(path, writer)


def create_backup(path: Path, backup_directory: Optional[Path] = None) -> Path:
    if path.is_symlink() or not path.is_file():
        raise DeduplicationError("Backup source must be an existing regular file.")
    directory = backup_directory or (path.parent / "backups")
    directory.mkdir(parents=True, exist_ok=True)
    if directory.is_symlink():
        raise DeduplicationError("Backup directory cannot be a symbolic link.")

    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S.%fZ")
    backup = directory / f"{path.name}.{timestamp}.bak"
    if backup.exists():
        raise DeduplicationError(f"Backup path already exists: {backup}")
    try:
        shutil.copy2(path, backup)
        if sha256_file(path) != sha256_file(backup):
            backup.unlink(missing_ok=True)
            raise DeduplicationError("Backup checksum verification failed.")
    except OSError as exc:
        raise DeduplicationError(f"Backup creation failed: {exc}") from exc
    return backup


class ExclusiveFileLock:
    """Portable exclusive lock file; stale locks are never auto-deleted."""

    def __init__(self, target: Path):
        self.path = target.with_name(target.name + LOCK_SUFFIX)
        self.handle = None

    def __enter__(self):
        if self.path.is_symlink():
            raise DeduplicationError(f"Lock path is a symbolic link: {self.path}")
        try:
            self.handle = self.path.open("x", encoding="utf-8")
            json.dump({
                "pid": os.getpid(),
                "created_at": utc_now(),
                "target": str(self.path),
            }, self.handle)
            self.handle.flush()
            os.fsync(self.handle.fileno())
            return self
        except FileExistsError as exc:
            raise DeduplicationError(
                f"Another run may hold the lock: {self.path}. "
                "Inspect the lock owner before removing a stale lock."
            ) from exc
        except OSError as exc:
            raise DeduplicationError(f"Unable to acquire lock: {exc}") from exc

    def __exit__(self, exc_type, exc, traceback):
        if self.handle:
            self.handle.close()
        try:
            self.path.unlink(missing_ok=True)
        except OSError:
            LOGGER.error("Unable to remove lock file: %s", self.path)


def is_excluded(path: Path, root: Path, excluded: set[str]) -> bool:
    try:
        relative = path.relative_to(root)
    except ValueError:
        return True
    return any(part in excluded for part in relative.parts[:-1])


def discover_files(
    target: Path,
    recursive: bool = False,
    excluded_directories: Optional[set[str]] = None,
    max_files: int = DEFAULT_MAX_FILES,
) -> list[Path]:
    excluded = excluded_directories if excluded_directories is not None else DEFAULT_EXCLUDES
    if target.is_symlink():
        raise DeduplicationError(f"Symbolic links are not supported: {target}")
    if target.is_file():
        if target.suffix.lower() not in SUPPORTED_EXTENSIONS:
            raise UnsupportedFormatError(f"Unsupported extension: {target.suffix}")
        return [target]
    if not target.is_dir():
        raise DeduplicationError(f"Target does not exist or is not a directory: {target}")

    found: list[Path] = []
    if recursive:
        # Explicit walk allows pruning excluded directories before descending.
        for current, dirs, files in os.walk(target, topdown=True, followlinks=False):
            current_path = Path(current)
            dirs[:] = sorted(
                name for name in dirs
                if name not in excluded
                and not (current_path / name).is_symlink()
            )
            for name in sorted(files):
                path = current_path / name
                if path.is_symlink() or path.suffix.lower() not in SUPPORTED_EXTENSIONS:
                    continue
                found.append(path)
                if len(found) > max_files:
                    raise DeduplicationError(
                        f"File count exceeds configured limit ({max_files})."
                    )
    else:
        for path in sorted(target.iterdir()):
            if (
                path.is_file() and not path.is_symlink()
                and path.suffix.lower() in SUPPORTED_EXTENSIONS
            ):
                found.append(path)
    return sorted(found)


def _relative_path(path: Path, root: Path) -> str:
    try:
        return path.resolve(strict=True).relative_to(root.resolve(strict=True)).as_posix()
    except (ValueError, OSError):
        return path.name


def deduplicate_file(
    path: Path,
    root: Path,
    strategy: str = "keep-first",
    fields: Optional[Sequence[str]] = None,
    normalize: bool = False,
    apply: bool = False,
    backup: bool = True,
    backup_directory: Optional[Path] = None,
    max_file_size: int = DEFAULT_MAX_FILE_SIZE,
    max_records: int = DEFAULT_MAX_RECORDS,
) -> FileResult:
    """Inspect one file and, only in apply mode, replace it safely."""
    before_size = path.stat().st_size
    result = FileResult(
        file=_relative_path(path, root),
        format=path.suffix.lower(),
        status="pending",
        bytes_before=before_size,
    )
    if path.is_symlink():
        result.status, result.error = "failed", "Symbolic links are not supported."
        return result
    if before_size > max_file_size:
        result.status, result.error = "skipped", f"File exceeds {max_file_size}-byte limit."
        return result

    result.sha256_before = sha256_file(path)
    extension = path.suffix.lower()

    try:
        if extension == ".json":
            data, root_type = read_json(path)
            if root_type == "array":
                records = data
            else:
                if "records" not in data:
                    result.status = "skipped"
                    result.error = "JSON object has no 'records' array; object-level deduplication is not defined."
                    return result
                records = data["records"]
                if not isinstance(records, list):
                    raise DataReadError("JSON 'records' property must be an array.")
            if len(records) > max_records:
                raise DataReadError(f"Record count exceeds limit ({max_records}).")
            unique, removed, groups = deduplicate_records(records, strategy, fields, normalize)
            output_data = unique if root_type == "array" else {**data, "records": unique}
            writer = lambda: write_json(path, output_data)

        elif extension in {".jsonl", ".ndjson"}:
            records = read_jsonl(path, max_records)
            unique, removed, groups = deduplicate_records(records, strategy, fields, normalize)
            writer = lambda: write_jsonl(path, unique)

        elif extension == ".csv":
            records, headers = read_csv(path, max_records)
            unique, removed, groups = deduplicate_records(records, strategy, fields, normalize)
            writer = lambda: write_csv(path, unique, headers)

        elif extension == ".txt":
            if fields:
                raise DeduplicationError("Comparison fields are not supported for text files.")
            records, newline = read_text(path, max_records)
            unique, removed, groups = deduplicate_text(records, strategy, normalize)
            writer = lambda: write_text(path, unique, newline)

        else:
            raise UnsupportedFormatError(f"Unsupported extension: {extension}")

        result.original_records = len(records)
        result.remaining_records = len(unique)
        result.removed_records = removed
        result.duplicate_groups = groups

        if removed == 0:
            result.status = "unchanged"
            result.bytes_after = before_size
            result.sha256_after = result.sha256_before
            return result

        if not apply:
            result.status = "preview"
            result.bytes_after = before_size
            result.sha256_after = result.sha256_before
            return result

        # Lock spans backup, write and post-write verification.
        with ExclusiveFileLock(path):
            # Detect a source change between initial read and mutation.
            if sha256_file(path) != result.sha256_before:
                raise DeduplicationError("Source changed after inspection; refusing to overwrite.")
            if backup:
                result.backup = str(create_backup(path, backup_directory))
            writer()
            result.bytes_after = path.stat().st_size
            result.sha256_after = sha256_file(path)
            if result.sha256_after == result.sha256_before:
                raise DataWriteError("Output hash did not change despite duplicate removal.")
            result.status = "changed"
        return result

    except (
        DeduplicationError, DataReadError, DataWriteError,
        OSError, ValueError, TypeError,
    ) as exc:
        result.status = "failed"
        result.error = str(exc)
        LOGGER.error("Failed to process %s: %s", path, exc)
        return result


def create_report(
    root: Path,
    target: Path,
    results: Sequence[FileResult],
    apply: bool,
    strategy: str,
    normalize: bool,
    fields: Optional[Sequence[str]],
    run_id: str,
    correlation_id: str,
) -> DeduplicationReport:
    return DeduplicationReport(
        generated_at=utc_now(),
        run_id=run_id,
        correlation_id=correlation_id,
        root=str(root),
        target=str(target),
        apply_mode=apply,
        strategy=strategy,
        normalize=normalize,
        comparison_fields=list(fields or []),
        files_scanned=len(results),
        files_changed=sum(item.status == "changed" for item in results),
        files_failed=sum(item.status == "failed" for item in results),
        files_skipped=sum(item.status == "skipped" for item in results),
        records_scanned=sum(item.original_records for item in results),
        records_removed=sum(item.removed_records for item in results),
        results=list(results),
    )


def write_json_report(report: DeduplicationReport, destination: Path) -> None:
    destination.parent.mkdir(parents=True, exist_ok=True)
    write_json(destination, asdict(report))


def write_csv_report(report: DeduplicationReport, destination: Path) -> None:
    destination.parent.mkdir(parents=True, exist_ok=True)
    headers = [
        "file", "format", "status", "original_records", "remaining_records",
        "removed_records", "duplicate_groups", "bytes_before", "bytes_after",
        "sha256_before", "sha256_after", "backup", "error",
    ]

    def writer(handle):
        output = csv.DictWriter(handle, fieldnames=headers, lineterminator="\r\n")
        output.writeheader()
        for item in report.results:
            output.writerow(asdict(item))
    atomic_write(destination, writer)


def print_summary(report: DeduplicationReport) -> None:
    print("\nMedOrbits Global -- Data Deduplication")
    print("=" * 48)
    print(f"Run ID:           {report.run_id}")
    print(f"Root:             {report.root}")
    print(f"Target:           {report.target}")
    print(f"Apply mode:       {report.apply_mode}")
    print(f"Strategy:         {report.strategy}")
    print(f"Normalize:        {report.normalize}")
    print(f"Files scanned:    {report.files_scanned}")
    print(f"Files changed:    {report.files_changed}")
    print(f"Files failed:     {report.files_failed}")
    print(f"Files skipped:    {report.files_skipped}")
    print(f"Records scanned:  {report.records_scanned}")
    print(f"Records removed:  {report.records_removed}")
    print("\nPer-file results")
    print("-" * 48)
    for item in report.results:
        print(
            f"{item.status.upper():10} {item.file} "
            f"(removed={item.removed_records}, groups={item.duplicate_groups})"
        )
        if item.error:
            print(f"           Error: {item.error}")
        if item.backup:
            print(f"           Backup: {item.backup}")
    print()


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Governed MedOrbits Global data deduplication utility."
    )
    parser.add_argument("--path", required=True, help="Target file or directory.")
    parser.add_argument("--root", help="Repository root; defaults to the nearest Git root or current directory.")
    parser.add_argument("--recursive", action="store_true", help="Scan recursively.")
    parser.add_argument("--strategy", choices=["keep-first", "keep-last"], default="keep-first")
    parser.add_argument("--fields", help="Comma-separated comparison fields for structured records.")
    parser.add_argument("--normalize", action="store_true", help="Trim and case-fold strings for comparison.")
    parser.add_argument("--apply", action="store_true", help="Apply changes. Without this option the run is preview-only.")
    parser.add_argument("--dry-run", action="store_true", help="Explicitly request preview-only mode.")
    parser.add_argument("--no-backup", action="store_true", help="Disable backups (not recommended).")
    parser.add_argument("--backup-directory", help="Optional backup directory.")
    parser.add_argument("--exclude-dir", action="append", default=[], help="Additional directory name to exclude; repeatable.")
    parser.add_argument("--max-file-size", type=int, default=DEFAULT_MAX_FILE_SIZE)
    parser.add_argument("--max-records", type=int, default=DEFAULT_MAX_RECORDS)
    parser.add_argument("--max-files", type=int, default=DEFAULT_MAX_FILES)
    parser.add_argument("--report-format", choices=["console", "json", "csv"], default="console")
    parser.add_argument("--output", help="Report destination (required for JSON/CSV report formats).")
    parser.add_argument("--strict", action="store_true", help="Return non-zero if duplicates are detected, even in preview mode.")
    parser.add_argument("--verbose", action="store_true")
    return parser


def find_repository_root(start: Path) -> Path:
    """Find nearest .git directory/file; otherwise use the supplied start directory."""
    current = start if start.is_dir() else start.parent
    for candidate in (current, *current.parents):
        if (candidate / ".git").exists():
            return candidate.resolve()
    return current.resolve()


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    configure_logging(args.verbose)

    if args.apply and args.dry_run:
        parser.error("--apply and --dry-run cannot be used together.")
    for name in ("max_file_size", "max_records", "max_files"):
        if getattr(args, name) < 1:
            parser.error(f"--{name.replace('_', '-')} must be positive.")

    target_input = Path(args.path).expanduser()
    root_input = Path(args.root).expanduser() if args.root else find_repository_root(target_input.absolute())

    if root_input.is_symlink() or not root_input.is_dir():
        LOGGER.error("Repository root must be an existing non-symlink directory.")
        return 2
    root = root_input.resolve()
    if target_input.is_symlink():
        LOGGER.error("Target cannot be a symbolic link.")
        return 2
    target = target_input.absolute()
    if not target.exists():
        LOGGER.error("Target does not exist: %s", target)
        return 2
    try:
        target_resolved = target.resolve(strict=True)
        target_resolved.relative_to(root)
    except (OSError, ValueError):
        LOGGER.error("Target must be contained within the verified repository root.")
        return 2

    fields = [part.strip() for part in args.fields.split(",") if part.strip()] if args.fields else None
    if fields and len(fields) != len(set(fields)):
        parser.error("--fields contains duplicate field names.")

    backup_directory = Path(args.backup_directory).expanduser().absolute() if args.backup_directory else None
    if backup_directory:
        try:
            backup_directory.resolve(strict=False).relative_to(root)
        except ValueError:
            LOGGER.error("Backup directory must remain inside the repository root.")
            return 2
        if backup_directory.is_symlink():
            LOGGER.error("Backup directory cannot be a symbolic link.")
            return 2

    apply_mode = bool(args.apply)
    run_id = str(uuid.uuid4())
    correlation_id = str(uuid.uuid4())

    try:
        excluded = set(DEFAULT_EXCLUDES) | set(args.exclude_dir)
        files = discover_files(
            target_resolved, recursive=args.recursive,
            excluded_directories=excluded, max_files=args.max_files,
        )
        if not files:
            LOGGER.warning("No supported data files found.")
        if args.output and args.report_format == "console":
            parser.error("--output requires --report-format json or csv.")
        if args.report_format in {"json", "csv"} and not args.output:
            parser.error("--output is required for JSON or CSV reports.")

        report_path = Path(args.output).expanduser().absolute() if args.output else None
        if report_path:
            if report_path.is_symlink():
                raise DeduplicationError("Report destination cannot be a symbolic link.")
            try:
                report_path.resolve(strict=False).relative_to(root)
            except ValueError as exc:
                raise DeduplicationError("Report destination must be inside repository root.") from exc
            if report_path.resolve(strict=False) in {
                item.resolve(strict=True) for item in files
            }:
                raise DeduplicationError("Report destination cannot overwrite an input file.")
            if report_path.resolve(strict=False) == target_resolved:
                raise DeduplicationError("Report destination cannot overwrite the target directory or file.")

        results = []
        for path in files:
            LOGGER.info("Inspecting %s", _relative_path(path, root))
            results.append(deduplicate_file(
                path=path, root=root, strategy=args.strategy, fields=fields,
                normalize=args.normalize, apply=apply_mode,
                backup=not args.no_backup, backup_directory=backup_directory,
                max_file_size=args.max_file_size, max_records=args.max_records,
            ))

        report = create_report(
            root, target_resolved, results, apply_mode, args.strategy,
            args.normalize, fields, run_id, correlation_id,
        )
        print_summary(report)

        if report_path:
            if args.report_format == "json":
                write_json_report(report, report_path)
            else:
                write_csv_report(report, report_path)
            LOGGER.info("Report written: %s", report_path)

        if report.files_failed:
            return 1
        if args.strict and report.records_removed:
            return 1
        return 0

    except (DeduplicationError, OSError, ValueError, TypeError) as exc:
        LOGGER.error("Run aborted: %s", exc)
        return 2


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        LOGGER.warning("Operation interrupted.")
        sys.exit(130)
