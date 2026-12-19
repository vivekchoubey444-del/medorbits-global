#!/usr/bin/env python3
“””
MedOrbits Global — Data Import Utility
=======================================

Features:
- JSON, JSONL, NDJSON, CSV and SQLite imports.
- JSON array and {“records”: [...]} support.
- SQLite table imports.
- Field mapping and selection.
- Required-field validation.
- Duplicate detection.
- Insert, replace and upsert SQLite strategies.
- Transactional database writes.
- Dry-run support.
- Automatic database backups.
- CSV and JSON import reports.
- File size and record count limits.
- Safe SQL identifier validation.
- Atomic report writing.

Python: 3.9+

Optional dependencies:
    psycopg[binary]  # PostgreSQL support is not included here.
    mysql-connector-python  # MySQL support is not included here.

Examples:
    python src/python/scripts/import_data.py \
        —source data/staging/colleges.json \
        —database data/medorbits.db \
        —table colleges

    python src/python/scripts/import_data.py \
        —source data/staging/students.csv \
        —database data/medorbits.db \
        —table students \
        —strategy upsert \
        —key-fields id

    python src/python/scripts/import_data.py \
        —source data/staging/courses.jsonl \
        —database data/medorbits.db \
        —table courses \
        —dry-run
“””

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import logging
import os
import re
import shutil
import sqlite3
import sys
import tempfile

from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional, Sequence


LOGGER = logging.getLogger(“medorbits.import_data”)

APP_NAME = “MedOrbits Global”
VERSION = “1.0.0”

SUPPORTED_EXTENSIONS = {
    “.json”,
    “.jsonl”,
    “.ndjson”,
    “.csv”,
    “.db”,
    “.sqlite”,
    “.sqlite3”,
}

MAX_SOURCE_BYTES = 100 * 1024 * 1024
MAX_RECORDS = 1_000_000
MAX_REPORT_BYTES = 20 * 1024 * 1024

IDENTIFIER_PATTERN = re.compile(
    r”^[A-Za-z_][A-Za-z0-9_]*$”
)

SENSITIVE_FIELD_NAMES = {
    “password”,
    “password_hash”,
    “secret”,
    “token”,
    “access_token”,
    “refresh_token”,
    “api_key”,
    “private_key”,
}


class ImportErrorBase(Exception):
    “””Base import exception.”””


class ImportValidationError(ImportErrorBase):
    “””Invalid import configuration or source data.”””


class ImportExecutionError(ImportErrorBase):
    “””Import execution failure.”””


def configure_logging(verbose: bool = False) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format=“%(asctime)s | %(levelname)s | %(message)s”,
    )


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open(“rb”) as handle:
        for chunk in iter(
            lambda: handle.read(1024 * 1024),
            b””,
        ):
            digest.update(chunk)

    return digest.hexdigest()


def validate_identifier(value: str, label: str) -> str:
    “””Validate a SQLite table or column identifier.”””

    if not isinstance(value, str) or not IDENTIFIER_PATTERN.fullmatch(value):
        raise ImportValidationError(
            f”Invalid {label}: {value!r}”
        )

    return value


def atomic_write(
    destination: Path,
    content: bytes,
) -> None:
    “””Atomically write a report file.”””

    if destination.is_symlink():
        raise ImportExecutionError(
            f”Refusing to overwrite symbolic link: {destination}”
        )

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f”.{destination.name}.”,
        suffix=“.tmp”,
        dir=str(destination.parent),
    )

    os.close(descriptor)
    temporary = Path(temporary_name)

    try:
        with temporary.open(“wb”) as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        if destination.is_symlink():
            raise ImportExecutionError(
                “Report destination became a symbolic link.”
            )

        os.replace(
            temporary,
            destination,
        )

    except OSError as exc:
        raise ImportExecutionError(
            f”Unable to write report: {exc}”
        ) from exc

    finally:
        temporary.unlink(missing_ok=True)


def validate_source(
    source: Path,
    max_bytes: int,
) -> None:
    if source.is_symlink():
        raise ImportValidationError(
            “Symbolic-link source files are not allowed.”
        )

    if not source.is_file():
        raise ImportValidationError(
            f”Source file does not exist: {source}”
        )

    if source.suffix.lower() not in SUPPORTED_EXTENSIONS:
        raise ImportValidationError(
            f”Unsupported source format: {source.suffix}”
        )

    if source.stat().st_size > max_bytes:
        raise ImportValidationError(
            f”Source exceeds size limit of {max_bytes} bytes.”
        )


