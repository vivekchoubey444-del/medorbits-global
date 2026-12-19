#!/usr/bin/env python3
“””
MedOrbits Global — Data Deduplication Utility
==============================================

Features:
- JSON array and JSON object deduplication.
- JSONL / NDJSON record deduplication.
- CSV row deduplication.
- Plain-text line deduplication.
- Exact and normalized duplicate detection.
- Configurable comparison fields for structured records.
- Preserve-first and preserve-last strategies.
- Dry-run mode.
- Automatic backup before modification.
- Atomic file replacement.
- JSON and CSV reporting.
- Recursive directory scanning.

Supported formats:
    .json
    .jsonl
    .ndjson
    .csv
    .txt

Examples:
    python deduplicate_data.py —path data —recursive —dry-run

    python deduplicate_data.py —path data/students.json

    python deduplicate_data.py \
        —path data/students.json \
        —fields email,application_id

    python deduplicate_data.py \
        —path data \
        —recursive \
        —strategy keep-last \
        —backup

    python deduplicate_data.py \
        —path data \
        —recursive \
        —format json \
        —output reports/deduplication.json

Python: 3.9+
Dependencies: Python standard library only.
“””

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

from collections.abc import Mapping
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional, Sequence


LOGGER = logging.getLogger(“medorbits.deduplicate”)

SUPPORTED_EXTENSIONS = {
    “.json”,
    “.jsonl”,
    “.ndjson”,
    “.csv”,
    “.txt”,
}

DEFAULT_EXCLUDES = {
    “.git”,
    “node_modules”,
    “__pycache__”,
    “.venv”,
    “venv”,
    “backups”,
    “logs”,
    “cache”,
    “tmp”,
    “temp”,
    “dist”,
    “build”,
}

DEFAULT_MAX_FILE_SIZE = 100 * 1024 * 1024


class DeduplicationError(Exception):
    “””Base deduplication exception.”””


class DataReadError(DeduplicationError):
    “””Raised when a data file cannot be read.”””


class DataWriteError(DeduplicationError):
    “””Raised when a data file cannot be written.”””


class UnsupportedFormatError(DeduplicationError):
    “””Raised for unsupported data formats.”””


@dataclass
class FileResult:
    “””Deduplication result for an individual file.”””

    file: str
    format: str
    status: str
    original_records: int = 0
    remaining_records: int = 0
    removed_records: int = 0
    duplicate_groups: int = 0
    bytes_before: int = 0
    bytes_after: int = 0
    backup: Optional[str] = None
    error: Optional[str] = None


@dataclass
class DeduplicationReport:
    “””Overall deduplication report.”””

    generated_at: str
    root: str
    dry_run: bool
    strategy: str
    normalize: bool
    files_scanned: int
    files_changed: int
    files_failed: int
    records_scanned: int
    records_removed: int
    results: list[FileResult]


def configure_logging(
    verbose: bool = False,
) -> None:
    “””Configure console logging.”””

    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format=“%(asctime)s | %(levelname)s | %(message)s”,
        datefmt=“%Y-%m-%d %H:%M:%S”,
    )


def canonicalize(
    value: Any,
    normalize: bool = False,
) -> Any:
    “””
    Produce a stable comparison representation.

    Normalization:
    - Strings are stripped.
    - String case is normalized.
    - Nested mappings are sorted.
    - Lists retain their original order.
    “””

    if isinstance(value, Mapping):
        return {
            str(key): canonicalize(
                value[key],
                normalize=normalize,
            )
            for key in sorted(value, key=str)
        }

    if isinstance(value, list):
        return [
            canonicalize(item, normalize=normalize)
            for item in value
        ]

    if isinstance(value, str) and normalize:
        return value.strip().casefold()

    return value


def record_fingerprint(
    record: Any,
    fields: Optional[Sequence[str]] = None,
    normalize: bool = False,
) -> str:
    “””Generate a stable SHA-256 fingerprint for a record.”””

    if fields:
        if not isinstance(record, Mapping):
            raise DeduplicationError(
                “Comparison fields require object or dictionary records.”
            )

        selected = {}

        for field in fields:
            if field not in record:
                raise DeduplicationError(
                    f”Comparison field ‘{field}’ is missing.”
                )

            selected[field] = record[field]

        record = selected

    canonical = canonicalize(
        record,
        normalize=normalize,
    )

    serialized = json.dumps(
        canonical,
        ensure_ascii=False,
        sort_keys=True,
        separators=(“,”, “:”),
        default=str,
    )

    return hashlib.sha256(
        serialized.encode(“utf-8”)
    ).hexdigest()


