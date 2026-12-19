#!/usr/bin/env python3
“””
MedOrbits Global — General Data Export Engine
==============================================

Features:
- JSON, JSONL, CSV, XLSX and SQLite exports.
- Supports JSON, JSONL, CSV and SQLite input.
- Field selection and column renaming.
- Nested JSON field extraction using dot notation.
- Filtering records.
- Sorting and record limits.
- CSV formula-injection protection.
- Excel-safe cell conversion.
- Automatic backups before replacing existing exports.
- Atomic output replacement.
- SHA-256 export verification.
- JSON execution reports.
- Dry-run mode.

Python: 3.9+
Optional dependency:
    openpyxl>=3.1.2,<4.0.0

Examples:
    python src/python/scripts/export_data.py \
        —input data/students.json \
        —output reports/students.csv

    python src/python/scripts/export_data.py \
        —input data/students.json \
        —output reports/students.xlsx \
        —format xlsx

    python src/python/scripts/export_data.py \
        —input data/students.json \
        —output reports/students.json \
        —fields student_id,student_name,email

    python src/python/scripts/export_data.py \
        —input data/students.json \
        —output reports/active-students.csv \
        —where application_status=active

    python src/python/scripts/export_data.py \
        —input data/medorbits.db \
        —table students \
        —output reports/students.json \
        —format json
“””

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import logging
import os
import shutil
import sqlite3
import sys
import tempfile

from collections.abc import Mapping, Sequence
from dataclasses import asdict, dataclass
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any, Optional


LOGGER = logging.getLogger(“medorbits.export_data”)

INPUT_FORMATS = {
    “.json”,
    “.jsonl”,
    “.ndjson”,
    “.csv”,
    “.db”,
    “.sqlite”,
    “.sqlite3”,
}

OUTPUT_FORMATS = {
    “json”,
    “jsonl”,
    “csv”,
    “xlsx”,
    “sqlite”,
}

DEFAULT_MAX_FILE_SIZE = 100 * 1024 * 1024
DEFAULT_MAX_RECORDS = 500_000


class ExportDataError(Exception):
    “””Base export exception.”””


class SourceError(ExportDataError):
    “””Source data loading error.”””


class DestinationError(ExportDataError):
    “””Destination writing error.”””


class ExportValidationError(ExportDataError):
    “””Export validation error.”””


@dataclass
class ExportReport:
    generated_at: str
    source: str
    destination: str
    output_format: str
    records_read: int
    records_filtered: int
    records_exported: int
    columns_exported: int
    output_size_bytes: int
    sha256: Optional[str]
    status: str
    errors: list[str]


def configure_logging(verbose: bool = False) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format=“%(asctime)s | %(levelname)s | %(message)s”,
    )


def get_nested_value(
    record: Mapping[str, Any],
    field: str,
    default: Any = None,
) -> Any:
    “””Extract a nested dictionary field using dot notation.”””

    value: Any = record

    for part in field.split(“.”):
        if not isinstance(value, Mapping):
            return default

        if part not in value:
            return default

        value = value[part]

    return value


def set_nested_value(
    record: dict[str, Any],
    field: str,
    value: Any,
) -> None:
    “””Set a nested dictionary value using dot notation.”””

    parts = field.split(“.”)

    if not all(parts):
        raise ExportValidationError(
            f”Invalid nested field: {field}”
        )

    current = record

    for part in parts[:-1]:
        if part not in current:
            current[part] = {}

        if not isinstance(current[part], dict):
            raise ExportValidationError(
                f”Cannot create nested field ‘{field}’.”
            )

        current = current[part]

    current[parts[-1]] = value


def normalize_records(
    data: Any,
    maximum: int,
) -> list[dict[str, Any]]:
    “””Normalize source data into a list of dictionaries.”””

    if isinstance(data, Mapping):
        if isinstance(data.get(“records”), list):
            data = data[“records”]
        else:
            data = [data]

    if not isinstance(data, list):
        raise SourceError(
            “Source must contain a JSON object or array of objects.”
        )

    if len(data) > maximum:
        raise SourceError(
            f”Source exceeds maximum record count: {maximum}”
        )

    records = []

    for index, item in enumerate(data):
        if not isinstance(item, Mapping):
            raise SourceError(
                f”Record {index + 1} is not an object.”
            )

        records.append(dict(item))

    return records


