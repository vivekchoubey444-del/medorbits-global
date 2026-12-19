#!/usr/bin/env python3
“””
MedOrbits Global — Data Normalization Utility
==============================================

Features:
- JSON, JSONL, NDJSON and CSV support.
- SQLite table normalization.
- Unicode normalization (NFC/NFKC).
- Whitespace cleanup.
- Email normalization.
- Phone number cleanup.
- Date normalization.
- Case normalization.
- Null and empty-value handling.
- Field mapping and selection.
- Duplicate detection.
- Required-field validation.
- Dry-run mode.
- Automatic file backups.
- Atomic file replacement.
- JSON normalization reports.
- SHA-256 source and output checksums.

Python: 3.9+
Dependencies: Standard library only.

Examples:

    python src/python/scripts/normalize_data.py \
        —source data/staging/colleges.json \
        —output data/processed/colleges.json

    python src/python/scripts/normalize_data.py \
        —source data/staging/students.csv \
        —output data/processed/students.csv \
        —normalize-case lower \
        —email-fields email

    python src/python/scripts/normalize_data.py \
        —source data/staging/admissions.json \
        —output data/processed/admissions.json \
        —date-fields application_date \
        —date-format “%Y-%m-%d”

    python src/python/scripts/normalize_data.py \
        —source data/staging/courses.json \
        —output data/processed/courses.json \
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
import unicodedata

from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any, Optional, Sequence


LOGGER = logging.getLogger(“medorbits.normalize_data”)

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

NULL_VALUES = {
    “null”,
    “none”,
    “n/a”,
    “na”,
    “nil”,
    “undefined”,
}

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


class NormalizationError(Exception):
    “””Base normalization exception.”””


class NormalizationValidationError(NormalizationError):
    “””Invalid source or normalization configuration.”””


class NormalizationExecutionError(NormalizationError):
    “””Normalization execution failure.”””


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


def validate_source(
    source: Path,
    max_bytes: int,
) -> None:
    if source.is_symlink():
        raise NormalizationValidationError(
            “Symbolic-link source files are not allowed.”
        )

    if not source.is_file():
        raise NormalizationValidationError(
            f”Source file not found: {source}”
        )

    if source.suffix.lower() not in SUPPORTED_EXTENSIONS:
        raise NormalizationValidationError(
            f”Unsupported source format: {source.suffix}”
        )

    if source.stat().st_size > max_bytes:
        raise NormalizationValidationError(
            “Source file exceeds the configured size limit.”
        )


def load_json_records(path: Path) -> tuple[list[dict], Any]:
    try:
        with path.open(
            “r”,
            encoding=“utf-8-sig”,
        ) as handle:
            data = json.load(handle)

    except (OSError, UnicodeError, json.JSONDecodeError) as exc:
        raise NormalizationValidationError(
            f”Unable to parse JSON: {exc}”
        ) from exc

    if isinstance(data, list):
        records = data
        structure = “array”

    elif isinstance(data, dict):
        records = data.get(“records”)

        if not isinstance(records, list):
            raise NormalizationValidationError(
                “JSON object must contain a records array.”
            )

        structure = “object”

    else:
        raise NormalizationValidationError(
            “JSON root must be an array or records object.”
        )

    if len(records) > MAX_RECORDS:
        raise NormalizationValidationError(
            “Maximum record count exceeded.”
        )

    for index, record in enumerate(records, start=1):
        if not isinstance(record, dict):
            raise NormalizationValidationError(
                f”Record {index} must be an object.”
            )

    return records, structure


def load_jsonl_records(path: Path) -> list[dict]:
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
                    record = json.loads(line)
                except json.JSONDecodeError as exc:
                    raise NormalizationValidationError(
                        f”Invalid JSONL at line {line_number}: {exc}”
                    ) from exc

                if not isinstance(record, dict):
                    raise NormalizationValidationError(
                        f”Line {line_number} must contain an object.”
                    )

                records.append(record)

                if len(records) > MAX_RECORDS:
                    raise NormalizationValidationError(
                        “Maximum record count exceeded.”
                    )

    except OSError as exc:
        raise NormalizationValidationError(
            f”Unable to read JSONL: {exc}”
        ) from exc

    return records