def load_json_records(path: Path) -> list[dict[str, Any]]:
    try:
        with path.open(
            “r”,
            encoding=“utf-8-sig”,
        ) as handle:
            data = json.load(handle)

    except (OSError, UnicodeError, json.JSONDecodeError) as exc:
        raise ImportValidationError(
            f”Unable to parse JSON source: {exc}”
        ) from exc

    if isinstance(data, list):
        records = data

    elif isinstance(data, dict):
        records = data.get(“records”)

        if not isinstance(records, list):
            raise ImportValidationError(
                “JSON object must contain a ‘records’ array.”
            )

    else:
        raise ImportValidationError(
            “JSON root must be an array or an object containing records.”
        )

    return normalize_records(records)


def load_jsonl_records(path: Path) -> list[dict[str, Any]]:
    records = []

    try:
        with path.open(
            “r”,
            encoding=“utf-8-sig”,
        ) as handle:
            for line_number, line in enumerate(handle, start=1):
                if not line.strip():
                    continue

                try:
                    item = json.loads(line)

                except json.JSONDecodeError as exc:
                    raise ImportValidationError(
                        f”Invalid JSONL at line {line_number}: {exc}”
                    ) from exc

                if not isinstance(item, dict):
                    raise ImportValidationError(
                        f”Line {line_number} must contain a JSON object.”
                    )

                records.append(item)

                if len(records) > MAX_RECORDS:
                    raise ImportValidationError(
                        “Record count exceeds configured maximum.”
                    )

    except OSError as exc:
        raise ImportValidationError(
            f”Unable to read JSONL source: {exc}”
        ) from exc

    return records


def load_csv_records(path: Path) -> list[dict[str, Any]]:
    records = []

    try:
        with path.open(
            “r”,
            encoding=“utf-8-sig”,
            newline=“”,
        ) as handle:
            reader = csv.DictReader(handle)

            if not reader.fieldnames:
                raise ImportValidationError(
                    “CSV source must contain a header row.”
                )

            headers = [
                header.strip()
                for header in reader.fieldnames
                if header
            ]

            if len(headers) != len(set(headers)):
                raise ImportValidationError(
                    “CSV contains duplicate column names.”
                )

            if not all(headers):
                raise ImportValidationError(
                    “CSV contains an empty column name.”
                )

            for row_number, row in enumerate(reader, start=2):
                if None in row:
                    raise ImportValidationError(
                        f”CSV row {row_number} contains extra fields.”
                    )

                normalized = {
                    key.strip(): value
                    for key, value in row.items()
                    if key is not None
                }

                records.append(normalized)

                if len(records) > MAX_RECORDS:
                    raise ImportValidationError(
                        “Record count exceeds configured maximum.”
                    )

    except OSError as exc:
        raise ImportValidationError(
            f”Unable to read CSV source: {exc}”
        ) from exc

    return records


def normalize_records(
    records: list[Any],
) -> list[dict[str, Any]]:
    normalized = []

    for index, record in enumerate(records):
        if not isinstance(record, dict):
            raise ImportValidationError(
                f”Record {index + 1} must be a JSON object.”
            )

        normalized.append({
            str(key): value
            for key, value in record.items()
        })

        if len(normalized) > MAX_RECORDS:
            raise ImportValidationError(
                “Record count exceeds configured maximum.”
            )

    return normalized


def load_sqlite_records(
    path: Path,
    table: str,
) -> list[dict[str, Any]]:
    “””Read records from an existing SQLite database.”””

    validate_identifier(table, “source table”)

    connection = None

    try:
        uri = path.resolve().as_uri() + “?mode=ro”

        connection = sqlite3.connect(
            uri,
            uri=True,
        )

        connection.row_factory = sqlite3.Row

        rows = connection.execute(
            f’SELECT * FROM “{table}”’
        ).fetchall()

        if len(rows) > MAX_RECORDS:
            raise ImportValidationError(
                “Record count exceeds configured maximum.”
            )

        return [
            dict(row)
            for row in rows
        ]

    except sqlite3.Error as exc:
        raise ImportExecutionError(
            f”SQLite source read failed: {exc}”
        ) from exc

    finally:
        if connection is not None:
            connection.close()