def read_json(path: Path, maximum: int) -> list[dict[str, Any]]:
    try:
        with path.open(“r”, encoding=“utf-8-sig”) as handle:
            data = json.load(handle)

        return normalize_records(data, maximum)

    except (OSError, UnicodeError, json.JSONDecodeError) as exc:
        raise SourceError(
            f”Unable to read JSON: {exc}”
        ) from exc


def read_jsonl(path: Path, maximum: int) -> list[dict[str, Any]]:
    records = []

    try:
        with path.open(“r”, encoding=“utf-8-sig”) as handle:
            for line_number, line in enumerate(handle, start=1):
                if not line.strip():
                    continue

                if len(records) >= maximum:
                    raise SourceError(
                        f”Source exceeds {maximum} records.”
                    )

                try:
                    record = json.loads(line)
                except json.JSONDecodeError as exc:
                    raise SourceError(
                        f”Invalid JSON at line {line_number}: {exc}”
                    ) from exc

                if not isinstance(record, Mapping):
                    raise SourceError(
                        f”Line {line_number} must contain a JSON object.”
                    )

                records.append(dict(record))

    except OSError as exc:
        raise SourceError(
            f”Unable to read JSONL: {exc}”
        ) from exc

    return records


def read_csv(path: Path, maximum: int) -> list[dict[str, Any]]:
    try:
        with path.open(
            “r”,
            encoding=“utf-8-sig”,
            newline=“”,
        ) as handle:
            reader = csv.DictReader(handle)

            if not reader.fieldnames:
                raise SourceError(
                    “CSV source has no header row.”
                )

            records = []

            for index, row in enumerate(reader, start=1):
                if index > maximum:
                    raise SourceError(
                        f”CSV exceeds {maximum} records.”
                    )

                records.append(dict(row))

            return records

    except (OSError, UnicodeError, csv.Error) as exc:
        raise SourceError(
            f”Unable to read CSV: {exc}”
        ) from exc


def read_sqlite(
    path: Path,
    table: str,
    maximum: int,
) -> list[dict[str, Any]]:
    “””Read SQLite data through a read-only connection.”””

    if not table or “\x00” in table:
        raise SourceError(
            “A valid SQLite table name is required.”
        )

    uri = path.as_uri() + “?mode=ro”

    try:
        connection = sqlite3.connect(
            uri,
            uri=True,
        )

        connection.row_factory = sqlite3.Row

        try:
            quoted_table = ‘”’ + table.replace(‘”’, ‘””’) + ‘”’

            cursor = connection.execute(
                f”SELECT * FROM {quoted_table} LIMIT ?”,
                (maximum + 1,),
            )

            rows = cursor.fetchall()

            if len(rows) > maximum:
                raise SourceError(
                    f”SQLite result exceeds {maximum} records.”
                )

            return [
                dict(row)
                for row in rows
            ]

        finally:
            connection.close()

    except sqlite3.Error as exc:
        raise SourceError(
            f”SQLite query failed: {exc}”
        ) from exc


def load_source(
    path: Path,
    table: Optional[str] = None,
    maximum: int = DEFAULT_MAX_RECORDS,
    maximum_size: int = DEFAULT_MAX_FILE_SIZE,
) -> list[dict[str, Any]]:
    “””Load records from a supported source.”””

    if path.is_symlink():
        raise SourceError(
            “Symbolic link inputs are not supported.”
        )

    if not path.is_file():
        raise SourceError(
            f”Source file not found: {path}”
        )

    if path.stat().st_size > maximum_size:
        raise SourceError(
            f”Source exceeds size limit: {maximum_size} bytes.”
        )

    extension = path.suffix.lower()

    if extension == “.json”:
        return read_json(path, maximum)

    if extension in {“.jsonl”, “.ndjson”}:
        return read_jsonl(path, maximum)

    if extension == “.csv”:
        return read_csv(path, maximum)

    if extension in {“.db”, “.sqlite”, “.sqlite3”}:
        if not table:
            raise SourceError(
                “Use —table when exporting from SQLite.”
            )

        return read_sqlite(path, table, maximum)

    raise SourceError(
        f”Unsupported source extension: {extension}”
    )


