#!/usr/bin/env python3
“””
MedOrbits Global — Data Validation Engine
==========================================

Features:
- JSON, JSONL, NDJSON and CSV validation.
- SQLite table validation.
- Configurable JSON schema.
- Required-field validation.
- Data type validation.
- Email and phone format checks.
- Date validation.
- Numeric range validation.
- String length validation.
- Unique-field validation.
- Duplicate-record detection.
- Foreign-key validation.
- Unknown-field detection.
- Null and empty-value checks.
- JSON and CSV reports.
- Strict mode.
- Dry-run support.
- SHA-256 source checksum.
- Bounded input processing.

Python: 3.9+
Dependencies: Python standard library only.

Examples:

    python src/python/scripts/validate_data.py \
        —source data/staging/colleges.json

    python src/python/scripts/validate_data.py \
        —source data/staging/students.csv \
        —schema config/schemas/students.json

    python src/python/scripts/validate_data.py \
        —source data/medorbits.db \
        —table colleges

    python src/python/scripts/validate_data.py \
        —source data/staging/courses.json \
        —required-fields id name state \
        —unique-fields id \
        —strict

Schema example:

{
  “fields”: {
    “id”: {
      “type”: “string”,
      “required”: true,
      “unique”: true
    },
    “name”: {
      “type”: “string”,
      “required”: true,
      “min_length”: 2,
      “max_length”: 200
    },
    “email”: {
      “type”: “email”,
      “required”: false
    },
    “fee”: {
      “type”: “number”,
      “minimum”: 0
    }
  },
  “allow_unknown_fields”: false
}
“””

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import logging
import re
import sqlite3
import sys

from collections import Counter
from datetime import date, datetime
from pathlib import Path
from typing import Any, Optional, Sequence


LOGGER = logging.getLogger(“medorbits.validate_data”)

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
MAX_SCHEMA_BYTES = 5 * 1024 * 1024
MAX_ISSUES = 100_000

IDENTIFIER_PATTERN = re.compile(
    r”^[A-Za-z_][A-Za-z0-9_]*$”
)

EMAIL_PATTERN = re.compile(
    r”^[^@\s]+@[^@\s]+\.[^@\s]+$”
)

PHONE_PATTERN = re.compile(
    r”^\+?[0-9]{7,15}$”
)

SUPPORTED_TYPES = {
    “string”,
    “integer”,
    “number”,
    “float”,
    “boolean”,
    “date”,
    “datetime”,
    “email”,
    “phone”,
    “array”,
    “object”,
    “null”,
    “any”,
}


class DataValidationError(Exception):
    “””Base validation exception.”””


class DataSourceError(DataValidationError):
    “””Invalid or inaccessible source data.”””


class SchemaError(DataValidationError):
    “””Invalid validation schema.”””


def configure_logging(verbose: bool = False) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format=“%(asctime)s | %(levelname)s | %(message)s”,
    )


def utc_now() -> str:
    return datetime.now().astimezone().isoformat()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open(“rb”) as handle:
        for chunk in iter(
            lambda: handle.read(1024 * 1024),
            b””,
        ):
            digest.update(chunk)

    return digest.hexdigest()


def validate_regular_file(
    path: Path,
    label: str,
    max_bytes: int,
) -> None:
    if path.is_symlink():
        raise DataSourceError(
            f”{label} cannot be a symbolic link.”
        )

    if not path.is_file():
        raise DataSourceError(
            f”{label} does not exist: {path}”
        )

    if path.stat().st_size > max_bytes:
        raise DataSourceError(
            f”{label} exceeds the size limit.”
        )


def validate_identifier(value: str) -> str:
    if not IDENTIFIER_PATTERN.fullmatch(value):
        raise DataSourceError(
            f”Invalid SQLite identifier: {value!r}”
        )

    return value


