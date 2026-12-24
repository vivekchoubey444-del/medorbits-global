#!/usr/bin/env python3
"""
MedOrbits Template-Based Data Export Engine
============================================

Python 3.12+

Capabilities:
- Export JSON, CSV and Excel source datasets.
- Apply reusable JSON export templates.
- Rename, select, reorder and transform fields.
- Validate required fields and data types.
- Support CSV, JSON, XLSX and Markdown output.
- Create export manifests and execution reports.
- Generate SHA-256 checksums.
- Preserve original source files.
- Support dry-run and explicit apply modes.
- Create timestamped backups before overwriting exports.
- Provide deterministic output and safe path handling.

Recommended template directory:
    python/scripts/data/templates/

Default output directory:
    exports/data/

Template example:
    python/scripts/data/templates/college-export.json

Python dependencies:
    openpyxl is required only for XLSX input/output.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
import re
import sys

from dataclasses import asdict, dataclass, field
from datetime import date, datetime, timezone
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any


VERSION = "1.0.0"
MIN_PYTHON = (3, 12)

DEFAULT_TEMPLATE_DIRECTORY = Path(
    "python/scripts/data/templates"
)

DEFAULT_OUTPUT_DIRECTORY = Path(
    "exports/data"
)

REPORT_DIRECTORY = Path(
    ".automation/data-export/reports"
)

MANIFEST_DIRECTORY = Path(
    ".automation/data-export/manifests"
)

BACKUP_DIRECTORY = Path(
    ".automation/data-export/backups"
)

SUPPORTED_INPUTS = {
    ".json",
    ".csv",
    ".xlsx",
}

SUPPORTED_OUTPUTS = {
    "json",
    "csv",
    "xlsx",
    "md",
}

EXCLUDED_DIRECTORIES = {
    ".git",
    ".venv",
    "venv",
    "__pycache__",
    "node_modules",
    ".automation",
    "dist",
    "build",
    "storage",
    "backups",
}

MAX_INPUT_SIZE = 50 * 1024 * 1024
MAX_RECORDS = 1_000_000


class ExportError(RuntimeError):
    """Raised when an export cannot be completed safely."""


@dataclass
class ExportIssue:
    row: int | None
    field: str | None
    severity: str
    message: str


@dataclass
class ExportReport:
    version: str
    started_at: str
    finished_at: str | None = None
    status: str = "running"
    mode: str = "dry-run"
    source: str = ""
    template: str = ""
    output: str = ""
    input_records: int = 0
    exported_records: int = 0
    rejected_records: int = 0
    issues: list[dict[str, Any]] = field(default_factory=list)
    source_sha256: str | None = None
    output_sha256: str | None = None
    backup: str | None = None
    warnings: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open("rb") as stream:
        for chunk in iter(
            lambda: stream.read(1024 * 1024),
            b"",
        ):
            digest.update(chunk)

    return digest.hexdigest()


def is_inside(path: Path, root: Path) -> bool:
    try:
        path.resolve().relative_to(root.resolve())
        return True
    except ValueError:
        return False


def safe_path(root: Path, relative: Path) -> Path:
    destination = (root / relative).resolve()

    if not is_inside(destination, root):
        raise ExportError(
            f"Path escapes repository root: {relative}"
        )

    return destination


def atomic_write_bytes(path: Path, data: bytes) -> None:
    path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    temporary = path.with_name(
        path.name + ".medorbits-tmp"
    )

    try:
        with temporary.open("wb") as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())

        os.replace(temporary, path)

    finally:
        if temporary.exists():
            temporary.unlink()


def atomic_write_text(path: Path, content: str) -> None:
    atomic_write_bytes(
        path,
        content.encode("utf-8"),
    )


def discover_root(supplied: Path | None) -> Path:
    if supplied:
        root = supplied.expanduser().resolve()

        if not root.is_dir():
            raise ExportError(
                f"Repository root not found: {root}"
            )

        return root

    current = Path(__file__).resolve().parent

    for candidate in [current, *current.parents]:
        if (
            (candidate / ".git").exists()
            or (candidate / "package.json").exists()
            or (candidate / "index.html").exists()
        ):
            return candidate

    raise ExportError(
        "Could not discover repository root. Use --root."
    )


def read_json(path: Path) -> Any:
    try:
        return json.loads(
            path.read_text(encoding="utf-8-sig")
        )
    except json.JSONDecodeError as exc:
        raise ExportError(
            f"Invalid JSON in {path}: "
            f"line {exc.lineno}, column {exc.colno}"
        ) from exc


def load_template(path: Path) -> dict[str, Any]:
    if path.suffix.lower() != ".json":
        raise ExportError(
            "Export templates must be JSON files."
        )

    if not path.is_file():
        raise ExportError(
            f"Template does not exist: {path}"
        )

    template = read_json(path)

    if not isinstance(template, dict):
        raise ExportError(
            "Template root must be a JSON object."
        )

    if template.get("templateVersion") not in {
        "1.0",
        "1.0.0",
    }:
        raise ExportError(
            "Unsupported or missing templateVersion. "
            "Expected 1.0 or 1.0.0."
        )

    fields = template.get("fields")

    if not isinstance(fields, list) or not fields:
        raise ExportError(
            "Template must contain a non-empty fields array."
        )

    for item in fields:
        if not isinstance(item, dict):
            raise ExportError(
                "Every template field must be an object."
            )

        if not isinstance(item.get("source"), str):
            raise ExportError(
                "Every field needs a source property."
            )

        if not isinstance(item.get("target"), str):
            raise ExportError(
                "Every field needs a target property."
            )

    return template


def discover_inputs(directory: Path) -> list[Path]:
    if not directory.exists():
        return []

    results = []

    for path in directory.rglob("*"):
        if not path.is_file():
            continue

        if path.is_symlink():
            continue

        if any(
            part in EXCLUDED_DIRECTORIES
            for part in path.relative_to(directory).parts
        ):
            continue

        if path.suffix.lower() not in SUPPORTED_INPUTS:
            continue

        if path.stat().st_size > MAX_INPUT_SIZE:
            continue

        results.append(path)

    return sorted(results)


def load_json_records(path: Path) -> list[dict[str, Any]]:
    data = read_json(path)

    if isinstance(data, list):
        records = data

    elif isinstance(data, dict):
        records = None

        for key in (
            "data",
            "items",
            "records",
            "results",
            "rows",
        ):
            if isinstance(data.get(key), list):
                records = data[key]
                break

        if records is None:
            records = [data]

    else:
        raise ExportError(
            "JSON source must contain an object or array."
        )

    if len(records) > MAX_RECORDS:
        raise ExportError(
            "Input exceeds maximum record limit."
        )

    if not all(
        isinstance(record, dict)
        for record in records
    ):
        raise ExportError(
            "Every source record must be an object."
        )

    return records


def load_csv_records(path: Path) -> list[dict[str, Any]]:
    with path.open(
        "r",
        encoding="utf-8-sig",
        newline="",
    ) as stream:
        reader = csv.DictReader(stream)

        if not reader.fieldnames:
            raise ExportError(
                "CSV file has no header row."
            )

        records = []

        for row in reader:
            records.append(dict(row))

            if len(records) > MAX_RECORDS:
                raise ExportError(
                    "Input exceeds maximum record limit."
                )

    return records


def load_xlsx_records(path: Path) -> list[dict[str, Any]]:
    try:
        from openpyxl import load_workbook
    except ImportError as exc:
        raise ExportError(
            "XLSX input requires openpyxl. "
            "Install it with: pip install openpyxl"
        ) from exc

    workbook = load_workbook(
        path,
        read_only=True,
        data_only=True,
    )

    try:
        sheet = workbook.active
        iterator = sheet.iter_rows(values_only=True)

        headers = next(iterator, None)

        if not headers:
            return []

        normalized_headers = [
            str(value).strip() if value is not None else ""
            for value in headers
        ]

        if not any(normalized_headers):
            raise ExportError(
                "XLSX worksheet has no usable header row."
            )

        records = []

        for row in iterator:
            record = {
                normalized_headers[index]: value
                for index, value in enumerate(row)
                if index < len(normalized_headers)
                and normalized_headers[index]
            }

            if not any(
                value is not None
                for value in record.values()
            ):
                continue

            records.append(record)

            if len(records) > MAX_RECORDS:
                raise ExportError(
                    "Input exceeds maximum record limit."
                )

        return records

    finally:
        workbook.close()


def load_records(path: Path) -> list[dict[str, Any]]:
    if path.suffix.lower() == ".json":
        return load_json_records(path)

    if path.suffix.lower() == ".csv":
        return load_csv_records(path)

    if path.suffix.lower() == ".xlsx":
        return load_xlsx_records(path)

    raise ExportError(
        f"Unsupported input type: {path.suffix}"
    )


def get_nested_value(
    record: dict[str, Any],
    key: str,
) -> Any:
    current: Any = record

    for part in key.split("."):
        if not isinstance(current, dict):
            return None

        current = current.get(part)

    return current


def normalize_value(value: Any) -> Any:
    if isinstance(value, datetime):
        return value.isoformat()

    if isinstance(value, date):
        return value.isoformat()

    if isinstance(value, Decimal):
        return str(value)

    if isinstance(value, tuple):
        return list(value)

    return value


def transform_value(
    value: Any,
    transform: str | None,
) -> Any:
    if value is None or not transform:
        return normalize_value(value)

    value = normalize_value(value)

    if transform == "string":
        return str(value)

    if transform == "integer":
        try:
            return int(value)
        except (ValueError, TypeError, OverflowError):
            raise ValueError(
                f"Cannot convert {value!r} to integer."
            )

    if transform == "number":
        try:
            number = Decimal(str(value))

            if not number.is_finite():
                raise InvalidOperation

            return float(number)

        except (InvalidOperation, ValueError):
            raise ValueError(
                f"Cannot convert {value!r} to number."
            )

    if transform == "boolean":
        if isinstance(value, bool):
            return value

        normalized = str(value).strip().lower()

        if normalized in {"true", "1", "yes", "y"}:
            return True

        if normalized in {"false", "0", "no", "n"}:
            return False

        raise ValueError(
            f"Cannot convert {value!r} to boolean."
        )

    if transform == "lower":
        return str(value).lower()

    if transform == "upper":
        return str(value).upper()

    if transform == "title":
        return str(value).title()

    if transform == "trim":
        return str(value).strip()

    if transform == "date":
        if isinstance(value, datetime):
            return value.date().isoformat()

        if isinstance(value, date):
            return value.isoformat()

        return date.fromisoformat(
            str(value)
        ).isoformat()

    if transform == "iso-datetime":
        if isinstance(value, datetime):
            return value.isoformat()

        return datetime.fromisoformat(
            str(value)
        ).isoformat()

    raise ValueError(
        f"Unsupported transformation: {transform}"
    )


def validate_type(
    value: Any,
    expected: str | None,
) -> bool:
    if value is None or not expected:
        return True

    if expected == "string":
        return isinstance(value, str)

    if expected == "integer":
        return (
            isinstance(value, int)
            and not isinstance(value, bool)
        )

    if expected == "number":
        return (
            isinstance(value, (int, float))
            and not isinstance(value, bool)
        )

    if expected == "boolean":
        return isinstance(value, bool)

    if expected == "array":
        return isinstance(value, list)

    if expected == "object":
        return isinstance(value, dict)

    if expected == "date":
        if not isinstance(value, str):
            return False

        try:
            date.fromisoformat(value)
            return True
        except ValueError:
            return False

    return False


def project_record(
    source_record: dict[str, Any],
    fields: list[dict[str, Any]],
    row_number: int,
) -> tuple[dict[str, Any], list[ExportIssue]]:
    output: dict[str, Any] = {}
    issues: list[ExportIssue] = []

    for field_spec in fields:
        source_key = field_spec["source"]
        target_key = field_spec["target"]

        required = bool(
            field_spec.get("required", False)
        )

        value = get_nested_value(
            source_record,
            source_key,
        )

        if value is None or value == "":
            default = field_spec.get("default")

            if default is not None:
                value = default

            elif required:
                issues.append(
                    ExportIssue(
                        row=row_number,
                        field=source_key,
                        severity="error",
                        message="Required value is missing.",
                    )
                )
                continue

            else:
                continue

        try:
            value = transform_value(
                value,
                field_spec.get("transform"),
            )

        except ValueError as exc:
            issues.append(
                ExportIssue(
                    row=row_number,
                    field=source_key,
                    severity="error",
                    message=str(exc),
                )
            )
            continue

        expected = field_spec.get("type")

        if not validate_type(value, expected):
            issues.append(
                ExportIssue(
                    row=row_number,
                    field=target_key,
                    severity="error",
                    message=(
                        f"Expected {expected}; "
                        f"received {type(value).__name__}."
                    ),
                )
            )
            continue

        output[target_key] = value

    return output, issues


def project_records(
    records: list[dict[str, Any]],
    template: dict[str, Any],
) -> tuple[list[dict[str, Any]], list[ExportIssue]]:
    fields = template["fields"]

    exported = []
    issues: list[ExportIssue] = []

    for index, record in enumerate(records, start=1):
        projected, row_issues = project_record(
            record,
            fields,
            index,
        )

        issues.extend(row_issues)

        has_error = any(
            issue.severity == "error"
            for issue in row_issues
        )

        if has_error:
            continue

        exported.append(projected)

    return exported, issues


def serialize_json(records: list[dict[str, Any]]) -> bytes:
    return (
        json.dumps(
            records,
            indent=2,
            ensure_ascii=False,
            default=normalize_value,
        )
        + "\n"
    ).encode("utf-8")


def serialize_csv(
    records: list[dict[str, Any]],
    fields: list[dict[str, Any]],
) -> bytes:
    import io

    buffer = io.StringIO(newline="")

    headers = [
        item["target"]
        for item in fields
    ]

    writer = csv.DictWriter(
        buffer,
        fieldnames=headers,
        extrasaction="ignore",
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

    return buffer.getvalue().encode("utf-8-sig")


def serialize_xlsx(
    records: list[dict[str, Any]],
    fields: list[dict[str, Any]],
    template: dict[str, Any],
) -> bytes:
    try:
        from openpyxl import Workbook
        from openpyxl.styles import Font, PatternFill
    except ImportError as exc:
        raise ExportError(
            "XLSX output requires openpyxl. "
            "Install it with: pip install openpyxl"
        ) from exc

    workbook = Workbook()
    sheet = workbook.active

    sheet.title = str(
        template.get("sheetName", "Export")
    )[:31]

    headers = [
        item["target"]
        for item in fields
    ]

    sheet.append(headers)

    for cell in sheet[1]:
        cell.font = Font(
            bold=True,
            color="FFFFFF",
        )
        cell.fill = PatternFill(
            fill_type="solid",
            fgColor="401B32",
        )

    for record in records:
        row = []

        for header in headers:
            value = record.get(header)

            if isinstance(value, (dict, list)):
                value = json.dumps(
                    value,
                    ensure_ascii=False,
                )

            row.append(value)

        sheet.append(row)

    sheet.freeze_panes = "A2"
    sheet.auto_filter.ref = sheet.dimensions

    for column in sheet.columns:
        letter = column[0].column_letter

        maximum = max(
            len(str(cell.value or ""))
            for cell in column
        )

        sheet.column_dimensions[letter].width = min(
            max(maximum + 2, 12),
            45,
        )

    import io

    buffer = io.BytesIO()
    workbook.save(buffer)
    workbook.close()

    return buffer.getvalue()


def serialize_markdown(
    records: list[dict[str, Any]],
    fields: list[dict[str, Any]],
    title: str,
) -> bytes:
    headers = [
        item["target"]
        for item in fields
    ]

    lines = [
        f"# {title}",
        "",
        f"Records exported: {len(records)}",
        "",
        "| " + " | ".join(headers) + " |",
        "| " + " | ".join(
            "---" for _ in headers
        ) + " |",
    ]

    for record in records:
        values = []

        for header in headers:
            value = record.get(header, "")

            if isinstance(value, (dict, list)):
                value = json.dumps(
                    value,
                    ensure_ascii=False,
                )

            value = str(value)
            value = value.replace("|", "\\|")
            value = value.replace("\n", " ")

            values.append(value)

        lines.append(
            "| " + " | ".join(values) + " |"
        )

    return (
        "\n".join(lines) + "\n"
    ).encode("utf-8")


def serialize(
    records: list[dict[str, Any]],
    template: dict[str, Any],
    output_format: str,
) -> bytes:
    fields = template["fields"]
    title = template.get(
        "name",
        "MedOrbits Data Export",
    )

    if output_format == "json":
        return serialize_json(records)

    if output_format == "csv":
        return serialize_csv(records, fields)

    if output_format == "xlsx":
        return serialize_xlsx(
            records,
            fields,
            template,
        )

    if output_format == "md":
        return serialize_markdown(
            records,
            fields,
            title,
        )

    raise ExportError(
        f"Unsupported output format: {output_format}"
    )


def backup_existing(
    root: Path,
    output: Path,
) -> str:
    relative = output.relative_to(root)

    stamp = datetime.now(
        timezone.utc
    ).strftime("%Y%m%d-%H%M%S")

    backup_root = safe_path(
        root,
        BACKUP_DIRECTORY / stamp,
    )

    backup = backup_root / relative
    backup.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    backup.write_bytes(
        output.read_bytes()
    )

    return backup.relative_to(root).as_posix()


def write_report(
    root: Path,
    report: ExportReport,
) -> Path:
    report.finished_at = utc_now()

    directory = safe_path(
        root,
        REPORT_DIRECTORY,
    )

    directory.mkdir(
        parents=True,
        exist_ok=True,
    )

    stamp = datetime.now(
        timezone.utc
    ).strftime("%Y%m%d-%H%M%S")

    path = directory / f"export-{stamp}.json"

    atomic_write_text(
        path,
        json.dumps(
            asdict(report),
            indent=2,
            ensure_ascii=False,
        ) + "\n",
    )

    return path


def build_export_manifest(
    report: ExportReport,
) -> dict[str, Any]:
    return {
        "manifestVersion": "1.0.0",
        "generator": "MedOrbits Data Export Engine",
        "generatorVersion": VERSION,
        "generatedAt": utc_now(),
        "status": report.status,
        "source": report.source,
        "template": report.template,
        "output": report.output,
        "sourceSha256": report.source_sha256,
        "outputSha256": report.output_sha256,
        "inputRecords": report.input_records,
        "exportedRecords": report.exported_records,
        "rejectedRecords": report.rejected_records,
    }


def run(args: argparse.Namespace) -> int:
    root = discover_root(args.root)

    source = safe_path(root, args.source)
    template_path = safe_path(root, args.template)

    output_relative = Path(args.output)

    if output_relative.is_absolute():
        raise ExportError(
            "Output must be a repository-relative path."
        )

    output = safe_path(
        root,
        output_relative,
    )

    if not source.is_file():
        raise ExportError(
            f"Source file does not exist: {source}"
        )

    if source.is_symlink() or not is_inside(source, root):
        raise ExportError(
            "Source file is not a safe repository path."
        )

    if template_path.is_symlink():
        raise ExportError(
            "Template file cannot be a symlink."
        )

    if source.stat().st_size > MAX_INPUT_SIZE:
        raise ExportError(
            "Source file exceeds the maximum input size."
        )

    if output.suffix.lower() in SUPPORTED_INPUTS:
        raise ExportError(
            "Output must use a distinct export format."
        )

    if output.suffix.lower() != "." + args.format:
        raise ExportError(
            "Output file extension must match --format."
        )

    if source.resolve() == output.resolve():
        raise ExportError(
            "Source and output must be different files."
        )

    if args.manifest:
        manifest_relative = Path(args.manifest)

        if manifest_relative.is_absolute():
            raise ExportError(
                "Manifest path must be repository-relative."
            )

        manifest_path = safe_path(
            root,
            manifest_relative,
        )

        if manifest_path.resolve() in {
            source.resolve(),
            template_path.resolve(),
            output.resolve(),
        }:
            raise ExportError(
                "Manifest must use a separate file path."
            )

    else:
        manifest_path = None

    template = load_template(template_path)
    records = load_records(source)

    exported, issues = project_records(
        records,
        template,
    )

    report = ExportReport(
        version=VERSION,
        started_at=utc_now(),
        mode="apply" if args.apply else "dry-run",
        source=source.relative_to(root).as_posix(),
        template=template_path.relative_to(root).as_posix(),
        output=output.relative_to(root).as_posix(),
        input_records=len(records),
        exported_records=len(exported),
        rejected_records=len(records) - len(exported),
        issues=[
            asdict(issue)
            for issue in issues
        ],
        source_sha256=sha256_file(source),
    )

    if report.rejected_records and not args.allow_partial:
        report.errors.append(
            "Some records failed validation. "
            "Use --allow-partial to export valid records."
        )

        report.status = "validation-failed"
        report_path = write_report(root, report)

        print(
            f"Validation failed. Report: {report_path}"
        )

        return 1

    payload = serialize(
        exported,
        template,
        args.format,
    )

    report.output_sha256 = sha256_bytes(payload)

    print("\nMedOrbits Template Data Export")
    print("=" * 42)
    print(f"Source: {source}")
    print(f"Template: {template_path}")
    print(f"Output: {output}")
    print(f"Input records: {len(records)}")
    print(f"Exportable records: {len(exported)}")
    print(f"Rejected records: {report.rejected_records}")
    print(f"Output format: {args.format.upper()}")

    if issues:
        print(f"\nValidation issues: {len(issues)}")

        for issue in issues[:20]:
            print(
                f"  Row {issue.row}, "
                f"{issue.field}: {issue.message}"
            )

        if len(issues) > 20:
            print(
                f"  ... and {len(issues) - 20} more."
            )

    if not args.apply:
        report.status = "dry-run-complete"
        report_path = write_report(root, report)

        print("\nDry-run completed. No export file was written.")
        print(f"Report: {report_path}")

        return 0

    if output.exists() and not args.force:
        report.status = "output-exists"
        report.errors.append(
            "Output already exists. Use --force to replace it."
        )

        report_path = write_report(root, report)

        print(
            f"\nOutput preserved. Report: {report_path}"
        )

        return 1

    if output.exists():
        report.backup = backup_existing(
            root,
            output,
        )

    atomic_write_bytes(
        output,
        payload,
    )

    if manifest_path:
        manifest = build_export_manifest(report)

        atomic_write_text(
            manifest_path,
            json.dumps(
                manifest,
                indent=2,
                ensure_ascii=False,
            ) + "\n",
        )

    report.status = "completed"
    report_path = write_report(root, report)

    print("\nExport completed.")
    print(f"Output: {output}")
    print(f"SHA-256: {report.output_sha256}")

    if report.backup:
        print(f"Backup: {report.backup}")

    if manifest_path:
        print(f"Manifest: {manifest_path}")

    print(f"Report: {report_path}")

    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "Export MedOrbits datasets using reusable JSON templates."
        )
    )

    parser.add_argument(
        "--root",
        type=Path,
        help="MedOrbits repository root.",
    )

    parser.add_argument(
        "--source",
        type=Path,
        required=True,
        help="Source JSON, CSV or XLSX file.",
    )

    parser.add_argument(
        "--template",
        type=Path,
        required=True,
        help="JSON export template.",
    )

    parser.add_argument(
        "--output",
        type=Path,
        required=True,
        help="Repository-relative output path.",
    )

    parser.add_argument(
        "--format",
        choices=sorted(SUPPORTED_OUTPUTS),
        required=True,
        help="Output format.",
    )

    parser.add_argument(
        "--apply",
        action="store_true",
        help="Write the export file.",
    )

    parser.add_argument(
        "--force",
        action="store_true",
        help="Back up and replace an existing output.",
    )

    parser.add_argument(
        "--allow-partial",
        action="store_true",
        help="Export valid records when other records fail validation.",
    )

    parser.add_argument(
        "--manifest",
        type=Path,
        help="Optional repository-relative export manifest path.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"%(prog)s {VERSION}",
    )

    return parser


def main() -> int:
    if sys.version_info < MIN_PYTHON:
        print(
            "Python 3.12 or later is required.",
            file=sys.stderr,
        )
        return 2

    parser = build_parser()
    args = parser.parse_args()

    try:
        return run(args)

    except KeyboardInterrupt:
        print("\nExport cancelled.")
        return 130

    except Exception as exc:
        print(
            f"\nData export failed: {exc}",
            file=sys.stderr,
        )
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
