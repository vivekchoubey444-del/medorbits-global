#!/usr/bin/env python3
“””
MedOrbits Data Converter
========================

Version: 2.0.0
Python: 3.10+
Dependencies:
    - Python standard library
    - defusedxml

Supported input:
    JSON, JSONL, NDJSON, CSV, TSV, XML

Supported output:
    JSON, JSONL, CSV, TSV, XML

Features:
    - Single-file and directory conversion.
    - Recursive directory conversion.
    - JSON arrays, objects and JSONL records.
    - CSV/TSV header validation.
    - Safe XML parsing using defusedxml.
    - Nested JSON flattening for CSV/TSV.
    - JSON validation before writing.
    - Atomic output creation.
    - No-overwrite by default.
    - Explicit overwrite support.
    - Dry-run mode.
    - File-size limits.
    - Optional JSON reports.
    - Symbolic-link avoidance during directory scanning.
    - Source files are never intentionally modified.

Exit codes:
    0 = Successful conversion or dry-run.
    1 = Conversion or report failure.
    2 = Invalid arguments or execution error.

Install:
    python -m pip install defusedxml
“””

from __future__ import annotations

import argparse
import csv
import io
import json
import math
import os
import re
import shutil
import sys
import tempfile

from datetime import datetime, timezone
from pathlib import Path
from typing import Any
import xml.etree.ElementTree as ET

try:
    from defusedxml import ElementTree as SafeET
    from defusedxml.common import DefusedXmlException
except ImportError:
    print(
        “ERROR: Missing dependency ‘defusedxml’. “
        “Install it using: python -m pip install defusedxml”,
        file=sys.stderr,
    )
    raise SystemExit(2)


VERSION = “2.0.0”

SUPPORTED_INPUT_EXTENSIONS = {
    “.json”,
    “.jsonl”,
    “.ndjson”,
    “.csv”,
    “.tsv”,
    “.xml”,
}

SUPPORTED_OUTPUT_FORMATS = {
    “json”,
    “jsonl”,
    “csv”,
    “tsv”,
    “xml”,
}

DEFAULT_EXCLUDED_DIRS = {
    “.git”,
    “.hg”,
    “.svn”,
    “.venv”,
    “venv”,
    “node_modules”,
    “__pycache__”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “dist”,
    “build”,
    “coverage”,
    “.next”,
    “.cache”,
    “vendor”,
    “third_party”,
}

OUTPUT_SUFFIXES = {
    “json”: “.json”,
    “jsonl”: “.jsonl”,
    “csv”: “.csv”,
    “tsv”: “.tsv”,
    “xml”: “.xml”,
}

MAX_REPORT_SIZE_BYTES = 10 * 1024 * 1024


# —————————————————————————
# CLI
# —————————————————————————

def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            “Convert MedOrbits datasets between JSON, JSONL, “
            “CSV, TSV and XML.”
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “input”,
        type=Path,
        help=“Input file or directory.”,
    )

    parser.add_argument(
        “—format”,
        choices=sorted(SUPPORTED_OUTPUT_FORMATS),
        required=True,
        help=“Output format.”,
    )

    parser.add_argument(
        “—output”,
        type=Path,
        help=“Output file or directory.”,
    )

    parser.add_argument(
        “—recursive”,
        action=“store_true”,
        help=“Recursively convert files in an input directory.”,
    )

    parser.add_argument(
        “—overwrite”,
        action=“store_true”,
        help=“Allow replacing existing output files.”,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Validate and preview conversions without writing outputs.”,
    )

    parser.add_argument(
        “—pretty”,
        action=“store_true”,
        help=“Indent JSON output.”,
    )

    parser.add_argument(
        “—encoding”,
        default=“utf-8-sig”,
        help=“Input text encoding.”,
    )

    parser.add_argument(
        “—report”,
        type=Path,
        help=“Optional JSON conversion report.”,
    )

    parser.add_argument(
        “—exclude-dir”,
        action=“append”,
        default=[],
        help=“Directory name to exclude. May be repeated.”,
    )

    parser.add_argument(
        “—max-size-mb”,
        type=float,
        default=100,
        help=“Maximum size per input file in MB.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {VERSION}”,
    )

    args = parser.parse_args()

    if not math.isfinite(args.max_size_mb) or args.max_size_mb <= 0:
        parser.error(“—max-size-mb must be a finite positive number.”)

    try:
        “”.encode(args.encoding)
    except LookupError:
        parser.error(f”Unknown encoding: {args.encoding}”)

    excluded = set()

    for name in args.exclude_dir:
        if (
            not isinstance(name, str)
            or not name.strip()
            or name in {“.”, “..”}
            or “/“ in name
            or “\\” in name
        ):
            parser.error(f”Invalid excluded directory name: {name!r}”)

        excluded.add(name)

    args.excluded_dirs = DEFAULT_EXCLUDED_DIRS | excluded

    return args