def load_source_records(
    source: Path,
    source_table: Optional[str] = None,
) -> list[dict[str, Any]]:
    extension = source.suffix.lower()

    if extension == “.json”:
        return load_json_records(source)

    if extension in {“.jsonl”, “.ndjson”}:
        return load_jsonl_records(source)

    if extension == “.csv”:
        return load_csv_records(source)

    if extension in {“.db”, “.sqlite”, “.sqlite3”}:
        if not source_table:
            raise ImportValidationError(
                “SQLite source requires —source-table.”
            )

        return load_sqlite_records(
            source,
            source_table,
        )

    raise ImportValidationError(
        f”Unsupported source format: {extension}”
    )


def parse_field_mapping(
    values: Sequence[str],
) -> dict[str, str]:
    “””Parse source=destination field mappings.”””

    mapping = {}

    for value in values:
        if “=“ not in value:
            raise ImportValidationError(
                f”Invalid field mapping: {value!r}. “
                “Expected source=destination.”
            )

        source, destination = value.split(“=“, 1)

        source = source.strip()
        destination = destination.strip()

        if not source or not destination:
            raise ImportValidationError(
                f”Invalid field mapping: {value!r}”
            )

        validate_identifier(
            destination,
            “destination column”,
        )

        if destination in mapping.values():
            raise ImportValidationError(
                f”Duplicate destination mapping: {destination}”
            )

        mapping[source] = destination

    return mapping


def transform_records(
    records: list[dict[str, Any]],
    mapping: dict[str, str],
    selected_fields: Sequence[str],
) -> list[dict[str, Any]]:
    “””Apply field mapping and selection.”””

    transformed = []

    for record in records:
        if selected_fields:
            missing = [
                field
                for field in selected_fields
                if field not in record
            ]

            if missing:
                raise ImportValidationError(
                    f”Selected fields are missing: {missing}”
                )

            record = {
                field: record[field]
                for field in selected_fields
            }

        result = {}

        for source_field, value in record.items():
            destination_field = mapping.get(
                source_field,
                source_field,
            )

            validate_identifier(
                destination_field,
                “destination column”,
            )

            if destination_field in result:
                raise ImportValidationError(
                    f”Field mapping creates duplicate column: “
                    f”{destination_field}”
                )

            result[destination_field] = value

        transformed.append(result)

    return transformed


def validate_required_fields(
    records: list[dict[str, Any]],
    required_fields: Sequence[str],
) -> list[dict[str, Any]]:
    “””Validate required fields without silently dropping records.”””

    errors = []

    for index, record in enumerate(records, start=1):
        for field in required_fields:
            if (
                field not in record
                or record[field] is None
                or (
                    isinstance(record[field], str)
                    and not record[field].strip()
                )
            ):
                errors.append({
                    “record”: index,
                    “field”: field,
                    “error”: “Required field is missing or empty.”,
                })

    return errors


def canonical_record(record: dict[str, Any]) -> str:
    return json.dumps(
        record,
        sort_keys=True,
        ensure_ascii=False,
        separators=(“,”, “:”),
        default=str,
    )


def deduplicate_records(
    records: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], int]:
    “””Remove exact duplicate records, retaining the first occurrence.”””

    seen = set()
    unique = []
    duplicates = 0

    for record in records:
        fingerprint = hashlib.sha256(
            canonical_record(record).encode(“utf-8”)
        ).hexdigest()

        if fingerprint in seen:
            duplicates += 1
            continue

        seen.add(fingerprint)
        unique.append(record)

    return unique, duplicates


def check_database_path(path: Path) -> None:
    if path.is_symlink():
        raise ImportValidationError(
            “Database path cannot be a symbolic link.”
        )

    if not path.parent.exists():
        raise ImportValidationError(
            “Database parent directory does not exist.”
        )

    if path.exists() and not path.is_file():
        raise ImportValidationError(
            “Database path must be a regular file.”
        )


