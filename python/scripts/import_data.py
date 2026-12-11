#!/usr/bin/env python3
“””
MedOrbits Universal Data Importer
=================================
Import JSON, JSONL, NDJSON, CSV, TSV and XML datasets into normalized JSON.

Python: 3.10+
Dependency: defusedxml

Safety:
- XML parsing protected against entity expansion and external entities.
- Input size and record count limits.
- Recursive discovery does not follow symbolic links.
- Output paths reject symbolic-link components.
- Dry-run is available; writes are not performed by default in dry-run mode.
- Existing files are not overwritten unless —overwrite is supplied.
- Individual output files are published atomically.
- Duplicate IDs are rejected within each dataset.

The importer validates structure, not the truth of source data.
“””

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
import re
import sys
import tempfile
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

from defusedxml import ElementTree as SafeET
from defusedxml.common import DefusedXmlException


VERSION = “2.0.0”
MAX_INPUT_BYTES = 20 * 1024 * 1024
MAX_RECORDS_PER_FILE = 100_000
MAX_TOTAL_RECORDS = 500_000
MAX_JSON_DEPTH = 100

SUPPORTED_EXTENSIONS = {
    “.json”, “.jsonl”, “.ndjson”, “.csv”, “.tsv”, “.xml”
}

WRAPPER_KEYS = (“records”, “items”, “results”, “entries”, “data”)

ID_FIELDS = (“id”, “uuid”, “record_id”, “code”, “slug”)

TITLE_FIELDS = (
    “title”, “name”, “label”, “question”, “course_name”,
    “college_name”, “university_name”, “job_title”, “career”,
)

EXCLUDED_DIRS = {
    “.git”, “node_modules”, “__pycache__”, “.venv”,
    “venv”, “dist”, “build”, “.next”, “.cache”,
}

KNOWN_DATASETS = {
    “colleges”: (
        “college”, “colleges”, “medical-colleges”,
        “institutions”, “institutes”,
    ),
    “universities”: (“university”, “universities”),
    “courses”: (
        “course”, “courses”, “degrees”, “programmes”, “programs”,
    ),
    “admissions”: (
        “admission”, “admissions”, “applications”,
        “counselling”, “counseling”,
    ),
    “entrance-exams”: (
        “entrance-exams”, “entrance_exams”, “exams”, “examinations”,
    ),
    “jobs”: (
        “jobs”, “job-listings”, “vacancies”,
        “job-categories”, “job_roles”,
    ),
    “careers”: (
        “career”, “careers”, “career-options”,
        “career-pathways”, “career-resources”,
    ),
    “scholarships”: (
        “scholarship”, “scholarships”, “grants”, “financial-aid”,
    ),
    “hostels”: (“hostel”, “hostels”, “accommodation”),
    “fees”: (
        “fee”, “fees”, “fee-structure”, “fee-structures”, “tuition-fees”,
    ),
    “documents”: (“document”, “documents”, “checklists”),
    “notifications”: (
        “notification”, “notifications”, “announcements”, “alerts”,
    ),
    “news”: (“news”, “articles”, “updates”),
    “releases”: (“new-releases”, “new_releases”, “releases”, “changelog”),
    “faqs”: (“faq”, “faqs”, “frequently-asked-questions”),
    “services”: (“service”, “services”),
    “testimonials”: (“testimonial”, “testimonials”, “reviews”),
    “countries”: (“country”, “countries”),
    “languages”: (“language”, “languages”, “i18n”),
    “scholarship-providers”: (
        “scholarship-providers”, “scholarship_providers”,
    ),
    “hostel-providers”: (“hostel-providers”, “hostel_providers”),
    “universities-directory”: (
        “university-directory”, “universities-directory”,
    ),
    “jobs-data”: (“jobs-data”, “job-data”, “employment-data”),
}


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def normalize_name(value: str) -> str:
    “””Return a portable lowercase dataset or filename identifier.”””
    value = re.sub(r”[^a-z0-9]+”, “-“, value.strip().lower())
    return value.strip(“-“) or “dataset”