def load_csv_records(path: Path) -> list[dict]:
    records = []

    try:
        with path.open(
            “r”,
            encoding=“utf-8-sig”,
            newline=“”,
        ) as handle:
            reader = csv.DictReader(handle)

            if not reader.fieldnames:
                raise NormalizationValidationError(
                    “CSV must contain a header row.”
                )

            headers = [
                item.strip()
                for item in reader.fieldnames
                if item
            ]

            if not all(headers):
                raise NormalizationValidationError(
                    “CSV contains an empty header.”
                )

            if len(headers) != len(set(headers)):
                raise NormalizationValidationError(
                    “CSV contains duplicate column names.”
                )

            for line_number, row in enumerate(reader, start=2):
                if None in row:
                    raise NormalizationValidationError(
                        f”Extra CSV values on row {line_number}.”
                    )

                records.append({
                    key.strip(): value
                    for key, value in row.items()
                    if key is not None
                })

                if len(records) > MAX_RECORDS:
                    raise NormalizationValidationError(
                        “Maximum record count exceeded.”
                    )

    except OSError as exc:
        raise NormalizationValidationError(
            f”Unable to read CSV: {exc}”
        ) from exc

    return records


def validate_identifier(value: str) -> str:
    if not re.fullmatch(
        r”[A-Za-z_][A-Za-z0-9_]*”,
        value,
    ):
        raise NormalizationValidationError(
            f”Invalid SQLite identifier: {value!r}”
        )

    return value


def load_sqlite_records(
    path: Path,
    table: str,
) -> list[dict]:
    validate_identifier(table)

    connection = None

    try:
        connection = sqlite3.connect(
            path.resolve().as_uri() + “?mode=ro”,
            uri=True,
        )

        connection.row_factory = sqlite3.Row

        records = connection.execute(
            f’SELECT * FROM “{table}”’
        ).fetchall()

        if len(records) > MAX_RECORDS:
            raise NormalizationValidationError(
                “Maximum record count exceeded.”
            )

        return [
            dict(record)
            for record in records
        ]

    except sqlite3.Error as exc:
        raise NormalizationExecutionError(
            f”SQLite read failed: {exc}”
        ) from exc

    finally:
        if connection is not None:
            connection.close()


def load_records(
    source: Path,
    source_table: Optional[str] = None,
) -> tuple[list[dict], Any]:
    extension = source.suffix.lower()

    if extension == “.json”:
        return load_json_records(source)

    if extension in {“.jsonl”, “.ndjson”}:
        return load_jsonl_records(source), “jsonl”

    if extension == “.csv”:
        return load_csv_records(source), “csv”

    if extension in {“.db”, “.sqlite”, “.sqlite3”}:
        if not source_table:
            raise NormalizationValidationError(
                “SQLite input requires —source-table.”
            )

        return load_sqlite_records(
            source,
            source_table,
        ), “sqlite”

    raise NormalizationValidationError(
        f”Unsupported source format: {extension}”
    )


def normalize_text(
    value: str,
    unicode_form: str,
    case_mode: str,
    collapse_whitespace: bool,
) -> str:
    “””Normalize Unicode, whitespace and case.”””

    value = unicodedata.normalize(
        unicode_form,
        value,
    )

    value = value.strip()

    if collapse_whitespace:
        value = re.sub(
            r”\s+”,
            “ “,
            value,
        )

    if case_mode == “lower”:
        value = value.lower()

    elif case_mode == “upper”:
        value = value.upper()

    elif case_mode == “casefold”:
        value = value.casefold()

    elif case_mode == “title”:
        value = value.title()

    return value


def normalize_email(value: Any) -> Any:
    if not isinstance(value, str):
        return value

    email = value.strip().casefold()

    if not email:
        return None

    # Basic format validation. This intentionally does not
    # attempt full RFC email-address validation.
    if not re.fullmatch(
        r”[^@\s]+@[^@\s]+\.[^@\s]+”,
        email,
    ):
        return value.strip()

    return email


def normalize_phone(value: Any) -> Any:
    if not isinstance(value, str):
        return value

    value = value.strip()

    if not value:
        return None

    # Retain digits and a single leading plus sign.
    digits = re.sub(
        r”\D”,
        “”,
        value,
    )

    if not digits:
        return None

    return (
        “+”
        if value.startswith(“+”)
        else “”
    ) + digits


