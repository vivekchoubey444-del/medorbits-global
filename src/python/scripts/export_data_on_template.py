#!/usr/bin/env python3
“””
MedOrbits Global — Template-Based Data Exporter
================================================

Features:
- Export JSON, JSONL, CSV and SQLite data.
- Generate formatted Excel workbooks from templates.
- Preserve existing Excel template formatting.
- Map source fields to template columns.
- Configure worksheet names and starting rows.
- Apply Excel number formats and column widths.
- Validate required fields.
- Export CSV and JSON reports.
- Create backups before replacing existing exports.
- Atomic output replacement where supported.
- Dry-run mode.
- Protect against accidental source-file overwrites.

Dependencies:
    openpyxl>=3.1.2,<4.0.0

Examples:
    python src/python/scripts/export_data_on_template.py \
        —input data/students.json \
        —template templates/student-template.xlsx \
        —output reports/students.xlsx

    python src/python/scripts/export_data_on_template.py \
        —input data/applications.csv \
        —format csv \
        —output reports/applications.csv

    python src/python/scripts/export_data_on_template.py \
        —input data/students.json \
        —format excel \
        —template templates/student-template.xlsx \
        —mapping config/student-export.json \
        —output reports/students.xlsx

Python: 3.9+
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
from copy import copy
from dataclasses import asdict, dataclass
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any, Optional


LOGGER = logging.getLogger(“medorbits.export”)

SUPPORTED_INPUT_FORMATS = {
    “.json”,
    “.jsonl”,
    “.ndjson”,
    “.csv”,
    “.db”,
    “.sqlite”,
    “.sqlite3”,
}

SUPPORTED_OUTPUT_FORMATS = {
    “excel”,
    “csv”,
    “json”,
}

DEFAULT_MAX_INPUT_SIZE = 100 * 1024 * 1024
DEFAULT_MAX_RECORDS = 500_000


class ExportError(Exception):
    “””Base export exception.”””


class InputDataError(ExportError):
    “””Raised when source data cannot be read.”””


class TemplateError(ExportError):
    “””Raised when a template is invalid.”””


class ExportValidationError(ExportError):
    “””Raised when export validation fails.”””


@dataclass
class ExportReport:
    “””Structured export execution report.”””

    generated_at: str
    source: str
    output: str
    output_format: str
    template: Optional[str]
    worksheet: Optional[str]
    records_read: int
    records_exported: int
    records_skipped: int
    columns_exported: int
    output_size_bytes: int
    sha256: Optional[str]
    status: str
    errors: list[str]


def configure_logging(verbose: bool = False) -> None:
    “””Configure console logging.”””

    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format=“%(asctime)s | %(levelname)s | %(message)s”,
        datefmt=“%Y-%m-%d %H:%M:%S”,
    )


def load_json_file(path: Path) -> Any:
    “””Read a JSON document.”””

    try:
        with path.open(“r”, encoding=“utf-8-sig”) as handle:
            return json.load(handle)

    except (OSError, UnicodeError, json.JSONDecodeError) as exc:
        raise InputDataError(
            f”Unable to read JSON file: {exc}”
        ) from exc


def load_jsonl_file(path: Path) -> list[Any]:
    “””Read JSON Lines records.”””

    records = []

    try:
        with path.open(“r”, encoding=“utf-8-sig”) as handle:
            for line_number, line in enumerate(handle, start=1):
                if not line.strip():
                    continue

                try:
                    records.append(json.loads(line))
                except json.JSONDecodeError as exc:
                    raise InputDataError(
                        f”Invalid JSON at line {line_number}: {exc}”
                    ) from exc

    except OSError as exc:
        raise InputDataError(
            f”Unable to read JSONL file: {exc}”
        ) from exc

    return records


def load_csv_file(path: Path) -> list[dict[str, Any]]:
    “””Read CSV records.”””

    try:
        with path.open(
            “r”,
            encoding=“utf-8-sig”,
            newline=“”,
        ) as handle:
            reader = csv.DictReader(handle)

            if not reader.fieldnames:
                raise InputDataError(
                    “CSV source does not contain headers.”
                )

            return list(reader)

    except (OSError, UnicodeError, csv.Error) as exc:
        raise InputDataError(
            f”Unable to read CSV file: {exc}”
        ) from exc