def validate_dataset_name(value: str) -> str:
    name = normalize_name(value)
    if not name or name in {“.”, “..”}:
        raise ValueError(“Invalid dataset name.”)
    return name


def classify_dataset(path: Path, explicit: str | None = None) -> str:
    if explicit:
        return validate_dataset_name(explicit)

    stem = normalize_name(path.stem)
    matches: list[tuple[int, str]] = []

    for dataset, aliases in KNOWN_DATASETS.items():
        for alias in aliases:
            normalized_alias = normalize_name(alias)
            if (
                stem == normalized_alias
                or stem.startswith(normalized_alias + “-“)
                or stem.endswith(“-“ + normalized_alias)
                or f”-{normalized_alias}-“ in f”-{stem}-“
            ):
                matches.append((len(normalized_alias), dataset))

    if matches:
        matches.sort(key=lambda item: (item[0], item[1]), reverse=True)
        return matches[0][1]

    return validate_dataset_name(stem)


def reject_symlink(path: Path) -> None:
    “””Reject symlinks in an existing path and its existing parents.”””
    absolute = Path(os.path.abspath(path))
    current = Path(absolute.anchor)

    for part in absolute.parts[1:]:
        current = current / part
        try:
            if current.is_symlink():
                raise ValueError(f”Symbolic links are not allowed: {current}”)
        except OSError as exc:
            raise ValueError(f”Cannot inspect path {current}: {exc}”) from exc


def validate_input_path(path: Path) -> Path:
    reject_symlink(path)
    try:
        resolved = path.resolve(strict=True)
    except OSError as exc:
        raise ValueError(f”Cannot resolve input path {path}: {exc}”) from exc

    if not resolved.is_file() and not resolved.is_dir():
        raise ValueError(f”Input must be a file or directory: {resolved}”)

    return resolved


def validate_output_path(path: Path) -> Path:
    “””Resolve the parent but do not follow a potentially existing final link.”””
    absolute = Path(os.path.abspath(path))
    reject_symlink(absolute)

    parent = absolute.parent
    try:
        parent.mkdir(parents=True, exist_ok=True)
        resolved_parent = parent.resolve(strict=True)
    except OSError as exc:
        raise ValueError(f”Cannot prepare output directory {parent}: {exc}”) from exc

    if not resolved_parent.is_dir():
        raise ValueError(f”Output parent is not a directory: {resolved_parent}”)

    final_path = resolved_parent / absolute.name
    if final_path.exists() and final_path.is_dir():
        raise ValueError(f”Output path is a directory: {final_path}”)

    if final_path.is_symlink():
        raise ValueError(f”Output cannot be a symbolic link: {final_path}”)

    return final_path


def read_bytes(path: Path) -> bytes:
    try:
        size = path.stat().st_size
        if size > MAX_INPUT_BYTES:
            raise ValueError(
                f”Input exceeds the {MAX_INPUT_BYTES}-byte size limit.”
            )
        data = path.read_bytes()
    except OSError as exc:
        raise ValueError(f”Cannot read {path}: {exc}”) from exc

    if len(data) > MAX_INPUT_BYTES:
        raise ValueError(“Input exceeds the maximum allowed size.”)

    return data


def check_json_depth(value: Any, max_depth: int = MAX_JSON_DEPTH) -> None:
    “””Iteratively reject excessively nested JSON structures.”””
    stack: list[tuple[Any, int]] = [(value, 1)]

    while stack:
        current, depth = stack.pop()
        if depth > max_depth:
            raise ValueError(f”JSON nesting exceeds {max_depth} levels.”)

        if isinstance(current, dict):
            stack.extend((item, depth + 1) for item in current.values())
        elif isinstance(current, list):
            stack.extend((item, depth + 1) for item in current)


def enforce_record_limit(records: list[Any], source: str) -> list[Any]:
    if len(records) > MAX_RECORDS_PER_FILE:
        raise ValueError(
            f”{source}: record count exceeds {MAX_RECORDS_PER_FILE}.”
        )
    return records


def unwrap_json(value: Any) -> list[Any]:
    if isinstance(value, list):
        return value

    if isinstance(value, dict):
        for key in WRAPPER_KEYS:
            if isinstance(value.get(key), list):
                return value[key]
        return [value]

    raise ValueError(“JSON root must be an object or array.”)


