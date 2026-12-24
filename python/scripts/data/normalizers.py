#!/usr/bin/env python3
"""
MedOrbits Global -- Data Normalization Utility
==============================================

Repository target:
    /python/scripts/data/normalizers.py

Aligned with:
    /python/scripts/ai/ai_page_and_supporting_files_creation.py
    /python/scripts/data/sync_data.py

Capabilities:
    - JSON array and {"records": [...]} object input/output.
    - JSONL and NDJSON input/output.
    - CSV input/output with header and row validation.
    - SQLite read-only input and atomic SQLite output.
    - Unicode NFC/NFD/NFKC/NFKD normalization.
    - Whitespace, case, email, phone and date normalization.
    - Null-like string handling.
    - Field mapping and field selection.
    - Duplicate detection with stable canonical SHA-256 fingerprints.
    - Required-field validation and strict validation mode.
    - Dry-run by default; --apply is required to write data.
    - Verified timestamped backups before replacing an existing output.
    - Atomic output replacement and source-change detection.
    - JSON reports with SHA-256 checksums and redacted error details.
    - Repository-root containment, symlink rejection and file-size limits.

Python:
    3.9+

Dependencies:
    Python standard library only.

Safety:
    - Input and output paths must remain inside the repository root.
    - SQLite input is opened read-only.
    - SQLite table/column identifiers are validated and quoted.
    - No SQL scripts or repository content are executed.
    - Sensitive field values are never included in reports or logs.
    - Existing output is not overwritten without --apply.
    - Backups are enabled by default for existing output files.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import io
import json
import logging
import os
import re
import shutil
import sqlite3
import stat
import sys
import tempfile
import unicodedata
import uuid

from datetime import date, datetime, timezone
from pathlib import Path, PurePosixPath
from typing import Any, Optional, Sequence

LOGGER = logging.getLogger("medorbits.normalizers")

APP_NAME = "MedOrbits Global"
SCRIPT_NAME = "normalizers.py"
VERSION = "2.0.0"
CHUNK_SIZE = 1024 * 1024

SUPPORTED_INPUT_EXTENSIONS = {
    ".json", ".jsonl", ".ndjson", ".csv", ".db", ".sqlite", ".sqlite3",
}
SUPPORTED_OUTPUT_EXTENSIONS = {
    ".json", ".jsonl", ".ndjson", ".csv", ".db", ".sqlite", ".sqlite3",
}

MAX_SOURCE_BYTES = 100 * 1024 * 1024
MAX_OUTPUT_BYTES = 500 * 1024 * 1024
MAX_RECORDS = 1_000_000
MAX_REPORT_BYTES = 20 * 1024 * 1024

NULL_VALUES = {
    "null", "none", "n/a", "na", "nil", "undefined",
}

SENSITIVE_FIELD_NAMES = {
    "password", "password_hash", "passwd", "secret", "token",
    "access_token", "refresh_token", "api_key", "apikey",
    "private_key", "client_secret", "authorization",
}

SQLITE_RESERVED_COLUMNS = {"rowid", "_rowid_", "oid"}


class NormalizationError(Exception):
    """Base normalization exception."""


class NormalizationValidationError(NormalizationError):
    """Invalid source or normalization configuration."""


class NormalizationExecutionError(NormalizationError):
    """Normalization execution failure."""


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
        for chunk in iter(lambda: handle.read(CHUNK_SIZE), b""):
            digest.update(chunk)
    return digest.hexdigest()


def discover_repository_root(start: Optional[Path] = None) -> Path:
    current = (start or Path.cwd()).expanduser().absolute()
    if current.is_file():
        current = current.parent
    for candidate in (current, *current.parents):
        if (candidate / ".git").exists():
            return candidate.resolve(strict=True)
    return current.resolve(strict=True)


def validate_root(path: Path) -> Path:
    if path.is_symlink() or not path.is_dir():
        raise NormalizationValidationError(
            f"Repository root must be an existing non-symlink directory: {path}"
        )
    return path.resolve(strict=True)


def is_within(path: Path, root: Path) -> bool:
    try:
        path.resolve(strict=False).relative_to(root.resolve(strict=True))
        return True
    except ValueError:
        return False


def safe_path(
    value: str | Path,
    root: Path,
    *,
    must_exist: bool = False,
) -> Path:
    raw = Path(value).expanduser()
    candidate = raw if raw.is_absolute() else root / raw

    current = candidate
    while current != current.parent:
        if current.is_symlink():
            raise NormalizationValidationError(
                f"Symbolic-link path component rejected: {current}"
            )
        current = current.parent

    resolved = candidate.resolve(strict=must_exist)
    if not is_within(resolved, root):
        raise NormalizationValidationError(
            f"Path must remain inside repository root: {candidate}"
        )
    return resolved


def validate_source(source: Path, max_bytes: int) -> None:
    if source.is_symlink():
        raise NormalizationValidationError("Symbolic-link source files are not allowed.")
    if not source.is_file():
        raise NormalizationValidationError(f"Source file not found: {source}")
    if source.suffix.lower() not in SUPPORTED_INPUT_EXTENSIONS:
        raise NormalizationValidationError(
            f"Unsupported input format: {source.suffix or '(no extension)'}"
        )
    size = source.stat().st_size
    if size > max_bytes:
        raise NormalizationValidationError(
            f"Source file exceeds configured size limit ({size} > {max_bytes})."
        )


def validate_identifier(value: str, label: str = "SQLite identifier") -> str:
    if not isinstance(value, str) or not re.fullmatch(
        r"[A-Za-z_][A-Za-z0-9_]*", value
    ):
        raise NormalizationValidationError(f"Invalid {label}: {value!r}")
    return value


def quote_identifier(value: str) -> str:
    validate_identifier(value)
    return '"' + value.replace('"', '""') + '"'


def load_json_records(path: Path) -> tuple[list[dict[str, Any]], str]:
    try:
        with path.open("r", encoding="utf-8-sig") as handle:
            data = json.load(handle)
    except (OSError, UnicodeError, json.JSONDecodeError) as exc:
        raise NormalizationValidationError(f"Unable to parse JSON: {exc}") from exc

    if isinstance(data, list):
        records = data
        structure = "array"
    elif isinstance(data, dict):
        records = data.get("records")
        if not isinstance(records, list):
            raise NormalizationValidationError(
                "JSON object input must contain a 'records' array."
            )
        structure = "object"
    else:
        raise NormalizationValidationError(
            "JSON root must be an array or an object containing 'records'."
        )

    if len(records) > MAX_RECORDS:
        raise NormalizationValidationError("Maximum record count exceeded.")
    for index, record in enumerate(records, start=1):
        if not isinstance(record, dict):
            raise NormalizationValidationError(
                f"JSON record {index} must be an object."
            )
    return records, structure


def load_jsonl_records(path: Path) -> list[dict[str, Any]]:
    records: list[dict[str, Any]] = []
    try:
        with path.open("r", encoding="utf-8-sig") as handle:
            for line_number, line in enumerate(handle, start=1):
                if not line.strip():
                    continue
                try:
                    record = json.loads(line)
                except json.JSONDecodeError as exc:
                    raise NormalizationValidationError(
                        f"Invalid JSONL at line {line_number}: {exc}"
                    ) from exc
                if not isinstance(record, dict):
                    raise NormalizationValidationError(
                        f"JSONL line {line_number} must contain an object."
                    )
                records.append(record)
                if len(records) > MAX_RECORDS:
                    raise NormalizationValidationError("Maximum record count exceeded.")
    except OSError as exc:
        raise NormalizationValidationError(f"Unable to read JSONL: {exc}") from exc
    return records


def load_csv_records(path: Path) -> list[dict[str, Any]]:
    records: list[dict[str, Any]] = []
    try:
        with path.open("r", encoding="utf-8-sig", newline="") as handle:
            reader = csv.DictReader(handle)
            if not reader.fieldnames:
                raise NormalizationValidationError("CSV must contain a header row.")

            headers = [item.strip() if item is not None else "" for item in reader.fieldnames]
            if any(not item for item in headers):
                raise NormalizationValidationError("CSV contains an empty header.")
            if len(headers) != len(set(headers)):
                raise NormalizationValidationError("CSV contains duplicate headers.")

            for line_number, row in enumerate(reader, start=2):
                if None in row:
                    raise NormalizationValidationError(
                        f"Extra CSV values found on row {line_number}."
                    )
                if any(value is None for value in row.values()):
                    raise NormalizationValidationError(
                        f"Missing CSV values found on row {line_number}."
                    )
                records.append({
                    key.strip(): value for key, value in row.items() if key is not None
                })
                if len(records) > MAX_RECORDS:
                    raise NormalizationValidationError("Maximum record count exceeded.")
    except OSError as exc:
        raise NormalizationValidationError(f"Unable to read CSV: {exc}") from exc
    return records


def load_sqlite_records(path: Path, table: str) -> list[dict[str, Any]]:
    validate_identifier(table, "SQLite table name")
    connection: Optional[sqlite3.Connection] = None
    try:
        uri = path.resolve(strict=True).as_uri() + "?mode=ro"
        connection = sqlite3.connect(uri, uri=True)
        connection.row_factory = sqlite3.Row

        exists = connection.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?",
            (table,),
        ).fetchone()
        if exists is None:
            raise NormalizationValidationError(
                f"SQLite table does not exist: {table}"
            )

        cursor = connection.execute(
            f"SELECT * FROM {quote_identifier(table)}"
        )
        records: list[dict[str, Any]] = []
        while True:
            rows = cursor.fetchmany(1000)
            if not rows:
                break
            records.extend(dict(row) for row in rows)
            if len(records) > MAX_RECORDS:
                raise NormalizationValidationError("Maximum record count exceeded.")
        return records
    except sqlite3.Error as exc:
        raise NormalizationExecutionError(f"SQLite read failed: {exc}") from exc
    finally:
        if connection is not None:
            connection.close()


def load_records(
    source: Path,
    source_table: Optional[str] = None,
) -> tuple[list[dict[str, Any]], str]:
    extension = source.suffix.lower()
    if extension == ".json":
        return load_json_records(source)
    if extension in {".jsonl", ".ndjson"}:
        return load_jsonl_records(source), "jsonl"
    if extension == ".csv":
        return load_csv_records(source), "csv"
    if extension in {".db", ".sqlite", ".sqlite3"}:
        if not source_table:
            raise NormalizationValidationError(
                "SQLite input requires --source-table."
            )
        return load_sqlite_records(source, source_table), "sqlite"
    raise NormalizationValidationError(f"Unsupported input extension: {extension}")


def parse_mapping(values: Sequence[str]) -> dict[str, str]:
    mapping: dict[str, str] = {}
    destinations: set[str] = set()
    for item in values:
        if "=" not in item:
            raise NormalizationValidationError(
                f"Invalid field mapping {item!r}; expected OLD=NEW."
            )
        old, new = (part.strip() for part in item.split("=", 1))
        if not old or not new:
            raise NormalizationValidationError(f"Invalid field mapping: {item!r}")
        if old in mapping:
            raise NormalizationValidationError(f"Duplicate source mapping: {old}")
        if new in destinations:
            raise NormalizationValidationError(
                f"Multiple source fields map to the same destination: {new}"
            )
        mapping[old] = new
        destinations.add(new)
    return mapping


def normalize_text(
    value: str,
    unicode_form: str,
    case_mode: str,
    collapse_whitespace: bool,
) -> str:
    value = unicodedata.normalize(unicode_form, value)
    value = value.strip()
    if collapse_whitespace:
        value = re.sub(r"\s+", " ", value)
    if case_mode == "lower":
        value = value.lower()
    elif case_mode == "upper":
        value = value.upper()
    elif case_mode == "casefold":
        value = value.casefold()
    elif case_mode == "title":
        value = value.title()
    return value


def normalize_email(value: Any) -> Any:
    if not isinstance(value, str):
        return value
    email = value.strip().casefold()
    if not email:
        return None
    # Deliberately conservative; this is not full RFC validation.
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        return email
    return email


def normalize_phone(value: Any) -> Any:
    if not isinstance(value, str):
        return value
    original = value.strip()
    if not original:
        return None
    digits = re.sub(r"\D", "", original)
    if not digits:
        return None
    return ("+" if original.startswith("+") else "") + digits


def normalize_date(value: Any, input_format: Optional[str]) -> Any:
    if not isinstance(value, str):
        return value
    value = value.strip()
    if not value:
        return None

    formats: list[str] = []
    if input_format:
        formats.append(input_format)
    formats.extend([
        "%Y-%m-%d",
        "%d-%m-%Y",
        "%d/%m/%Y",
        "%Y/%m/%d",
        "%Y-%m-%d %H:%M:%S",
        "%Y-%m-%dT%H:%M:%S",
        "%d %b %Y",
        "%d %B %Y",
    ])
    for fmt in formats:
        try:
            return datetime.strptime(value, fmt).date().isoformat()
        except ValueError:
            continue
    try:
        return date.fromisoformat(value).isoformat()
    except ValueError:
        return value


def is_sensitive_field(field: str) -> bool:
    normalized = re.sub(r"[^a-z0-9_]", "", field.casefold())
    return (
        normalized in SENSITIVE_FIELD_NAMES
        or normalized.endswith("_password")
        or normalized.endswith("_token")
        or normalized.endswith("_secret")
        or normalized.endswith("_api_key")
    )


def normalize_value(
    value: Any,
    field: str,
    args: argparse.Namespace,
    statistics: dict[str, int],
) -> Any:
    if value is None:
        statistics["null_values"] += 1
        return None

    if isinstance(value, str):
        original = value
        normalized = normalize_text(
            value,
            unicode_form=args.unicode_form,
            case_mode=args.normalize_case,
            collapse_whitespace=not args.keep_whitespace,
        )

        if args.null_empty and normalized.casefold() in NULL_VALUES:
            statistics["null_values"] += 1
            if normalized != original:
                statistics["values_changed"] += 1
            return None

        if normalized != original:
            statistics["values_changed"] += 1

        if field in args.email_fields:
            result = normalize_email(normalized)
        elif field in args.phone_fields:
            result = normalize_phone(normalized)
        elif field in args.date_fields:
            result = normalize_date(normalized, args.date_format)
        else:
            result = normalized

        if result != normalized:
            statistics["values_changed"] += 1
        return result

    if isinstance(value, list):
        return [
            normalize_value(item, field, args, statistics)
            for item in value
        ]

    if isinstance(value, dict):
        return {
            key: normalize_value(item, key, args, statistics)
            for key, item in value.items()
        }

    return value


def apply_field_selection_and_mapping(
    record: dict[str, Any],
    selected_fields: Sequence[str],
    mapping: dict[str, str],
) -> dict[str, Any]:
    if selected_fields:
        missing = [field for field in selected_fields if field not in record]
        if missing:
            raise NormalizationValidationError(
                f"Selected field(s) missing from record: {', '.join(missing)}"
            )
        working = {field: record[field] for field in selected_fields}
    else:
        working = dict(record)

    output: dict[str, Any] = {}
    for field, value in working.items():
        target = mapping.get(field, field)
        if target in output:
            raise NormalizationValidationError(
                f"Field mapping collision for output field: {target}"
            )
        output[target] = value
    return output


def normalize_records(
    records: list[dict[str, Any]],
    args: argparse.Namespace,
    mapping: dict[str, str],
) -> tuple[list[dict[str, Any]], dict[str, int]]:
    statistics = {
        "records_processed": 0,
        "records_changed": 0,
        "values_changed": 0,
        "null_values": 0,
    }
    output: list[dict[str, Any]] = []

    for record in records:
        selected = apply_field_selection_and_mapping(
            record, args.select_fields, mapping
        )
        normalized = {
            field: normalize_value(value, field, args, statistics)
            for field, value in selected.items()
        }
        statistics["records_processed"] += 1
        if normalized != record:
            statistics["records_changed"] += 1
        output.append(normalized)

    return output, statistics


def canonical_fingerprint(record: dict[str, Any]) -> str:
    payload = json.dumps(
        record,
        sort_keys=True,
        ensure_ascii=False,
        separators=(",", ":"),
        allow_nan=False,
    ).encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def deduplicate_records(
    records: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], int]:
    seen: set[str] = set()
    unique: list[dict[str, Any]] = []
    duplicates = 0
    for record in records:
        fingerprint = canonical_fingerprint(record)
        if fingerprint in seen:
            duplicates += 1
            continue
        seen.add(fingerprint)
        unique.append(record)
    return unique, duplicates


def validate_required_fields(
    records: list[dict[str, Any]],
    fields: Sequence[str],
) -> list[dict[str, Any]]:
    errors: list[dict[str, Any]] = []
    for index, record in enumerate(records, start=1):
        for field in fields:
            value = record.get(field)
            if value is None or (isinstance(value, str) and not value.strip()):
                errors.append({
                    "record": index,
                    "field": field,
                    "error": "Required field is empty or missing.",
                })
    return errors


def serialize_json(records: list[dict[str, Any]], structure: str) -> bytes:
    data: Any = {"records": records} if structure == "object" else records
    return (
        json.dumps(data, indent=2, ensure_ascii=False, allow_nan=False) + "\n"
    ).encode("utf-8")


def serialize_jsonl(records: list[dict[str, Any]]) -> bytes:
    lines = [
        json.dumps(record, ensure_ascii=False, allow_nan=False)
        for record in records
    ]
    return (("\n".join(lines) + "\n") if lines else "").encode("utf-8")


def serialize_csv(records: list[dict[str, Any]]) -> bytes:
    if not records:
        return b""
    columns = list(records[0].keys())
    expected = set(columns)
    for index, record in enumerate(records, start=1):
        if set(record.keys()) != expected:
            raise NormalizationValidationError(
                f"CSV output requires consistent fields; record {index} differs."
            )

    buffer = io.StringIO(newline="")
    writer = csv.DictWriter(
        buffer,
        fieldnames=columns,
        extrasaction="raise",
        lineterminator="\r\n",
    )
    writer.writeheader()
    for record in records:
        writer.writerow({
            key: (
                json.dumps(value, ensure_ascii=False, allow_nan=False)
                if isinstance(value, (dict, list))
                else value
            )
            for key, value in record.items()
        })
    return buffer.getvalue().encode("utf-8-sig")


def sqlite_type(value: Any) -> str:
    if isinstance(value, bool) or isinstance(value, int):
        return "INTEGER"
    if isinstance(value, float):
        return "REAL"
    if isinstance(value, bytes):
        return "BLOB"
    return "TEXT"


def serialize_sqlite(
    records: list[dict[str, Any]],
    table: str,
) -> bytes:
    validate_identifier(table, "SQLite output table")
    if not records:
        raise NormalizationValidationError(
            "SQLite output requires at least one record to infer columns."
        )

    columns: list[str] = []
    for record in records:
        for key in record:
            validate_identifier(key, "SQLite column name")
            if key.casefold() in SQLITE_RESERVED_COLUMNS:
                raise NormalizationValidationError(
                    f"Reserved SQLite column name is not allowed: {key}"
                )
            if key not in columns:
                columns.append(key)

    for index, record in enumerate(records, start=1):
        missing = [column for column in columns if column not in record]
        if missing:
            raise NormalizationValidationError(
                f"SQLite output record {index} is missing columns: {', '.join(missing)}"
            )

    descriptor, temp_name = tempfile.mkstemp(prefix=".medorbits-sqlite-", suffix=".db")
    os.close(descriptor)
    temporary = Path(temp_name)
    connection: Optional[sqlite3.Connection] = None
    try:
        connection = sqlite3.connect(str(temporary))
        declarations = []
        for column in columns:
            sample = next(
                (record[column] for record in records if record[column] is not None),
                None,
            )
            declarations.append(f"{quote_identifier(column)} {sqlite_type(sample)}")
        connection.execute(
            f"CREATE TABLE {quote_identifier(table)} ({', '.join(declarations)})"
        )

        placeholders = ", ".join("?" for _ in columns)
        column_sql = ", ".join(quote_identifier(column) for column in columns)
        insert_sql = (
            f"INSERT INTO {quote_identifier(table)} ({column_sql}) "
            f"VALUES ({placeholders})"
        )

        values = []
        for record in records:
            row = []
            for column in columns:
                value = record[column]
                if isinstance(value, (dict, list)):
                    value = json.dumps(value, ensure_ascii=False, allow_nan=False)
                elif isinstance(value, bool):
                    value = int(value)
                row.append(value)
            values.append(tuple(row))

        with connection:
            connection.executemany(insert_sql, values)
        connection.execute("PRAGMA integrity_check")
        connection.close()
        connection = None
        return temporary.read_bytes()
    except sqlite3.Error as exc:
        raise NormalizationExecutionError(f"SQLite output generation failed: {exc}") from exc
    finally:
        if connection is not None:
            connection.close()
        temporary.unlink(missing_ok=True)


def serialize_output(
    records: list[dict[str, Any]],
    output: Path,
    structure: str,
    sqlite_table: str,
) -> bytes:
    extension = output.suffix.lower()
    if extension == ".json":
        return serialize_json(records, structure)
    if extension in {".jsonl", ".ndjson"}:
        return serialize_jsonl(records)
    if extension == ".csv":
        return serialize_csv(records)
    if extension in {".db", ".sqlite", ".sqlite3"}:
        return serialize_sqlite(records, sqlite_table)
    raise NormalizationValidationError(f"Unsupported output extension: {extension}")


def atomic_write_bytes(destination: Path, payload: bytes) -> None:
    if destination.is_symlink():
        raise NormalizationExecutionError(
            f"Refusing to overwrite symbolic link: {destination}"
        )
    destination.parent.mkdir(parents=True, exist_ok=True)

    existing_mode = (
        stat.S_IMODE(destination.stat().st_mode)
        if destination.exists() and destination.is_file()
        else None
    )
    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{destination.name}.",
        suffix=".tmp",
        dir=str(destination.parent),
    )
    temporary = Path(temporary_name)
    try:
        with os.fdopen(descriptor, "wb") as handle:
            handle.write(payload)
            handle.flush()
            os.fsync(handle.fileno())
        if existing_mode is not None:
            os.chmod(temporary, existing_mode)
        if destination.is_symlink():
            raise NormalizationExecutionError(
                f"Destination became a symbolic link: {destination}"
            )
        os.replace(temporary, destination)
    except OSError as exc:
        raise NormalizationExecutionError(f"Atomic output write failed: {exc}") from exc
    finally:
        temporary.unlink(missing_ok=True)


def create_verified_backup(path: Path, run_id: str) -> Optional[Path]:
    if not path.exists():
        return None
    if path.is_symlink() or not path.is_file():
        raise NormalizationExecutionError(
            f"Existing output is not a regular file: {path}"
        )

    backup = path.with_name(
        f"{path.name}.{run_id}.backup"
    )
    if backup.exists() or backup.is_symlink():
        raise NormalizationExecutionError(f"Backup destination already exists: {backup}")

    shutil.copy2(path, backup)
    if sha256_file(path) != sha256_file(backup):
        backup.unlink(missing_ok=True)
        raise NormalizationExecutionError("Backup checksum verification failed.")
    return backup


def build_report(
    source: Path,
    output: Path,
    source_hash: str,
    output_hash: str,
    statistics: dict[str, int],
    duplicates: int,
    validation_errors: list[dict[str, Any]],
    dry_run: bool,
    run_id: str,
    backup_path: Optional[Path],
) -> dict[str, Any]:
    safe_errors = []
    for item in validation_errors:
        safe_errors.append({
            "record": item["record"],
            "field": item["field"],
            "error": item["error"],
        })

    return {
        "metadata": {
            "application": APP_NAME,
            "script": SCRIPT_NAME,
            "version": VERSION,
            "run_id": run_id,
            "generated_at": utc_now(),
            "hash_algorithm": "sha256",
        },
        "source": {
            "filename": source.name,
            "sha256": source_hash,
            "size_bytes": source.stat().st_size,
        },
        "output": {
            "filename": output.name,
            "sha256": output_hash,
            "size_bytes": None,
            "format": output.suffix.lower(),
        },
        "summary": {
            **statistics,
            "duplicates_removed": duplicates,
            "validation_errors": len(validation_errors),
            "dry_run": dry_run,
        },
        "backup": str(backup_path) if backup_path else None,
        "validation_errors": safe_errors,
    }


def write_report(report: dict[str, Any], destination: Path) -> None:
    payload = (
        json.dumps(report, indent=2, ensure_ascii=False, allow_nan=False) + "\n"
    ).encode("utf-8")
    if len(payload) > MAX_REPORT_BYTES:
        raise NormalizationExecutionError("Report exceeds maximum permitted size.")
    atomic_write_bytes(destination, payload)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Normalize MedOrbits Global data files."
    )
    parser.add_argument(
        "--root",
        help="Repository root. Defaults to nearest Git root/current directory.",
    )
    parser.add_argument("--source", required=True, help="Source dataset path.")
    parser.add_argument("--output", required=True, help="Output dataset path.")
    parser.add_argument("--source-table", help="SQLite source table.")
    parser.add_argument(
        "--output-table",
        default="normalized_records",
        help="SQLite output table name.",
    )
    parser.add_argument(
        "--unicode-form",
        choices=["NFC", "NFD", "NFKC", "NFKD"],
        default="NFC",
    )
    parser.add_argument(
        "--normalize-case",
        choices=["none", "lower", "upper", "casefold", "title"],
        default="none",
    )
    parser.add_argument("--email-fields", nargs="*", default=[])
    parser.add_argument("--phone-fields", nargs="*", default=[])
    parser.add_argument("--date-fields", nargs="*", default=[])
    parser.add_argument("--date-format", help="Input date format, e.g. %d-%m-%Y.")
    parser.add_argument("--required-fields", nargs="*", default=[])
    parser.add_argument(
        "--select-fields",
        nargs="*",
        default=[],
        help="Retain only these fields. Unlisted fields are omitted.",
    )
    parser.add_argument(
        "--map-field",
        action="append",
        default=[],
        metavar="OLD=NEW",
        help="Rename a field; repeat for multiple mappings.",
    )
    parser.add_argument(
        "--null-empty",
        action="store_true",
        help="Convert configured null-like strings to null.",
    )
    parser.add_argument(
        "--keep-whitespace",
        action="store_true",
        help="Preserve internal whitespace instead of collapsing it.",
    )
    parser.add_argument("--no-deduplicate", action="store_true")
    parser.add_argument(
        "--no-backup",
        action="store_true",
        help="Disable backups. Applying without backups also requires --allow-no-backup.",
    )
    parser.add_argument(
        "--allow-no-backup",
        action="store_true",
        help="Explicitly approve applying without a backup.",
    )
    parser.add_argument(
        "--report",
        help="Optional JSON report path, relative to repository root.",
    )
    parser.add_argument("--max-bytes", type=int, default=MAX_SOURCE_BYTES)
    parser.add_argument("--max-output-bytes", type=int, default=MAX_OUTPUT_BYTES)
    parser.add_argument("--strict", action="store_true")
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Write output. Without this flag the utility only previews.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Explicitly request preview mode (the default).",
    )
    parser.add_argument("--verbose", action="store_true")
    return parser


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    configure_logging(args.verbose)

    if args.max_bytes < 1 or args.max_output_bytes < 1:
        parser.error("--max-bytes and --max-output-bytes must be positive.")
    if args.apply and args.dry_run:
        parser.error("--apply and --dry-run cannot be used together.")
    if args.apply and args.no_backup and not args.allow_no_backup:
        parser.error("--no-backup --apply requires --allow-no-backup.")
    if args.allow_no_backup and not args.no_backup:
        parser.error("--allow-no-backup is only valid with --no-backup.")

    run_id = str(uuid.uuid4())

    try:
        root = (
            validate_root(Path(args.root).expanduser())
            if args.root
            else validate_root(discover_repository_root())
        )
        source = safe_path(args.source, root, must_exist=True)
        output = safe_path(args.output, root, must_exist=False)

        validate_source(source, args.max_bytes)
        if source == output:
            raise NormalizationValidationError(
                "Source and output must be different files."
            )
        if output.exists() and not output.is_file():
            raise NormalizationValidationError("Output path must be a file.")
        if output.suffix.lower() not in SUPPORTED_OUTPUT_EXTENSIONS:
            raise NormalizationValidationError(
                f"Unsupported output format: {output.suffix}"
            )
        if output.is_symlink():
            raise NormalizationValidationError("Output cannot be a symbolic link.")

        mapping = parse_mapping(args.map_field)
        source_hash_before = sha256_file(source)

        records, structure = load_records(source, args.source_table)
        normalized, statistics = normalize_records(records, args, mapping)

        duplicates = 0
        if not args.no_deduplicate:
            normalized, duplicates = deduplicate_records(normalized)

        validation_errors = validate_required_fields(
            normalized, args.required_fields
        )
        if validation_errors and args.strict:
            raise NormalizationValidationError(
                f"Strict validation failed with {len(validation_errors)} required-field errors."
            )

        payload = serialize_output(
            normalized, output, structure, args.output_table
        )
        if len(payload) > args.max_output_bytes:
            raise NormalizationValidationError(
                f"Generated output exceeds size limit ({len(payload)} > {args.max_output_bytes})."
            )
        output_hash = hashlib.sha256(payload).hexdigest()

        # Detect concurrent source changes between initial hash and processing.
        if sha256_file(source) != source_hash_before:
            raise NormalizationExecutionError(
                "Source changed during normalization; output was not written."
            )

        dry_run = not args.apply
        backup_path: Optional[Path] = None

        report = build_report(
            source=source,
            output=output,
            source_hash=source_hash_before,
            output_hash=output_hash,
            statistics=statistics,
            duplicates=duplicates,
            validation_errors=validation_errors,
            dry_run=dry_run,
            run_id=run_id,
            backup_path=None,
        )

        LOGGER.info("MedOrbits %s | run=%s", VERSION, run_id)
        LOGGER.info("Source: %s", source)
        LOGGER.info("Output: %s", output)
        LOGGER.info("Records processed: %d", statistics["records_processed"])
        LOGGER.info("Records changed: %d", statistics["records_changed"])
        LOGGER.info("Values changed: %d", statistics["values_changed"])
        LOGGER.info("Duplicates removed: %d", duplicates)
        LOGGER.info("Required-field validation errors: %d", len(validation_errors))
        LOGGER.info("Output SHA-256: %s", output_hash)

        if dry_run:
            LOGGER.info("Preview completed. No dataset output or backup was written.")
        else:
            if output.exists() and not args.no_backup:
                backup_path = create_verified_backup(output, run_id)
                LOGGER.info("Verified backup created: %s", backup_path)

            atomic_write_bytes(output, payload)
            report["output"]["size_bytes"] = output.stat().st_size
            report["backup"] = str(backup_path) if backup_path else None
            LOGGER.info("Normalized dataset written: %s", output)

        if args.report:
            report_path = safe_path(args.report, root, must_exist=False)
            if report_path in {source, output}:
                raise NormalizationValidationError(
                    "Report path must not overwrite source or output."
                )
            write_report(report, report_path)
            LOGGER.info("JSON report written: %s", report_path)

        print("\nMEDORBITS DATA NORMALIZATION SUMMARY")
        print("=" * 48)
        for key, value in report["summary"].items():
            print(f"{key.replace('_', ' ').title():<28}: {value}")

        return 1 if validation_errors else 0

    except (
        NormalizationError,
        OSError,
        ValueError,
        TypeError,
        sqlite3.Error,
    ) as exc:
        LOGGER.error("Normalization failed: %s", exc)
        return 2


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        LOGGER.warning("Normalization interrupted.")
        sys.exit(130)