def load_sqlite_file(
    path: Path,
    table: str,
    limit: int,
) -> list[dict[str, Any]]:
    “””Read records from a SQLite table using a read-only connection.”””

    if not table:
        raise InputDataError(
            “A SQLite table name is required.”
        )

    if “\x00” in table:
        raise InputDataError(
            “Invalid SQLite table name.”
        )

    uri = path.as_uri() + “?mode=ro”

    try:
        connection = sqlite3.connect(
            uri,
            uri=True,
        )

        connection.row_factory = sqlite3.Row

        try:
            cursor = connection.execute(
                ‘SELECT * FROM “’ + table.replace(‘”’, ‘””’) + ‘” ‘
                “LIMIT ?”,
                (limit + 1,),
            )

            rows = cursor.fetchall()

            if len(rows) > limit:
                raise InputDataError(
                    f”SQLite result exceeds {limit} records.”
                )

            return [
                dict(row)
                for row in rows
            ]

        finally:
            connection.close()

    except sqlite3.Error as exc:
        raise InputDataError(
            f”SQLite query failed: {exc}”
        ) from exc


def normalize_records(
    data: Any,
    max_records: int = DEFAULT_MAX_RECORDS,
) -> list[dict[str, Any]]:
    “””Normalize supported JSON structures into record dictionaries.”””

    if isinstance(data, Mapping):
        if “records” in data:
            data = data[“records”]
        else:
            data = [data]

    if not isinstance(data, list):
        raise InputDataError(
            “Input must contain an object or an array of objects.”
        )

    if len(data) > max_records:
        raise InputDataError(
            f”Input exceeds the maximum of {max_records} records.”
        )

    records = []

    for index, record in enumerate(data):
        if not isinstance(record, Mapping):
            raise InputDataError(
                f”Record {index + 1} is not a JSON object.”
            )

        records.append(dict(record))

    return records


def load_source_data(
    path: Path,
    sqlite_table: Optional[str] = None,
    max_file_size: int = DEFAULT_MAX_INPUT_SIZE,
    max_records: int = DEFAULT_MAX_RECORDS,
) -> list[dict[str, Any]]:
    “””Load and normalize a supported source file.”””

    if path.is_symlink():
        raise InputDataError(
            “Symbolic link input files are not supported.”
        )

    if not path.is_file():
        raise InputDataError(
            f”Input file does not exist: {path}”
        )

    if path.stat().st_size > max_file_size:
        raise InputDataError(
            f”Input exceeds the {max_file_size}-byte size limit.”
        )

    extension = path.suffix.lower()

    if extension == “.json”:
        data = load_json_file(path)

    elif extension in {“.jsonl”, “.ndjson”}:
        data = load_jsonl_file(path)

    elif extension == “.csv”:
        data = load_csv_file(path)

    elif extension in {“.db”, “.sqlite”, “.sqlite3”}:
        if not sqlite_table:
            raise InputDataError(
                “Use —table to specify the SQLite source table.”
            )

        return load_sqlite_file(
            path,
            sqlite_table,
            max_records,
        )

    else:
        raise InputDataError(
            f”Unsupported input extension: {extension}”
        )

    return normalize_records(
        data,
        max_records=max_records,
    )


def load_mapping(path: Optional[Path]) -> dict[str, Any]:
    “””
    Load export mapping configuration.

    Expected structure:
    {
      “worksheet”: “Students”,
      “start_row”: 2,
      “start_column”: 1,
      “columns”: [
        {
          “source”: “student_name”,
          “header”: “Student Name”,
          “required”: true,
          “width”: 28,
          “number_format”: “@“
        }
      ]
    }
    “””

    if path is None:
        return {}

    if path.is_symlink():
        raise ExportValidationError(
            “Mapping file cannot be a symbolic link.”
        )

    if not path.is_file():
        raise ExportValidationError(
            f”Mapping file does not exist: {path}”
        )

    data = load_json_file(path)

    if not isinstance(data, dict):
        raise ExportValidationError(
            “Mapping configuration must be a JSON object.”
        )

    columns = data.get(“columns”, [])

    if not isinstance(columns, list):
        raise ExportValidationError(
            “Mapping ‘columns’ must be an array.”
        )

    for index, column in enumerate(columns):
        if not isinstance(column, dict):
            raise ExportValidationError(
                f”Mapping column {index + 1} must be an object.”
            )

        if not isinstance(column.get(“source”), str):
            raise ExportValidationError(
                f”Mapping column {index + 1} needs a source field.”
            )

        if not isinstance(column.get(“header”), str):
            raise ExportValidationError(
                f”Mapping column {index + 1} needs a header.”
            )

        if not column[“source”] or not column[“header”]:
            raise ExportValidationError(
                f”Mapping column {index + 1} has an empty field.”
            )

    return data