def read_json(path: Path) -> list[Any]:
    try:
        value = json.loads(read_bytes(path).decode(“utf-8-sig”))
    except (UnicodeError, json.JSONDecodeError) as exc:
        raise ValueError(f”Invalid JSON: {exc}”) from exc

    check_json_depth(value)
    return enforce_record_limit(unwrap_json(value), str(path))


def read_jsonl(path: Path) -> list[Any]:
    try:
        content = read_bytes(path).decode(“utf-8-sig”)
    except UnicodeError as exc:
        raise ValueError(f”Invalid JSONL encoding: {exc}”) from exc

    records: list[Any] = []

    for line_number, line in enumerate(content.splitlines(), 1):
        if not line.strip():
            continue

        try:
            value = json.loads(line)
        except json.JSONDecodeError as exc:
            raise ValueError(
                f”Invalid JSONL at line {line_number}: {exc.msg}.”
            ) from exc

        check_json_depth(value)
        records.append(value)

        if len(records) > MAX_RECORDS_PER_FILE:
            raise ValueError(
                f”Record count exceeds {MAX_RECORDS_PER_FILE}.”
            )

    return records


def read_delimited(path: Path, delimiter: str) -> list[Any]:
    try:
        content = read_bytes(path).decode(“utf-8-sig”)
    except UnicodeError as exc:
        raise ValueError(f”Invalid CSV/TSV encoding: {exc}”) from exc

    try:
        reader = csv.DictReader(
            content.splitlines(),
            delimiter=delimiter,
            strict=True,
        )

        if not reader.fieldnames:
            raise ValueError(“CSV/TSV file has no header.”)

        headers = [header.strip() if header else “” for header in reader.fieldnames]

        if any(not header for header in headers):
            raise ValueError(“CSV/TSV contains an empty column name.”)

        if len(set(headers)) != len(headers):
            raise ValueError(“CSV/TSV contains duplicate column names.”)

        records: list[dict[str, Any]] = []

        for line_number, row in enumerate(reader, 2):
            if None in row:
                raise ValueError(
                    f”CSV/TSV line {line_number} has more values than headers.”
                )

            record = {
                headers[index]: value
                for index, value in enumerate(row.values())
            }

            if all(value is None or value == “” for value in record.values()):
                continue

            records.append(record)

            if len(records) > MAX_RECORDS_PER_FILE:
                raise ValueError(
                    f”Record count exceeds {MAX_RECORDS_PER_FILE}.”
                )

        return records

    except csv.Error as exc:
        raise ValueError(f”Invalid CSV/TSV: {exc}”) from exc