def create_database_backup(
    database: Path,
) -> Optional[Path]:
    “””Create a consistent SQLite backup.”””

    if not database.exists():
        return None

    timestamp = datetime.now(
        timezone.utc
    ).strftime(“%Y%m%dT%H%M%SZ”)

    backup = database.with_name(
        f”{database.stem}.{timestamp}.backup{database.suffix}”
    )

    if backup.exists() or backup.is_symlink():
        raise ImportExecutionError(
            “Backup destination already exists.”
        )

    source_connection = None
    backup_connection = None

    try:
        source_connection = sqlite3.connect(
            database.resolve().as_uri() + “?mode=ro”,
            uri=True,
        )

        backup_connection = sqlite3.connect(
            str(backup)
        )

        source_connection.backup(
            backup_connection
        )

        backup_connection.commit()

        return backup

    except sqlite3.Error as exc:
        backup.unlink(missing_ok=True)

        raise ImportExecutionError(
            f”Database backup failed: {exc}”
        ) from exc

    finally:
        if source_connection is not None:
            source_connection.close()

        if backup_connection is not None:
            backup_connection.close()


def get_table_columns(
    connection: sqlite3.Connection,
    table: str,
) -> set[str]:
    validate_identifier(
        table,
        “destination table”,
    )

    rows = connection.execute(
        f’PRAGMA table_info(“{table}”)’
    ).fetchall()

    if not rows:
        raise ImportValidationError(
            f”Destination table does not exist: {table}”
        )

    return {
        row[1]
        for row in rows
    }


def import_sqlite_records(
    database: Path,
    table: str,
    records: list[dict[str, Any]],
    strategy: str,
    key_fields: Sequence[str],
    allow_new_columns: bool = False,
) -> dict[str, int]:
    “””Import records using a single SQLite transaction.”””

    validate_identifier(
        table,
        “destination table”,
    )

    if strategy not in {
        “insert”,
        “replace”,
        “upsert”,
    }:
        raise ImportValidationError(
            f”Unsupported import strategy: {strategy}”
        )

    if not records:
        return {
            “inserted”: 0,
            “updated”: 0,
            “skipped”: 0,
        }

    columns = list(records[0].keys())

    if not columns:
        raise ImportValidationError(
            “Records contain no importable columns.”
        )

    for column in columns:
        validate_identifier(
            column,
            “destination column”,
        )

    for record in records:
        if set(record.keys()) != set(columns):
            raise ImportValidationError(
                “All records must have identical columns.”
            )

    for field in key_fields:
        validate_identifier(
            field,
            “key field”,
        )

        if field not in columns:
            raise ImportValidationError(
                f”Key field not found in records: {field}”
            )

    if strategy == “upsert” and not key_fields:
        raise ImportValidationError(
            “Upsert requires —key-fields.”
        )

    connection = None

    inserted = 0
    updated = 0
    skipped = 0

    try:
        connection = sqlite3.connect(
            str(database),
            timeout=30,
        )

        connection.execute(
            “PRAGMA busy_timeout = 30000”
        )

        connection.execute(
            “PRAGMA foreign_keys = ON”
        )

        connection.execute(“BEGIN IMMEDIATE”)

        existing_columns = get_table_columns(
            connection,
            table,
        )

        missing_columns = set(columns) - existing_columns

        if missing_columns and allow_new_columns:
            for column in sorted(missing_columns):
                connection.execute(
                    f’ALTER TABLE “{table}” ‘
                    f’ADD COLUMN “{column}”’
                )

            existing_columns = get_table_columns(
                connection,
                table,
            )

            missing_columns = set(columns) - existing_columns

        if missing_columns:
            raise ImportValidationError(
                f”Destination table is missing columns: “
                f”{sorted(missing_columns)}”
            )

        quoted_columns = “, “.join(
            f’”{column}”’
            for column in columns
        )

        placeholders = “, “.join(
            “?”
            for _ in columns
        )

        if strategy == “insert”:
            statement = (
                f’INSERT INTO “{table}” ‘
                f”({quoted_columns}) “
                f”VALUES ({placeholders})”
            )

            for record in records:
                connection.execute(
                    statement,
                    [record[column] for column in columns],
                )
                inserted += 1

        elif strategy == “replace”:
            statement = (
                f’INSERT OR REPLACE INTO “{table}” ‘
                f”({quoted_columns}) “
                f”VALUES ({placeholders})”
            )

            for record in records:
                connection.execute(
                    statement,
                    [record[column] for column in columns],
                )
                inserted += 1

        elif strategy == “upsert”:
            conflict_columns = “, “.join(
                f’”{field}”’
                for field in key_fields
            )

            update_columns = [
                column
                for column in columns
                if column not in key_fields
            ]

            if update_columns:
                update_clause = “, “.join(
                    f’”{column}” = excluded.”{column}”’
                    for column in update_columns
                )

                action = f”DO UPDATE SET {update_clause}”

            else:
                action = “DO NOTHING”

            statement = (
                f’INSERT INTO “{table}” ‘
                f”({quoted_columns}) “
                f”VALUES ({placeholders}) “
                f”ON CONFLICT ({conflict_columns}) “
                f”{action}”
            )

            for record in records:
                before = connection.total_changes

                connection.execute(
                    statement,
                    [record[column] for column in columns],
                )

                changes = (
                    connection.total_changes - before
                )

                if changes:
                    inserted += 1
                else:
                    skipped += 1

        connection.commit()

        return {
            “inserted”: inserted,
            “updated”: updated,
            “skipped”: skipped,
        }

    except (
        sqlite3.Error,
        ImportErrorBase,
    ) as exc:
        if connection is not None:
            connection.rollback()

        if isinstance(exc, ImportErrorBase):
            raise

        raise ImportExecutionError(
            f”SQLite import failed: {exc}”
        ) from exc

    finally:
        if connection is not None:
            connection.close()


