#!/usr/bin/env python3
“””
MedOrbits Global — Template-Based Data Export Engine

File:
    python/scripts/export_data_on_template.py

Purpose:
    Export validated MedOrbits datasets into predefined templates.

Supported formats:
    - CSV
    - JSON
    - XLSX

Features:
    - Template-driven column mapping
    - JSON and CSV input support
    - XLSX template preservation
    - Data validation
    - Safe output filenames
    - Atomic output writes
    - SHA-256 export checksums
    - Structured logging
    - CLI-based execution

Dependencies:
    pip install openpyxl

Examples:
    python python/scripts/export_data_on_template.py \
        —input data/staging/processed/colleges.json \
        —template data/templates/college-template.xlsx \
        —output exports/colleges.xlsx

    python python/scripts/export_data_on_template.py \
        —input data/staging/processed/courses.json \
        —format csv \
        —output exports/courses.csv
“””

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import logging
import os
import re
import sys
import tempfile

from datetime import date, datetime
from pathlib import Path
from typing import Any, Sequence


PROJECT_ROOT = Path(__file__).resolve().parents[2]

SUPPORTED_INPUT_FORMATS = {“.json”, “.csv”}
SUPPORTED_OUTPUT_FORMATS = {“.json”, “.csv”, “.xlsx”}

DEFAULT_ENCODING = “utf-8”
DEFAULT_MAX_ROWS = 100_000
DEFAULT_MAX_FILE_SIZE = 100 * 1024 * 1024

LOGGER = logging.getLogger(“medorbits.export”)


class ExportError(Exception):
    “””Base exception for export operations.”””


class InputValidationError(ExportError):
    “””Raised when input data is invalid.”””


class TemplateError(ExportError):
    “””Raised when a template is invalid.”””


def configure_logging(verbose: bool = False) -> None:
    “””Configure application logging.”””

    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format=“%(asctime)s | %(levelname)s | %(name)s | %(message)s”,
        datefmt=“%Y-%m-%d %H:%M:%S”,
    )


def safe_filename(value: str) -> str:
    “””Normalize a filename and reject unsafe path components.”””

    name = Path(value).name

    if not name or name in {“.”, “..”}:
        raise ExportError(“Invalid output filename.”)

    if not re.fullmatch(r”[A-Za-z0-9_.-]+”, name):
        raise ExportError(
            “Filename may contain only letters, numbers, dots, “
            “underscores and hyphens.”
        )

    return name


def validate_file(
    path: Path,
    allowed_extensions: set[str],
    max_size: int = DEFAULT_MAX_FILE_SIZE,
) -> Path:
    “””Validate file existence, extension and size.”””

    resolved = path.expanduser().resolve()

    if not resolved.is_file():
        raise ExportError(f”File does not exist: {resolved}”)

    if resolved.suffix.lower() not in allowed_extensions:
        raise ExportError(
            f”Unsupported file format: {resolved.suffix}”
        )

    if resolved.stat().st_size > max_size:
        raise ExportError(“File exceeds the configured size limit.”)

    return resolved


def read_json(path: Path) -> list[dict[str, Any]]:
    “””Read JSON records.”””

    try:
        with path.open(“r”, encoding=DEFAULT_ENCODING) as file:
            payload = json.load(file)
    except (OSError, json.JSONDecodeError) as exc:
        raise InputValidationError(
            f”Unable to read JSON input: {exc}”
        ) from exc

    if isinstance(payload, list):
        records = payload

    elif isinstance(payload, dict):
        records = payload.get(“data”, payload.get(“records”))

        if not isinstance(records, list):
            raise InputValidationError(
                “JSON must contain a list or a data/records array.”
            )

    else:
        raise InputValidationError(
            “JSON root must be an object or array.”
        )

    if not all(isinstance(record, dict) for record in records):
        raise InputValidationError(
            “Every dataset record must be a JSON object.”
        )

    return records


def read_csv(path: Path) -> list[dict[str, Any]]:
    “””Read CSV records.”””

    try:
        with path.open(
            “r”,
            encoding=DEFAULT_ENCODING,
            newline=“”,
        ) as file:
            reader = csv.DictReader(file)

            if not reader.fieldnames:
                raise InputValidationError(
                    “CSV file does not contain column headers.”
                )

            headers = [header.strip() for header in reader.fieldnames]

            if any(not header for header in headers):
                raise InputValidationError(
                    “CSV contains an empty column header.”
                )

            if len(set(headers)) != len(headers):
                raise InputValidationError(
                    “CSV contains duplicate column headers.”
                )

            records = []

            for row_number, row in enumerate(reader, start=2):
                if None in row:
                    raise InputValidationError(
                        f”CSV row {row_number} contains extra columns.”
                    )

                records.append({
                    key.strip(): value
                    for key, value in row.items()
                    if key is not None
                })

            return records

    except OSError as exc:
        raise InputValidationError(
            f”Unable to read CSV input: {exc}”
        ) from exc