def xml_element_to_value(element: Any) -> Any:
    “””Convert XML elements to JSON-compatible values.”””
    result: dict[str, Any] = {}

    for key, value in element.attrib.items():
        result[f”@{key}”] = value

    for child in list(element):
        # Strip namespace URI while preserving the local element name.
        key = child.tag.rsplit(“}”, 1)[-1]
        value = xml_element_to_value(child)

        if key in result:
            if not isinstance(result[key], list):
                result[key] = [result[key]]
            result[key].append(value)
        else:
            result[key] = value

    text_value = (element.text or “”).strip()

    if not result:
        return text_value

    if text_value:
        result[“#text”] = text_value

    return result


def read_xml(path: Path) -> list[Any]:
    try:
        root = SafeET.fromstring(read_bytes(path))
    except (DefusedXmlException, SafeET.ParseError, ValueError) as exc:
        raise ValueError(f”Invalid or unsafe XML: {exc}”) from exc

    children = list(root)

    if not children:
        records = [xml_element_to_value(root)]
    else:
        records = [xml_element_to_value(child) for child in children]

    return enforce_record_limit(records, str(path))


def read_records(path: Path) -> list[Any]:
    suffix = path.suffix.lower()

    readers = {
        “.json”: read_json,
        “.jsonl”: read_jsonl,
        “.ndjson”: read_jsonl,
        “.csv”: lambda item: read_delimited(item, “,”),
        “.tsv”: lambda item: read_delimited(item, “\t”),
        “.xml”: read_xml,
    }

    reader = readers.get(suffix)
    if reader is None:
        raise ValueError(f”Unsupported extension: {suffix}”)

    return reader(path)


def find_existing_id(record: dict[str, Any]) -> Any:
    for field in ID_FIELDS:
        value = record.get(field)
        if value is not None and str(value).strip():
            return value
    return None


def stable_id(dataset: str, record: dict[str, Any]) -> str:
    “””Generate a deterministic ID using both readable text and content hash.”””
    encoded = json.dumps(
        record,
        sort_keys=True,
        ensure_ascii=False,
        separators=(“,”, “:”),
        default=str,
    ).encode(“utf-8”)

    digest = hashlib.sha256(encoded).hexdigest()[:12]

    title = next(
        (
            str(record[field]).strip()
            for field in TITLE_FIELDS
            if isinstance(record.get(field), (str, int, float))
            and str(record[field]).strip()
        ),
        “”,
    )

    slug = normalize_name(title)[:48] if title else “record”
    return f”{dataset}-{slug}-{digest}”


def validate_record(
    record: Any,
    dataset: str,
    source: str,
    row_number: int,
    strict: bool,
) -> tuple[dict[str, Any] | None, list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []

    if not isinstance(record, dict):
        return None, [
            f”{source}, record {row_number}: expected an object.”
        ], warnings

    normalized = dict(record)

    for key in normalized:
        if not isinstance(key, str) or not key.strip():
            errors.append(
                f”{source}, record {row_number}: invalid field name.”
            )

    if errors:
        return None, errors, warnings

    existing_id = find_existing_id(normalized)

    if existing_id is None:
        normalized[“id”] = stable_id(dataset, normalized)
        warnings.append(
            f”{source}, record {row_number}: generated ID “
            f”{normalized[‘id’]!r}.”
        )
    else:
        normalized[“id”] = str(existing_id).strip()

    if not normalized[“id”]:
        errors.append(
            f”{source}, record {row_number}: record ID cannot be empty.”
        )

    has_title = any(
        normalized.get(field) not in (None, “”)
        for field in TITLE_FIELDS
    )

    if not has_title:
        message = (
            f”{source}, record {row_number}: no recognizable title/name “
            “field was found.”
        )
        if strict:
            errors.append(message)
        else:
            warnings.append(message)

    if errors:
        return None, errors, warnings

    return normalized, errors, warnings


def discover_files(
    input_path: Path,
    output_dir: Path | None = None,
) -> list[Path]:
    if input_path.is_file():
        if input_path.suffix.lower() not in SUPPORTED_EXTENSIONS:
            raise ValueError(f”Unsupported input file: {input_path}”)
        return [input_path]

    excluded_paths = set()
    if output_dir is not None:
        try:
            excluded_paths.add(output_dir.resolve())
        except OSError:
            pass

    found: list[Path] = []

    # os.walk with followlinks=False avoids traversing linked directories.
    for root, directories, filenames in os.walk(
        input_path,
        followlinks=False,
    ):
        root_path = Path(root)

        directories[:] = [
            name for name in directories
            if name not in EXCLUDED_DIRS
            and not (root_path / name).is_symlink()
            and (root_path / name).resolve() not in excluded_paths
        ]

        for filename in filenames:
            path = root_path / filename

            if path.is_symlink() or not path.is_file():
                continue

            if path.suffix.lower() not in SUPPORTED_EXTENSIONS:
                continue

            found.append(path)

    return sorted(found)


def atomic_write_json(
    path: Path,
    value: Any,
    overwrite: bool,
) -> None:
    “””Publish one JSON file atomically in the destination directory.”””
    destination = validate_output_path(path)
    parent = destination.parent

    serialized = (
        json.dumps(
            value,
            ensure_ascii=False,
            indent=2,
            allow_nan=False,
        )
        + “\n”
    )

    temporary_path: Path | None = None

    try:
        with tempfile.NamedTemporaryFile(
            mode=“w”,
            encoding=“utf-8”,
            newline=“\n”,
            dir=parent,
            prefix=f”.{destination.name}.”,
            suffix=“.tmp”,
            delete=False,
        ) as stream:
            temporary_path = Path(stream.name)
            stream.write(serialized)
            stream.flush()
            os.fsync(stream.fileno())

        # Recheck immediately before publishing.
        if destination.is_symlink():
            raise ValueError(
                f”Refusing to replace symbolic link: {destination}”
            )

        if overwrite:
            os.replace(temporary_path, destination)
            temporary_path = None
        else:
            # Atomic no-overwrite publication on filesystems supporting links.
            os.link(temporary_path, destination)
            temporary_path.unlink()
            temporary_path = None

    except FileExistsError:
        raise FileExistsError(
            f”Output already exists: {destination}. Use —overwrite.”
        )
    except OSError as exc:
        raise OSError(
            f”Could not publish {destination}: {exc}”
        ) from exc
    finally:
        if temporary_path is not None:
            try:
                temporary_path.unlink(missing_ok=True)
            except OSError:
                pass


def build_argument_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=“Import and validate MedOrbits project datasets.”
    )

    parser.add_argument(
        “input”,
        type=Path,
        help=“Input file or directory.”,
    )
    parser.add_argument(
        “—output”,
        type=Path,
        default=Path(“data/imported”),
        help=“Output directory (default: data/imported).”,
    )
    parser.add_argument(
        “—dataset”,
        help=“Override dataset name when importing one file.”,
    )
    parser.add_argument(
        “—overwrite”,
        action=“store_true”,
        help=“Replace existing output files.”,
    )
    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Validate inputs without writing output.”,
    )
    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Reject records without a recognized title/name field.”,
    )
    parser.add_argument(
        “—report”,
        type=Path,
        help=“Optional report path. Defaults to output/import-report.json.”,
    )

    return parser