def build_column_mapping(
    records: Sequence[Mapping[str, Any]],
    config: Mapping[str, Any],
) -> list[dict[str, Any]]:
    “””Build the export column specification.”””

    configured = config.get(“columns”)

    if configured:
        columns = configured

    elif records:
        columns = [
            {
                “source”: key,
                “header”: key.replace(“_”, “ “).title(),
                “required”: False,
            }
            for key in records[0].keys()
        ]

    else:
        columns = []

    sources = [
        column[“source”]
        for column in columns
    ]

    if len(sources) != len(set(sources)):
        raise ExportValidationError(
            “Duplicate source fields in column mapping.”
        )

    headers = [
        column[“header”]
        for column in columns
    ]

    if len(headers) != len(set(headers)):
        raise ExportValidationError(
            “Duplicate output headers in column mapping.”
        )

    return [dict(column) for column in columns]


def validate_records(
    records: Sequence[Mapping[str, Any]],
    columns: Sequence[Mapping[str, Any]],
) -> tuple[list[dict[str, Any]], int]:
    “””Validate required fields and prepare export rows.”””

    output = []
    skipped = 0

    for index, record in enumerate(records):
        row = {}
        valid = True

        for column in columns:
            source = column[“source”]
            header = column[“header”]
            required = bool(column.get(“required”, False))

            value = record.get(source)

            if required and (
                value is None
                or (
                    isinstance(value, str)
                    and not value.strip()
                )
            ):
                LOGGER.warning(
                    “Skipping record %d: missing required field ‘%s’.”,
                    index + 1,
                    source,
                )
                valid = False
                break

            row[header] = value

        if valid:
            output.append(row)
        else:
            skipped += 1

    return output, skipped


def excel_safe_value(value: Any) -> Any:
    “””
    Convert values into Excel-compatible values.

    Strings beginning with formula operators are escaped to prevent
    untrusted source data from becoming executable spreadsheet formulas.
    “””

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

    if text.lstrip().startswith(
        (“=“, “+”, “-“, “@“)
    ):
        return “’” + text

    return text


def prepare_output_path(
    output: Path,
    source: Path,
    template: Optional[Path] = None,
) -> None:
    “””Validate output paths and prevent source/template replacement.”””

    if output.is_symlink():
        raise ExportValidationError(
            “Output path cannot be a symbolic link.”
        )

    output_resolved = output.resolve()

    protected = [source.resolve()]

    if template:
        protected.append(template.resolve())

    if output_resolved in protected:
        raise ExportValidationError(
            “Output cannot overwrite the source or template file.”
        )

    output.parent.mkdir(
        parents=True,
        exist_ok=True,
    )


def create_backup(path: Path) -> Path:
    “””Create a timestamped backup of an existing output.”””

    if path.is_symlink():
        raise ExportError(
            “Cannot back up a symbolic link.”
        )

    timestamp = datetime.now(
        timezone.utc
    ).strftime(“%Y%m%dT%H%M%SZ”)

    backup = path.with_name(
        f”{path.name}.{timestamp}.bak”
    )

    if backup.exists():
        raise ExportError(
            f”Backup already exists: {backup}”
        )

    shutil.copy2(path, backup)

    return backup