def deduplicate_records(
    records: Sequence[Any],
    strategy: str = “keep-first”,
    fields: Optional[Sequence[str]] = None,
    normalize: bool = False,
) -> tuple[list[Any], int, int]:
    “””
    Remove duplicate records.

    Returns:
        (unique_records, removed_count, duplicate_group_count)

    keep-first:
        Retains the first matching record.

    keep-last:
        Retains the last matching record while preserving the
        order of retained records according to their last occurrence.
    “””

    if strategy not in {“keep-first”, “keep-last”}:
        raise DeduplicationError(
            f”Unsupported strategy: {strategy}”
        )

    fingerprints = [
        record_fingerprint(
            record,
            fields=fields,
            normalize=normalize,
        )
        for record in records
    ]

    if strategy == “keep-first”:
        seen = set()
        unique = []
        duplicate_groups = set()

        for record, fingerprint in zip(records, fingerprints):
            if fingerprint in seen:
                duplicate_groups.add(fingerprint)
                continue

            seen.add(fingerprint)
            unique.append(record)

    else:
        last_positions = {}

        for index, fingerprint in enumerate(fingerprints):
            last_positions[fingerprint] = index

        unique = [
            record
            for index, record in enumerate(records)
            if last_positions[fingerprints[index]] == index
        ]

        counts = {}

        for fingerprint in fingerprints:
            counts[fingerprint] = counts.get(fingerprint, 0) + 1

        duplicate_groups = {
            fingerprint
            for fingerprint, count in counts.items()
            if count > 1
        }

    removed = len(records) - len(unique)

    return unique, removed, len(duplicate_groups)


def deduplicate_text(
    lines: Sequence[str],
    strategy: str = “keep-first”,
    normalize: bool = False,
) -> tuple[list[str], int, int]:
    “””Remove duplicate text lines.”””

    if strategy not in {“keep-first”, “keep-last”}:
        raise DeduplicationError(
            f”Unsupported strategy: {strategy}”
        )

    keys = [
        line.strip().casefold() if normalize else line
        for line in lines
    ]

    if strategy == “keep-first”:
        seen = set()
        result = []
        duplicate_groups = set()

        for line, key in zip(lines, keys):
            if key in seen:
                duplicate_groups.add(key)
                continue

            seen.add(key)
            result.append(line)

    else:
        last_positions = {
            key: index
            for index, key in enumerate(keys)
        }

        result = [
            line
            for index, line in enumerate(lines)
            if last_positions[keys[index]] == index
        ]

        counts = {}

        for key in keys:
            counts[key] = counts.get(key, 0) + 1

        duplicate_groups = {
            key
            for key, count in counts.items()
            if count > 1
        }

    return result, len(lines) - len(result), len(duplicate_groups)


def read_json(path: Path) -> tuple[Any, str]:
    “””Read JSON data.”””

    try:
        with path.open(“r”, encoding=“utf-8-sig”) as handle:
            data = json.load(handle)

    except (OSError, UnicodeError, json.JSONDecodeError) as exc:
        raise DataReadError(
            f”Unable to read JSON file: {exc}”
        ) from exc

    if isinstance(data, list):
        return data, “array”

    if isinstance(data, dict):
        return data, “object”

    raise DataReadError(
        “JSON root must be an array or object.”
    )


def read_jsonl(path: Path) -> list[Any]:
    “””Read JSON Lines / NDJSON records.”””

    records = []

    try:
        with path.open(“r”, encoding=“utf-8-sig”) as handle:
            for line_number, line in enumerate(handle, start=1):
                if not line.strip():
                    continue

                try:
                    records.append(json.loads(line))
                except json.JSONDecodeError as exc:
                    raise DataReadError(
                        f”Invalid JSON at line {line_number}: {exc}”
                    ) from exc

    except (OSError, UnicodeError) as exc:
        raise DataReadError(
            f”Unable to read JSONL file: {exc}”
        ) from exc

    return records