# —————————————————————————
# INPUT VALIDATION
# —————————————————————————

def validate_input_file(path: Path) -> None:
    if path.is_symlink():
        raise ValueError(“Symbolic-link input files are not accepted.”)

    if not path.exists():
        raise FileNotFoundError(f”Input file does not exist: {path}”)

    if not path.is_file():
        raise ValueError(f”Input is not a regular file: {path}”)

    if path.suffix.lower() not in SUPPORTED_INPUT_EXTENSIONS:
        raise ValueError(
            f”Unsupported input extension: {path.suffix or ‘(none)’}.”
        )


def load_text(
    path: Path,
    encoding: str,
    max_size_bytes: int,
) -> str:
    validate_input_file(path)

    size = path.stat().st_size

    if size > max_size_bytes:
        raise ValueError(
            f”File exceeds size limit: “
            f”{size / (1024 * 1024):.2f} MB.”
        )

    with path.open(“r”, encoding=encoding, newline=“”) as stream:
        text = stream.read(max_size_bytes + 1)

    if len(text.encode(encoding)) > max_size_bytes:
        raise ValueError(“Decoded input exceeds the configured size limit.”)

    return text


def detect_input_format(path: Path) -> str:
    mapping = {
        “.json”: “json”,
        “.jsonl”: “jsonl”,
        “.ndjson”: “jsonl”,
        “.csv”: “csv”,
        “.tsv”: “tsv”,
        “.xml”: “xml”,
    }

    extension = path.suffix.lower()

    try:
        return mapping[extension]
    except KeyError as exc:
        raise ValueError(
            f”Unsupported input extension: {extension or ‘(none)’}.”
        ) from exc


# —————————————————————————
# JSON INPUT
# —————————————————————————

def load_json_records(text: str) -> list[Any]:
    try:
        data = json.loads(text)
    except json.JSONDecodeError as exc:
        raise ValueError(
            f”Invalid JSON at line {exc.lineno}, “
            f”column {exc.colno}: {exc.msg}.”
        ) from exc

    if isinstance(data, list):
        return data

    return [data]


def load_jsonl_records(text: str) -> list[Any]:
    records: list[Any] = []

    for line_number, line in enumerate(text.splitlines(), start=1):
        stripped = line.strip()

        if not stripped:
            continue

        try:
            records.append(json.loads(stripped))
        except json.JSONDecodeError as exc:
            raise ValueError(
                f”Invalid JSONL at line {line_number}: {exc.msg}.”
            ) from exc

    return records


# —————————————————————————
# CSV / TSV INPUT
# —————————————————————————

def load_delimited_records(
    text: str,
    delimiter: str,
) -> list[dict[str, Any]]:
    reader = csv.DictReader(
        io.StringIO(text, newline=“”),
        delimiter=delimiter,
        strict=True,
    )

    if not reader.fieldnames:
        raise ValueError(“CSV/TSV file has no header row.”)

    headers = [
        header.strip() if header is not None else “”
        for header in reader.fieldnames
    ]

    if any(not header for header in headers):
        raise ValueError(“CSV/TSV contains an empty column name.”)

    if len(headers) != len(set(headers)):
        raise ValueError(
            “CSV/TSV contains duplicate column names after normalization.”
        )

    records: list[dict[str, Any]] = []

    for line_number, row in enumerate(reader, start=2):
        if None in row:
            raise ValueError(
                f”Line {line_number} has more values than the header.”
            )

        values = list(row.values())

        if len(values) != len(headers):
            raise ValueError(
                f”Line {line_number} has an invalid number of columns.”
            )

        if any(value is None for value in values):
            raise ValueError(
                f”Line {line_number} has fewer values than the header.”
            )

        normalized = dict(zip(headers, values))
        records.append(normalized)

    return records


# —————————————————————————
# XML INPUT
# —————————————————————————