def atomic_output(
    output: Path,
    writer,
    backup_existing: bool = True,
) -> Optional[Path]:
    “””
    Generate output in the same directory and atomically replace target.

    Existing output is backed up by default.
    “””

    if output.is_symlink():
        raise ExportError(
            “Refusing to overwrite a symbolic link.”
        )

    output.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    backup = None

    if output.exists() and backup_existing:
        backup = create_backup(output)

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f”.{output.name}.”,
        suffix=“.tmp”,
        dir=str(output.parent),
    )

    os.close(descriptor)

    temporary = Path(temporary_name)

    try:
        writer(temporary)

        if not temporary.is_file():
            raise ExportError(
                “Export writer did not create an output file.”
            )

        if output.is_symlink():
            raise ExportError(
                “Output became a symbolic link.”
            )

        os.replace(temporary, output)

    except Exception:
        if backup and not output.exists():
            shutil.copy2(backup, output)

        raise

    finally:
        temporary.unlink(missing_ok=True)

    return backup


def export_csv(
    records: Sequence[Mapping[str, Any]],
    columns: Sequence[Mapping[str, Any]],
    output: Path,
    backup_existing: bool = True,
) -> Optional[Path]:
    “””Export records to CSV.”””

    headers = [
        column[“header”]
        for column in columns
    ]

    def writer(temporary: Path) -> None:
        with temporary.open(
            “w”,
            encoding=“utf-8-sig”,
            newline=“”,
        ) as handle:
            csv_writer = csv.DictWriter(
                handle,
                fieldnames=headers,
                extrasaction=“ignore”,
            )

            csv_writer.writeheader()

            for record in records:
                csv_writer.writerow({
                    key: excel_safe_value(value)
                    for key, value in record.items()
                })

    return atomic_output(
        output,
        writer,
        backup_existing=backup_existing,
    )


def export_json(
    records: Sequence[Mapping[str, Any]],
    output: Path,
    backup_existing: bool = True,
) -> Optional[Path]:
    “””Export normalized records to JSON.”””

    def writer(temporary: Path) -> None:
        with temporary.open(
            “w”,
            encoding=“utf-8”,
        ) as handle:
            json.dump(
                list(records),
                handle,
                indent=2,
                ensure_ascii=False,
                default=str,
            )
            handle.write(“\n”)

    return atomic_output(
        output,
        writer,
        backup_existing=backup_existing,
    )


def export_excel(
    records: Sequence[Mapping[str, Any]],
    columns: Sequence[Mapping[str, Any]],
    output: Path,
    template: Optional[Path] = None,
    worksheet_name: Optional[str] = None,
    start_row: int = 2,
    start_column: int = 1,
    backup_existing: bool = True,
) -> Optional[Path]:
    “””Export records into a formatted Excel workbook.”””

    try:
        from openpyxl import Workbook, load_workbook
        from openpyxl.styles import Alignment, Font
    except ImportError as exc:
        raise ExportError(
            “Excel export requires openpyxl. “
            “Install it with: pip install openpyxl”
        ) from exc

    if start_row < 1 or start_column < 1:
        raise ExportValidationError(
            “Excel starting row and column must be positive.”
        )

    if template:
        if template.is_symlink() or not template.is_file():
            raise TemplateError(
                “Excel template must be an existing regular file.”
            )

        if template.stat().st_size > DEFAULT_MAX_INPUT_SIZE:
            raise TemplateError(
                “Excel template exceeds the file size limit.”
            )

        try:
            workbook = load_workbook(
                template,
                keep_vba=template.suffix.lower() == “.xlsm”,
            )
        except Exception as exc:
            raise TemplateError(
                f”Unable to open Excel template: {exc}”
            ) from exc

        if worksheet_name:
            if worksheet_name not in workbook.sheetnames:
                raise TemplateError(
                    f”Worksheet ‘{worksheet_name}’ not found in template.”
                )

            worksheet = workbook[worksheet_name]

        else:
            worksheet = workbook.active

    else:
        workbook = Workbook()
        worksheet = workbook.active
        worksheet.title = (
            worksheet_name or “Export”
        )

    headers = [
        column[“header”]
        for column in columns
    ]

    # Write header row.
    for offset, header in enumerate(headers):
        cell = worksheet.cell(
            row=start_row,
            column=start_column + offset,
            value=header,
        )

        if not template:
            cell.font = Font(
                bold=True,
                color=“FFFFFF”,
            )

            cell.fill = copy(cell.fill)
            cell.alignment = Alignment(
                horizontal=“center”,
                vertical=“center”,
            )

    # Write data rows.
    for row_offset, record in enumerate(records, start=1):
        for column_offset, column in enumerate(columns):
            header = column[“header”]
            value = record.get(header)

            cell = worksheet.cell(
                row=start_row + row_offset,
                column=start_column + column_offset,
                value=excel_safe_value(value),
            )

            number_format = column.get(“number_format”)

            if number_format:
                cell.number_format = number_format

    # Apply optional column widths.
    for column_offset, column in enumerate(columns):
        width = column.get(“width”)

        if width is None:
            continue

        try:
            width = float(width)
        except (TypeError, ValueError) as exc:
            raise ExportValidationError(
                f”Invalid width for column ‘{column[‘header’]}’.”
            ) from exc

        if not 1 <= width <= 100:
            raise ExportValidationError(
                f”Column width must be between 1 and 100: {width}”
            )

        from openpyxl.utils import get_column_letter

        letter = get_column_letter(
            start_column + column_offset
        )

        worksheet.column_dimensions[letter].width = width

    # Freeze header and preceding rows.
    worksheet.freeze_panes = worksheet.cell(
        row=start_row + 1,
        column=start_column,
    )

    def writer(temporary: Path) -> None:
        workbook.save(temporary)

    try:
        return atomic_output(
            output,
            writer,
            backup_existing=backup_existing,
        )
    finally:
        workbook.close()