def redact_record(
    record: dict[str, Any],
) -> dict[str, Any]:
    “””Redact sensitive fields before including records in reports.”””

    return {
        key: (
            “[REDACTED]”
            if key.lower() in SENSITIVE_FIELD_NAMES
            else value
        )
        for key, value in record.items()
    }


def build_report(
    source: Path,
    database: Path,
    table: str,
    records_read: int,
    records_valid: int,
    duplicates: int,
    validation_errors: list[dict[str, Any]],
    import_result: dict[str, int],
    dry_run: bool,
) -> dict[str, Any]:
    return {
        “metadata”: {
            “application”: APP_NAME,
            “script”: “import_data.py”,
            “version”: VERSION,
            “generated_at”: utc_now(),
        },
        “source”: {
            “file”: source.name,
            “format”: source.suffix.lower(),
            “sha256”: sha256_file(source),
            “size_bytes”: source.stat().st_size,
        },
        “destination”: {
            “database”: str(database),
            “table”: table,
        },
        “summary”: {
            “records_read”: records_read,
            “records_valid”: records_valid,
            “duplicates_removed”: duplicates,
            “validation_errors”: len(validation_errors),
            “inserted”: import_result[“inserted”],
            “updated”: import_result[“updated”],
            “skipped”: import_result[“skipped”],
            “dry_run”: dry_run,
        },
        “validation_errors”: validation_errors,
    }


def write_report(
    report: dict[str, Any],
    destination: Path,
) -> None:
    content = json.dumps(
        report,
        indent=2,
        ensure_ascii=False,
        default=str,
    ).encode(“utf-8”)

    if len(content) > MAX_REPORT_BYTES:
        raise ImportExecutionError(
            “Import report exceeds maximum size.”
        )

    atomic_write(
        destination,
        content + b”\n”,
    )


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            “Import MedOrbits data into a SQLite database.”
        )
    )

    parser.add_argument(
        “—source”,
        required=True,
        help=“JSON, JSONL, CSV or SQLite source file.”,
    )

    parser.add_argument(
        “—database”,
        required=True,
        help=“Destination SQLite database file.”,
    )

    parser.add_argument(
        “—table”,
        required=True,
        help=“Destination database table.”,
    )

    parser.add_argument(
        “—source-table”,
        help=“Source table when importing from SQLite.”,
    )

    parser.add_argument(
        “—strategy”,
        choices=[
            “insert”,
            “replace”,
            “upsert”,
        ],
        default=“insert”,
    )

    parser.add_argument(
        “—key-fields”,
        nargs=“+”,
        default=[],
        help=“Unique key fields required for upsert.”,
    )

    parser.add_argument(
        “—map”,
        action=“append”,
        default=[],
        help=“Field mapping in source=destination format.”,
    )

    parser.add_argument(
        “—fields”,
        nargs=“*”,
        default=[],
        help=“Fields to import.”,
    )

    parser.add_argument(
        “—required-fields”,
        nargs=“*”,
        default=[],
        help=“Fields that must be present and non-empty.”,
    )

    parser.add_argument(
        “—allow-new-columns”,
        action=“store_true”,
        help=“Add missing columns as SQLite columns.”,
    )

    parser.add_argument(
        “—no-deduplicate”,
        action=“store_true”,
        help=“Do not remove exact duplicate source records.”,
    )

    parser.add_argument(
        “—no-backup”,
        action=“store_true”,
        help=“Skip the SQLite backup.”,
    )

    parser.add_argument(
        “—report”,
        help=“Optional JSON import report path.”,
    )

    parser.add_argument(
        “—max-bytes”,
        type=int,
        default=MAX_SOURCE_BYTES,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Validate records without changing the database.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Reject the entire import if any record is invalid.”,
    )

    parser.add_argument(
        “—verbose”,
        action=“store_true”,
    )

    return parser