def parse_conditions(
    conditions: Optional[Sequence[str]],
) -> list[tuple[str, str, str]]:
    “””
    Parse filters.

    Supported syntax:
        field=value
        field!=value
        field>=value
        field<=value
        field>value
        field<value
        field~value

    The ~ operator performs case-insensitive substring matching.
    “””

    operators = [“!=“, “>=“, “<=“, “=“, “>”, “<“, “~”]
    parsed = []

    for condition in conditions or []:
        match = None

        for operator in operators:
            if operator in condition:
                field, value = condition.split(operator, 1)
                match = (field.strip(), operator, value.strip())
                break

        if not match or not match[0]:
            raise ExportValidationError(
                f”Invalid filter expression: {condition}”
            )

        parsed.append(match)

    return parsed


def coerce_comparison(value: Any, expected: str) -> Any:
    “””Convert filter input to the source value’s basic type.”””

    if value is None:
        return expected

    if isinstance(value, bool):
        normalized = expected.lower()

        if normalized in {“true”, “1”, “yes”}:
            return True

        if normalized in {“false”, “0”, “no”}:
            return False

        return expected

    if isinstance(value, int) and not isinstance(value, bool):
        try:
            return int(expected)
        except ValueError:
            return expected

    if isinstance(value, float):
        try:
            return float(expected)
        except ValueError:
            return expected

    return expected


def record_matches(
    record: Mapping[str, Any],
    conditions: Sequence[tuple[str, str, str]],
) -> bool:
    “””Check whether a record satisfies every filter.”””

    for field, operator, expected in conditions:
        actual = get_nested_value(record, field)

        if operator == “=“:
            target = coerce_comparison(actual, expected)
            matched = actual == target

        elif operator == “!=“:
            target = coerce_comparison(actual, expected)
            matched = actual != target

        elif operator == “~”:
            matched = (
                actual is not None
                and expected.casefold()
                in str(actual).casefold()
            )

        elif actual is None:
            matched = False

        else:
            target = coerce_comparison(actual, expected)

            try:
                if operator == “>”:
                    matched = actual > target
                elif operator == “<“:
                    matched = actual < target
                elif operator == “>=“:
                    matched = actual >= target
                else:
                    matched = actual <= target
            except TypeError:
                matched = False

        if not matched:
            return False

    return True


def filter_records(
    records: Sequence[Mapping[str, Any]],
    conditions: Sequence[tuple[str, str, str]],
) -> list[dict[str, Any]]:
    return [
        dict(record)
        for record in records
        if record_matches(record, conditions)
    ]


def sort_records(
    records: Sequence[Mapping[str, Any]],
    field: Optional[str],
    descending: bool = False,
) -> list[dict[str, Any]]:
    “””Sort records by a field.”””

    if not field:
        return [dict(record) for record in records]

    return sorted(
        records,
        key=lambda record: (
            get_nested_value(record, field) is None,
            str(get_nested_value(record, field, “”)).casefold(),
        ),
        reverse=descending,
    )


def project_records(
    records: Sequence[Mapping[str, Any]],
    fields: Optional[Sequence[str]],
    rename: Optional[Mapping[str, str]] = None,
) -> list[dict[str, Any]]:
    “””Select and rename output fields.”””

    if not fields:
        return [
            dict(record)
            for record in records
        ]

    output = []
    rename = rename or {}

    for record in records:
        projected = {}

        for field in fields:
            if field not in rename and get_nested_value(
                record,
                field,
                _MISSING,
            ) is _MISSING:
                raise ExportValidationError(
                    f”Requested field does not exist: {field}”
                )

            value = get_nested_value(record, field)

            output_name = rename.get(field, field)

            set_nested_value(
                projected,
                output_name,
                value,
            )

        output.append(projected)

    return output