def read_csv(
    path: Path,
) -> tuple[list[dict[str, str]], list[str]]:
    “””Read CSV records and preserve header order.”””

    try:
        with path.open(
            “r”,
            encoding=“utf-8-sig”,
            newline=“”,
        ) as handle:
            reader = csv.DictReader(handle)

            if not reader.fieldnames:
                raise DataReadError(
                    “CSV file does not contain a header row.”
                )

            headers = list(reader.fieldnames)
            records = list(reader)

    except (OSError, UnicodeError, csv.Error) as exc:
        raise DataReadError(
            f”Unable to read CSV file: {exc}”
        ) from exc

    return records, headers


def read_text(path: Path) -> list[str]:
    “””Read text lines without newline characters.”””

    try:
        with path.open(
            “r”,
            encoding=“utf-8-sig”,
            newline=“”,
        ) as handle:
            return handle.read().splitlines()

    except (OSError, UnicodeError) as exc:
        raise DataReadError(
            f”Unable to read text file: {exc}”
        ) from exc


def atomic_write(
    path: Path,
    writer,
) -> None:
    “””
    Write data to a temporary file and atomically replace the target.

    The temporary file is created in the destination directory so
    replacement remains on the same filesystem.
    “””

    if path.is_symlink():
        raise DataWriteError(
            “Refusing to overwrite a symbolic link.”
        )

    temporary_path: Optional[Path] = None

    try:
        descriptor, temporary_name = tempfile.mkstemp(
            prefix=f”.{path.name}.”,
            suffix=“.tmp”,
            dir=str(path.parent),
        )

        temporary_path = Path(temporary_name)

        with os.fdopen(
            descriptor,
            “w”,
            encoding=“utf-8”,
            newline=“”,
        ) as handle:
            writer(handle)
            handle.flush()
            os.fsync(handle.fileno())

        if path.is_symlink():
            raise DataWriteError(
                “Destination became a symbolic link.”
            )

        os.replace(temporary_path, path)
        temporary_path = None

    except OSError as exc:
        raise DataWriteError(
            f”Unable to write file: {exc}”
        ) from exc

    finally:
        if temporary_path is not None:
            temporary_path.unlink(missing_ok=True)


def write_json(
    path: Path,
    data: Any,
) -> None:
    “””Write formatted JSON.”””

    def writer(handle):
        json.dump(
            data,
            handle,
            indent=2,
            ensure_ascii=False,
        )
        handle.write(“\n”)

    atomic_write(path, writer)


def write_jsonl(
    path: Path,
    records: Sequence[Any],
) -> None:
    “””Write JSON Lines records.”””

    def writer(handle):
        for record in records:
            handle.write(
                json.dumps(
                    record,
                    ensure_ascii=False,
                    separators=(“,”, “:”),
                )
            )
            handle.write(“\n”)

    atomic_write(path, writer)


def write_csv(
    path: Path,
    records: Sequence[Mapping[str, Any]],
    headers: Sequence[str],
) -> None:
    “””Write CSV records.”””

    def writer(handle):
        output = csv.DictWriter(
            handle,
            fieldnames=headers,
            extrasaction=“ignore”,
        )

        output.writeheader()
        output.writerows(records)

    atomic_write(path, writer)


def write_text(
    path: Path,
    lines: Sequence[str],
) -> None:
    “””Write text lines.”””

    def writer(handle):
        for line in lines:
            handle.write(line)
            handle.write(“\n”)

    atomic_write(path, writer)


def create_backup(
    path: Path,
    backup_directory: Optional[Path] = None,
) -> Path:
    “””Create a timestamped backup of a data file.”””

    if path.is_symlink():
        raise DeduplicationError(
            “Cannot back up a symbolic link.”
        )

    directory = (
        backup_directory
        if backup_directory
        else path.parent / “backups”
    )

    directory.mkdir(
        parents=True,
        exist_ok=True,
    )

    timestamp = datetime.now(
        timezone.utc
    ).strftime(“%Y%m%dT%H%M%SZ”)

    backup_path = directory / (
        f”{path.name}.{timestamp}.bak”
    )

    if backup_path.exists():
        raise DeduplicationError(
            f”Backup already exists: {backup_path}”
        )

    try:
        shutil.copy2(path, backup_path)
    except OSError as exc:
        raise DeduplicationError(
            f”Backup creation failed: {exc}”
        ) from exc

    return backup_path


