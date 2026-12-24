#!/usr/bin/env python3
"""
MedOrbits Data Import Engine
============================

Python 3.12+

Features:
- Import JSON, CSV and XLSX datasets.
- Apply reusable JSON import templates.
- Map and transform nested fields.
- Validate required fields and data types.
- Detect duplicate records.
- Support append, replace and merge strategies.
- Support JSON, CSV and XLSX destinations.
- Generate import manifests and reports.
- Create backups before replacing existing data.
- Preserve original source files.
- Atomic writes and repository path protection.
- Dry-run by default.
- Optional partial import of valid records.

XLSX support:
    pip install openpyxl

Example:
    python import_data.py --source incoming/colleges.csv \
        --template python/scripts/data/templates/college-import.json \
        --target data/colleges.json --format json

Apply:
    Add --apply.

Merge:
    Add --strategy merge --key id --apply.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import io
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

SUPPORTED_INPUTS = {
    "json",
    "csv",
    "xlsx",
}

SUPPORTED_TARGETS = {
    "json",
    "csv",
    "xlsx",
}

MAX_INPUT_SIZE = 50 * 1024 * 1024
MAX_RECORDS = 1_000_000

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

REPORT_DIRECTORY = Path(
    ".automation/data-import/reports"
)

BACKUP_DIRECTORY = Path(
    ".automation/data-import/backups"
)

MANIFEST_DIRECTORY = Path(
    ".automation/data-import/manifests"
)


class ImportErrorSafe(RuntimeError):
    """Raised when an import operation cannot be completed safely."""


@dataclass
class ImportIssue:
    row: int | None
    field: str | None
    severity: str
    message: str


@dataclass
class ImportReport:
    version: str
    started_at: str
    finished_at: str | None = None
    status: str = "running"
    mode: str = "dry-run"
    source: str = ""
    template: str = ""
    target: str = ""
    strategy: str = "append"
    input_records: int = 0
    imported_records: int = 0
    skipped_records: int = 0
    rejected_records: int = 0
    duplicate_records: int = 0
    issues: list[dict[str, Any]] = field(default_factory=list)
    source_sha256: str | None = None
    target_sha256_before: str | None = None
    target_sha256_after: str | None = None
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
    if relative.is_absolute():
        raise ImportErrorSafe(
            f"Absolute paths are not permitted: {relative}"
        )

    result = (root / relative).resolve()

    if not is_inside(result, root):
        raise ImportErrorSafe(
            f"Path escapes repository root: {relative}"
        )

    return result


def discover_root(supplied: Path | None) -> Path:
    if supplied:
        root = supplied.expanduser().resolve()

        if not root.is_dir():
            raise ImportErrorSafe(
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

    raise ImportErrorSafe(
        "Repository root not found. Pass --root."
    )


def atomic_write(path: Path, content: bytes) -> None:
    path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    temporary = path.with_name(
        path.name + ".medorbits-tmp"
    )

    try:
        with temporary.open("wb") as stream:
            stream.write(content)
            stream.flush()
            os.fsync(stream.fileno())

        os.replace(temporary, path)

    finally:
        if temporary.exists():
            temporary.unlink()


def load_json(path: Path) -> Any:
    try:
        return json.loads(
            path.read_text(encoding="utf-8-sig")
        )

    except json.JSONDecodeError as exc:
        raise ImportErrorSafe(
            f"Invalid JSON in {path}: "
            f"line {exc.lineno}, column {exc.colno}"
        ) from exc


def load_template(path: Path) -> dict[str, Any]:
    if not path.is_file():
        raise ImportErrorSafe(
            f"Template does not exist: {path}"
        )

    template = load_json(path)

    if not isinstance(template, dict):
        raise ImportErrorSafe(
            "Import template must be a JSON object."
        )

    if template.get("templateVersion") not in {
        "1.0",
        "1.0.0",
    }:
        raise ImportErrorSafe(
            "Unsupported template version."
        )

    fields = template.get("fields")

    if not isinstance(fields, list) or not fields:
        raise ImportErrorSafe(
            "Template must contain a non-empty fields array."
        )

    seen_targets: set[str] = set()

    for item in fields:
        if not isinstance(item, dict):
            raise ImportErrorSafe(
                "Each template field must be an object."
            )

        source = item.get("source")
        target = item.get("target")

        if not isinstance(source, str) or not source.strip():
            raise ImportErrorSafe(
                "Every field requires a source name."
            )

        if not isinstance(target, str) or not target.strip():
            raise ImportErrorSafe(
                "Every field requires a target name."
            )

        if target in seen_targets:
            raise ImportErrorSafe(
                f"Duplicate target field: {target}"
            )

        seen_targets.add(target)

    return template


def load_json_records(path: Path) -> list[dict[str, Any]]:
    data = load_json(path)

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
        raise ImportErrorSafe(
            "JSON source must contain an object or array."
        )

    if len(records) > MAX_RECORDS:
        raise ImportErrorSafe(
            "Input exceeds the record limit."
        )

    if not all(
        isinstance(record, dict)
        for record in records
    ):
        raise ImportErrorSafe(
            "All imported records must be JSON objects."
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
            raise ImportErrorSafe(
                "CSV has no header row."
            )

        if len(set(reader.fieldnames)) != len(reader.fieldnames):
            raise ImportErrorSafe(
                "CSV contains duplicate column names."
            )

        records = []

        for row in reader:
            records.append(dict(row))

            if len(records) > MAX_RECORDS:
                raise ImportErrorSafe(
                    "Input exceeds the record limit."
                )

    return records


def load_xlsx_records(path: Path) -> list[dict[str, Any]]:
    try:
        from openpyxl import load_workbook

    except ImportError as exc:
        raise ImportErrorSafe(
            "XLSX requires openpyxl. "
            "Install with: pip install openpyxl"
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

        names = [
            str(value).strip() if value is not None else ""
            for value in headers
        ]

        if not any(names):
            raise ImportErrorSafe(
                "XLSX has no valid header row."
            )

        if len([name for name in names if name]) != len(
            set(name for name in names if name)
        ):
            raise ImportErrorSafe(
                "XLSX contains duplicate column names."
            )

        records = []

        for row in iterator:
            record = {
                names[index]: value
                for index, value in enumerate(row)
                if index < len(names) and names[index]
            }

            if not any(
                value is not None
                for value in record.values()
            ):
                continue

            records.append(record)

            if len(records) > MAX_RECORDS:
                raise ImportErrorSafe(
                    "Input exceeds the record limit."
                )

        return records

    finally:
        workbook.close()


def load_source(path: Path) -> list[dict[str, Any]]:
    extension = path.suffix.lower().lstrip(".")

    if extension == "json":
        return load_json_records(path)

    if extension == "csv":
        return load_csv_records(path)

    if extension == "xlsx":
        return load_xlsx_records(path)

    raise ImportErrorSafe(
        f"Unsupported input extension: {extension}"
    )


def get_nested_value(
    record: dict[str, Any],
    key: str,
) -> Any:
    value: Any = record

    for part in key.split("."):
        if not isinstance(value, dict):
            return None

        value = value.get(part)

    return value


def set_nested_value(
    record: dict[str, Any],
    key: str,
    value: Any,
) -> None:
    parts = key.split(".")
    current = record

    for part in parts[:-1]:
        if part not in current:
            current[part] = {}

        if not isinstance(current[part], dict):
            raise ImportErrorSafe(
                f"Cannot map nested field through non-object: {key}"
            )

        current = current[part]

    current[parts[-1]] = value


def transform_value(
    value: Any,
    transform: str | None,
) -> Any:
    if value is None or not transform:
        return value

    if transform == "string":
        return str(value)

    if transform == "trim":
        return str(value).strip()

    if transform == "lower":
        return str(value).lower()

    if transform == "upper":
        return str(value).upper()

    if transform == "title":
        return str(value).title()

    if transform == "integer":
        return int(value)

    if transform == "number":
        number = Decimal(str(value))

        if not number.is_finite():
            raise ValueError("Number must be finite.")

        return float(number)

    if transform == "boolean":
        if isinstance(value, bool):
            return value

        normalized = str(value).strip().lower()

        if normalized in {"true", "1", "yes", "y"}:
            return True

        if normalized in {"false", "0", "no", "n"}:
            return False

        raise ValueError(
            f"Invalid boolean value: {value!r}"
        )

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

    if transform == "json":
        if isinstance(value, str):
            return json.loads(value)

        return value

    raise ValueError(
        f"Unsupported transformation: {transform}"
    )


def type_is_valid(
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
        try:
            date.fromisoformat(str(value))
            return True
        except ValueError:
            return False

    return False


def map_record(
    record: dict[str, Any],
    fields: list[dict[str, Any]],
    row: int,
) -> tuple[dict[str, Any], list[ImportIssue]]:
    mapped: dict[str, Any] = {}
    issues: list[ImportIssue] = []

    for specification in fields:
        source = specification["source"]
        target = specification["target"]

        value = get_nested_value(
            record,
            source,
        )

        if value is None or value == "":
            if "default" in specification:
                value = specification["default"]

            elif specification.get("required", False):
                issues.append(
                    ImportIssue(
                        row,
                        source,
                        "error",
                        "Required value is missing.",
                    )
                )
                continue

            else:
                continue

        try:
            value = transform_value(
                value,
                specification.get("transform"),
            )

        except (
            ValueError,
            TypeError,
            InvalidOperation,
            json.JSONDecodeError,
        ) as exc:
            issues.append(
                ImportIssue(
                    row,
                    source,
                    "error",
                    str(exc),
                )
            )
            continue

        expected = specification.get("type")

        if not type_is_valid(value, expected):
            issues.append(
                ImportIssue(
                    row,
                    target,
                    "error",
                    f"Expected {expected}, got {type(value).__name__}.",
                )
            )
            continue

        set_nested_value(
            mapped,
            target,
            value,
        )

    return mapped, issues


def stable_key(value: Any) -> str:
    return json.dumps(
        value,
        sort_keys=True,
        ensure_ascii=False,
        separators=(",", ":"),
        default=str,
    )


def deduplicate_import(
    records: list[dict[str, Any]],
    key: str | None,
) -> tuple[list[dict[str, Any]], int]:
    if not key:
        return records, 0

    seen: set[str] = set()
    unique: list[dict[str, Any]] = []
    duplicates = 0

    for record in records:
        value = get_nested_value(record, key)

        if value is None or value == "":
            unique.append(record)
            continue

        identity = stable_key(value)

        if identity in seen:
            duplicates += 1
            continue

        seen.add(identity)
        unique.append(record)

    return unique, duplicates


def read_target(
    path: Path,
    output_format: str,
) -> list[dict[str, Any]]:
    if not path.exists():
        return []

    if output_format == "json":
        return load_json_records(path)

    if output_format == "csv":
        return load_csv_records(path)

    if output_format == "xlsx":
        return load_xlsx_records(path)

    raise ImportErrorSafe(
        f"Unsupported target format: {output_format}"
    )


def merge_records(
    existing: list[dict[str, Any]],
    incoming: list[dict[str, Any]],
    key: str,
) -> tuple[list[dict[str, Any]], int, int]:
    indexed: dict[str, dict[str, Any]] = {}

    for record in existing:
        value = get_nested_value(record, key)

        if value is None or value == "":
            raise ImportErrorSafe(
                f"Existing record is missing merge key: {key}"
            )

        identity = stable_key(value)

        if identity in indexed:
            raise ImportErrorSafe(
                f"Existing target contains duplicate key: {value}"
            )

        indexed[identity] = dict(record)

    inserted = 0
    updated = 0

    for record in incoming:
        value = get_nested_value(record, key)

        if value is None or value == "":
            raise ImportErrorSafe(
                f"Incoming record is missing merge key: {key}"
            )

        identity = stable_key(value)

        if identity in indexed:
            indexed[identity].update(record)
            updated += 1

        else:
            indexed[identity] = dict(record)
            inserted += 1

    return (
        list(indexed.values()),
        inserted,
        updated,
    )


def serialize_json(records: list[dict[str, Any]]) -> bytes:
    return (
        json.dumps(
            records,
            indent=2,
            ensure_ascii=False,
            default=str,
        ) + "\n"
    ).encode("utf-8")


def serialize_csv(
    records: list[dict[str, Any]],
    template: dict[str, Any],
) -> bytes:
    buffer = io.StringIO(newline="")

    headers = [
        item["target"]
        for item in template["fields"]
    ]

    writer = csv.DictWriter(
        buffer,
        fieldnames=headers,
        extrasaction="ignore",
    )

    writer.writeheader()

    for record in records:
        row = {}

        for header in headers:
            value = get_nested_value(
                record,
                header,
            )

            if isinstance(value, (dict, list)):
                value = json.dumps(
                    value,
                    ensure_ascii=False,
                )

            row[header] = value

        writer.writerow(row)

    return buffer.getvalue().encode("utf-8-sig")


def serialize_xlsx(
    records: list[dict[str, Any]],
    template: dict[str, Any],
) -> bytes:
    try:
        from openpyxl import Workbook
        from openpyxl.styles import Font, PatternFill

    except ImportError as exc:
        raise ImportErrorSafe(
            "XLSX output requires openpyxl. "
            "Install with: pip install openpyxl"
        ) from exc

    workbook = Workbook()
    sheet = workbook.active

    sheet.title = str(
        template.get("sheetName", "Import")
    )[:31]

    headers = [
        item["target"]
        for item in template["fields"]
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
            value = get_nested_value(
                record,
                header,
            )

            if isinstance(value, (dict, list)):
                value = json.dumps(
                    value,
                    ensure_ascii=False,
                )

            row.append(value)

        sheet.append(row)

    sheet.freeze_panes = "A2"
    sheet.auto_filter.ref = sheet.dimensions

    import io

    buffer = io.BytesIO()
    workbook.save(buffer)
    workbook.close()

    return buffer.getvalue()


def serialize_target(
    records: list[dict[str, Any]],
    output_format: str,
    template: dict[str, Any],
) -> bytes:
    if output_format == "json":
        return serialize_json(records)

    if output_format == "csv":
        return serialize_csv(records, template)

    if output_format == "xlsx":
        return serialize_xlsx(records, template)

    raise ImportErrorSafe(
        f"Unsupported output format: {output_format}"
    )


def backup_target(
    root: Path,
    target: Path,
) -> str:
    stamp = datetime.now(
        timezone.utc
    ).strftime("%Y%m%d-%H%M%S")

    backup_root = safe_path(
        root,
        BACKUP_DIRECTORY / stamp,
    )

    relative = target.relative_to(root)
    backup = backup_root / relative

    backup.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    backup.write_bytes(target.read_bytes())

    return backup.relative_to(root).as_posix()


def save_report(
    root: Path,
    report: ImportReport,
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

    path = directory / f"import-{stamp}.json"

    atomic_write(
        path,
        (
            json.dumps(
                asdict(report),
                indent=2,
                ensure_ascii=False,
            ) + "\n"
        ).encode("utf-8"),
    )

    return path


def save_manifest(
    root: Path,
    report: ImportReport,
) -> Path:
    directory = safe_path(
        root,
        MANIFEST_DIRECTORY,
    )

    directory.mkdir(
        parents=True,
        exist_ok=True,
    )

    stamp = datetime.now(
        timezone.utc
    ).strftime("%Y%m%d-%H%M%S")

    path = directory / f"manifest-{stamp}.json"

    manifest = {
        "manifestVersion": "1.0.0",
        "generator": "MedOrbits Data Import Engine",
        "generatorVersion": VERSION,
        "generatedAt": utc_now(),
        "status": report.status,
        "source": report.source,
        "template": report.template,
        "target": report.target,
        "strategy": report.strategy,
        "inputRecords": report.input_records,
        "importedRecords": report.imported_records,
        "skippedRecords": report.skipped_records,
        "rejectedRecords": report.rejected_records,
        "duplicateRecords": report.duplicate_records,
        "sourceSha256": report.source_sha256,
        "targetSha256": report.target_sha256_after,
    }

    atomic_write(
        path,
        (
            json.dumps(
                manifest,
                indent=2,
                ensure_ascii=False,
            ) + "\n"
        ).encode("utf-8"),
    )

    return path


def run(args: argparse.Namespace) -> int:
    root = discover_root(args.root)

    source = safe_path(root, args.source)
    template_path = safe_path(root, args.template)
    target = safe_path(root, args.target)

    if not source.is_file():
        raise ImportErrorSafe(
            f"Source file not found: {source}"
        )

    if source.is_symlink():
        raise ImportErrorSafe(
            "Source cannot be a symlink."
        )

    if template_path.is_symlink():
        raise ImportErrorSafe(
            "Template cannot be a symlink."
        )

    if target.is_symlink():
        raise ImportErrorSafe(
            "Target cannot be a symlink."
        )

    if source.stat().st_size > MAX_INPUT_SIZE:
        raise ImportErrorSafe(
            "Source exceeds maximum input size."
        )

    if source.resolve() == target.resolve():
        raise ImportErrorSafe(
            "Source and target must be different files."
        )

    if target.suffix.lower() != "." + args.format:
        raise ImportErrorSafe(
            "Target extension must match --format."
        )

    if source.suffix.lower().lstrip(".") not in SUPPORTED_INPUTS:
        raise ImportErrorSafe(
            "Unsupported source file format."
        )

    template = load_template(template_path)
    source_records = load_source(source)

    report = ImportReport(
        version=VERSION,
        started_at=utc_now(),
        mode="apply" if args.apply else "dry-run",
        source=source.relative_to(root).as_posix(),
        template=template_path.relative_to(root).as_posix(),
        target=target.relative_to(root).as_posix(),
        strategy=args.strategy,
        input_records=len(source_records),
        source_sha256=sha256_file(source),
    )

    mapped_records = []
    issues: list[ImportIssue] = []

    for index, record in enumerate(
        source_records,
        start=1,
    ):
        mapped, row_issues = map_record(
            record,
            template["fields"],
            index,
        )

        issues.extend(row_issues)

        if any(
            issue.severity == "error"
            for issue in row_issues
        ):
            report.rejected_records += 1
            continue

        mapped_records.append(mapped)

    unique_records, duplicates = deduplicate_import(
        mapped_records,
        args.dedupe_key,
    )

    report.duplicate_records = duplicates
    report.skipped_records = duplicates

    if duplicates:
        report.warnings.append(
            f"{duplicates} duplicate input record(s) removed."
        )

    report.issues = [
        asdict(issue)
        for issue in issues
    ]

    if report.rejected_records and not args.allow_partial:
        report.status = "validation-failed"
        report.errors.append(
            "Records failed validation. "
            "Use --allow-partial to import valid records."
        )

        report_path = save_report(root, report)

        print(
            f"Import validation failed. Report: {report_path}"
        )

        return 1

    if args.strategy in {"replace", "merge"} and target.exists():
        existing = read_target(
            target,
            args.format,
        )
        report.target_sha256_before = sha256_file(target)

    else:
        existing = []

        if target.exists():
            report.target_sha256_before = sha256_file(target)

    if args.strategy == "append":
        final_records = existing + unique_records

    elif args.strategy == "replace":
        final_records = unique_records

    elif args.strategy == "merge":
        if not args.key:
            raise ImportErrorSafe(
                "Merge strategy requires --key."
            )

        final_records, inserted, updated = merge_records(
            existing,
            unique_records,
            args.key,
        )

        report.warnings.append(
            f"Merge results: {inserted} inserted, "
            f"{updated} updated."
        )

    else:
        raise ImportErrorSafe(
            f"Unsupported strategy: {args.strategy}"
        )

    report.imported_records = len(unique_records)

    payload = serialize_target(
        final_records,
        args.format,
        template,
    )

    report.target_sha256_after = sha256_bytes(payload)

    print("\nMedOrbits Data Import")
    print("=" * 38)
    print(f"Source: {source}")
    print(f"Template: {template_path}")
    print(f"Target: {target}")
    print(f"Strategy: {args.strategy}")
    print(f"Input records: {report.input_records}")
    print(f"Valid records: {len(mapped_records)}")
    print(f"Duplicate records: {duplicates}")
    print(f"Rejected records: {report.rejected_records}")
    print(f"Final target records: {len(final_records)}")

    if issues:
        print("\nValidation issues:")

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
        report_path = save_report(root, report)

        print("\nDry-run complete. Target was not modified.")
        print(f"Report: {report_path}")

        return 0

    if target.exists() and not args.force:
        report.status = "target-exists"
        report.errors.append(
            "Target exists. Use --force to back it up and replace it."
        )

        report_path = save_report(root, report)

        print(
            f"\nTarget preserved. Report: {report_path}"
        )

        return 1

    if target.exists():
        report.backup = backup_target(
            root,
            target,
        )

    atomic_write(
        target,
        payload,
    )

    report.status = "completed"

    report_path = save_report(root, report)
    manifest_path = save_manifest(root, report)

    print("\nImport completed.")
    print(f"Target: {target}")
    print(f"SHA-256: {report.target_sha256_after}")

    if report.backup:
        print(f"Backup: {report.backup}")

    print(f"Manifest: {manifest_path}")
    print(f"Report: {report_path}")

    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "Import MedOrbits data using reusable JSON templates."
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
        help="Input JSON, CSV or XLSX file.",
    )

    parser.add_argument(
        "--template",
        type=Path,
        required=True,
        help="JSON import template.",
    )

    parser.add_argument(
        "--target",
        type=Path,
        required=True,
        help="Repository-relative target file.",
    )

    parser.add_argument(
        "--format",
        choices=sorted(SUPPORTED_TARGETS),
        required=True,
        help="Target format.",
    )

    parser.add_argument(
        "--strategy",
        choices=["append", "replace", "merge"],
        default="append",
        help="How incoming records are applied.",
    )

    parser.add_argument(
        "--key",
        help="Unique key field for merge strategy.",
    )

    parser.add_argument(
        "--dedupe-key",
        help="Remove duplicate incoming records using this field.",
    )

    parser.add_argument(
        "--apply",
        action="store_true",
        help="Write the imported target.",
    )

    parser.add_argument(
        "--force",
        action="store_true",
        help="Back up and replace an existing target.",
    )

    parser.add_argument(
        "--allow-partial",
        action="store_true",
        help="Import valid records even if some records fail validation.",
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

    if args.strategy == "merge" and not args.key:
        parser.error("--strategy merge requires --key.")

    if args.force and not args.apply:
        parser.error("--force requires --apply.")

    try:
        return run(args)

    except KeyboardInterrupt:
        print("\nImport cancelled.")
        return 130

    except Exception as exc:
        print(
            f"\nData import failed: {exc}",
            file=sys.stderr,
        )
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