_MISSING = object()


def flatten_record(
    record: Mapping[str, Any],
    prefix: str = “”,
) -> dict[str, Any]:
    “””Flatten nested records for tabular export.”””

    flattened = {}

    for key, value in record.items():
        name = f”{prefix}.{key}” if prefix else str(key)

        if isinstance(value, Mapping):
            flattened.update(
                flatten_record(value, name)
            )
        elif isinstance(value, (list, tuple)):
            flattened[name] = json.dumps(
                value,
                ensure_ascii=False,
                default=str,
            )
        else:
            flattened[name] = value

    return flattened


def prepare_tabular_records(
    records: Sequence[Mapping[str, Any]],
) -> tuple[list[dict[str, Any]], list[str]]:
    “””Flatten records and build a consistent column list.”””

    flattened = [
        flatten_record(record)
        for record in records
    ]

    fields = []

    for record in flattened:
        for key in record:
            if key not in fields:
                fields.append(key)

    normalized = [
        {
            field: record.get(field)
            for field in fields
        }
        for record in flattened
    ]

    return normalized, fields


def safe_cell(value: Any) -> Any:
    “””Convert data to spreadsheet-safe values.”””

    if value is None:
        return None

    if isinstance(value, (datetime, date, int, float, bool)):
        return value

    if isinstance(value, (dict, list, tuple)):
        value = json.dumps(
            value,
            ensure_ascii=False,
            default=str,
        )

    text = str(value)

    if text.lstrip().startswith((“=“, “+”, “-“, “@“)):
        return “’” + text

    return text


def atomic_write(
    destination: Path,
    writer,
    backup_existing: bool = True,
) -> Optional[Path]:
    “””Write output using a temporary file and atomic replacement.”””

    if destination.is_symlink():
        raise DestinationError(
            “Refusing to overwrite a symbolic link.”
        )

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    backup = None

    if destination.exists() and backup_existing:
        timestamp = datetime.now(
            timezone.utc
        ).strftime(“%Y%m%dT%H%M%SZ”)

        backup = destination.with_name(
            f”{destination.name}.{timestamp}.bak”
        )

        if backup.exists():
            raise DestinationError(
                f”Backup already exists: {backup}”
            )

        shutil.copy2(destination, backup)

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f”.{destination.name}.”,
        suffix=“.tmp”,
        dir=str(destination.parent),
    )

    os.close(descriptor)

    temporary = Path(temporary_name)

    try:
        writer(temporary)

        if not temporary.is_file():
            raise DestinationError(
                “Export operation did not create an output file.”
            )

        if destination.is_symlink():
            raise DestinationError(
                “Destination became a symbolic link.”
            )

        os.replace(temporary, destination)

    except Exception:
        if backup and not destination.exists():
            shutil.copy2(backup, destination)

        raise

    finally:
        temporary.unlink(missing_ok=True)

    return backup


def export_json(
    records: Sequence[Mapping[str, Any]],
    destination: Path,
    backup_existing: bool = True,
) -> Optional[Path]:
    def writer(path: Path) -> None:
        with path.open(“w”, encoding=“utf-8”) as handle:
            json.dump(
                list(records),
                handle,
                indent=2,
                ensure_ascii=False,
                default=str,
            )
            handle.write(“\n”)

    return atomic_write(
        destination,
        writer,
        backup_existing,
    )


def export_jsonl(
    records: Sequence[Mapping[str, Any]],
    destination: Path,
    backup_existing: bool = True,
) -> Optional[Path]:
    def writer(path: Path) -> None:
        with path.open(“w”, encoding=“utf-8”) as handle:
            for record in records:
                handle.write(
                    json.dumps(
                        record,
                        ensure_ascii=False,
                        separators=(“,”, “:”),
                        default=str,
                    )
                )
                handle.write(“\n”)

    return atomic_write(
        destination,
        writer,
        backup_existing,
    )