def is_excluded(
    path: Path,
    root: Path,
    excluded_directories: set[str],
) -> bool:
    “””Check whether a path contains an excluded directory.”””

    try:
        relative = path.relative_to(root)
    except ValueError:
        return True

    return any(
        part in excluded_directories
        for part in relative.parts[:-1]
    )


def discover_files(
    target: Path,
    recursive: bool = False,
    excluded_directories: Optional[set[str]] = None,
) -> list[Path]:
    “””Discover supported data files.”””

    excluded = (
        excluded_directories
        if excluded_directories is not None
        else DEFAULT_EXCLUDES
    )

    if target.is_symlink():
        raise DeduplicationError(
            f”Symbolic links are not supported: {target}”
        )

    if target.is_file():
        if target.suffix.lower() not in SUPPORTED_EXTENSIONS:
            raise UnsupportedFormatError(
                f”Unsupported file extension: {target.suffix}”
            )

        return [target]

    if not target.is_dir():
        raise DeduplicationError(
            f”Target does not exist: {target}”
        )

    iterator = (
        target.rglob(“*”)
        if recursive
        else target.iterdir()
    )

    results = []

    for path in iterator:
        if path.is_symlink():
            continue

        if not path.is_file():
            continue

        if path.suffix.lower() not in SUPPORTED_EXTENSIONS:
            continue

        if is_excluded(path, target, excluded):
            continue

        results.append(path)

    return sorted(results)


def deduplicate_file(
    path: Path,
    strategy: str = “keep-first”,
    fields: Optional[Sequence[str]] = None,
    normalize: bool = False,
    dry_run: bool = True,
    backup: bool = True,
    backup_directory: Optional[Path] = None,
    max_file_size: int = DEFAULT_MAX_FILE_SIZE,
) -> FileResult:
    “””Deduplicate one supported data file.”””

    result = FileResult(
        file=str(path),
        format=path.suffix.lower(),
        status=“pending”,
        bytes_before=path.stat().st_size,
    )

    if path.is_symlink():
        result.status = “failed”
        result.error = “Symbolic links are not supported.”
        return result

    if result.bytes_before > max_file_size:
        result.status = “skipped”
        result.error = (
            f”File exceeds size limit of {max_file_size} bytes.”
        )
        return result

    extension = path.suffix.lower()

    try:
        if extension == “.json”:
            data, root_type = read_json(path)

            if root_type == “array”:
                records = data

            else:
                if “records” not in data:
                    result.status = “skipped”
                    result.error = (
                        “JSON object has no ‘records’ array. “
                        “Object-level deduplication is not supported.”
                    )
                    return result

                records = data[“records”]

                if not isinstance(records, list):
                    raise DataReadError(
                        “JSON ‘records’ property must be an array.”
                    )

            unique, removed, groups = deduplicate_records(
                records,
                strategy=strategy,
                fields=fields,
                normalize=normalize,
            )

            output = (
                unique
                if root_type == “array”
                else {**data, “records”: unique}
            )

            result.original_records = len(records)
            result.remaining_records = len(unique)
            result.removed_records = removed
            result.duplicate_groups = groups

            write_operation = lambda: write_json(path, output)

        elif extension in {“.jsonl”, “.ndjson”}:
            records = read_jsonl(path)

            unique, removed, groups = deduplicate_records(
                records,
                strategy=strategy,
                fields=fields,
                normalize=normalize,
            )

            result.original_records = len(records)
            result.remaining_records = len(unique)
            result.removed_records = removed
            result.duplicate_groups = groups

            write_operation = lambda: write_jsonl(path, unique)

        elif extension == “.csv”:
            records, headers = read_csv(path)

            unique, removed, groups = deduplicate_records(
                records,
                strategy=strategy,
                fields=fields,
                normalize=normalize,
            )

            result.original_records = len(records)
            result.remaining_records = len(unique)
            result.removed_records = removed
            result.duplicate_groups = groups

            write_operation = lambda: write_csv(
                path,
                unique,
                headers,
            )

        elif extension == “.txt”:
            if fields:
                raise DeduplicationError(
                    “Comparison fields are not supported for text files.”
                )

            records = read_text(path)

            unique, removed, groups = deduplicate_text(
                records,
                strategy=strategy,
                normalize=normalize,
            )

            result.original_records = len(records)
            result.remaining_records = len(unique)
            result.removed_records = removed
            result.duplicate_groups = groups

            write_operation = lambda: write_text(path, unique)

        else:
            raise UnsupportedFormatError(
                f”Unsupported extension: {extension}”
            )

        if removed == 0:
            result.status = “unchanged”
            result.bytes_after = result.bytes_before
            return result

        if dry_run:
            result.status = “preview”
            result.bytes_after = result.bytes_before
            return result

        if backup:
            result.backup = str(
                create_backup(
                    path,
                    backup_directory=backup_directory,
                )
            )

        write_operation()

        result.status = “changed”
        result.bytes_after = path.stat().st_size

        return result

    except (
        DeduplicationError,
        DataReadError,
        DataWriteError,
        OSError,
        ValueError,
        TypeError,
    ) as exc:
        result.status = “failed”
        result.error = str(exc)

        LOGGER.error(
            “Failed to process %s: %s”,
            path,
            exc,
        )

        return result


