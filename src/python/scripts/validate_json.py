#!/usr/bin/env python3
“””
MedOrbits Global — JSON Validation Engine
==========================================

Features:
- JSON syntax validation.
- UTF-8 and UTF-8 BOM handling.
- Duplicate object-key detection.
- JSON root-type validation.
- Schema validation.
- Required-field validation.
- Data-type validation.
- Enum and numeric range checks.
- String length and pattern validation.
- Unique-field validation.
- Duplicate-record detection.
- Reference-value validation.
- Unknown-field detection.
- Multiple JSON file validation.
- Recursive directory scanning.
- JSON and CSV reports.
- Strict validation mode.
- SHA-256 checksums.
- Safe file handling.

Python: 3.9+
Dependencies: Python standard library only.

Examples:

    python src/python/scripts/validate_json.py \
        —path data

    python src/python/scripts/validate_json.py \
        —path data/education/colleges.json

    python src/python/scripts/validate_json.py \
        —path data \
        —recursive

    python src/python/scripts/validate_json.py \
        —path data \
        —schema config/schemas/college.schema.json \
        —recursive

    python src/python/scripts/validate_json.py \
        —path data \
        —format json \
        —output reports/json-validation.json
“””

from __future__ import annotations

import argparse
import csv
import hashlib
import io
import json
import logging
import os
import re
import sys

from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional, Sequence


LOGGER = logging.getLogger(“medorbits.validate_json”)

APP_NAME = “MedOrbits Global”
VERSION = “1.0.0”

MAX_FILE_SIZE = 50 * 1024 * 1024
MAX_SCHEMA_SIZE = 5 * 1024 * 1024
MAX_FILES = 10_000
MAX_RECORDS = 1_000_000
MAX_ISSUES = 100_000
MAX_DEPTH = 100

DEFAULT_EXCLUDED_DIRECTORIES = {
    “.git”,
    “.venv”,
    “venv”,
    “__pycache__”,
    “node_modules”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “dist”,
    “build”,
    “coverage”,
}

SUPPORTED_TYPES = {
    “object”,
    “array”,
    “string”,
    “integer”,
    “number”,
    “boolean”,
    “null”,
    “any”,
}

IDENTIFIER_PATTERN = re.compile(
    r”^[A-Za-z_][A-Za-z0-9_]*$”
)


class JSONValidationError(Exception):
    “””Base JSON validation exception.”””


class JSONSourceError(JSONValidationError):
    “””Invalid JSON source.”””


class JSONSchemaError(JSONValidationError):
    “””Invalid validation schema.”””


def configure_logging(verbose: bool = False) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format=“%(asctime)s | %(levelname)s | %(message)s”,
    )


def utc_now() -> str:
    return datetime.now(
        timezone.utc
    ).isoformat()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open(“rb”) as handle:
        for chunk in iter(
            lambda: handle.read(1024 * 1024),
            b””,
        ):
            digest.update(chunk)

    return digest.hexdigest()


def add_issue(
    issues: list[dict[str, Any]],
    code: str,
    message: str,
    severity: str = “error”,
    location: Optional[str] = None,
) -> None:
    if len(issues) >= MAX_ISSUES:
        return

    issues.append({
        “code”: code,
        “severity”: severity,
        “location”: location,
        “message”: message,
    })


def check_depth(
    value: Any,
    depth: int = 0,
) -> bool:
    if depth > MAX_DEPTH:
        return False

    if isinstance(value, dict):
        return all(
            check_depth(item, depth + 1)
            for item in value.values()
        )

    if isinstance(value, list):
        return all(
            check_depth(item, depth + 1)
            for item in value
        )

    return True


def detect_duplicate_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    “””
    JSON object-pairs hook.

    Rejects duplicate keys instead of silently accepting
    the final occurrence.
    “””

    result = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(
                f”Duplicate JSON object key: {key!r}”
            )

        result[key] = value

    return result


def reject_nonstandard_constant(value: str) -> None:
    raise ValueError(
        f”Non-standard JSON numeric constant: {value}”
    )