def load_json_records(path: Path) -> list[dict[str, Any]]:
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
        raise DataSourceError(
            f”Unable to parse JSON: {exc}”
        ) from exc

    if isinstance(data, list):
        records = data

    elif isinstance(data, dict):
        records = data.get(“records”)

        if not isinstance(records, list):
            raise DataSourceError(
                “JSON object must contain a records array.”
            )

    else:
        raise DataSourceError(
            “JSON root must be an array or records object.”
        )

    if len(records) > MAX_RECORDS:
        raise DataSourceError(
            “Maximum record count exceeded.”
        )

    for index, record in enumerate(records, start=1):
        if not isinstance(record, dict):
            raise DataSourceError(
                f”Record {index} must be an object.”
            )

    return records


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
                    record = json.loads(line)

                except json.JSONDecodeError as exc:
                    raise DataSourceError(
                        f”Invalid JSONL at line {line_number}: {exc}”
                    ) from exc

                if not isinstance(record, dict):
                    raise DataSourceError(
                        f”Line {line_number} must contain an object.”
                    )

                records.append(record)

                if len(records) > MAX_RECORDS:
                    raise DataSourceError(
                        “Maximum record count exceeded.”
                    )

    except OSError as exc:
        raise DataSourceError(
            f”Unable to read JSONL: {exc}”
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
                raise DataSourceError(
                    “CSV must contain a header row.”
                )

            headers = [
                field.strip()
                for field in reader.fieldnames
                if field
            ]

            if (
                not all(headers)
                or len(headers) != len(set(headers))
            ):
                raise DataSourceError(
                    “CSV contains empty or duplicate column names.”
                )

            for row_number, row in enumerate(reader, start=2):
                if None in row:
                    raise DataSourceError(
                        f”Extra CSV fields at row {row_number}.”
                    )

                records.append({
                    key.strip(): value
                    for key, value in row.items()
                    if key is not None
                })

                if len(records) > MAX_RECORDS:
                    raise DataSourceError(
                        “Maximum record count exceeded.”
                    )

    except OSError as exc:
        raise DataSourceError(
            f”Unable to read CSV: {exc}”
        ) from exc

    return records


def load_sqlite_records(
    path: Path,
    table: str,
) -> list[dict[str, Any]]:
    validate_identifier(table)

    connection = None

    try:
        connection = sqlite3.connect(
            path.resolve().as_uri() + “?mode=ro”,
            uri=True,
        )

        connection.row_factory = sqlite3.Row

        cursor = connection.execute(
            f’SELECT * FROM “{table}”’
        )

        records = [
            dict(row)
            for row in cursor.fetchall()
        ]

        if len(records) > MAX_RECORDS:
            raise DataSourceError(
                “Maximum record count exceeded.”
            )

        return records

    except sqlite3.Error as exc:
        raise DataSourceError(
            f”SQLite read failed: {exc}”
        ) from exc

    finally:
        if connection is not None:
            connection.close()


def load_records(
    source: Path,
    table: Optional[str] = None,
) -> list[dict[str, Any]]:
    extension = source.suffix.lower()

    if extension == “.json”:
        return load_json_records(source)

    if extension in {“.jsonl”, “.ndjson”}:
        return load_jsonl_records(source)

    if extension == “.csv”:
        return load_csv_records(source)

    if extension in {“.db”, “.sqlite”, “.sqlite3”}:
        if not table:
            raise DataSourceError(
                “SQLite input requires —table.”
            )

        return load_sqlite_records(
            source,
            table,
        )

    raise DataSourceError(
        f”Unsupported source format: {extension}”
    )


def load_schema(path: Optional[Path]) -> dict[str, Any]:
    if path is None:
        return {}

    validate_regular_file(
        path,
        “Schema”,
        MAX_SCHEMA_BYTES,
    )

    try:
        with path.open(
            “r”,
            encoding=“utf-8”,
        ) as handle:
            schema = json.load(handle)

    except (
        OSError,
        UnicodeError,
        json.JSONDecodeError,
    ) as exc:
        raise SchemaError(
            f”Unable to read schema: {exc}”
        ) from exc

    if not isinstance(schema, dict):
        raise SchemaError(
            “Schema root must be a JSON object.”
        )

    fields = schema.get(“fields”, {})

    if not isinstance(fields, dict):
        raise SchemaError(
            “Schema fields must be an object.”
        )

    for field, rules in fields.items():
        if not isinstance(field, str) or not isinstance(rules, dict):
            raise SchemaError(
                “Each schema field must have an object definition.”
            )

        expected_type = rules.get(“type”, “any”)

        if expected_type not in SUPPORTED_TYPES:
            raise SchemaError(
                f”Unsupported type for {field}: {expected_type}”
            )

        if “enum” in rules and not isinstance(rules[“enum”], list):
            raise SchemaError(
                f”Enum for {field} must be an array.”
            )

        if “minimum” in rules and “maximum” in rules:
            if rules[“minimum”] > rules[“maximum”]:
                raise SchemaError(
                    f”Invalid numeric range for {field}.”
                )

        for key in (“min_length”, “max_length”):
            if key in rules:
                if (
                    not isinstance(rules[key], int)
                    or isinstance(rules[key], bool)
                    or rules[key] < 0
                ):
                    raise SchemaError(
                        f”Invalid {key} for {field}.”
                    )

    return schema


def is_integer(value: Any) -> bool:
    return (
        isinstance(value, int)
        and not isinstance(value, bool)
    )


def matches_type(
    value: Any,
    expected_type: str,
) -> bool:
    if expected_type == “any”:
        return True

    if expected_type == “string”:
        return isinstance(value, str)

    if expected_type == “integer”:
        return is_integer(value)

    if expected_type in {“number”, “float”}:
        return (
            isinstance(value, (int, float))
            and not isinstance(value, bool)
        )

    if expected_type == “boolean”:
        return isinstance(value, bool)

    if expected_type == “array”:
        return isinstance(value, list)

    if expected_type == “object”:
        return isinstance(value, dict)

    if expected_type == “null”:
        return value is None

    if expected_type == “email”:
        return (
            isinstance(value, str)
            and bool(EMAIL_PATTERN.fullmatch(value.strip()))
        )

    if expected_type == “phone”:
        return (
            isinstance(value, str)
            and bool(PHONE_PATTERN.fullmatch(value.strip()))
        )

    if expected_type == “date”:
        if not isinstance(value, str):
            return False

        try:
            date.fromisoformat(value)
            return True
        except ValueError:
            return False

    if expected_type == “datetime”:
        if not isinstance(value, str):
            return False

        try:
            datetime.fromisoformat(
                value.replace(“Z”, “+00:00”)
            )
            return True
        except ValueError:
            return False

    return False


def add_issue(
    issues: list[dict[str, Any]],
    record_number: Optional[int],
    field: Optional[str],
    code: str,
    message: str,
    severity: str = “error”,
) -> None:
    if len(issues) >= MAX_ISSUES:
        return

    issues.append({
        “record”: record_number,
        “field”: field,
        “code”: code,
        “severity”: severity,
        “message”: message,
    })


def validate_field(
    value: Any,
    field: str,
    rules: dict[str, Any],
    record_number: int,
    issues: list[dict[str, Any]],
) -> None:
    required = rules.get(“required”, False)

    if not isinstance(required, bool):
        add_issue(
            issues,
            record_number,
            field,
            “SCHEMA_REQUIRED_INVALID”,
            “Schema required setting must be boolean.”,
        )
        return

    if value is None:
        if required:
            add_issue(
                issues,
                record_number,
                field,
                “FIELD_REQUIRED”,
                “Required field is null.”,
            )
        return

    if (
        isinstance(value, str)
        and not value.strip()
    ):
        if required:
            add_issue(
                issues,
                record_number,
                field,
                “FIELD_EMPTY”,
                “Required field is empty.”,
            )
        return

    expected_type = rules.get(
        “type”,
        “any”,
    )

    if not matches_type(value, expected_type):
        add_issue(
            issues,
            record_number,
            field,
            “TYPE_MISMATCH”,
            f”Expected {expected_type}, received {type(value).__name__}.”,
        )
        return

    if isinstance(value, str):
        minimum = rules.get(“min_length”)
        maximum = rules.get(“max_length”)

        if minimum is not None and len(value) < minimum:
            add_issue(
                issues,
                record_number,
                field,
                “MIN_LENGTH”,
                f”Minimum length is {minimum}.”,
            )

        if maximum is not None and len(value) > maximum:
            add_issue(
                issues,
                record_number,
                field,
                “MAX_LENGTH”,
                f”Maximum length is {maximum}.”,
            )

        pattern = rules.get(“pattern”)

        if pattern is not None:
            try:
                valid = re.fullmatch(
                    pattern,
                    value,
                ) is not None

            except re.error:
                add_issue(
                    issues,
                    record_number,
                    field,
                    “SCHEMA_PATTERN_INVALID”,
                    “Schema contains an invalid regular expression.”,
                )
                return

            if not valid:
                add_issue(
                    issues,
                    record_number,
                    field,
                    “PATTERN_MISMATCH”,
                    “Value does not match the required pattern.”,
                )

    if isinstance(value, (int, float)) and not isinstance(value, bool):
        minimum = rules.get(“minimum”)
        maximum = rules.get(“maximum”)

        if minimum is not None and value < minimum:
            add_issue(
                issues,
                record_number,
                field,
                “BELOW_MINIMUM”,
                f”Value must be at least {minimum}.”,
            )

        if maximum is not None and value > maximum:
            add_issue(
                issues,
                record_number,
                field,
                “ABOVE_MAXIMUM”,
                f”Value must not exceed {maximum}.”,
            )

    if “enum” in rules:
        if value not in rules[“enum”]:
            add_issue(
                issues,
                record_number,
                field,
                “ENUM_INVALID”,
                “Value is not in the allowed values.”,
            )


def canonical_record(record: dict[str, Any]) -> str:
    return json.dumps(
        record,
        sort_keys=True,
        ensure_ascii=False,
        separators=(“,”, “:”),
        default=str,
    )


def validate_unique_fields(
    records: list[dict[str, Any]],
    unique_fields: Sequence[str],
    issues: list[dict[str, Any]],
) -> None:
    “””Detect repeated non-null values for selected fields.”””

    for field in unique_fields:
        seen = {}

        for index, record in enumerate(records, start=1):
            value = record.get(field)

            if value is None:
                continue

            key = canonical_record({
                “value”: value,
            })

            if key in seen:
                add_issue(
                    issues,
                    index,
                    field,
                    “DUPLICATE_VALUE”,
                    f”Value duplicates record {seen[key]}.”,
                )
            else:
                seen[key] = index


def validate_duplicate_records(
    records: list[dict[str, Any]],
    issues: list[dict[str, Any]],
) -> None:
    seen = {}

    for index, record in enumerate(records, start=1):
        fingerprint = hashlib.sha256(
            canonical_record(record).encode(“utf-8”)
        ).hexdigest()

        if fingerprint in seen:
            add_issue(
                issues,
                index,
                None,
                “DUPLICATE_RECORD”,
                f”Record duplicates record {seen[fingerprint]}.”,
                severity=“warning”,
            )
        else:
            seen[fingerprint] = index


def validate_foreign_keys(
    records: list[dict[str, Any]],
    schema: dict[str, Any],
    issues: list[dict[str, Any]],
) -> None:
    “””
    Validate references against allowed_values.

    Example:
        “state”: {
            “type”: “string”,
            “allowed_values”: [“Assam”, “West Bengal”]
        }
    “””

    fields = schema.get(“fields”, {})

    for field, rules in fields.items():
        allowed = rules.get(“allowed_values”)

        if allowed is None:
            continue

        if not isinstance(allowed, list):
            add_issue(
                issues,
                None,
                field,
                “SCHEMA_ALLOWED_VALUES_INVALID”,
                “allowed_values must be an array.”,
            )
            continue

        allowed_values = {
            canonical_record({“value”: value})
            for value in allowed
        }

        for index, record in enumerate(records, start=1):
            value = record.get(field)

            if value is None:
                continue

            if canonical_record({“value”: value}) not in allowed_values:
                add_issue(
                    issues,
                    index,
                    field,
                    “REFERENCE_INVALID”,
                    “Value is not in the configured reference list.”,
                )


def validate_records(
    records: list[dict[str, Any]],
    schema: dict[str, Any],
    required_fields: Sequence[str],
    unique_fields: Sequence[str],
    allow_unknown_fields: bool,
) -> list[dict[str, Any]]:
    issues = []

    fields = schema.get(
        “fields”,
        {},
    )

    schema_allow_unknown = schema.get(
        “allow_unknown_fields”,
        allow_unknown_fields,
    )

    if not isinstance(schema_allow_unknown, bool):
        raise SchemaError(
            “allow_unknown_fields must be boolean.”
        )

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
                add_issue(
                    issues,
                    index,
                    field,
                    “FIELD_REQUIRED”,
                    “Required field is missing or empty.”,
                )

        for field, rules in fields.items():
            if field not in record:
                if rules.get(“required”, False):
                    add_issue(
                        issues,
                        index,
                        field,
                        “FIELD_MISSING”,
                        “Required field is missing.”,
                    )
                continue

            validate_field(
                value=record[field],
                field=field,
                rules=rules,
                record_number=index,
                issues=issues,
            )

        if not schema_allow_unknown:
            for field in record:
                if field not in fields:
                    add_issue(
                        issues,
                        index,
                        field,
                        “UNKNOWN_FIELD”,
                        “Field is not defined in the schema.”,
                        severity=“warning”,
                    )

    validate_unique_fields(
        records,
        unique_fields,
        issues,
    )

    schema_unique_fields = [
        field
        for field, rules in fields.items()
        if rules.get(“unique”) is True
    ]

    validate_unique_fields(
        records,
        schema_unique_fields,
        issues,
    )

    validate_duplicate_records(
        records,
        issues,
    )

    validate_foreign_keys(
        records,
        schema,
        issues,
    )

    return issues


def build_report(
    source: Path,
    records: list[dict[str, Any]],
    issues: list[dict[str, Any]],
) -> dict[str, Any]:
    counts = Counter(
        issue[“severity”]
        for issue in issues
    )

    code_counts = Counter(
        issue[“code”]
        for issue in issues
    )

    return {
        “metadata”: {
            “application”: APP_NAME,
            “script”: “validate_data.py”,
            “version”: VERSION,
            “generated_at”: utc_now(),
        },
        “source”: {
            “filename”: source.name,
            “format”: source.suffix.lower(),
            “size_bytes”: source.stat().st_size,
            “sha256”: sha256_file(source),
        },
        “summary”: {
            “records_checked”: len(records),
            “total_issues”: len(issues),
            “errors”: counts.get(“error”, 0),
            “warnings”: counts.get(“warning”, 0),
            “information”: counts.get(“info”, 0),
            “valid”: counts.get(“error”, 0) == 0,
            “issue_codes”: dict(code_counts),
            “issues_truncated”: len(issues) >= MAX_ISSUES,
        },
        “issues”: issues,
    }


def write_json_report(
    report: dict[str, Any],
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

    write_atomic(
        destination,
        content,
    )


def write_csv_report(
    report: dict[str, Any],
    destination: Path,
) -> None:
    import io

    buffer = io.StringIO(newline=“”)

    columns = [
        “record”,
        “field”,
        “code”,
        “severity”,
        “message”,
    ]

    writer = csv.DictWriter(
        buffer,
        fieldnames=columns,
    )

    writer.writeheader()
    writer.writerows(
        report[“issues”]
    )

    write_atomic(
        destination,
        buffer.getvalue().encode(“utf-8-sig”),
    )


def write_atomic(
    destination: Path,
    content: bytes,
) -> None:
    if destination.is_symlink():
        raise DataValidationError(
            “Report destination cannot be a symbolic link.”
        )

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    import os
    import tempfile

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
            raise DataValidationError(
                “Report destination became a symbolic link.”
            )

        os.replace(
            temporary,
            destination,
        )

    finally:
        temporary.unlink(missing_ok=True)


def print_summary(report: dict[str, Any]) -> None:
    summary = report[“summary”]

    print(“\nMEDORBITS DATA VALIDATION REPORT”)
    print(“=“ * 48)

    print(
        f”Records checked:    {summary[‘records_checked’]}”
    )

    print(
        f”Total issues:        {summary[‘total_issues’]}”
    )

    print(
        f”Errors:              {summary[‘errors’]}”
    )

    print(
        f”Warnings:            {summary[‘warnings’]}”
    )

    print(
        f”Valid:               {summary[‘valid’]}”
    )

    if report[“issues”]:
        print(“\nFirst validation issues:”)

        for issue in report[“issues”][:20]:
            record = issue[“record”] or “-“
            field = issue[“field”] or “-“

            print(
                f”[{issue[‘severity’].upper()}] “
                f”Record {record}, {field}: “
                f”{issue[‘message’]}”
            )


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            “Validate MedOrbits Global datasets.”
        )
    )

    parser.add_argument(
        “—source”,
        required=True,
        help=“JSON, JSONL, CSV or SQLite source.”,
    )

    parser.add_argument(
        “—table”,
        help=“SQLite source table.”,
    )

    parser.add_argument(
        “—schema”,
        help=“Optional JSON validation schema.”,
    )

    parser.add_argument(
        “—required-fields”,
        nargs=“*”,
        default=[],
    )

    parser.add_argument(
        “—unique-fields”,
        nargs=“*”,
        default=[],
    )

    parser.add_argument(
        “—allow-unknown-fields”,
        action=“store_true”,
        help=“Allow fields not declared in the schema.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Treat warnings as validation failures.”,
    )

    parser.add_argument(
        “—format”,
        choices=[“console”, “json”, “csv”],
        default=“console”,
    )

    parser.add_argument(
        “—output”,
        help=“Optional report output path.”,
    )

    parser.add_argument(
        “—max-bytes”,
        type=int,
        default=MAX_SOURCE_BYTES,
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

        validate_regular_file(
            source,
            “Source”,
            args.max_bytes,
        )

        schema_path = (
            Path(args.schema).expanduser().resolve()
            if args.schema
            else None
        )

        schema = load_schema(
            schema_path
        )

        records = load_records(
            source,
            args.table,
        )

        issues = validate_records(
            records=records,
            schema=schema,
            required_fields=args.required_fields,
            unique_fields=args.unique_fields,
            allow_unknown_fields=args.allow_unknown_fields,
        )

        report = build_report(
            source,
            records,
            issues,
        )

        print_summary(report)

        if args.format in {“json”, “csv”}:
            if not args.output:
                parser.error(
                    “—output is required for JSON and CSV reports.”
                )

            output = Path(
                args.output
            ).expanduser().resolve()

            if output == source:
                raise DataSourceError(
                    “Report output cannot overwrite the source dataset.”
                )

            if args.format == “json”:
                write_json_report(
                    report,
                    output,
                )
            else:
                write_csv_report(
                    report,
                    output,
                )

            LOGGER.info(
                “Validation report written: %s”,
                output,
            )

        errors = report[“summary”][“errors”]
        warnings = report[“summary”][“warnings”]

        if errors or (args.strict and warnings):
            LOGGER.error(
                “Data validation failed.”
            )
            return 1

        LOGGER.info(
            “Data validation completed successfully.”
        )

        return 0

    except (
        DataValidationError,
        OSError,
        ValueError,
        sqlite3.Error,
    ) as exc:
        LOGGER.error(
            “Validation failed: %s”,
            exc,
        )
        return 2


if __name__ == “__main__”:
    try:
        sys.exit(main())

    except KeyboardInterrupt:
        LOGGER.warning(
            “Validation interrupted.”
        )
        sys.exit(130)