def calculate_sha256(path: Path) -> str:
    “””Calculate the SHA-256 hash of an exported file.”””

    digest = hashlib.sha256()

    with path.open(“rb”) as handle:
        for chunk in iter(
            lambda: handle.read(1024 * 1024),
            b””,
        ):
            digest.update(chunk)

    return digest.hexdigest()


def build_report(
    source: Path,
    output: Path,
    output_format: str,
    template: Optional[Path],
    worksheet: Optional[str],
    records_read: int,
    records_exported: int,
    records_skipped: int,
    columns_exported: int,
    errors: Optional[list[str]] = None,
) -> ExportReport:
    “””Create an export report.”””

    exists = output.is_file()

    return ExportReport(
        generated_at=datetime.now(
            timezone.utc
        ).isoformat(),
        source=str(source),
        output=str(output),
        output_format=output_format,
        template=str(template) if template else None,
        worksheet=worksheet,
        records_read=records_read,
        records_exported=records_exported,
        records_skipped=records_skipped,
        columns_exported=columns_exported,
        output_size_bytes=(
            output.stat().st_size if exists else 0
        ),
        sha256=(
            calculate_sha256(output)
            if exists
            else None
        ),
        status=“success” if exists else “not_created”,
        errors=errors or [],
    )


def export_report(
    report: ExportReport,
    destination: Path,
) -> None:
    “””Write the export report as JSON.”””

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    temporary = destination.with_name(
        f”.{destination.name}.tmp”
    )

    try:
        with temporary.open(
            “x”,
            encoding=“utf-8”,
        ) as handle:
            json.dump(
                asdict(report),
                handle,
                indent=2,
                ensure_ascii=False,
            )
            handle.write(“\n”)

        if destination.is_symlink():
            raise ExportError(
                “Report destination cannot be a symbolic link.”
            )

        os.replace(temporary, destination)

    finally:
        temporary.unlink(missing_ok=True)