def parse_json_file(
    path: Path,
    max_file_size: int,
) -> tuple[Any, str]:
    if path.is_symlink():
        raise JSONSourceError(
            “Symbolic-link JSON files are not accepted.”
        )

    if not path.is_file():
        raise JSONSourceError(
            f”Not a regular file: {path}”
        )

    if path.stat().st_size > max_file_size:
        raise JSONSourceError(
            “JSON file exceeds the configured size limit.”
        )

    try:
        raw = path.read_bytes()

    except OSError as exc:
        raise JSONSourceError(
            f”Unable to read JSON file: {exc}”
        ) from exc

    if not raw:
        raise JSONSourceError(
            “JSON file is empty.”
        )

    try:
        content = raw.decode(“utf-8-sig”)

    except UnicodeDecodeError as exc:
        raise JSONSourceError(
            f”JSON file is not valid UTF-8: {exc}”
        ) from exc

    try:
        data = json.loads(
            content,
            object_pairs_hook=detect_duplicate_keys,
            parse_constant=reject_nonstandard_constant,
        )

    except (
        json.JSONDecodeError,
        ValueError,
        RecursionError,
    ) as exc:
        raise JSONSourceError(
            f”JSON parsing failed: {exc}”
        ) from exc

    if not check_depth(data):
        raise JSONSourceError(
            f”JSON nesting exceeds {MAX_DEPTH} levels.”
        )

    return data, hashlib.sha256(raw).hexdigest()


def load_schema(
    path: Optional[Path],
) -> dict[str, Any]:
    if path is None:
        return {}

    if path.is_symlink() or not path.is_file():
        raise JSONSchemaError(
            “Schema must be a regular file.”
        )

    if path.stat().st_size > MAX_SCHEMA_SIZE:
        raise JSONSchemaError(
            “Schema exceeds the maximum permitted size.”
        )

    try:
        raw = path.read_bytes()
        content = raw.decode(“utf-8-sig”)

        schema = json.loads(
            content,
            object_pairs_hook=detect_duplicate_keys,
            parse_constant=reject_nonstandard_constant,
        )

    except (
        OSError,
        UnicodeError,
        json.JSONDecodeError,
        ValueError,
        RecursionError,
    ) as exc:
        raise JSONSchemaError(
            f”Unable to parse schema: {exc}”
        ) from exc

    if not isinstance(schema, dict):
        raise JSONSchemaError(
            “Schema root must be an object.”
        )

    validate_schema_definition(schema)

    return schema


def validate_schema_definition(
    schema: dict[str, Any],
) -> None:
    fields = schema.get(
        “fields”,
        {},
    )

    if not isinstance(fields, dict):
        raise JSONSchemaError(
            “Schema fields must be an object.”
        )

    for field, rules in fields.items():
        if not isinstance(field, str):
            raise JSONSchemaError(
                “Schema field names must be strings.”
            )

        if not isinstance(rules, dict):
            raise JSONSchemaError(
                f”Rules for {field} must be an object.”
            )

        expected_type = rules.get(
            “type”,
            “any”,
        )

        if expected_type not in SUPPORTED_TYPES:
            raise JSONSchemaError(
                f”Unsupported type for {field}: {expected_type}”
            )

        for key in (
            “required”,
            “unique”,
        ):
            if key in rules and not isinstance(
                rules[key],
                bool,
            ):
                raise JSONSchemaError(
                    f”{key} for {field} must be boolean.”
                )

        for key in (
            “min_length”,
            “max_length”,
        ):
            if key in rules:
                value = rules[key]

                if (
                    not isinstance(value, int)
                    or isinstance(value, bool)
                    or value < 0
                ):
                    raise JSONSchemaError(
                        f”Invalid {key} for {field}.”
                    )

        for key in (
            “minimum”,
            “maximum”,
        ):
            if key in rules:
                value = rules[key]

                if (
                    not isinstance(value, (int, float))
                    or isinstance(value, bool)
                ):
                    raise JSONSchemaError(
                        f”Invalid {key} for {field}.”
                    )

        if (
            “minimum” in rules
            and “maximum” in rules
            and rules[“minimum”] > rules[“maximum”]
        ):
            raise JSONSchemaError(
                f”Invalid numeric range for {field}.”
            )

        for key in (
            “enum”,
            “allowed_values”,
        ):
            if key in rules and not isinstance(
                rules[key],
                list,
            ):
                raise JSONSchemaError(
                    f”{key} for {field} must be an array.”
                )

        if “pattern” in rules:
            if not isinstance(rules[“pattern”], str):
                raise JSONSchemaError(
                    f”Pattern for {field} must be a string.”
                )

            try:
                re.compile(rules[“pattern”])
            except re.error as exc:
                raise JSONSchemaError(
                    f”Invalid pattern for {field}: {exc}”
                ) from exc

    if “type” in schema and schema[“type”] not in SUPPORTED_TYPES:
        raise JSONSchemaError(
            “Unsupported root schema type.”
        )

    for key in (
        “required”,
        “allow_unknown_fields”,
    ):
        if key in schema:
            if key == “required”:
                if not isinstance(schema[key], list) or not all(
                    isinstance(item, str)
                    for item in schema[key]
                ):
                    raise JSONSchemaError(
                        “Root required must be an array of field names.”
                    )
            elif not isinstance(schema[key], bool):
                raise JSONSchemaError(
                    “allow_unknown_fields must be boolean.”
                )