def create_report(
    root: Path,
    results: Sequence[FileResult],
    dry_run: bool,
    strategy: str,
    normalize: bool,
) -> DeduplicationReport:
    “””Build the overall report.”””

    return DeduplicationReport(
        generated_at=datetime.now(
            timezone.utc
        ).isoformat(),
        root=str(root),
        dry_run=dry_run,
        strategy=strategy,
        normalize=normalize,
        files_scanned=len(results),
        files_changed=sum(
            result.status == “changed”
            for result in results
        ),
        files_failed=sum(
            result.status == “failed”
            for result in results
        ),
        records_scanned=sum(
            result.original_records
            for result in results
        ),
        records_removed=sum(
            result.removed_records
            for result in results
        ),
        results=list(results),
    )


def export_json_report(
    report: DeduplicationReport,
    destination: Path,
) -> None:
    “””Export a JSON report.”””

    data = asdict(report)

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    write_json(destination, data)


def export_csv_report(
    report: DeduplicationReport,
    destination: Path,
) -> None:
    “””Export a CSV report.”””

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    fieldnames = [
        “file”,
        “format”,
        “status”,
        “original_records”,
        “remaining_records”,
        “removed_records”,
        “duplicate_groups”,
        “bytes_before”,
        “bytes_after”,
        “backup”,
        “error”,
    ]

    def writer(handle):
        output = csv.DictWriter(
            handle,
            fieldnames=fieldnames,
        )

        output.writeheader()

        for result in report.results:
            output.writerow(asdict(result))

    atomic_write(destination, writer)


def print_summary(
    report: DeduplicationReport,
) -> None:
    “””Print a concise execution summary.”””

    print(“\nMedOrbits Data Deduplication”)
    print(“=“ * 42)

    print(f”Root:              {report.root}”)
    print(f”Dry run:           {report.dry_run}”)
    print(f”Strategy:          {report.strategy}”)
    print(f”Normalize:         {report.normalize}”)
    print(f”Files scanned:     {report.files_scanned}”)
    print(f”Files changed:     {report.files_changed}”)
    print(f”Files failed:      {report.files_failed}”)
    print(f”Records scanned:   {report.records_scanned}”)
    print(f”Records removed:   {report.records_removed}”)

    print(“\nFile results”)
    print(“-“ * 42)

    for result in report.results:
        print(
            f”{result.status.upper():10} “
            f”{result.file} “
            f”(removed: {result.removed_records})”
        )

        if result.error:
            print(f”  Error: {result.error}”)

    print()


