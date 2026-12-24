#!/usr/bin/env python3
“””
MEDORBITS GLOBAL - DATA VALIDATION AND IMPORT UTILITY
=====================================================

Application:
    MedOrbits

Location:
    python/scripts/validators/data_validator.py

Version:
    2.0.0

Python:
    3.12+

Purpose:
    Validate structured source data and optionally import validated
    records into an existing SQLite database.

Supported formats:
    - JSON
    - JSONL
    - NDJSON
    - CSV
    - SQLite

Features:
    - JSON arrays and {“records”: [...]} support.
    - Read-only SQLite source extraction.
    - Field mapping and field selection.
    - Required-field validation.
    - Exact duplicate detection.
    - Insert, replace and upsert strategies.
    - Transactional database writes.
    - Dry-run support.
    - SQLite database backup.
    - JSON import reports.
    - Source file size and record count limits.
    - SQL identifier validation.
    - Atomic report writing.
    - Sensitive field redaction in validation reports.

Execution:
    From the python/ directory:

    python scripts/validators/data_validator.py \
        —source resources/examples/colleges.json \
        —database data/medorbits.db \
        —table colleges

    python scripts/validators/data_validator.py \
        —source resources/examples/students.csv \
        —database data/medorbits.db \
        —table students \
        —strategy upsert \
        —key-fields id

    python scripts/validators/data_validator.py \
        —source resources/examples/courses.jsonl \
        —database data/medorbits.db \
        —table courses \
        —dry-run

Database support:
    SQLite only.

    PostgreSQL and MySQL importing are not implemented.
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

from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional, Sequence


# ============================================================
# APPLICATION METADATA
# ============================================================

APP_NAME = “MedOrbits Global”
SCRIPT_NAME = “data_validator.py”
VERSION = “2.0.0”
PYTHON_MIN_VERSION = (3, 12)

LOGGER = logging.getLogger(“medorbits.validators.data_validator”)


# ============================================================
# OPERATIONAL LIMITS
# ============================================================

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
READ_CHUNK_SIZE = 1024 * 1024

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
    “authorization”,
}


# ============================================================
# EXCEPTIONS
# ============================================================

class ImportErrorBase(Exception):
    “””Base exception for MedOrbits data validation and import.”””


class ImportValidationError(ImportErrorBase):
    “””Invalid configuration, source data or schema.”””


class ImportExecutionError(ImportErrorBase):
    “””Failure during data import or report generation.”””


# ============================================================
# LOGGING AND TIME
# ============================================================

def configure_logging(verbose: bool = False) -> None:
    “””Configure application logging.”””

    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format=“%(asctime)s | %(levelname)s | %(message)s”,
    )


def utc_now() -> str:
    “””Return an ISO-8601 UTC timestamp.”””

    return datetime.now(timezone.utc).isoformat()


# ============================================================
# FILE INTEGRITY
# ============================================================

def sha256_file(path: Path) -> str:
    “””Calculate SHA-256 checksum of a file.”””

    digest = hashlib.sha256()

    with path.open(“rb”) as handle:
        for chunk in iter(
            lambda: handle.read(READ_CHUNK_SIZE),
            b””,
        ):
            digest.update(chunk)

    return digest.hexdigest()


def validate_source(
    source: Path,
    max_bytes: int,
) -> None:
    “””Validate source file type, accessibility and size.”””

    if source.is_symlink():
        raise ImportValidationError(
            “Symbolic-link source files are not permitted.”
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
            f”Source exceeds the {max_bytes}-byte limit.”
        )


def validate_identifier(
    value: str,
    label: str,
) -> str:
    “””Validate SQLite table or column identifiers.”””

    if (
        not isinstance(value, str)
        or not IDENTIFIER_PATTERN.fullmatch(value)
    ):
        raise ImportValidationError(
            f”Invalid {label}: {value!r}”
        )

    return value


# ============================================================
# ATOMIC FILE WRITING
# ============================================================