def matches_type(
    value: Any,
    expected: str,
) -> bool:
    if expected == “any”:
        return True

    if expected == “object”:
        return isinstance(value, dict)

    if expected == “array”:
        return isinstance(value, list)

    if expected == “string”:
        return isinstance(value, str)

    if expected == “integer”:
        return (
            isinstance(value, int)
            and not isinstance(value, bool)
        )

    if expected == “number”:
        return (
            isinstance(value, (int, float))
            and not isinstance(value, bool)
        )

    if expected == “boolean”:
        return isinstance(value, bool)

    if expected == “null”:
        return value is None

    return False


def canonical_json(value: Any) -> str:
    return json.dumps(
        value,
        sort_keys=True,
        ensure_ascii=False,
        separators=(“,”, “:”),
        allow_nan=False,
    )


def validate_value(
    value: Any,
    field: str,
    rules: dict[str, Any],
    issues: list[dict[str, Any]],
    location: str,
) -> None:
    expected = rules.get(
        “type”,
        “any”,
    )

    if value is None:
        if rules.get(“required”, False):
            add_issue(
                issues,
                “JSON_FIELD_NULL”,
                “Required field cannot be null.”,
                location=location,
            )
        return

    if not matches_type(value, expected):
        add_issue(
            issues,
            “JSON_TYPE_MISMATCH”,
            f”Expected {expected}; received {type(value).__name__}.”,
            location=location,
        )
        return

    if isinstance(value, str):
        minimum = rules.get(“min_length”)
        maximum = rules.get(“max_length”)

        if minimum is not None and len(value) < minimum:
            add_issue(
                issues,
                “JSON_MIN_LENGTH”,
                f”Minimum string length is {minimum}.”,
                location=location,
            )

        if maximum is not None and len(value) > maximum:
            add_issue(
                issues,
                “JSON_MAX_LENGTH”,
                f”Maximum string length is {maximum}.”,
                location=location,
            )

        pattern = rules.get(“pattern”)

        if pattern is not None and re.fullmatch(
            pattern,
            value,
        ) is None:
            add_issue(
                issues,
                “JSON_PATTERN”,
                “String does not match the required pattern.”,
                location=location,
            )

    if isinstance(value, (int, float)) and not isinstance(value, bool):
        minimum = rules.get(“minimum”)
        maximum = rules.get(“maximum”)

        if minimum is not None and value < minimum:
            add_issue(
                issues,
                “JSON_BELOW_MINIMUM”,
                f”Value must be at least {minimum}.”,
                location=location,
            )

        if maximum is not None and value > maximum:
            add_issue(
                issues,
                “JSON_ABOVE_MAXIMUM”,
                f”Value must not exceed {maximum}.”,
                location=location,
            )

    if “enum” in rules and value not in rules[“enum”]:
        add_issue(
            issues,
            “JSON_ENUM”,
            “Value is not in the allowed enum.”,
            location=location,
        )

    if (
        “allowed_values” in rules
        and value not in rules[“allowed_values”]
    ):
        add_issue(
            issues,
            “JSON_REFERENCE”,
            “Value is not in the configured reference list.”,
            location=location,
        )