def export_csv(
    records: Sequence[Mapping[str, Any]],
    destination: Path,
    backup_existing: bool = True,
) -> Optional[Path]:
    flattened, fields = prepare_tabular_records(records)

    def writer(path: Path) -> None:
        with path.open(
            “w”,
            encoding=“utf-8-sig”,
            newline=“”,
        ) as handle:
            output = csv.DictWriter(
                handle,
                fieldnames=fields,
                extrasaction=“ignore”,
            )

            output.writeheader()

            for record in flattened:
                output.writerow({
                    key: safe_cell(value)
                    for key, value in record.items()
                })

    return atomic_write(
        destination,
        writer,
        backup_existing,
    )


def export_excel(
    records: Sequence[Mapping[str, Any]],
    destination: Path,
    backup_existing: bool = True,
    sheet_name: str = “Export”,
) -> Optional[Path]:
    “””Export records into an Excel workbook.”””

    try:
        from openpyxl import Workbook
        from openpyxl.styles import Alignment, Font
        from openpyxl.utils import get_column_letter

    except ImportError as exc:
        raise ExportDataError(
            “Excel export requires openpyxl. “
            “Install it with: pip install openpyxl”
        ) from exc

    flattened, fields = prepare_tabular_records(records)

    if not sheet_name or len(sheet_name) > 31:
        raise ExportValidationError(
            “Excel worksheet name must contain 1–31 characters.”
        )

    if any(character in sheet_name for character in r”[]:*?/\\”):
        raise ExportValidationError(
            “Excel worksheet name contains invalid characters.”
        )

    workbook = Workbook()
    worksheet = workbook.active
    worksheet.title = sheet_name

    worksheet.append(fields)

    for cell in worksheet[1]:
        cell.font = Font(
            bold=True,
            color=“FFFFFF”,
        )
        cell.alignment = Alignment(
            horizontal=“center”,
            vertical=“center”,
        )

    for record in flattened:
        worksheet.append([
            safe_cell(record.get(field))
            for field in fields
        ])

    worksheet.freeze_panes = “A2”
    worksheet.auto_filter.ref = worksheet.dimensions

    for index, field in enumerate(fields, start=1):
        values = [
            str(record.get(field) or “”)
            for record in flattened[:1000]
        ]

        width = min(
            max(
                [len(field)] + [
                    len(value)
                    for value in values
                ]
            ) + 2,
            50,
        )

        worksheet.column_dimensions[
            get_column_letter(index)
        ].width = max(width, 12)

    try:
        return atomic_write(
            destination,
            lambda path: workbook.save(path),
            backup_existing,
        )
    finally:
        workbook.close()


def export_sqlite(
    records: Sequence[Mapping[str, Any]],
    destination: Path,
    table: str = “exported_data”,
    backup_existing: bool = True,
) -> Optional[Path]:
    “””Export records to a standalone SQLite database.”””

    if not table or “\x00” in table:
        raise ExportValidationError(
            “Invalid SQLite table name.”
        )

    flattened, fields = prepare_tabular_records(records)

    if not fields:
        fields = [“_empty”]

    quoted_table = ‘”’ + table.replace(‘”’, ‘””’) + ‘”’

    def writer(path: Path) -> None:
        connection = sqlite3.connect(path)

        try:
            definitions = “, “.join(
                ‘”’ + field.replace(‘”’, ‘””’) + ‘” TEXT’
                for field in fields
            )

            connection.execute(
                f”CREATE TABLE {quoted_table} ({definitions})”
            )

            if flattened:
                column_names = “, “.join(
                    ‘”’ + field.replace(‘”’, ‘””’) + ‘”’
                    for field in fields
                )

                placeholders = “, “.join(
                    “?” for _ in fields
                )

                query = (
                    f”INSERT INTO {quoted_table} “
                    f”({column_names}) VALUES ({placeholders})”
                )

                values = [
                    tuple(
                        json.dumps(value, ensure_ascii=False, default=str)
                        if isinstance(value, (dict, list, tuple))
                        else None if value is None
                        else str(value)
                        for value in (
                            record.get(field)
                            for field in fields
                        )
                    )
                    for record in flattened
                ]

                connection.executemany(
                    query,
                    values,
                )

            connection.commit()

        finally:
            connection.close()

    return atomic_write(
        destination,
        writer,
        backup_existing,
    )