def main() -> int:
    parser = build_argument_parser()
    args = parser.parse_args()

    try:
        input_path = validate_input_path(args.input)
        output_dir = Path(os.path.abspath(args.output))

        if args.dataset and not input_path.is_file():
            parser.error(“—dataset can only be used with a single input file.”)

        if args.dataset:
            validate_dataset_name(args.dataset)

        files = discover_files(input_path, output_dir)

        if not files:
            print(
                “ERROR: no supported input files found.”,
                file=sys.stderr,
            )
            return 2

        grouped: dict[str, list[dict[str, Any]]] = defaultdict(list)
        seen_ids: dict[str, set[str]] = defaultdict(set)

        report: dict[str, Any] = {
            “schemaVersion”: “1.0.0”,
            “tool”: “MedOrbits Universal Data Importer”,
            “toolVersion”: VERSION,
            “generatedAt”: utc_now(),
            “input”: str(input_path),
            “output”: str(output_dir),
            “dryRun”: args.dry_run,
            “summary”: {
                “filesFound”: len(files),
                “filesProcessed”: 0,
                “recordsRead”: 0,
                “recordsImported”: 0,
                “recordsRejected”: 0,
                “duplicateIds”: 0,
            },
            “datasets”: {},
            “files”: [],
            “errors”: [],
            “warnings”: [],
        }

        total_records = 0

        for file_path in files:
            dataset = classify_dataset(
                file_path,
                args.dataset if input_path.is_file() else None,
            )

            file_report: dict[str, Any] = {
                “source”: str(file_path),
                “dataset”: dataset,
                “recordsRead”: 0,
                “recordsImported”: 0,
                “recordsRejected”: 0,
                “errors”: [],
                “warnings”: [],
            }

            try:
                records = read_records(file_path)
            except (OSError, ValueError) as exc:
                message = f”{file_path}: {exc}”
                file_report[“errors”].append(message)
                report[“errors”].append(message)
                report[“files”].append(file_report)
                continue

            total_records += len(records)
            if total_records > MAX_TOTAL_RECORDS:
                message = (
                    f”Total records exceed the limit of “
                    f”{MAX_TOTAL_RECORDS}.”
                )
                file_report[“errors”].append(message)
                report[“errors”].append(message)
                report[“files”].append(file_report)
                break

            file_report[“recordsRead”] = len(records)
            report[“summary”][“recordsRead”] += len(records)
            report[“summary”][“filesProcessed”] += 1

            for row_number, raw_record in enumerate(records, 1):
                normalized, errors, warnings = validate_record(
                    raw_record,
                    dataset,
                    str(file_path),
                    row_number,
                    args.strict,
                )

                file_report[“errors”].extend(errors)
                file_report[“warnings”].extend(warnings)
                report[“errors”].extend(errors)
                report[“warnings”].extend(warnings)

                if normalized is None:
                    file_report[“recordsRejected”] += 1
                    report[“summary”][“recordsRejected”] += 1
                    continue

                record_id = normalized[“id”]

                if record_id in seen_ids[dataset]:
                    message = (
                        f”{file_path}, record {row_number}: duplicate ID “
                        f”{record_id!r} in dataset {dataset!r}.”
                    )
                    file_report[“errors”].append(message)
                    report[“errors”].append(message)
                    file_report[“recordsRejected”] += 1
                    report[“summary”][“recordsRejected”] += 1
                    report[“summary”][“duplicateIds”] += 1
                    continue

                seen_ids[dataset].add(record_id)
                grouped[dataset].append(normalized)
                file_report[“recordsImported”] += 1
                report[“summary”][“recordsImported”] += 1

            report[“files”].append(file_report)

        output_files: list[Path] = []

        for dataset, records in sorted(grouped.items()):
            output_file = output_dir / f”{dataset}.json”
            output_files.append(output_file)

            report[“datasets”][dataset] = {
                “recordCount”: len(records),
                “outputFile”: str(output_file),
            }

        report_path = (
            Path(os.path.abspath(args.report))
            if args.report
            else output_dir / “import-report.json”
        )

        if report_path in output_files:
            raise ValueError(
                “Report path cannot match a dataset output file.”
            )

        # Validate all destinations before starting any writes.
        destinations = [*output_files, report_path]
        validated_destinations = [
            validate_output_path(path) for path in destinations
        ]

        if not args.overwrite and not args.dry_run:
            conflicts = [
                str(path)
                for path in validated_destinations
                if path.exists()
            ]
            if conflicts:
                raise FileExistsError(
                    “Output already exists; use —overwrite:\n”
                    + “\n”.join(conflicts)
                )

        if not args.dry_run:
            for dataset, records in sorted(grouped.items()):
                document = {
                    “metadata”: {
                        “schemaVersion”: “1.0.0”,
                        “dataset”: dataset,
                        “generatedAt”: utc_now(),
                        “recordCount”: len(records),
                        “sourceTool”: “import_data.py”,
                    },
                    “records”: records,
                }

                atomic_write_json(
                    output_dir / f”{dataset}.json”,
                    document,
                    overwrite=args.overwrite,
                )

            atomic_write_json(
                report_path,
                report,
                overwrite=args.overwrite,
            )

        summary = report[“summary”]

        print(“\nMedOrbits Universal Data Import”)
        print(“———————————“)
        print(f”Files found:      {summary[‘filesFound’]}”)
        print(f”Files processed:  {summary[‘filesProcessed’]}”)
        print(f”Records read:     {summary[‘recordsRead’]}”)
        print(f”Records imported: {summary[‘recordsImported’]}”)
        print(f”Records rejected: {summary[‘recordsRejected’]}”)
        print(f”Duplicate IDs:    {summary[‘duplicateIds’]}”)
        print(f”Datasets:         {len(grouped)}”)
        print(f”Errors:           {len(report[‘errors’])}”)
        print(f”Warnings:         {len(report[‘warnings’])}”)

        if args.dry_run:
            print(“\nDRY RUN: no files were written.”)
        else:
            print(f”\nOutput directory: {output_dir}”)
            print(f”Import report:    {report_path}”)

        return 1 if report[“errors”] else 0

    except (OSError, ValueError) as exc:
        print(f”ERROR: {exc}”, file=sys.stderr)
        return 2


if __name__ == “__main__”:
    raise SystemExit(main())