def validate_object(
    data: dict[str, Any],
    schema: dict[str, Any],
    issues: list[dict[str, Any]],
    location: str = “$”,
) -> None:
    fields = schema.get(
        “fields”,
        {},
    )

    required_fields = set(
        schema.get(“required”, [])
    )

    required_fields.update(
        field
        for field, rules in fields.items()
        if rules.get(“required”, False)
    )

    for field in required_fields:
        if field not in data:
            add_issue(
                issues,
                “JSON_REQUIRED_FIELD”,
                “Required field is missing.”,
                location=f”{location}.{field}”,
            )

    allow_unknown = schema.get(
        “allow_unknown_fields”,
        True,
    )

    if not allow_unknown:
        for field in data:
            if field not in fields:
                add_issue(
                    issues,
                    “JSON_UNKNOWN_FIELD”,
                    “Field is not declared in the schema.”,
                    severity=“warning”,
                    location=f”{location}.{field}”,
                )

    for field, rules in fields.items():
        if field not in data:
            continue

        validate_value(
            value=data[field],
            field=field,
            rules=rules,
            issues=issues,
            location=f”{location}.{field}”,
        )


def validate_schema(
    data: Any,
    schema: dict[str, Any],
    issues: list[dict[str, Any]],
) -> None:
    root_type = schema.get(
        “type”,
        “object”,
    )

    if not matches_type(data, root_type):
        add_issue(
            issues,
            “JSON_ROOT_TYPE”,
            f”Expected root type {root_type}; received {type(data).__name__}.”,
            location=“$”,
        )
        return

    if isinstance(data, dict):
        validate_object(
            data,
            schema,
            issues,
        )

    elif isinstance(data, list):
        item_schema = schema.get(“items”)

        if item_schema is not None:
            if not isinstance(item_schema, dict):
                raise JSONSchemaError(
                    “Schema items must be an object.”
                )

            validate_schema_items(
                data,
                item_schema,
                issues,
            )


def validate_schema_items(
    records: list[Any],
    item_schema: dict[str, Any],
    issues: list[dict[str, Any]],
) -> None:
    if len(records) > MAX_RECORDS:
        raise JSONValidationError(
            “Maximum array record count exceeded.”
        )

    for index, record in enumerate(records):
        location = f”$[{index}]”

        expected = item_schema.get(
            “type”,
            “object”,
        )

        if not matches_type(record, expected):
            add_issue(
                issues,
                “JSON_ITEM_TYPE”,
                f”Expected {expected}; received {type(record).__name__}.”,
                location=location,
            )
            continue

        if isinstance(record, dict):
            validate_object(
                record,
                item_schema,
                issues,
                location,
            )


def validate_unique_fields(
    records: list[Any],
    unique_fields: Sequence[str],
    issues: list[dict[str, Any]],
) -> None:
    for field in unique_fields:
        seen = {}

        for index, record in enumerate(records):
            if not isinstance(record, dict):
                continue

            if field not in record or record[field] is None:
                continue

            fingerprint = canonical_json(
                record[field]
            )

            if fingerprint in seen:
                add_issue(
                    issues,
                    “JSON_DUPLICATE_VALUE”,
                    f”Value duplicates array item {seen[fingerprint]}.”,
                    location=f”$[{index}].{field}”,
                )
            else:
                seen[fingerprint] = index