def build_parser() -> argparse.ArgumentParser:
    “””Create command-line argument parser.”””

    parser = argparse.ArgumentParser(
        description=(
            “Deduplicate MedOrbits Global data files.”
        )
    )

    parser.add_argument(
        “—path”,
        required=True,
        help=“Target file or directory.”,
    )

    parser.add_argument(
        “—recursive”,
        action=“store_true”,
        help=“Scan directories recursively.”,
    )

    parser.add_argument(
        “—strategy”,
        choices=[“keep-first”, “keep-last”],
        default=“keep-first”,
        help=“Which duplicate record to retain.”,
    )

    parser.add_argument(
        “—fields”,
        help=(
            “Comma-separated comparison fields “
            “for JSON/JSONL/CSV records.”
        ),
    )

    parser.add_argument(
        “—normalize”,
        action=“store_true”,
        help=“Ignore leading/trailing whitespace and string case.”,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Preview changes without modifying files.”,
    )

    parser.add_argument(
        “—no-backup”,
        action=“store_true”,
        help=“Disable automatic backups.”,
    )

    parser.add_argument(
        “—backup-directory”,
        help=“Custom backup directory.”,
    )

    parser.add_argument(
        “—max-file-size”,
        type=int,
        default=DEFAULT_MAX_FILE_SIZE,
        help=“Maximum permitted file size in bytes.”,
    )

    parser.add_argument(
        “—format”,
        choices=[“console”, “json”, “csv”],
        default=“console”,
        help=“Report output format.”,
    )

    parser.add_argument(
        “—output”,
        help=“Report destination file.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Return failure if any duplicate records are found.”,
    )

    parser.add_argument(
        “—verbose”,
        action=“store_true”,
        help=“Enable debug logging.”,
    )

    return parser


def main(
    argv: Optional[Sequence[str]] = None,
) -> int:
    “””Run the deduplication utility.”””

    parser = build_parser()
    args = parser.parse_args(argv)

    configure_logging(args.verbose)

    if args.max_file_size <= 0:
        parser.error(“—max-file-size must be greater than zero.”)

    target = Path(args.path).expanduser().resolve()

    if not target.exists():
        LOGGER.error(“Target does not exist: %s”, target)
        return 2

    if target.is_symlink():
        LOGGER.error(“Symbolic links are not supported.”)
        return 2

    fields = (
        [
            field.strip()
            for field in args.fields.split(“,”)
            if field.strip()
        ]
        if args.fields
        else None
    )

    if args.fields and not fields:
        parser.error(“—fields must contain at least one valid field.”)

    backup_directory = (
        Path(args.backup_directory).expanduser().resolve()
        if args.backup_directory
        else None
    )

    try:
        files = discover_files(
            target,
            recursive=args.recursive,
        )

    except DeduplicationError as exc:
        LOGGER.error(“%s”, exc)
        return 2

    if not files:
        LOGGER.warning(“No supported data files found.”)
        return 0

    LOGGER.info(
        “Found %d supported data files.”,
        len(files),
    )

    results = []

    for path in files:
        LOGGER.info(“Processing: %s”, path)

        result = deduplicate_file(
            path=path,
            strategy=args.strategy,
            fields=fields,
            normalize=args.normalize,
            dry_run=args.dry_run,
            backup=not args.no_backup,
            backup_directory=backup_directory,
            max_file_size=args.max_file_size,
        )

        results.append(result)

    report = create_report(
        root=target if target.is_dir() else target.parent,
        results=results,
        dry_run=args.dry_run,
        strategy=args.strategy,
        normalize=args.normalize,
    )

    print_summary(report)

    if args.output:
        destination = Path(args.output).expanduser().resolve()

        try:
            if args.format == “json”:
                export_json_report(report, destination)

            elif args.format == “csv”:
                export_csv_report(report, destination)

            else:
                LOGGER.error(
                    “—output requires —format json or csv.”
                )
                return 2

            LOGGER.info(
                “Report exported to %s”,
                destination,
            )

        except (OSError, DataWriteError) as exc:
            LOGGER.error(“Report export failed: %s”, exc)
            return 2

    elif args.format != “console”:
        LOGGER.error(
            “—output is required for JSON and CSV reports.”
        )
        return 2

    if report.files_failed:
        return 1

    if args.strict and report.records_removed:
        return 1

    return 0


if __name__ == “__main__”:
    try:
        sys.exit(main())

    except KeyboardInterrupt:
        LOGGER.warning(“Operation interrupted.”)
        sys.exit(130)