def atomic_write(
    destination: Path,
    content: bytes,
) -> None:
    “””Write a file atomically in its destination directory.”””

    if destination.is_symlink():
        raise ImportExecutionError(
            f”Refusing symbolic-link destination: {destination}”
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

    temporary = Path(temporary_name)

    try:
        with os.fdopen(descriptor, “wb”) as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        if destination.is_symlink():
            raise ImportExecutionError(
                “Destination became a symbolic link.”
            )

        os.replace(temporary, destination)

    except OSError as exc:
        raise ImportExecutionError(
            f”Atomic file write failed: {exc}”
        ) from exc

    finally:
        temporary.unlink(missing_ok=True)


# ============================================================
# RECORD NORMALIZATION
# ============================================================

def normalize_records(
    records: list[Any],
) -> list[dict[str, Any]]:
    “””Validate and normalize a list of dictionary records.”””

    if len(records) > MAX_RECORDS:
        raise ImportValidationError(
            “Record count exceeds configured maximum.”
        )

    normalized: list[dict[str, Any]] = []

    for index, record in enumerate(records, start=1):

        if not isinstance(record, dict):
            raise ImportValidationError(
                f”Record {index} must be a JSON object.”
            )

        item: dict[str, Any] = {}

        for key, value in record.items():

            if not isinstance(key, str) or not key.strip():
                raise ImportValidationError(
                    f”Record {index} contains an invalid field name.”
                )

            item[key.strip()] = value

        normalized.append(item)

    return normalized


# ============================================================
# JSON LOADER
# ============================================================

def load_json_records(
    path: Path,
) -> list[dict[str, Any]]:
    “””Load JSON array or records object.”””

    try:
        with path.open(
            “r”,
            encoding=“utf-8-sig”,
        ) as handle:
            data = json.load(handle)

    except (
        OSError,
        UnicodeError,
        json.JSONDecodeError,
    ) as exc:
        raise ImportValidationError(
            f”Unable to parse JSON source: {exc}”
        ) from exc

    if isinstance(data, list):
        records = data

    elif isinstance(data, dict):
        records = data.get(“records”)

        if not isinstance(records, list):
            raise ImportValidationError(
                “JSON object must contain a records array.”
            )

    else:
        raise ImportValidationError(
            “JSON root must be an array or records object.”
        )

    return normalize_records(records)


# ============================================================
# JSONL AND NDJSON LOADER
# ============================================================

def load_jsonl_records(
    path: Path,
) -> list[dict[str, Any]]:
    “””Load JSON Lines or NDJSON records.”””

    records: list[dict[str, Any]] = []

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
                        f”Line {line_number} must contain an object.”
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

    return normalize_records(records)


# ============================================================
# CSV LOADER
# ============================================================

def load_csv_records(
    path: Path,
) -> list[dict[str, Any]]:
    “””Load CSV records with validated headers.”””

    records: list[dict[str, Any]] = []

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
                if header is not None
                else “”
                for header in reader.fieldnames
            ]

            if not all(headers):
                raise ImportValidationError(
                    “CSV contains an empty column name.”
                )

            if len(headers) != len(set(headers)):
                raise ImportValidationError(
                    “CSV contains duplicate column names.”
                )

            reader.fieldnames = headers

            for row_number, row in enumerate(reader, start=2):

                if None in row:
                    raise ImportValidationError(
                        f”CSV row {row_number} has extra fields.”
                    )

                if any(value is None for value in row.values()):
                    raise ImportValidationError(
                        f”CSV row {row_number} has missing fields.”
                    )

                records.append(dict(row))

                if len(records) > MAX_RECORDS:
                    raise ImportValidationError(
                        “Record count exceeds configured maximum.”
                    )

    except OSError as exc:
        raise ImportValidationError(
            f”Unable to read CSV source: {exc}”
        ) from exc

    return records


# ============================================================
# SQLITE SOURCE LOADER
# ============================================================

def load_sqlite_records(
    path: Path,
    table: str,
) -> list[dict[str, Any]]:
    “””Read records from an existing SQLite database.”””

    validate_identifier(table, “source table”)

    connection: Optional[sqlite3.Connection] = None

    try:
        uri = path.resolve().as_uri() + “?mode=ro”

        connection = sqlite3.connect(
            uri,
            uri=True,
        )

        connection.row_factory = sqlite3.Row

        cursor = connection.execute(
            f’SELECT * FROM “{table}”’
        )

        records = []

        for row in cursor:
            records.append(dict(row))

            if len(records) > MAX_RECORDS:
                raise ImportValidationError(
                    “Record count exceeds configured maximum.”
                )

        return records

    except sqlite3.Error as exc:
        raise ImportExecutionError(
            f”SQLite source read failed: {exc}”
        ) from exc

    finally:
        if connection is not None:
            connection.close()