def normalize_date(
    value: Any,
    input_format: Optional[str],
) -> Any:
    if not isinstance(value, str):
        return value

    value = value.strip()

    if not value:
        return None

    formats = []

    if input_format:
        formats.append(input_format)

    formats.extend([
        “%Y-%m-%d”,
        “%d-%m-%Y”,
        “%d/%m/%Y”,
        “%Y/%m/%d”,
        “%Y-%m-%d %H:%M:%S”,
        “%Y-%m-%dT%H:%M:%S”,
    ])

    for fmt in formats:
        try:
            parsed = datetime.strptime(
                value,
                fmt,
            )

            return parsed.date().isoformat()

        except ValueError:
            continue

    try:
        return date.fromisoformat(value).isoformat()
    except ValueError:
        return value


def normalize_value(
    value: Any,
    field: str,
    args: argparse.Namespace,
    statistics: dict[str, int],
) -> Any:
    “””Normalize an individual data value.”””

    if value is None:
        statistics[“null_values”] += 1
        return None

    if isinstance(value, str):
        original = value

        value = normalize_text(
            value,
            unicode_form=args.unicode_form,
            case_mode=args.normalize_case,
            collapse_whitespace=not args.keep_whitespace,
        )

        if args.null-empty and value.casefold() in NULL_VALUES:
            statistics[“null_values”] += 1
            return None

        if value != original:
            statistics[“values_changed”] += 1

        if field in args.email_fields:
            normalized = normalize_email(value)

        elif field in args.phone_fields:
            normalized = normalize_phone(value)

        elif field in args.date_fields:
            normalized = normalize_date(
                value,
                args.date_format,
            )

        else:
            normalized = value

        if normalized != value:
            statistics[“values_changed”] += 1

        return normalized

    if isinstance(value, list):
        return [
            normalize_value(
                item,
                field,
                args,
                statistics,
            )
            for item in value
        ]

    if isinstance(value, dict):
        return {
            key: normalize_value(
                item,
                key,
                args,
                statistics,
            )
            for key, item in value.items()
        }

    return value


def normalize_records(
    records: list[dict],
    args: argparse.Namespace,
) -> tuple[list[dict], dict[str, int]]:
    statistics = {
        “records_processed”: 0,
        “values_changed”: 0,
        “null_values”: 0,
        “records_changed”: 0,
    }

    output = []

    for record in records:
        normalized = {}

        for field, value in record.items():
            normalized[field] = normalize_value(
                value,
                field,
                args,
                statistics,
            )

        statistics[“records_processed”] += 1

        if normalized != record:
            statistics[“records_changed”] += 1

        output.append(normalized)

    return output, statistics


def deduplicate_records(
    records: list[dict],
) -> tuple[list[dict], int]:
    seen = set()
    unique = []
    duplicates = 0

    for record in records:
        fingerprint = hashlib.sha256(
            json.dumps(
                record,
                sort_keys=True,
                ensure_ascii=False,
                separators=(“,”, “:”),
                default=str,
            ).encode(“utf-8”)
        ).hexdigest()

        if fingerprint in seen:
            duplicates += 1
            continue

        seen.add(fingerprint)
        unique.append(record)

    return unique, duplicates


def validate_required_fields(
    records: list[dict],
    fields: Sequence[str],
) -> list[dict]:
    errors = []

    for index, record in enumerate(records, start=1):
        for field in fields:
            value = record.get(field)

            if (
                value is None
                or (
                    isinstance(value, str)
                    and not value.strip()
                )
            ):
                errors.append({
                    “record”: index,
                    “field”: field,
                    “error”: “Required field is empty or missing.”,
                })

    return errors


def create_backup(path: Path) -> Optional[Path]:
    “””Create a timestamped backup of an existing output file.”””

    if not path.exists():
        return None

    if path.is_symlink():
        raise NormalizationExecutionError(
            “Refusing to back up a symbolic link.”
        )

    timestamp = datetime.now(
        timezone.utc
    ).strftime(“%Y%m%dT%H%M%SZ”)

    backup = path.with_name(
        f”{path.stem}.{timestamp}.backup{path.suffix}”
    )

    if backup.exists() or backup.is_symlink():
        raise NormalizationExecutionError(
            “Backup destination already exists.”
        )

    shutil.copy2(
        path,
        backup,
    )

    return backup