def load_records(path: Path) -> list[dict[str, Any]]:
    “””Load input records based on extension.”””

    validated = validate_file(
        path,
        SUPPORTED_INPUT_FORMATS,
    )

    if validated.suffix.lower() == “.json”:
        records = read_json(validated)
    else:
        records = read_csv(validated)

    if len(records) > DEFAULT_MAX_ROWS:
        raise InputValidationError(
            f”Dataset exceeds {DEFAULT_MAX_ROWS} records.”
        )

    LOGGER.info(“Loaded %s records.”, len(records))

    return records


def load_mapping(path: Path | None) -> dict[str, str]:
    “””Load optional source-to-output column mapping.”””

    if path is None:
        return {}

    mapping_path = validate_file(path, {“.json”})

    try:
        with mapping_path.open(
            “r”,
            encoding=DEFAULT_ENCODING,
        ) as file:
            mapping = json.load(file)
    except (OSError, json.JSONDecodeError) as exc:
        raise TemplateError(
            f”Unable to read mapping file: {exc}”
        ) from exc

    if not isinstance(mapping, dict):
        raise TemplateError(
            “Column mapping must be a JSON object.”
        )

    normalized = {}

    for source, target in mapping.items():
        if not isinstance(source, str) or not isinstance(target, str):
            raise TemplateError(
                “Mapping keys and values must be strings.”
            )

        source = source.strip()
        target = target.strip()

        if not source or not target:
            raise TemplateError(
                “Mapping keys and values cannot be empty.”
            )

        normalized[source] = target

    return normalized


def normalize_value(value: Any) -> Any:
    “””Convert values into export-friendly representations.”””

    if isinstance(value, (datetime, date)):
        return value.isoformat()

    if isinstance(value, (dict, list)):
        return json.dumps(
            value,
            ensure_ascii=False,
            default=str,
        )

    if value is None:
        return “”

    return value


def map_records(
    records: list[dict[str, Any]],
    mapping: dict[str, str],
) -> list[dict[str, Any]]:
    “””Apply column mapping to records.”””

    if not mapping:
        return records

    output = []

    for record in records:
        mapped = {}

        for source, target in mapping.items():
            mapped[target] = normalize_value(
                record.get(source)
            )

        output.append(mapped)

    return output


def determine_headers(
    records: list[dict[str, Any]],
    template_headers: Sequence[str] | None = None,
) -> list[str]:
    “””Determine export headers.”””

    if template_headers:
        return list(template_headers)

    headers = []

    for record in records:
        for key in record:
            if key not in headers:
                headers.append(key)

    return headers


def atomic_write(
    destination: Path,
    writer,
) -> None:
    “””Write a file atomically in its destination directory.”””

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    file_descriptor, temporary_name = tempfile.mkstemp(
        prefix=“.medorbits-export-“,
        suffix=destination.suffix,
        dir=destination.parent,
    )

    os.close(file_descriptor)

    temporary_path = Path(temporary_name)

    try:
        writer(temporary_path)
        os.replace(temporary_path, destination)

    except Exception:
        temporary_path.unlink(missing_ok=True)
        raise


def export_json(
    records: list[dict[str, Any]],
    destination: Path,
) -> None:
    “””Export records to JSON.”””

    def writer(path: Path) -> None:
        with path.open(“w”, encoding=DEFAULT_ENCODING) as file:
            json.dump(
                records,
                file,
                ensure_ascii=False,
                indent=2,
                default=str,
            )

            file.write(“\n”)

    atomic_write(destination, writer)


def export_csv(
    records: list[dict[str, Any]],
    destination: Path,
    headers: Sequence[str],
) -> None:
    “””Export records to CSV.”””

    def writer(path: Path) -> None:
        with path.open(
            “w”,
            encoding=DEFAULT_ENCODING,
            newline=“”,
        ) as file:
            csv_writer = csv.DictWriter(
                file,
                fieldnames=headers,
                extrasaction=“ignore”,
            )

            csv_writer.writeheader()

            for record in records:
                csv_writer.writerow({
                    header: normalize_value(record.get(header))
                    for header in headers
                })

    atomic_write(destination, writer)


def export_xlsx(
    records: list[dict[str, Any]],
    destination: Path,
    template: Path | None,
    headers: Sequence[str],
) -> None:
    “””Export records to an XLSX workbook.”””

    try:
        from openpyxl import Workbook, load_workbook
        from openpyxl.styles import Font, PatternFill
    except ImportError as exc:
        raise ExportError(
            “XLSX support requires openpyxl. “
            “Install it using: pip install openpyxl”
        ) from exc

    def writer(path: Path) -> None:
        if template:
            template_path = validate_file(
                template,
                {“.xlsx”},
            )

            workbook = load_workbook(
                template_path,
                read_only=False,
                data_only=False,
            )

            worksheet = workbook.active

            # Preserve template layout and formatting while replacing
            # data rows beneath the header.
            if worksheet.max_row > 1:
                worksheet.delete_rows(2, worksheet.max_row - 1)

            existing_headers = [
                worksheet.cell(row=1, column=index).value
                for index in range(1, worksheet.max_column + 1)
            ]

            existing_headers = [
                str(header).strip()
                for header in existing_headers
                if header is not None
            ]

            if existing_headers:
                export_headers = existing_headers
            else:
                export_headers = list(headers)

                for column, header in enumerate(
                    export_headers,
                    start=1,
                ):
                    worksheet.cell(
                        row=1,
                        column=column,
                        value=header,
                    )

        else:
            workbook = Workbook()
            worksheet = workbook.active
            worksheet.title = “Export”
            export_headers = list(headers)

            for column, header in enumerate(
                export_headers,
                start=1,
            ):
                cell = worksheet.cell(
                    row=1,
                    column=column,
                    value=header,
                )

                cell.font = Font(bold=True)
                cell.fill = PatternFill(
                    fill_type=“solid”,
                    fgColor=“E8EAF2”,
                )

        for row_number, record in enumerate(records, start=2):
            for column_number, header in enumerate(
                export_headers,
                start=1,
            ):
                worksheet.cell(
                    row=row_number,
                    column=column_number,
                    value=normalize_value(record.get(header)),
                )

        workbook.save(path)
        workbook.close()

    atomic_write(destination, writer)