def validate_duplicate_records(
    records: list[Any],
    issues: list[dict[str, Any]],
) -> None:
    seen = {}

    for index, record in enumerate(records):
        fingerprint = hashlib.sha256(
            canonical_json(record).encode(“utf-8”)
        ).hexdigest()

        if fingerprint in seen:
            add_issue(
                issues,
                “JSON_DUPLICATE_RECORD”,
                f”Record duplicates array item {seen[fingerprint]}.”,
                severity=“warning”,
                location=f”$[{index}]”,
            )
        else:
            seen[fingerprint] = index


def validate_data(
    data: Any,
    schema: dict[str, Any],
    unique_fields: Sequence[str],
    detect_duplicates: bool,
) -> list[dict[str, Any]]:
    issues = []

    if not check_depth(data):
        add_issue(
            issues,
            “JSON_MAX_DEPTH”,
            f”JSON nesting exceeds {MAX_DEPTH} levels.”,
        )
        return issues

    if isinstance(data, list) and len(data) > MAX_RECORDS:
        add_issue(
            issues,
            “JSON_MAX_RECORDS”,
            “JSON array exceeds the maximum record count.”,
        )
        return issues

    if schema:
        validate_schema(
            data,
            schema,
            issues,
        )

    if isinstance(data, list):
        validate_unique_fields(
            data,
            unique_fields,
            issues,
        )

        if detect_duplicates:
            validate_duplicate_records(
                data,
                issues,
            )

    elif isinstance(data, dict):
        for field in unique_fields:
            if field not in data:
                add_issue(
                    issues,
                    “JSON_UNIQUE_FIELD_MISSING”,
                    f”Unique field {field!r} is missing from the root object.”,
                )

    return issues


def discover_json_files(
    root: Path,
    recursive: bool,
    max_files: int,
) -> list[Path]:
    if root.is_symlink():
        raise JSONSourceError(
            “Input path cannot be a symbolic link.”
        )

    if root.is_file():
        if root.suffix.lower() not in {“.json”, “.jsonc”}:
            raise JSONSourceError(
                “Input file must have a .json extension.”
            )
        return [root]

    if not root.is_dir():
        raise JSONSourceError(
            f”Input path does not exist: {root}”
        )

    files = []

    if recursive:
        def on_error(error: OSError) -> None:
            raise JSONSourceError(
                f”Directory scan failed: {error}”
            )

        for current, directories, filenames in os.walk(
            root,
            followlinks=False,
            onerror=on_error,
        ):
            current_path = Path(current)

            directories[:] = [
                name
                for name in directories
                if name not in DEFAULT_EXCLUDED_DIRECTORIES
                and not name.startswith(“.”)
                and not (current_path / name).is_symlink()
            ]

            for filename in filenames:
                path = current_path / filename

                if (
                    path.is_file()
                    and not path.is_symlink()
                    and path.suffix.lower() == “.json”
                ):
                    files.append(path)

                    if len(files) > max_files:
                        raise JSONSourceError(
                            “Maximum JSON file count exceeded.”
                        )

    else:
        files = sorted(
            (
                path
                for path in root.iterdir()
                if path.is_file()
                and not path.is_symlink()
                and path.suffix.lower() == “.json”
            ),
            key=lambda item: str(item).casefold(),
        )

    if len(files) > max_files:
        raise JSONSourceError(
            “Maximum JSON file count exceeded.”
        )

    return sorted(
        files,
        key=lambda item: str(item).casefold(),
    )