def atomic_write(
    destination: Path,
    content: bytes,
) -> None:
    if destination.is_symlink():
        raise NormalizationExecutionError(
            “Refusing to overwrite symbolic link.”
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
            raise NormalizationExecutionError(
                “Destination became a symbolic link.”
            )

        os.replace(
            temporary,
            destination,
        )

    except OSError as exc:
        raise NormalizationExecutionError(
            f”Unable to write output: {exc}”
        ) from exc

    finally:
        temporary.unlink(missing_ok=True)


def serialize_json(
    records: list[dict],
    structure: Any,
) -> bytes:
    if structure == “object”:
        data = {“records”: records}
    else:
        data = records

    return (
        json.dumps(
            data,
            indent=2,
            ensure_ascii=False,
            default=str,
        ) + “\n”
    ).encode(“utf-8”)


def serialize_jsonl(
    records: list[dict],
) -> bytes:
    lines = [
        json.dumps(
            record,
            ensure_ascii=False,
            default=str,
        )
        for record in records
    ]

    return (
        “\n”.join(lines) + “\n”
        if lines
        else “”
    ).encode(“utf-8”)


def serialize_csv(
    records: list[dict],
) -> bytes:
    if not records:
        return b””

    columns = list(records[0].keys())

    if any(
        set(record.keys()) != set(columns)
        for record in records
    ):
        raise NormalizationValidationError(
            “CSV records must have identical columns.”
        )

    import io

    buffer = io.StringIO(newline=“”)

    writer = csv.DictWriter(
        buffer,
        fieldnames=columns,
        extrasaction=“raise”,
    )

    writer.writeheader()

    for record in records:
        writer.writerow({
            key: (
                json.dumps(value, ensure_ascii=False)
                if isinstance(value, (dict, list))
                else value
            )
            for key, value in record.items()
        })

    return buffer.getvalue().encode(“utf-8-sig”)


def serialize_output(
    records: list[dict],
    output: Path,
    structure: Any,
) -> bytes:
    extension = output.suffix.lower()

    if extension == “.json”:
        return serialize_json(
            records,
            structure,
        )

    if extension in {“.jsonl”, “.ndjson”}:
        return serialize_jsonl(records)

    if extension == “.csv”:
        return serialize_csv(records)

    raise NormalizationValidationError(
        “Output must use .json, .jsonl, .ndjson or .csv.”
    )


def build_report(
    source: Path,
    output: Path,
    source_hash: str,
    output_hash: Optional[str],
    statistics: dict[str, int],
    duplicates: int,
    validation_errors: list[dict],
    dry_run: bool,
) -> dict:
    return {
        “metadata”: {
            “application”: APP_NAME,
            “script”: “normalize_data.py”,
            “version”: VERSION,
            “generated_at”: utc_now(),
        },
        “source”: {
            “filename”: source.name,
            “sha256”: source_hash,
            “size_bytes”: source.stat().st_size,
        },
        “output”: {
            “filename”: output.name,
            “sha256”: output_hash,
            “format”: output.suffix.lower(),
        },
        “summary”: {
            **statistics,
            “duplicates_removed”: duplicates,
            “validation_errors”: len(validation_errors),
            “dry_run”: dry_run,
        },
        “validation_errors”: validation_errors,
    }


def write_report(
    report: dict,
    destination: Path,
) -> None:
    content = (
        json.dumps(
            report,
            indent=2,
            ensure_ascii=False,
            default=str,
        ) + “\n”
    ).encode(“utf-8”)

    if len(content) > MAX_REPORT_BYTES:
        raise NormalizationExecutionError(
            “Report exceeds maximum permitted size.”
        )

    atomic_write(
        destination,
        content,
    )


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            “Normalize MedOrbits Global datasets.”
        )
    )

    parser.add_argument(
        “—source”,
        required=True,
        help=“Source data file.”,
    )

    parser.add_argument(
        “—output”,
        required=True,
        help=“Normalized output file.”,
    )

    parser.add_argument(
        “—source-table”,
        help=“SQLite source table.”,
    )

    parser.add_argument(
        “—unicode-form”,
        choices=[“NFC”, “NFD”, “NFKC”, “NFKD”],
        default=“NFC”,
    )

    parser.add_argument(
        “—normalize-case”,
        choices=[
            “none”,
            “lower”,
            “upper”,
            “casefold”,
            “title”,
        ],
        default=“none”,
    )

    parser.add_argument(
        “—email-fields”,
        nargs=“*”,
        default=[],
    )

    parser.add_argument(
        “—phone-fields”,
        nargs=“*”,
        default=[],
    )

    parser.add_argument(
        “—date-fields”,
        nargs=“*”,
        default=[],
    )

    parser.add_argument(
        “—date-format”,
        help=“Expected input date format.”,
    )

    parser.add_argument(
        “—required-fields”,
        nargs=“*”,
        default=[],
    )

    parser.add_argument(
        “—null-empty”,
        action=“store_true”,
        help=“Convert configured null-like strings to None.”,
    )

    parser.add_argument(
        “—keep-whitespace”,
        action=“store_true”,
        help=“Do not collapse internal whitespace.”,
    )

    parser.add_argument(
        “—no-deduplicate”,
        action=“store_true”,
    )

    parser.add_argument(
        “—no-backup”,
        action=“store_true”,
    )

    parser.add_argument(
        “—report”,
        help=“Optional JSON report path.”,
    )

    parser.add_argument(
        “—max-bytes”,
        type=int,
        default=MAX_SOURCE_BYTES,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Fail if required-field validation errors exist.”,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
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

        output = Path(
            args.output
        ).expanduser().resolve()

        validate_source(
            source,
            args.max_bytes,
        )

        if source == output:
            raise NormalizationValidationError(
                “Source and output must be different files.”
            )

        if output.exists() and output.is_dir():
            raise NormalizationValidationError(
                “Output path must be a file.”
            )

        if output.is_symlink():
            raise NormalizationValidationError(
                “Output cannot be a symbolic link.”
            )

        if output.suffix.lower() not in {
            “.json”,
            “.jsonl”,
            “.ndjson”,
            “.csv”,
        }:
            raise NormalizationValidationError(
                “Unsupported output format.”
            )

        source_hash = sha256_file(source)

        records, structure = load_records(
            source,
            args.source_table,
        )

        normalized, statistics = normalize_records(
            records,
            args,
        )

        duplicates = 0

        if not args.no_deduplicate:
            normalized, duplicates = deduplicate_records(
                normalized
            )

        validation_errors = validate_required_fields(
            normalized,
            args.required_fields,
        )

        if validation_errors and args.strict:
            raise NormalizationValidationError(
                f”Strict validation failed: “
                f”{len(validation_errors)} errors.”
            )

        content = serialize_output(
            normalized,
            output,
            structure,
        )

        output_hash = hashlib.sha256(
            content
        ).hexdigest()

        report = build_report(
            source=source,
            output=output,
            source_hash=source_hash,
            output_hash=(
                None if args.dry_run else output_hash
            ),
            statistics=statistics,
            duplicates=duplicates,
            validation_errors=validation_errors,
            dry_run=args.dry_run,
        )

        LOGGER.info(
            “Records processed: %d”,
            statistics[“records_processed”],
        )

        LOGGER.info(
            “Records changed: %d”,
            statistics[“records_changed”],
        )

        LOGGER.info(
            “Values changed: %d”,
            statistics[“values_changed”],
        )

        LOGGER.info(
            “Duplicates removed: %d”,
            duplicates,
        )

        LOGGER.info(
            “Validation errors: %d”,
            len(validation_errors),
        )

        if args.dry_run:
            LOGGER.info(
                “Dry run completed. No output file written.”
            )

        else:
            if output.exists() and not args.no_backup:
                backup = create_backup(output)

                if backup:
                    LOGGER.info(
                        “Output backup created: %s”,
                        backup,
                    )

            atomic_write(
                output,
                content,
            )

            LOGGER.info(
                “Normalized dataset written: %s”,
                output,
            )

        if args.report:
            report_path = Path(
                args.report
            ).expanduser().resolve()

            write_report(
                report,
                report_path,
            )

            LOGGER.info(
                “Report written: %s”,
                report_path,
            )

        print(“\nMEDORBITS DATA NORMALIZATION SUMMARY”)
        print(“=“ * 48)

        for key, value in report[“summary”].items():
            print(
                f”{key.replace(‘_’, ‘ ‘).title():<26}: {value}”
            )

        return 1 if validation_errors else 0

    except (
        NormalizationError,
        OSError,
        ValueError,
        sqlite3.Error,
    ) as exc:
        LOGGER.error(
            “Normalization failed: %s”,
            exc,
        )
        return 2


if __name__ == “__main__”:
    try:
        sys.exit(main())

    except KeyboardInterrupt:
        LOGGER.warning(
            “Normalization interrupted.”
        )
        sys.exit(130)