def sha256_file(path: Path) -> str:
    “””Calculate output SHA-256.”””

    digest = hashlib.sha256()

    with path.open(“rb”) as handle:
        for chunk in iter(
            lambda: handle.read(1024 * 1024),
            b””,
        ):
            digest.update(chunk)

    return digest.hexdigest()


def export_report(
    source: Path,
    destination: Path,
    output_format: str,
    records_read: int,
    records_filtered: int,
    records_exported: int,
    columns_exported: int,
) -> ExportReport:
    “””Generate export metadata.”””

    exists = destination.is_file()

    return ExportReport(
        generated_at=datetime.now(
            timezone.utc
        ).isoformat(),
        source=str(source),
        destination=str(destination),
        output_format=output_format,
        records_read=records_read,
        records_filtered=records_filtered,
        records_exported=records_exported,
        columns_exported=columns_exported,
        output_size_bytes=(
            destination.stat().st_size
            if exists else 0
        ),
        sha256=(
            sha256_file(destination)
            if exists else None
        ),
        status=“success” if exists else “not_created”,
        errors=[],
    )


def write_report(
    report: ExportReport,
    destination: Path,
) -> None:
    “””Write a JSON report.”””

    if destination.is_symlink():
        raise DestinationError(
            “Report destination cannot be a symbolic link.”
        )

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    def writer(path: Path) -> None:
        with path.open(“w”, encoding=“utf-8”) as handle:
            json.dump(
                asdict(report),
                handle,
                indent=2,
                ensure_ascii=False,
            )
            handle.write(“\n”)

    atomic_write(
        destination,
        writer,
        backup_existing=True,
    )


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=“MedOrbits Global data export utility.”
    )

    parser.add_argument(
        “—input”,
        required=True,
        help=“Input JSON, JSONL, CSV or SQLite file.”,
    )

    parser.add_argument(
        “—output”,
        required=True,
        help=“Output destination.”,
    )

    parser.add_argument(
        “—format”,
        choices=sorted(OUTPUT_FORMATS),
        help=“Output format. Defaults to output file extension.”,
    )

    parser.add_argument(
        “—table”,
        help=“SQLite source table name.”,
    )

    parser.add_argument(
        “—output-table”,
        default=“exported_data”,
        help=“SQLite destination table name.”,
    )

    parser.add_argument(
        “—fields”,
        help=“Comma-separated source fields to export.”,
    )

    parser.add_argument(
        “—rename”,
        help=(
            “Comma-separated source:destination field mappings. “
            “Example: student_name:name,email:email_address”
        ),
    )

    parser.add_argument(
        “—where”,
        action=“append”,
        help=“Filter expression. May be supplied multiple times.”,
    )

    parser.add_argument(
        “—sort”,
        help=“Sort by a field.”,
    )

    parser.add_argument(
        “—descending”,
        action=“store_true”,
        help=“Sort in descending order.”,
    )

    parser.add_argument(
        “—limit”,
        type=int,
        help=“Maximum number of exported records.”,
    )

    parser.add_argument(
        “—sheet”,
        default=“Export”,
        help=“Excel worksheet name.”,
    )

    parser.add_argument(
        “—report”,
        help=“Optional JSON report destination.”,
    )

    parser.add_argument(
        “—max-records”,
        type=int,
        default=DEFAULT_MAX_RECORDS,
    )

    parser.add_argument(
        “—max-file-size”,
        type=int,
        default=DEFAULT_MAX_FILE_SIZE,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Validate the export without creating output.”,
    )

    parser.add_argument(
        “—no-backup”,
        action=“store_true”,
        help=“Do not back up an existing output file.”,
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

    if args.max_records < 1 or args.max_file_size < 1:
        parser.error(
            “—max-records and —max-file-size must be positive.”
        )

    if args.limit is not None and args.limit < 0:
        parser.error(“—limit cannot be negative.”)

    source = Path(args.input).expanduser().resolve()
    destination = Path(args.output).expanduser().resolve()

    if not source.exists():
        LOGGER.error(“Input file not found: %s”, source)
        return 2

    if source.is_symlink() or destination.is_symlink():
        LOGGER.error(“Symbolic links are not supported.”)
        return 2

    if source == destination:
        LOGGER.error(“Input and output cannot be the same file.”)
        return 2

    output_format = args.format

    if output_format is None:
        extension = destination.suffix.lower()

        extension_map = {
            “.json”: “json”,
            “.jsonl”: “jsonl”,
            “.ndjson”: “jsonl”,
            “.csv”: “csv”,
            “.xlsx”: “xlsx”,
            “.db”: “sqlite”,
            “.sqlite”: “sqlite”,
            “.sqlite3”: “sqlite”,
        }

        output_format = extension_map.get(extension)

    if output_format not in OUTPUT_FORMATS:
        LOGGER.error(
            “Cannot determine output format. Use —format.”
        )
        return 2

    try:
        records = load_source(
            source,
            table=args.table,
            maximum=args.max_records,
            maximum_size=args.max_file_size,
        )

        records_read = len(records)

        conditions = parse_conditions(args.where)

        records = filter_records(
            records,
            conditions,
        )

        records_filtered = records_read - len(records)

        records = sort_records(
            records,
            args.sort,
            descending=args.descending,
        )

        rename = {}

        if args.rename:
            for item in args.rename.split(“,”):
                if “:” not in item:
                    raise ExportValidationError(
                        f”Invalid rename mapping: {item}”
                    )

                old, new = item.split(“:”, 1)

                if not old.strip() or not new.strip():
                    raise ExportValidationError(
                        f”Invalid rename mapping: {item}”
                    )

                rename[old.strip()] = new.strip()

        fields = (
            [
                item.strip()
                for item in args.fields.split(“,”)
                if item.strip()
            ]
            if args.fields
            else None
        )

        records = project_records(
            records,
            fields,
            rename,
        )

        if args.limit is not None:
            records = records[:args.limit]

        flattened, columns = prepare_tabular_records(records)

        if args.dry_run:
            LOGGER.info(“Dry run completed.”)
            LOGGER.info(“Source records: %d”, records_read)
            LOGGER.info(“Filtered records: %d”, records_filtered)
            LOGGER.info(“Export records: %d”, len(records))
            LOGGER.info(“Output columns: %d”, len(columns))
            LOGGER.info(“Target format: %s”, output_format)
            return 0

        backup_existing = not args.no_backup

        if output_format == “json”:
            export_json(
                records,
                destination,
                backup_existing,
            )

        elif output_format == “jsonl”:
            export_jsonl(
                records,
                destination,
                backup_existing,
            )

        elif output_format == “csv”:
            export_csv(
                records,
                destination,
                backup_existing,
            )

        elif output_format == “xlsx”:
            export_excel(
                records,
                destination,
                backup_existing,
                sheet_name=args.sheet,
            )

        elif output_format == “sqlite”:
            export_sqlite(
                records,
                destination,
                table=args.output_table,
                backup_existing=backup_existing,
            )

        report = export_report(
            source=source,
            destination=destination,
            output_format=output_format,
            records_read=records_read,
            records_filtered=records_filtered,
            records_exported=len(records),
            columns_exported=len(columns),
        )

        if args.report:
            write_report(
                report,
                Path(args.report).expanduser().resolve(),
            )

        LOGGER.info(“Export completed successfully.”)
        LOGGER.info(“Destination: %s”, destination)
        LOGGER.info(“Records exported: %d”, len(records))
        LOGGER.info(“SHA-256: %s”, report.sha256)

        return 0

    except (
        ExportDataError,
        OSError,
        ValueError,
        TypeError,
    ) as exc:
        LOGGER.error(“Export failed: %s”, exc)
        return 1


if __name__ == “__main__”:
    try:
        sys.exit(main())

    except KeyboardInterrupt:
        LOGGER.warning(“Export interrupted.”)
        sys.exit(130)