def validate_file(
    path: Path,
    root: Path,
    schema: dict[str, Any],
    max_file_size: int,
    unique_fields: Sequence[str],
    detect_duplicates: bool,
) -> dict[str, Any]:
    relative = (
        path.relative_to(root).as_posix()
        if root.is_dir()
        else path.name
    )

    result = {
        “filename”: path.name,
        “relative_path”: relative,
        “size_bytes”: None,
        “sha256”: None,
        “valid”: False,
        “issues”: [],
    }

    try:
        result[“size_bytes”] = path.stat().st_size

        data, digest = parse_json_file(
            path,
            max_file_size,
        )

        result[“sha256”] = digest

        result[“issues”] = validate_data(
            data,
            schema,
            unique_fields,
            detect_duplicates,
        )

        result[“valid”] = not any(
            issue[“severity”] == “error”
            for issue in result[“issues”]
        )

    except JSONValidationError as exc:
        add_issue(
            result[“issues”],
            “JSON_FILE_INVALID”,
            str(exc),
        )

    except (
        OSError,
        ValueError,
        RecursionError,
    ) as exc:
        add_issue(
            result[“issues”],
            “JSON_VALIDATION_ERROR”,
            str(exc),
        )

    return result


def build_report(
    root: Path,
    results: list[dict[str, Any]],
) -> dict[str, Any]:
    severity_counts = Counter()
    code_counts = Counter()

    for result in results:
        for issue in result[“issues”]:
            severity_counts[issue[“severity”]] += 1
            code_counts[issue[“code”]] += 1

    valid = sum(
        1
        for result in results
        if result[“valid”]
    )

    return {
        “metadata”: {
            “application”: APP_NAME,
            “script”: “validate_json.py”,
            “version”: VERSION,
            “generated_at”: utc_now(),
        },
        “source”: {
            “path”: str(root),
        },
        “summary”: {
            “files_scanned”: len(results),
            “valid_files”: valid,
            “invalid_files”: len(results) - valid,
            “errors”: severity_counts.get(“error”, 0),
            “warnings”: severity_counts.get(“warning”, 0),
            “issue_codes”: dict(code_counts),
        },
        “files”: results,
    }