def calculate_sha256(path: Path) -> str:
    “””Calculate SHA-256 checksum.”””

    digest = hashlib.sha256()

    with path.open(“rb”) as file:
        for chunk in iter(
            lambda: file.read(1024 * 1024),
            b””,
        ):
            digest.update(chunk)

    return digest.hexdigest()


def export_dataset(
    input_path: Path,
    output_path: Path,
    output_format: str | None = None,
    template_path: Path | None = None,
    mapping_path: Path | None = None,
) -> dict[str, Any]:
    “””Execute the complete dataset export workflow.”””

    records = load_records(input_path)

    mapping = load_mapping(mapping_path)

    records = map_records(records, mapping)

    output_format = (
        output_format or output_path.suffix.lstrip(“.”)
    ).lower()

    if output_format not in {
        extension.lstrip(“.”)
        for extension in SUPPORTED_OUTPUT_FORMATS
    }:
        raise ExportError(
            f”Unsupported output format: {output_format}”
        )

    destination = output_path.expanduser().resolve()

    if destination.suffix.lower() != f”.{output_format}”:
        destination = destination.with_suffix(
            f”.{output_format}”
        )

    if destination == input_path.expanduser().resolve():
        raise ExportError(
            “Input and output paths must be different.”
        )

    if template_path:
        resolved_template = template_path.expanduser().resolve()

        if destination == resolved_template:
            raise ExportError(
                “Output cannot overwrite the template.”
            )

        if output_format != “xlsx”:
            raise TemplateError(
                “Excel templates are supported only for XLSX exports.”
            )

    else:
        resolved_template = None

    headers = determine_headers(records)

    if output_format == “json”:
        export_json(records, destination)

    elif output_format == “csv”:
        export_csv(
            records,
            destination,
            headers,
        )

    elif output_format == “xlsx”:
        export_xlsx(
            records,
            destination,
            resolved_template,
            headers,
        )

    result = {
        “status”: “success”,
        “input”: str(input_path),
        “output”: str(destination),
        “format”: output_format,
        “records_exported”: len(records),
        “columns”: len(headers),
        “sha256”: calculate_sha256(destination),
        “file_size_bytes”: destination.stat().st_size,
        “exported_at”: datetime.now().astimezone().isoformat(),
    }

    LOGGER.info(
        “Export completed: %s records -> %s”,
        len(records),
        destination,
    )

    return result


def build_parser() -> argparse.ArgumentParser:
    “””Build command-line argument parser.”””

    parser = argparse.ArgumentParser(
        description=(
            “Export MedOrbits datasets using configurable templates.”
        ),
    )

    parser.add_argument(
        “—input”,
        required=True,
        type=Path,
        help=“Input JSON or CSV file.”,
    )

    parser.add_argument(
        “—output”,
        required=True,
        type=Path,
        help=“Destination file path.”,
    )

    parser.add_argument(
        “—format”,
        choices=[“json”, “csv”, “xlsx”],
        help=“Output format. Defaults to output filename extension.”,
    )

    parser.add_argument(
        “—template”,
        type=Path,
        help=“Optional XLSX template file.”,
    )

    parser.add_argument(
        “—mapping”,
        type=Path,
        help=“Optional JSON source-to-output column mapping.”,
    )

    parser.add_argument(
        “—verbose”,
        action=“store_true”,
        help=“Enable debug logging.”,
    )

    return parser


def main(argv: Sequence[str] | None = None) -> int:
    “””CLI entry point.”””

    parser = build_parser()
    args = parser.parse_args(argv)

    configure_logging(args.verbose)

    try:
        result = export_dataset(
            input_path=args.input,
            output_path=args.output,
            output_format=args.format,
            template_path=args.template,
            mapping_path=args.mapping,
        )

        print(
            json.dumps(
                result,
                indent=2,
                ensure_ascii=False,
            )
        )

        return 0

    except (ExportError, OSError, ValueError) as exc:
        LOGGER.error(“%s”, exc)

        print(
            json.dumps(
                {
                    “status”: “error”,
                    “message”: str(exc),
                },
                indent=2,
            ),
            file=sys.stderr,
        )

        return 1


if __name__ == “__main__”:
    raise SystemExit(main())