def build_parser() -> argparse.ArgumentParser:
    “””Build the CLI argument parser.”””

    parser = argparse.ArgumentParser(
        description=(
            “Export MedOrbits Global data using predefined templates.”
        )
    )

    parser.add_argument(
        “—input”,
        required=True,
        help=“Source JSON, JSONL, CSV or SQLite file.”,
    )

    parser.add_argument(
        “—output”,
        required=True,
        help=“Destination file.”,
    )

    parser.add_argument(
        “—format”,
        choices=sorted(SUPPORTED_OUTPUT_FORMATS),
        default=“excel”,
        help=“Output format.”,
    )

    parser.add_argument(
        “—template”,
        help=“Existing Excel template workbook.”,
    )

    parser.add_argument(
        “—mapping”,
        help=“JSON field mapping configuration.”,
    )

    parser.add_argument(
        “—worksheet”,
        help=“Target Excel worksheet name.”,
    )

    parser.add_argument(
        “—table”,
        help=“SQLite source table name.”,
    )

    parser.add_argument(
        “—start-row”,
        type=int,
        help=“Excel header starting row.”,
    )

    parser.add_argument(
        “—start-column”,
        type=int,
        help=“Excel starting column.”,
    )

    parser.add_argument(
        “—max-records”,
        type=int,
        default=DEFAULT_MAX_RECORDS,
        help=“Maximum number of records to process.”,
    )

    parser.add_argument(
        “—max-file-size”,
        type=int,
        default=DEFAULT_MAX_INPUT_SIZE,
        help=“Maximum source file size in bytes.”,
    )

    parser.add_argument(
        “—report”,
        help=“Optional JSON execution report path.”,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Validate source and mapping without writing output.”,
    )

    parser.add_argument(
        “—no-backup”,
        action=“store_true”,
        help=“Do not back up an existing output.”,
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
    “””Execute the export workflow.”””

    parser = build_parser()
    args = parser.parse_args(argv)

    configure_logging(args.verbose)

    if args.max_records < 1:
        parser.error(“—max-records must be positive.”)

    if args.max_file_size < 1:
        parser.error(“—max-file-size must be positive.”)

    source = Path(args.input).expanduser().resolve()
    output = Path(args.output).expanduser().resolve()

    template = (
        Path(args.template).expanduser().resolve()
        if args.template
        else None
    )

    mapping_path = (
        Path(args.mapping).expanduser().resolve()
        if args.mapping
        else None
    )

    if not source.exists():
        LOGGER.error(“Input file not found: %s”, source)
        return 2

    try:
        prepare_output_path(
            output,
            source,
            template,
        )

        if template and args.format != “excel”:
            raise ExportValidationError(
                “Excel templates can only be used with —format excel.”
            )

        records = load_source_data(
            source,
            sqlite_table=args.table,
            max_file_size=args.max_file_size,
            max_records=args.max_records,
        )

        mapping = load_mapping(mapping_path)

        columns = build_column_mapping(
            records,
            mapping,
        )

        if not columns and records:
            raise ExportValidationError(
                “No export columns were configured.”
            )

        validated_records, skipped = validate_records(
            records,
            columns,
        )

        worksheet = (
            args.worksheet
            or mapping.get(“worksheet”)
        )

        start_row = (
            args.start_row
            if args.start_row is not None
            else mapping.get(“start_row”, 2)
        )

        start_column = (
            args.start_column
            if args.start_column is not None
            else mapping.get(“start_column”, 1)
        )

        if not isinstance(start_row, int) or start_row < 1:
            raise ExportValidationError(
                “start_row must be a positive integer.”
            )

        if (
            not isinstance(start_column, int)
            or start_column < 1
        ):
            raise ExportValidationError(
                “start_column must be a positive integer.”
            )

        if args.dry_run:
            LOGGER.info(“Dry run completed successfully.”)
            LOGGER.info(“Source records: %d”, len(records))
            LOGGER.info(
                “Records ready for export: %d”,
                len(validated_records),
            )
            LOGGER.info(“Records skipped: %d”, skipped)
            LOGGER.info(“Export columns: %d”, len(columns))

            return 0

        backup_existing = not args.no_backup

        if args.format == “csv”:
            export_csv(
                validated_records,
                columns,
                output,
                backup_existing=backup_existing,
            )

        elif args.format == “json”:
            export_json(
                validated_records,
                output,
                backup_existing=backup_existing,
            )

        elif args.format == “excel”:
            export_excel(
                validated_records,
                columns,
                output,
                template=template,
                worksheet_name=worksheet,
                start_row=start_row,
                start_column=start_column,
                backup_existing=backup_existing,
            )

        report = build_report(
            source=source,
            output=output,
            output_format=args.format,
            template=template,
            worksheet=worksheet,
            records_read=len(records),
            records_exported=len(validated_records),
            records_skipped=skipped,
            columns_exported=len(columns),
        )

        if args.report:
            export_report(
                report,
                Path(args.report).expanduser().resolve(),
            )

        LOGGER.info(“Export completed successfully.”)
        LOGGER.info(“Output: %s”, output)
        LOGGER.info(
            “Records exported: %d”,
            len(validated_records),
        )
        LOGGER.info(
            “Records skipped: %d”,
            skipped,
        )

        return 0

    except (
        ExportError,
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