def write_atomic(
    destination: Path,
    content: bytes,
) -> None:
    import tempfile

    if destination.is_symlink():
        raise JSONValidationError(
            “Report destination cannot be a symbolic link.”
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
            raise JSONValidationError(
                “Report destination became a symbolic link.”
            )

        os.replace(
            temporary,
            destination,
        )

    finally:
        temporary.unlink(missing_ok=True)


def write_json_report(
    report: dict[str, Any],
    destination: Path,
) -> None:
    content = (
        json.dumps(
            report,
            indent=2,
            ensure_ascii=False,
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
    buffer = io.StringIO(newline=“”)

    columns = [
        “filename”,
        “relative_path”,
        “size_bytes”,
        “sha256”,
        “valid”,
        “issue_codes”,
        “issues”,
    ]

    writer = csv.DictWriter(
        buffer,
        fieldnames=columns,
    )

    writer.writeheader()

    for result in report[“files”]:
        writer.writerow({
            “filename”: result[“filename”],
            “relative_path”: result[“relative_path”],
            “size_bytes”: result[“size_bytes”],
            “sha256”: result[“sha256”],
            “valid”: result[“valid”],
            “issue_codes”: “; “.join(
                issue[“code”]
                for issue in result[“issues”]
            ),
            “issues”: “; “.join(
                issue[“message”]
                for issue in result[“issues”]
            ),
        })

    write_atomic(
        destination,
        buffer.getvalue().encode(“utf-8-sig”),
    )


def print_summary(
    report: dict[str, Any],
) -> None:
    summary = report[“summary”]

    print(“\nMEDORBITS JSON VALIDATION REPORT”)
    print(“=“ * 48)

    print(
        f”Files scanned:  {summary[‘files_scanned’]}”
    )

    print(
        f”Valid files:    {summary[‘valid_files’]}”
    )

    print(
        f”Invalid files:  {summary[‘invalid_files’]}”
    )

    print(
        f”Errors:         {summary[‘errors’]}”
    )

    print(
        f”Warnings:       {summary[‘warnings’]}”
    )

    for result in report[“files”]:
        status = (
            “VALID”
            if result[“valid”]
            else “INVALID”
        )

        print(
            f”\n[{status}] {result[‘relative_path’]}”
        )

        for issue in result[“issues”][:20]:
            location = (
                f” ({issue[‘location’]})”
                if issue[“location”]
                else “”
            )

            print(
                f”  {issue[‘severity’].upper()} “
                f”{issue[‘code’]}{location}: “
                f”{issue[‘message’]}”
            )


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            “Validate MedOrbits Global JSON datasets.”
        )
    )

    parser.add_argument(
        “—path”,
        required=True,
        help=“JSON file or directory.”,
    )

    parser.add_argument(
        “—schema”,
        help=“JSON validation schema.”,
    )

    parser.add_argument(
        “—recursive”,
        action=“store_true”,
        help=“Scan directories recursively.”,
    )

    parser.add_argument(
        “—unique-fields”,
        nargs=“*”,
        default=[],
        help=“Fields that must have unique values in JSON arrays.”,
    )

    parser.add_argument(
        “—no-duplicate-check”,
        action=“store_true”,
        help=“Disable duplicate-record detection.”,
    )

    parser.add_argument(
        “—max-file-size”,
        type=int,
        default=MAX_FILE_SIZE,
    )

    parser.add_argument(
        “—max-files”,
        type=int,
        default=MAX_FILES,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Treat warnings as validation failures.”,
    )

    parser.add_argument(
        “—format”,
        choices=[
            “console”,
            “json”,
            “csv”,
        ],
        default=“console”,
    )

    parser.add_argument(
        “—output”,
        help=“Report destination.”,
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

    if args.max_file_size < 1:
        parser.error(
            “—max-file-size must be positive.”
        )

    if args.max_files < 1:
        parser.error(
            “—max-files must be positive.”
        )

    if args.format in {“json”, “csv”} and not args.output:
        parser.error(
            “—output is required for JSON and CSV reports.”
        )

    try:
        raw_root = Path(
            args.path
        ).expanduser()

        if raw_root.is_symlink():
            raise JSONSourceError(
                “Input path cannot be a symbolic link.”
            )

        root = raw_root.resolve(
            strict=True
        )

        schema_path = (
            Path(args.schema).expanduser()
            if args.schema
            else None
        )

        if schema_path is not None:
            if schema_path.is_symlink():
                raise JSONSchemaError(
                    “Schema cannot be a symbolic link.”
                )

            schema_path = schema_path.resolve(
                strict=True
            )

        schema = load_schema(
            schema_path
        )

        files = discover_json_files(
            root,
            args.recursive,
            args.max_files,
        )

        results = []

        for path in files:
            results.append(
                validate_file(
                    path=path,
                    root=root,
                    schema=schema,
                    max_file_size=args.max_file_size,
                    unique_fields=args.unique_fields,
                    detect_duplicates=not args.no_duplicate_check,
                )
            )

        report = build_report(
            root,
            results,
        )

        print_summary(report)

        if args.format in {“json”, “csv”}:
            raw_output = Path(
                args.output
            ).expanduser()

            output = (
                raw_output
                if raw_output.is_absolute()
                else Path.cwd() / raw_output
            )

            if output.is_symlink():
                raise JSONValidationError(
                    “Report destination cannot be a symbolic link.”
                )

            output = output.resolve()

            if root.is_file() and output == root:
                raise JSONValidationError(
                    “Report cannot overwrite the source JSON file.”
                )

            if root.is_dir() and (
                output == root
                or root in output.parents
            ):
                raise JSONValidationError(
                    “Report cannot be written inside the scanned directory.”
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
                “Report written: %s”,
                output,
            )

        errors = report[“summary”][“errors”]
        warnings = report[“summary”][“warnings”]

        if errors or (args.strict and warnings):
            LOGGER.error(
                “JSON validation failed.”
            )
            return 1

        LOGGER.info(
            “JSON validation completed successfully.”
        )

        return 0

    except (
        JSONValidationError,
        OSError,
        ValueError,
    ) as exc:
        LOGGER.error(
            “JSON validation failed: %s”,
            exc,
        )
        return 2


if __name__ == “__main__”:
    try:
        sys.exit(main())

    except KeyboardInterrupt:
        LOGGER.warning(
            “JSON validation interrupted.”
        )
        sys.exit(130)