# ============================================================
# SOURCE DISPATCHER
# ============================================================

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


# ============================================================
# FIELD MAPPING
# ============================================================

def parse_field_mapping(
    values: Sequence[str],
) -> dict[str, str]:

    mapping: dict[str, str] = {}

    for value in values:

        if “=“ not in value:
            raise ImportValidationError(
                f”Invalid mapping {value!r}; expected source=destination.”
            )

        source, destination = value.split(“=“, 1)

        source = source.strip()
        destination = destination.strip()

        if not source:
            raise ImportValidationError(
                “Source field cannot be empty.”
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
    “””Apply field selection and source-to-destination mapping.”””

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
                    f”Selected fields missing from source: {missing}”
                )

            selected = {
                field: record[field]
                for field in selected_fields
            }

        else:
            selected = record

        result: dict[str, Any] = {}

        for source_field, value in selected.items():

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
                    f”Duplicate transformed field: {destination_field}”
                )

            result[destination_field] = value

        transformed.append(result)

    return transformed


# ============================================================
# REQUIRED-FIELD VALIDATION
# ============================================================

def validate_required_fields(
    records: list[dict[str, Any]],
    required_fields: Sequence[str],
) -> list[dict[str, Any]]:
    “””Return validation errors without silently modifying source data.”””

    errors = []

    for index, record in enumerate(records, start=1):

        for field in required_fields:

            value = record.get(field)

            if (
                field not in record
                or value is None
                or (
                    isinstance(value, str)
                    and not value.strip()
                )
            ):

                errors.append({
                    “record”: index,
                    “field”: field,
                    “error”: “Required field is missing or empty.”,
                })

    return errors


# ============================================================
# DUPLICATE DETECTION
# ============================================================

def canonical_record(
    record: dict[str, Any],
) -> str:

    try:
        return json.dumps(
            record,
            sort_keys=True,
            ensure_ascii=False,
            separators=(“,”, “:”),
        )

    except (TypeError, ValueError) as exc:
        raise ImportValidationError(
            f”Record cannot be serialized: {exc}”
        ) from exc


def deduplicate_records(
    records: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], int]:

    seen: set[str] = set()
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


# ============================================================
# DATABASE VALIDATION
# ============================================================

def check_database_path(
    path: Path,
) -> None:

    if path.is_symlink():
        raise ImportValidationError(
            “Database path cannot be a symbolic link.”
        )

    if not path.parent.is_dir():
        raise ImportValidationError(
            “Database parent directory does not exist.”
        )

    if path.exists() and not path.is_file():
        raise ImportValidationError(
            “Database path must be a regular file.”
        )


# ============================================================
# SQLITE BACKUP
# ============================================================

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

        if backup_connection is not None:
            backup_connection.close()
            backup_connection = None

        backup.unlink(missing_ok=True)

        raise ImportExecutionError(
            f”Database backup failed: {exc}”
        ) from exc

    finally:

        if source_connection is not None:
            source_connection.close()

        if backup_connection is not None:
            backup_connection.close()


# ============================================================
# SQLITE TABLE INSPECTION
# ============================================================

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


def record_key(
    record: dict[str, Any],
    key_fields: Sequence[str],
) -> tuple[Any, ...]:

    return tuple(
        record[field]
        for field in key_fields
    )


# ============================================================
# TRANSACTIONAL SQLITE IMPORT
# ============================================================