def main(
    argv: Optional[Sequence[str]] = None,
) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    configure_logging(args.verbose)

    if args.max_bytes < 1:
        parser.error(“—max-bytes must be positive.”)

    try:
        source = Path(
            args.source
        ).expanduser().resolve()

        database = Path(
            args.database
        ).expanduser().resolve()

        table = validate_identifier(
            args.table,
            “destination table”,
        )

        validate_source(
            source,
            args.max_bytes,
        )

        check_database_path(database)

        mapping = parse_field_mapping(
            args.map
        )

        raw_records = load_source_records(
            source,
            args.source_table,
        )

        records = transform_records(
            raw_records,
            mapping,
            args.fields,
        )

        validation_errors = validate_required_fields(
            records,
            args.required_fields,
        )

        if validation_errors and args.strict:
            raise ImportValidationError(
                f”Strict validation failed with “
                f”{len(validation_errors)} errors.”
            )

        invalid_indexes = {
            item[“record”]
            for item in validation_errors
        }

        if invalid_indexes:
            records = [
                record
                for index, record in enumerate(
                    records,
                    start=1,
                )
                if index not in invalid_indexes
            ]

        duplicates = 0

        if not args.no_deduplicate:
            records, duplicates = deduplicate_records(
                records
            )

        if len(records) > MAX_RECORDS:
            raise ImportValidationError(
                “Record count exceeds configured maximum.”
            )

        LOGGER.info(
            “Source records: %d”,
            len(raw_records),
        )

        LOGGER.info(
            “Valid records: %d”,
            len(records),
        )

        LOGGER.info(
            “Duplicates removed: %d”,
            duplicates,
        )

        LOGGER.info(
            “Validation errors: %d”,
            len(validation_errors),
        )

        import_result = {
            “inserted”: 0,
            “updated”: 0,
            “skipped”: 0,
        }

        if not args.dry_run:
            if not database.exists():
                raise ImportValidationError(
                    “Destination database does not exist. “
                    “Create the database and destination table first.”
                )

            if not args.no_backup:
                backup = create_database_backup(
                    database
                )

                if backup:
                    LOGGER.info(
                        “Database backup created: %s”,
                        backup,
                    )

            import_result = import_sqlite_records(
                database=database,
                table=table,
                records=records,
                strategy=args.strategy,
                key_fields=args.key_fields,
                allow_new_columns=args.allow_new_columns,
            )

        report = build_report(
            source=source,
            database=database,
            table=table,
            records_read=len(raw_records),
            records_valid=len(records),
            duplicates=duplicates,
            validation_errors=validation_errors,
            import_result=import_result,
            dry_run=args.dry_run,
        )

        if args.report:
            report_path = Path(
                args.report
            ).expanduser()

            if not report_path.is_absolute():
                report_path = Path.cwd() / report_path

            report_path = report_path.resolve()

            write_report(
                report,
                report_path,
            )

            LOGGER.info(
                “Import report written: %s”,
                report_path,
            )

        print(“\nMEDORBITS DATA IMPORT SUMMARY”)
        print(“=“ * 42)

        for key, value in report[“summary”].items():
            print(f”{key.replace(‘_’, ‘ ‘).title():<24}: {value}”)

        if args.dry_run:
            LOGGER.info(
                “Dry run completed. Database was not modified.”
            )

        else:
            LOGGER.info(
                “Data import completed successfully.”
            )

        return 1 if validation_errors else 0

    except (
        ImportErrorBase,
        OSError,
        ValueError,
        sqlite3.Error,
    ) as exc:
        LOGGER.error(
            “Import failed: %s”,
            exc,
        )
        return 2


if __name__ == “__main__”:
    try:
        sys.exit(main())

    except KeyboardInterrupt:
        LOGGER.warning(
            “Import interrupted.”
        )
        sys.exit(130)