def xml_element_to_value(element: Any) -> Any:
    children = list(element)
    attributes = dict(element.attrib)
    text = (element.text or “”).strip()

    if not children and not attributes:
        return text

    result: dict[str, Any] = {}

    if attributes:
        result[“@attributes”] = attributes

    if text:
        result[“#text”] = text

    for child in children:
        value = xml_element_to_value(child)

        if child.tag in result:
            existing = result[child.tag]

            if isinstance(existing, list):
                existing.append(value)
            else:
                result[child.tag] = [existing, value]
        else:
            result[child.tag] = value

    return result


def load_xml_records(text: str) -> list[Any]:
    try:
        root = SafeET.fromstring(
            text,
            forbid_dtd=True,
            forbid_entities=True,
            forbid_external=True,
        )
    except (SafeET.ParseError, DefusedXmlException) as exc:
        raise ValueError(f”Invalid or unsafe XML: {exc}.”) from exc

    children = list(root)

    if not children:
        return [{root.tag: xml_element_to_value(root)}]

    return [
        {child.tag: xml_element_to_value(child)}
        for child in children
    ]


# —————————————————————————
# UNIFIED INPUT
# —————————————————————————

def load_records(
    path: Path,
    encoding: str,
    max_size_bytes: int,
) -> list[Any]:
    input_format = detect_input_format(path)
    text = load_text(path, encoding, max_size_bytes)

    if input_format == “json”:
        return load_json_records(text)

    if input_format == “jsonl”:
        return load_jsonl_records(text)

    if input_format == “csv”:
        return load_delimited_records(text, “,”)

    if input_format == “tsv”:
        return load_delimited_records(text, “\t”)

    if input_format == “xml”:
        return load_xml_records(text)

    raise ValueError(f”Unsupported input format: {input_format}”)


# —————————————————————————
# RECORD NORMALIZATION
# —————————————————————————

def normalize_records(records: list[Any]) -> list[dict[str, Any]]:
    normalized: list[dict[str, Any]] = []

    for record in records:
        if isinstance(record, dict):
            normalized.append(record)
        else:
            normalized.append({“value”: record})

    return normalized


def flatten_record(
    value: Any,
    prefix: str = “”,
    separator: str = “.”,
) -> dict[str, Any]:
    result: dict[str, Any] = {}

    if isinstance(value, dict):
        for key, child in value.items():
            key_string = str(key)

            new_key = (
                f”{prefix}{separator}{key_string}”
                if prefix
                else key_string
            )

            if isinstance(child, dict):
                result.update(
                    flatten_record(child, new_key, separator)
                )

            elif isinstance(child, list):
                result[new_key] = json.dumps(
                    child,
                    ensure_ascii=False,
                    separators=(“,”, “:”),
                    allow_nan=False,
                )

            else:
                result[new_key] = child

    elif prefix:
        result[prefix] = value

    return result


def collect_csv_columns(
    records: list[dict[str, Any]],
) -> list[str]:
    columns: list[str] = []
    seen: set[str] = set()

    for record in records:
        for key in record:
            if key not in seen:
                seen.add(key)
                columns.append(key)

    return columns


# —————————————————————————
# CSV / TSV OUTPUT
# —————————————————————————

def records_to_csv(
    records: list[Any],
    delimiter: str,
) -> str:
    normalized = [
        flatten_record(record)
        for record in normalize_records(records)
    ]

    fieldnames = collect_csv_columns(normalized)

    if not fieldnames:
        raise ValueError(
            “Cannot export an empty dataset to CSV/TSV “
            “without column names.”
        )

    buffer = io.StringIO(newline=“”)

    writer = csv.DictWriter(
        buffer,
        fieldnames=fieldnames,
        delimiter=delimiter,
        extrasaction=“raise”,
        lineterminator=“\n”,
        quoting=csv.QUOTE_MINIMAL,
    )

    writer.writeheader()

    for record in normalized:
        row: dict[str, str] = {}

        for key, value in record.items():
            if value is None:
                row[key] = “”

            elif isinstance(value, (dict, list)):
                row[key] = json.dumps(
                    value,
                    ensure_ascii=False,
                    separators=(“,”, “:”),
                    allow_nan=False,
                )

            elif isinstance(value, float) and not math.isfinite(value):
                raise ValueError(
                    f”Non-finite numeric value in column {key!r}.”
                )

            else:
                row[key] = str(value)

        writer.writerow(row)

    return buffer.getvalue()


# —————————————————————————
# XML OUTPUT
# —————————————————————————

XML_NAME_PATTERN = re.compile(
    r”^[A-Za-z_][A-Za-z0-9_.-]*$”
)


def is_valid_xml_element_name(name: str) -> bool:
    return bool(XML_NAME_PATTERN.fullmatch(name))


def records_to_xml(records: list[Any]) -> str:
    root = ET.Element(“records”)

    for record in records:
        item = ET.SubElement(root, “record”)

        normalized = (
            record if isinstance(record, dict)
            else {“value”: record}
        )

        for key, value in normalized.items():
            key_string = str(key)

            if is_valid_xml_element_name(key_string):
                child = ET.SubElement(item, key_string)
            else:
                child = ET.SubElement(item, “field”)
                child.set(“name”, key_string)

            if isinstance(value, (dict, list)):
                child.text = json.dumps(
                    value,
                    ensure_ascii=False,
                    separators=(“,”, “:”),
                    allow_nan=False,
                )

            elif value is None:
                child.set(“null”, “true”)

            elif isinstance(value, float) and not math.isfinite(value):
                raise ValueError(
                    f”Non-finite numeric value in XML field {key_string!r}.”
                )

            else:
                child.text = str(value)

    ET.indent(root, space=“  “)

    return (
        ET.tostring(
            root,
            encoding=“unicode”,
            xml_declaration=False,
        )
        + “\n”
    )


# —————————————————————————
# OUTPUT SERIALIZATION
# —————————————————————————

def serialize_records(
    records: list[Any],
    output_format: str,
    pretty: bool,
) -> str:
    if output_format == “json”:
        return json.dumps(
            records,
            indent=2 if pretty else None,
            ensure_ascii=False,
            allow_nan=False,
        ) + “\n”

    if output_format == “jsonl”:
        return “”.join(
            json.dumps(
                record,
                ensure_ascii=False,
                allow_nan=False,
                separators=(“,”, “:”),
            ) + “\n”
            for record in records
        )

    if output_format == “csv”:
        return records_to_csv(records, “,”)

    if output_format == “tsv”:
        return records_to_csv(records, “\t”)

    if output_format == “xml”:
        return records_to_xml(records)

    raise ValueError(f”Unsupported output format: {output_format}”)


# —————————————————————————
# OUTPUT VALIDATION
# —————————————————————————

def validate_serialized_output(
    text: str,
    output_format: str,
) -> None:
    if output_format == “json”:
        json.loads(text)
        return

    if output_format == “jsonl”:
        for line_number, line in enumerate(text.splitlines(), start=1):
            if not line.strip():
                continue

            try:
                json.loads(line)
            except json.JSONDecodeError as exc:
                raise ValueError(
                    f”Generated JSONL is invalid at line {line_number}: “
                    f”{exc.msg}.”
                ) from exc

        return

    if output_format == “xml”:
        try:
            SafeET.fromstring(
                text,
                forbid_dtd=True,
                forbid_entities=True,
                forbid_external=True,
            )
        except (SafeET.ParseError, DefusedXmlException) as exc:
            raise ValueError(
                f”Generated XML failed validation: {exc}.”
            ) from exc

        return

    if output_format in {“csv”, “tsv”}:
        delimiter = “,” if output_format == “csv” else “\t”

        try:
            rows = list(
                csv.reader(
                    io.StringIO(text),
                    delimiter=delimiter,
                    strict=True,
                )
            )
        except csv.Error as exc:
            raise ValueError(
                f”Generated delimited output is invalid: {exc}.”
            ) from exc

        if rows:
            width = len(rows[0])

            if width == 0:
                raise ValueError(“Generated output has no columns.”)

            for index, row in enumerate(rows[1:], start=2):
                if len(row) != width:
                    raise ValueError(
                        f”Generated output has invalid row width “
                        f”at row {index}.”
                    )


# —————————————————————————
# SAFE OUTPUT PATHS
# —————————————————————————

def reject_symlink_components(path: Path) -> None:
    “””
    Reject symbolic-link components in the output path.

    This is a defensive check. For hostile multi-user environments,
    use OS-level directory permissions and isolated output directories.
    “””
    absolute = path.expanduser().absolute()

    current = Path(absolute.anchor)

    for part in absolute.parts[1:]:
        current = current / part

        if current.is_symlink():
            raise ValueError(
                f”Symbolic-link output path component rejected: {current}”
            )


def atomic_write(
    output_path: Path,
    content: str,
    overwrite: bool,
) -> None:
    output_path = output_path.expanduser().absolute()

    reject_symlink_components(output_path)

    output_path.parent.mkdir(parents=True, exist_ok=True)

    reject_symlink_components(output_path)

    if output_path.exists() and not overwrite:
        raise FileExistsError(
            f”Output already exists: {output_path}. “
            “Use —overwrite or choose another path.”
        )

    temporary_path: Path | None = None

    try:
        with tempfile.NamedTemporaryFile(
            mode=“w”,
            encoding=“utf-8”,
            newline=“”,
            dir=output_path.parent,
            prefix=f”.{output_path.name}.”,
            suffix=“.tmp”,
            delete=False,
        ) as temporary:
            temporary.write(content)
            temporary.flush()
            os.fsync(temporary.fileno())
            temporary_path = Path(temporary.name)

        reject_symlink_components(output_path)

        if overwrite:
            os.replace(temporary_path, output_path)
            temporary_path = None
        else:
            # Hard-link publication is atomic and fails if the destination
            # already exists. It avoids a check-then-replace overwrite race.
            os.link(temporary_path, output_path)
            temporary_path.unlink()
            temporary_path = None

    finally:
        if temporary_path is not None:
            try:
                temporary_path.unlink(missing_ok=True)
            except OSError:
                pass


# —————————————————————————
# INPUT DISCOVERY
# —————————————————————————

def discover_inputs(
    input_path: Path,
    recursive: bool,
    excluded_dirs: set[str],
) -> list[Path]:
    input_path = input_path.expanduser().absolute()

    if input_path.is_symlink():
        raise ValueError(“Symbolic-link input paths are not accepted.”)

    if input_path.is_file():
        resolved = input_path.resolve()
        validate_input_file(resolved)
        return [resolved]

    if not input_path.is_dir():
        raise FileNotFoundError(
            f”Input path does not exist: {input_path}”
        )

    files: list[Path] = []

    if recursive:
        for current, directories, filenames in os.walk(
            input_path,
            followlinks=False,
        ):
            current_path = Path(current)

            directories[:] = sorted(
                name
                for name in directories
                if name not in excluded_dirs
                and not (current_path / name).is_symlink()
            )

            for filename in sorted(filenames):
                path = current_path / filename

                if path.is_symlink() or not path.is_file():
                    continue

                if path.suffix.lower() not in SUPPORTED_INPUT_EXTENSIONS:
                    continue

                files.append(path.resolve())

    else:
        for path in sorted(input_path.iterdir()):
            if path.is_symlink() or not path.is_file():
                continue

            if path.suffix.lower() not in SUPPORTED_INPUT_EXTENSIONS:
                continue

            if path.name in excluded_dirs:
                continue

            files.append(path.resolve())

    return sorted(set(files))


# —————————————————————————
# OUTPUT MAPPING
# —————————————————————————

def output_path_for(
    input_file: Path,
    input_root: Path,
    output_format: str,
    output_argument: Path | None,
    input_is_directory: bool,
) -> Path:
    new_name = input_file.stem + OUTPUT_SUFFIXES[output_format]

    if output_argument is None:
        return input_file.with_name(new_name)

    output_argument = output_argument.expanduser().absolute()

    if input_is_directory:
        relative = input_file.relative_to(input_root)
        return output_argument / relative.with_name(new_name)

    if output_argument.exists() and output_argument.is_dir():
        return output_argument / new_name

    return output_argument


def validate_output_mapping(
    input_files: list[Path],
    output_files: list[Path],
    report_path: Path | None,
) -> None:
    seen: dict[Path, Path] = {}

    input_set = {path.resolve() for path in input_files}

    for source, destination in zip(input_files, output_files):
        destination = destination.absolute()

        if destination.resolve() in input_set:
            raise ValueError(
                f”Output would overwrite an input file: {destination}”
            )

        if destination in seen:
            raise ValueError(
                “Multiple inputs map to the same output file: “
                f”{seen[destination]} and {source} -> {destination}”
            )

        seen[destination] = source

    if report_path is not None:
        report_path = report_path.absolute()

        if report_path.resolve() in input_set:
            raise ValueError(“Report path cannot overwrite an input file.”)

        if report_path in seen:
            raise ValueError(
                “Report path conflicts with a conversion output.”
            )


# —————————————————————————
# REPORTING
# —————————————————————————

def create_report(
    results: list[dict[str, Any]],
    files_discovered: int,
    output_format: str,
    dry_run: bool,
) -> dict[str, Any]:
    successful = sum(
        item[“status”] in {“validated”, “converted”}
        for item in results
    )

    failed = sum(
        item[“status”] == “failed”
        for item in results
    )

    return {
        “metadata”: {
            “tool”: “MedOrbits Data Converter”,
            “version”: VERSION,
            “generatedAt”: datetime.now(timezone.utc).isoformat(),
            “outputFormat”: output_format,
            “dryRun”: dry_run,
            “pythonVersion”: sys.version.split()[0],
        },
        “summary”: {
            “filesDiscovered”: files_discovered,
            “successful”: successful,
            “failed”: failed,
        },
        “results”: results,
    }


def write_conversion_report(
    report_path: Path,
    report: dict[str, Any],
    overwrite: bool,
) -> None:
    content = json.dumps(
        report,
        indent=2,
        ensure_ascii=False,
        allow_nan=False,
    ) + “\n”

    if len(content.encode(“utf-8”)) > MAX_REPORT_SIZE_BYTES:
        raise ValueError(“Conversion report exceeds its size limit.”)

    atomic_write(
        report_path,
        content,
        overwrite=overwrite,
    )


# —————————————————————————
# CONVERSION ENGINE
# —————————————————————————

def convert_one(
    input_file: Path,
    output_file: Path,
    encoding: str,
    max_size_bytes: int,
    output_format: str,
    pretty: bool,
    dry_run: bool,
    overwrite: bool,
) -> dict[str, Any]:
    result: dict[str, Any] = {
        “input”: str(input_file),
        “output”: str(output_file),
        “records”: 0,
        “status”: “failed”,
        “error”: None,
    }

    try:
        if input_file.resolve() == output_file.resolve():
            raise ValueError(
                “Input and output paths resolve to the same file.”
            )

        if output_file.is_symlink():
            raise ValueError(“Symbolic-link output files are rejected.”)

        if output_file.exists() and not overwrite:
            raise FileExistsError(
                f”Output already exists: {output_file}. “
                “Use —overwrite or choose another path.”
            )

        records = load_records(
            input_file,
            encoding,
            max_size_bytes,
        )

        content = serialize_records(
            records,
            output_format,
            pretty,
        )

        validate_serialized_output(content, output_format)

        result[“records”] = len(records)

        if dry_run:
            result[“status”] = “validated”
        else:
            atomic_write(
                output_file,
                content,
                overwrite=overwrite,
            )
            result[“status”] = “converted”

    except (
        OSError,
        ValueError,
        UnicodeError,
        LookupError,
        csv.Error,
        ET.ParseError,
        TypeError,
        RecursionError,
    ) as exc:
        result[“error”] = str(exc)

    return result


# —————————————————————————
# MAIN
# —————————————————————————

def main() -> int:
    args = parse_args()

    input_path = args.input.expanduser().absolute()

    output_argument = (
        args.output.expanduser().absolute()
        if args.output is not None
        else None
    )

    report_path = (
        args.report.expanduser().absolute()
        if args.report is not None
        else None
    )

    max_size_bytes = int(args.max_size_mb * 1024 * 1024)

    try:
        input_files = discover_inputs(
            input_path,
            args.recursive,
            args.excluded_dirs,
        )
    except (OSError, ValueError) as exc:
        print(f”ERROR: {exc}”, file=sys.stderr)
        return 2

    if not input_files:
        print(“No supported input files found.”)
        return 0

    input_is_directory = input_path.is_dir()

    input_root = (
        input_path.resolve()
        if input_is_directory
        else input_path.parent.resolve()
    )

    output_files = [
        output_path_for(
            input_file,
            input_root,
            args.format,
            output_argument,
            input_is_directory,
        )
        for input_file in input_files
    ]

    try:
        validate_output_mapping(
            input_files,
            output_files,
            report_path,
        )

        if report_path is not None:
            reject_symlink_components(report_path)

            if report_path.exists() and not args.overwrite:
                raise FileExistsError(
                    f”Report already exists: {report_path}. “
                    “Use —overwrite to replace it.”
                )

        for output_file in output_files:
            reject_symlink_components(output_file)

    except (OSError, ValueError) as exc:
        print(f”ERROR: {exc}”, file=sys.stderr)
        return 2

    print(“MedOrbits Data Converter”)
    print(“=“ * 26)
    print(f”Version:       {VERSION}”)
    print(f”Input files:   {len(input_files)}”)
    print(f”Output format: {args.format}”)
    print(f”Dry run:       {‘yes’ if args.dry_run else ‘no’}”)
    print(f”Overwrite:     {‘yes’ if args.overwrite else ‘no’}”)
    print()

    results: list[dict[str, Any]] = []

    for input_file, output_file in zip(input_files, output_files):
        result = convert_one(
            input_file=input_file,
            output_file=output_file,
            encoding=args.encoding,
            max_size_bytes=max_size_bytes,
            output_format=args.format,
            pretty=args.pretty,
            dry_run=args.dry_run,
            overwrite=args.overwrite,
        )

        results.append(result)

        if result[“status”] == “failed”:
            print(
                f”[ERROR] {input_file}: {result[‘error’]}”
            )

        elif result[“status”] == “validated”:
            print(
                f”[DRY RUN] {input_file} -> {output_file} “
                f”({result[‘records’]} records)”
            )

        else:
            print(
                f”[OK] {input_file} -> {output_file} “
                f”({result[‘records’]} records)”
            )

    report = create_report(
        results=results,
        files_discovered=len(input_files),
        output_format=args.format,
        dry_run=args.dry_run,
    )

    report_failed = False

    if report_path is not None:
        try:
            if args.dry_run:
                print(
                    “\n[DRY RUN] Report not written: “
                    f”{report_path}”
                )
            else:
                write_conversion_report(
                    report_path,
                    report,
                    overwrite=args.overwrite,
                )
                print(f”\nReport: {report_path}”)

        except (OSError, ValueError) as exc:
            report_failed = True
            print(
                f”\n[ERROR] Could not write report: {exc}”,
                file=sys.stderr,
            )

    successful = report[“summary”][“successful”]
    failed = report[“summary”][“failed”]

    print(“\nSummary”)
    print(“-——“)
    print(f”Discovered: {len(input_files)}”)
    print(f”Successful: {successful}”)
    print(f”Failed:     {failed}”)

    if report_failed:
        print(“Report:     failed”)

    return 1 if failed or report_failed else 0


if __name__ == “__main__”:
    raise SystemExit(main())


# —————————————————————————
# USAGE
# —————————————————————————
#
# Convert JSON to CSV:
# python python/scripts/convert_data.py data/colleges.json \
#   —format csv \
#   —output data/exports/colleges.csv
#
# Convert CSV to formatted JSON:
# python python/scripts/convert_data.py data/courses.csv \
#   —format json \
#   —output data/exports/courses.json \
#   —pretty
#
# Convert JSON to JSONL:
# python python/scripts/convert_data.py data/jobs.json \
#   —format jsonl \
#   —output data/exports/jobs.jsonl
#
# Convert XML to JSON:
# python python/scripts/convert_data.py data/catalog.xml \
#   —format json \
#   —output data/exports/catalog.json \
#   —pretty
#
# Convert a directory recursively:
# python python/scripts/convert_data.py data/ \
#   —format json \
#   —output data/converted/ \
#   —recursive \
#   —pretty
#
# Preview without writing:
# python python/scripts/convert_data.py data/ \
#   —format csv \
#   —output data/converted/ \
#   —recursive \
#   —dry-run
#
# Generate a conversion report:
# python python/scripts/convert_data.py data/colleges.json \
#   —format csv \
#   —output data/exports/colleges.csv \
#   —report reports/conversion-report.json
#
# Replace existing outputs intentionally:
# python python/scripts/convert_data.py data/colleges.json \
#   —format csv \
#   —output data/exports/colleges.csv \
#   —overwrite
#
# Security notes:
# - XML parsing rejects DTDs, entities and external references.
# - CSV and TSV values are treated as strings.
# - Nested JSON objects are flattened for CSV/TSV.
# - Lists are serialized as JSON strings.
# - XML output uses a generic <records> structure.
# - The converter does not execute SQL or downloaded content.
# - Input files are read-only from the converter’s perspective.