def import_sqlite_records(
    database: Path,
    table: str,
    records: list[dict[str, Any]],
    strategy: str,
    key_fields: Sequence[str],
    allow_new_columns: bool = False,
) -> dict[str, int]:
    “””
    Import records using one SQLite transaction.

    Upsert requires a matching UNIQUE or PRIMARY KEY constraint
    on the configured conflict fields.
    “””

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
                f”Key field not found: {field}”
            )

    if strategy == “upsert” and not key_fields:
        raise ImportValidationError(
            “Upsert requires —key-fields.”
        )

    connection: Optional[sqlite3.Connection] = None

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
                f”Destination table missing columns: “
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

            select_statement = (
                f’SELECT 1 FROM “{table}” WHERE ‘
                + “ AND “.join(
                    f’”{field}” = ?’
                    for field in key_fields
                )
                + “ LIMIT 1”
            )

            for record in records:

                key_values = record_key(
                    record,
                    key_fields,
                )

                existing = connection.execute(
                    select_statement,
                    key_values,
                ).fetchone()

                before = connection.total_changes

                connection.execute(
                    statement,
                    [record[column] for column in columns],
                )

                changed = (
                    connection.total_changes - before
                )

                if not changed:
                    skipped += 1

                elif existing:
                    updated += 1

                else:
                    inserted += 1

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


# ============================================================
# REPORT REDACTION
# ============================================================

def redact_record(
    record: dict[str, Any],
) -> dict[str, Any]:

    return {
        key: (
            “[REDACTED]”
            if key.lower() in SENSITIVE_FIELD_NAMES
            else value
        )
        for key, value in record.items()
    }


# ============================================================
# REPORT GENERATION
# ============================================================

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
            “script”: SCRIPT_NAME,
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
            “database”: database.name,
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
            “Report exceeds configured size limit.”
        )

    atomic_write(
        destination,
        content + b”\n”,
    )


# ============================================================
# COMMAND-LINE INTERFACE
# ============================================================

def build_parser() -> argparse.ArgumentParser:

    parser = argparse.ArgumentParser(
        description=(
            “Validate and optionally import MedOrbits data “
            “into an existing SQLite database.”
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
        help=“Destination SQLite database.”,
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
        help=“Source fields to import.”,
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
        help=“Add missing columns using SQLite ALTER TABLE.”,
    )

    parser.add_argument(
        “—no-deduplicate”,
        action=“store_true”,
        help=“Preserve exact duplicate source records.”,
    )

    parser.add_argument(
        “—no-backup”,
        action=“store_true”,
        help=“Skip automatic SQLite backup.”,
    )

    parser.add_argument(
        “—report”,
        help=“Optional JSON report destination.”,
    )

    parser.add_argument(
        “—max-bytes”,
        type=int,
        default=MAX_SOURCE_BYTES,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Validate without modifying the database.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Reject the import if any validation error exists.”,
    )

    parser.add_argument(
        “—verbose”,
        action=“store_true”,
    )

    return parser


# ============================================================
# MAIN EXECUTION
# ============================================================

def main(
    argv: Optional[Sequence[str]] = None,
) -> int:

    parser = build_parser()
    args = parser.parse_args(argv)

    configure_logging(args.verbose)

    if sys.version_info < PYTHON_MIN_VERSION:
        LOGGER.error(
            “Python 3.12 or later is required.”
        )
        return 2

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

        invalid_indexes = {
            item[“record”]
            for item in validation_errors
        }

        if validation_errors and args.strict:
            raise ImportValidationError(
                f”Strict validation failed: “
                f”{len(validation_errors)} error(s).”
            )

        records = [
            record
            for index, record in enumerate(records, start=1)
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
                    “Create it and its destination table first.”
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

            write_report(
                report,
                report_path,
            )

            LOGGER.info(
                “Report written: %s”,
                report_path,
            )

        print(“\nMEDORBITS DATA VALIDATION SUMMARY”)
        print(“=“ * 42)

        for key, value in report[“summary”].items():
            print(
                f”{key.replace(‘_’, ‘ ‘).title():<24}: {value}”
            )

        if args.dry_run:
            LOGGER.info(
                “Dry run completed. Database was not modified.”
            )

        else:
            LOGGER.info(
                “Import completed.”
            )

        return 1 if validation_errors else 0

    except (
        ImportErrorBase,
        OSError,
        ValueError,
        sqlite3.Error,
    ) as exc:

        LOGGER.error(
            “Data validation/import failed: %s”,
            exc,
        )

        return 2


# ============================================================
# SCRIPT ENTRY POINT
# ============================================================

if __name__ == “__main__”:
    try:
        raise SystemExit(main())

    except KeyboardInterrupt:
        LOGGER.warning(
            “Operation interrupted by user.”
        )
        raise SystemExit(130)
