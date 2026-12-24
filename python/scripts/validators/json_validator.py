#!/usr/bin/env python3
“””
MedOrbits Global
JSON Validator
==============

Path:
    python/scripts/validators/json_validator.py

Purpose:
    Validate JSON-based configuration, application, admission,
    counselling, institutional, API, document metadata, and
    administrative data before processing or storage.

Supported formats:
    .json
    .jsonl
    .ndjson

Validation capabilities:
    - JSON syntax validation
    - UTF-8 and UTF-8 BOM validation
    - Duplicate object-key detection
    - JSON root-type validation
    - Nested object and array validation
    - Maximum nesting-depth checks
    - Maximum file-size checks
    - Maximum document-count checks
    - Non-standard numeric constant rejection
    - JSON Schema validation when jsonschema is installed
    - Schema reference validation
    - JSONL and NDJSON line-by-line validation
    - Batch directory validation
    - JSON and CSV reports
    - SHA-256 checksum generation
    - Strict validation mode
    - Read-only source processing

Runtime:
    Python 3.12+

Dependencies:
    Python standard library.

Optional dependency:
    jsonschema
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

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable


APP_NAME = “MedOrbits Global”
SCRIPT_NAME = “json_validator”
SCRIPT_VERSION = “2.0.0”

LOGGER_NAME = “medorbits.validators.json_validator”

DEFAULT_MAX_FILE_SIZE = 50 * 1024 * 1024
DEFAULT_MAX_FILES = 10_000
DEFAULT_MAX_DEPTH = 100
DEFAULT_MAX_ERRORS = 1_000

SUPPORTED_EXTENSIONS = {
    “.json”,
    “.jsonl”,
    “.ndjson”,
}

SHA256_PATTERN = re.compile(r”^[a-fA-F0-9]{64}$”)


# ———————————————————————
# Exceptions
# ———————————————————————

class JSONValidationError(Exception):
    “””Base exception for JSON validation.”””


class JSONConfigurationError(JSONValidationError):
    “””Invalid JSON validator configuration.”””


class JSONReadError(JSONValidationError):
    “””Unable to read JSON source.”””


# ———————————————————————
# Result models
# ———————————————————————

@dataclass(slots=True)
class ValidationIssue:
    code: str
    message: str
    severity: str = “error”
    line: int | None = None
    path: str | None = None


@dataclass(slots=True)
class JSONValidationResult:
    file_path: str
    file_name: str
    extension: str
    file_size: int
    valid: bool
    status: str
    format_type: str
    root_type: str | None
    record_count: int
    maximum_depth: int
    sha256: str | None
    schema_validated: bool
    issues: list[ValidationIssue]
    validated_at: str

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


# ———————————————————————
# Duplicate-key detection
# ———————————————————————

class DuplicateJSONKeyError(ValueError):
    “””Raised when a JSON object contains duplicate keys.”””

    def __init__(self, key: str) -> None:
        self.key = key
        super().__init__(f”Duplicate JSON key: {key}”)


def reject_duplicate_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    “””Reject duplicate keys during JSON decoding.”””

    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise DuplicateJSONKeyError(key)

        result[key] = value

    return result


def reject_nonstandard_constant(value: str) -> None:
    “””Reject NaN and Infinity extensions.”””

    raise ValueError(
        f”Non-standard JSON numeric constant is not permitted: {value}”
    )


# ———————————————————————
# JSON validator
# ———————————————————————

class JSONValidator:
    “””Validate JSON, JSONL, and NDJSON documents.”””

    def __init__(
        self,
        *,
        max_file_size: int = DEFAULT_MAX_FILE_SIZE,
        max_depth: int = DEFAULT_MAX_DEPTH,
        max_errors: int = DEFAULT_MAX_ERRORS,
        verify_checksum: bool = False,
        expected_checksum: str | None = None,
        strict: bool = False,
        allow_bom: bool = True,
        allow_empty_lines: bool = True,
        expected_root_type: str = “any”,
        schema_path: str | Path | None = None,
    ) -> None:

        if max_file_size <= 0:
            raise JSONConfigurationError(
                “Maximum file size must be greater than zero.”
            )

        if max_depth <= 0:
            raise JSONConfigurationError(
                “Maximum nesting depth must be greater than zero.”
            )

        if max_errors <= 0:
            raise JSONConfigurationError(
                “Maximum error count must be greater than zero.”
            )

        if expected_checksum is not None:
            if not SHA256_PATTERN.fullmatch(expected_checksum):
                raise JSONConfigurationError(
                    “Expected SHA-256 must contain 64 hexadecimal characters.”
                )

            verify_checksum = True

        allowed_root_types = {
            “any”,
            “object”,
            “array”,
            “string”,
            “number”,
            “integer”,
            “boolean”,
            “null”,
        }

        if expected_root_type not in allowed_root_types:
            raise JSONConfigurationError(
                f”Unsupported root type: {expected_root_type}”
            )

        self.max_file_size = max_file_size
        self.max_depth = max_depth
        self.max_errors = max_errors
        self.verify_checksum = verify_checksum
        self.expected_checksum = (
            expected_checksum.lower()
            if expected_checksum
            else None
        )
        self.strict = strict
        self.allow_bom = allow_bom
        self.allow_empty_lines = allow_empty_lines
        self.expected_root_type = expected_root_type

        self.schema_path = (
            Path(schema_path).expanduser().absolute()
            if schema_path
            else None
        )

        self.schema: dict[str, Any] | bool | None = None
        self.schema_validator: Any = None

        if self.schema_path is not None:
            self._load_schema()

    @staticmethod
    def _timestamp() -> str:
        return datetime.now(timezone.utc).isoformat()

    @staticmethod
    def _issue(
        issues: list[ValidationIssue],
        code: str,
        message: str,
        severity: str = “error”,
        line: int | None = None,
        path: str | None = None,
    ) -> None:

        issues.append(
            ValidationIssue(
                code=code,
                message=message,
                severity=severity,
                line=line,
                path=path,
            )
        )

    # ——————————————————————
    # Schema loading
    # ——————————————————————

    def _load_schema(self) -> None:

        assert self.schema_path is not None

        if self.schema_path.is_symlink():
            raise JSONConfigurationError(
                “Schema file cannot be a symbolic link.”
            )

        if not self.schema_path.is_file():
            raise JSONConfigurationError(
                f”Schema file does not exist: {self.schema_path}”
            )

        if self.schema_path.stat().st_size > self.max_file_size:
            raise JSONConfigurationError(
                “Schema file exceeds the maximum permitted size.”
            )

        try:
            with self.schema_path.open(
                “r”,
                encoding=“utf-8-sig”,
            ) as file:
                schema = json.load(
                    file,
                    object_pairs_hook=reject_duplicate_keys,
                    parse_constant=reject_nonstandard_constant,
                )

        except (
            OSError,
            UnicodeDecodeError,
            json.JSONDecodeError,
            DuplicateJSONKeyError,
            ValueError,
        ) as exc:
            raise JSONConfigurationError(
                f”Unable to load JSON Schema: {exc}”
            ) from exc

        if not isinstance(schema, (dict, bool)):
            raise JSONConfigurationError(
                “JSON Schema root must be an object or boolean.”
            )

        try:
            import jsonschema

        except ImportError as exc:
            raise JSONConfigurationError(
                “JSON Schema validation requires the optional “
                “’jsonschema’ package. Install it with: “
                “pip install jsonschema”
            ) from exc

        try:
            validator_class = jsonschema.validators.validator_for(
                schema
            )

            validator_class.check_schema(schema)

            self.schema = schema

            # Do not resolve remote or external references.
            self.schema_validator = validator_class(
                schema,
                registry=jsonschema.Registry(),
            )

        except Exception as exc:
            raise JSONConfigurationError(
                f”Invalid JSON Schema definition: {exc}”
            ) from exc

    # ——————————————————————
    # Checksum
    # ——————————————————————

    @staticmethod
    def _calculate_sha256(path: Path) -> str:

        digest = hashlib.sha256()

        try:
            with path.open(“rb”) as file:
                while chunk := file.read(1024 * 1024):
                    digest.update(chunk)

        except OSError as exc:
            raise JSONReadError(
                f”Unable to calculate SHA-256: {exc}”
            ) from exc

        return digest.hexdigest()

    # ——————————————————————
    # Type identification
    # ——————————————————————

    @staticmethod
    def _get_type(value: Any) -> str:

        if value is None:
            return “null”

        if isinstance(value, bool):
            return “boolean”

        if isinstance(value, int):
            return “integer”

        if isinstance(value, float):
            return “number”

        if isinstance(value, str):
            return “string”

        if isinstance(value, list):
            return “array”

        if isinstance(value, dict):
            return “object”

        return “unknown”

    # ——————————————————————
    # Root validation
    # ——————————————————————

    def _validate_root_type(
        self,
        data: Any,
        issues: list[ValidationIssue],
    ) -> None:

        if self.expected_root_type == “any”:
            return

        actual = self._get_type(data)
        expected = self.expected_root_type

        valid = actual == expected

        if expected == “number”:
            valid = actual in {“number”, “integer”}

        if not valid:
            self._issue(
                issues,
                “ROOT_TYPE_MISMATCH”,
                f”Expected root type ‘{expected}’, received ‘{actual}’.”,
                path=“$”,
            )

    # ——————————————————————
    # Nested depth
    # ——————————————————————

    def _calculate_depth(
        self,
        data: Any,
        issues: list[ValidationIssue],
    ) -> int:

        maximum = 0
        stack: list[tuple[Any, int, str]] = [
            (data, 1, “$”)
        ]

        while stack:

            current, depth, current_path = stack.pop()

            maximum = max(maximum, depth)

            if depth > self.max_depth:
                self._issue(
                    issues,
                    “MAXIMUM_DEPTH_EXCEEDED”,
                    f”Maximum depth {self.max_depth} exceeded.”,
                    path=current_path,
                )

                if self.strict:
                    break

                continue

            if isinstance(current, dict):
                for key, value in current.items():
                    stack.append(
                        (
                            value,
                            depth + 1,
                            f”{current_path}.{key}”,
                        )
                    )

            elif isinstance(current, list):
                for index, value in enumerate(current):
                    stack.append(
                        (
                            value,
                            depth + 1,
                            f”{current_path}[{index}]”,
                        )
                    )

        return maximum

    # ——————————————————————
    # JSON Schema validation
    # ——————————————————————

    def _validate_schema(
        self,
        data: Any,
        issues: list[ValidationIssue],
    ) -> None:

        if self.schema_validator is None:
            return

        errors = sorted(
            self.schema_validator.iter_errors(data),
            key=lambda error: list(error.absolute_path),
        )

        for error in errors[:self.max_errors]:

            path = “$”

            for part in error.absolute_path:
                if isinstance(part, int):
                    path += f”[{part}]”
                else:
                    path += f”.{part}”

            self._issue(
                issues,
                “JSON_SCHEMA_VALIDATION_ERROR”,
                error.message,
                path=path,
            )

        if len(errors) > self.max_errors:
            self._issue(
                issues,
                “ERROR_LIMIT_REACHED”,
                f”Additional schema errors omitted after “
                f”{self.max_errors} findings.”,
                severity=“warning”,
            )

    # ——————————————————————
    # JSON decoding
    # ——————————————————————

    def _decode_json(
        self,
        content: str,
        issues: list[ValidationIssue],
    ) -> Any | None:

        try:
            return json.loads(
                content,
                object_pairs_hook=reject_duplicate_keys,
                parse_constant=reject_nonstandard_constant,
            )

        except DuplicateJSONKeyError as exc:
            self._issue(
                issues,
                “DUPLICATE_JSON_KEY”,
                str(exc),
            )

        except json.JSONDecodeError as exc:
            self._issue(
                issues,
                “INVALID_JSON_SYNTAX”,
                f”Line {exc.lineno}, column {exc.colno}: {exc.msg}”,
                line=exc.lineno,
            )

        except ValueError as exc:
            self._issue(
                issues,
                “INVALID_JSON_VALUE”,
                str(exc),
            )

        return None

    # ——————————————————————
    # Single JSON validation
    # ——————————————————————

    def _validate_json_document(
        self,
        content: str,
        issues: list[ValidationIssue],
    ) -> tuple[str | None, int]:

        data = self._decode_json(content, issues)

        if data is None and issues:
            return None, 0

        root_type = self._get_type(data)

        self._validate_root_type(
            data,
            issues,
        )

        depth = self._calculate_depth(
            data,
            issues,
        )

        self._validate_schema(
            data,
            issues,
        )

        record_count = (
            len(data)
            if isinstance(data, (list, dict))
            else 1
        )

        return root_type, record_count

    # ——————————————————————
    # JSONL / NDJSON validation
    # ——————————————————————

    def _validate_json_lines(
        self,
        content: str,
        issues: list[ValidationIssue],
    ) -> tuple[str | None, int, int]:

        record_count = 0
        maximum_depth = 0

        for line_number, line in enumerate(
            content.splitlines(),
            start=1,
        ):

            if not line.strip():

                if not self.allow_empty_lines:
                    self._issue(
                        issues,
                        “EMPTY_JSON_LINE”,
                        “Empty lines are not allowed.”,
                        line=line_number,
                    )

                continue

            data = self._decode_json(
                line,
                issues,
            )

            if data is None:
                if self.strict:
                    break
                continue

            record_count += 1

            depth = self._calculate_depth(
                data,
                issues,
            )

            maximum_depth = max(
                maximum_depth,
                depth,
            )

            self._validate_schema(
                data,
                issues,
            )

            if len(issues) >= self.max_errors:
                self._issue(
                    issues,
                    “ERROR_LIMIT_REACHED”,
                    “Validation stopped after reaching the error limit.”,
                    severity=“warning”,
                )
                break

        return (
            “record”,
            record_count,
            maximum_depth,
        )

    # ——————————————————————
    # File validation
    # ——————————————————————

    def validate(
        self,
        file_path: str | Path,
    ) -> JSONValidationResult:

        path = Path(file_path).expanduser().absolute()

        extension = path.suffix.lower()

        issues: list[ValidationIssue] = []

        file_size = 0
        checksum: str | None = None

        root_type: str | None = None
        record_count = 0
        maximum_depth = 0

        schema_validated = False

        try:
            if path.is_symlink():
                self._issue(
                    issues,
                    “SYMLINK_NOT_ALLOWED”,
                    “Symbolic-link source files are not accepted.”,
                )

            elif not path.exists():
                self._issue(
                    issues,
                    “FILE_NOT_FOUND”,
                    “JSON source file does not exist.”,
                )

            elif not path.is_file():
                self._issue(
                    issues,
                    “NOT_A_FILE”,
                    “Source path is not a regular file.”,
                )

            elif extension not in SUPPORTED_EXTENSIONS:
                self._issue(
                    issues,
                    “UNSUPPORTED_EXTENSION”,
                    f”Unsupported extension: {extension}”,
                )

            else:
                file_size = path.stat().st_size

                if file_size == 0:
                    self._issue(
                        issues,
                        “EMPTY_FILE”,
                        “JSON source file is empty.”,
                    )

                elif file_size > self.max_file_size:
                    self._issue(
                        issues,
                        “FILE_SIZE_EXCEEDED”,
                        f”Maximum permitted size is “
                        f”{self.max_file_size} bytes.”,
                    )

                else:
                    raw = path.read_bytes()

                    if raw.startswith(b”\xef\xbb\xbf”):
                        if not self.allow_bom:
                            self._issue(
                                issues,
                                “UTF8_BOM_NOT_ALLOWED”,
                                “UTF-8 BOM is not allowed.”,
                            )
                            content = “”
                        else:
                            content = raw.decode(“utf-8-sig”)

                    else:
                        content = raw.decode(“utf-8”)

                    if not any(
                        issue.severity == “error”
                        for issue in issues
                    ):

                        if extension == “.json”:
                            (
                                root_type,
                                record_count,
                            ) = self._validate_json_document(
                                content,
                                issues,
                            )

                            if self.schema_validator is not None:
                                schema_validated = True

                        else:
                            (
                                root_type,
                                record_count,
                                maximum_depth,
                            ) = self._validate_json_lines(
                                content,
                                issues,
                            )

                            if self.schema_validator is not None:
                                schema_validated = True

                    if self.verify_checksum:
                        checksum = self._calculate_sha256(path)

                        if (
                            self.expected_checksum
                            and checksum != self.expected_checksum
                        ):
                            self._issue(
                                issues,
                                “CHECKSUM_MISMATCH”,
                                “SHA-256 checksum does not match.”,
                            )

        except UnicodeDecodeError as exc:
            self._issue(
                issues,
                “INVALID_UTF8_ENCODING”,
                str(exc),
            )

        except OSError as exc:
            self._issue(
                issues,
                “FILE_READ_ERROR”,
                str(exc),
            )

        valid = not any(
            issue.severity == “error”
            for issue in issues
        )

        return JSONValidationResult(
            file_path=str(path),
            file_name=path.name,
            extension=extension,
            file_size=file_size,
            valid=valid,
            status=“VALID” if valid else “INVALID”,
            format_type=extension.lstrip(“.”),
            root_type=root_type,
            record_count=record_count,
            maximum_depth=maximum_depth,
            sha256=checksum,
            schema_validated=schema_validated,
            issues=issues,
            validated_at=self._timestamp(),
        )


# ———————————————————————
# File discovery
# ———————————————————————

def discover_json_files(
    source: Path,
    *,
    recursive: bool,
    max_files: int,
) -> list[Path]:

    if source.is_symlink():
        raise JSONConfigurationError(
            “Symbolic-link input paths are not accepted.”
        )

    if source.is_file():

        if source.suffix.lower() not in SUPPORTED_EXTENSIONS:
            raise JSONConfigurationError(
                f”Unsupported JSON file extension: {source.suffix}”
            )

        return [source]

    if not source.is_dir():
        raise JSONConfigurationError(
            f”Input path does not exist: {source}”
        )

    iterator: Iterable[Path] = (
        source.rglob(“*”)
        if recursive
        else source.iterdir()
    )

    files: list[Path] = []

    for path in iterator:

        if path.is_symlink():
            continue

        if not path.is_file():
            continue

        if path.suffix.lower() not in SUPPORTED_EXTENSIONS:
            continue

        files.append(path)

        if len(files) > max_files:
            raise JSONConfigurationError(
                f”File count exceeds configured limit: {max_files}”
            )

    return sorted(files)


# ———————————————————————
# Reports
# ———————————————————————

def _atomic_write(
    destination: Path,
    content: str,
) -> None:

    destination = destination.expanduser().absolute()

    if destination.is_symlink():
        raise JSONConfigurationError(
            “Report destination cannot be a symbolic link.”
        )

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    temporary = destination.with_name(
        f”.{destination.name}.{os.getpid()}.tmp”
    )

    if temporary.exists() or temporary.is_symlink():
        raise JSONConfigurationError(
            “Temporary report file already exists.”
        )

    try:
        with temporary.open(
            “x”,
            encoding=“utf-8”,
            newline=“”,
        ) as file:
            file.write(content)
            file.flush()
            os.fsync(file.fileno())

        os.replace(
            temporary,
            destination,
        )

    except Exception:
        temporary.unlink(missing_ok=True)
        raise


def write_json_report(
    results: list[JSONValidationResult],
    output_path: Path,
) -> None:

    report = {
        “application”: APP_NAME,
        “script”: SCRIPT_NAME,
        “version”: SCRIPT_VERSION,
        “generated_at”: datetime.now(timezone.utc).isoformat(),
        “summary”: {
            “total”: len(results),
            “valid”: sum(item.valid for item in results),
            “invalid”: sum(not item.valid for item in results),
        },
        “documents”: [
            result.to_dict()
            for result in results
        ],
    }

    _atomic_write(
        output_path,
        json.dumps(
            report,
            indent=2,
            ensure_ascii=False,
        ) + “\n”,
    )


def write_csv_report(
    results: list[JSONValidationResult],
    output_path: Path,
) -> None:

    fields = [
        “file_path”,
        “file_name”,
        “extension”,
        “file_size”,
        “valid”,
        “status”,
        “format_type”,
        “root_type”,
        “record_count”,
        “maximum_depth”,
        “sha256”,
        “schema_validated”,
        “issue_count”,
        “issue_codes”,
        “issue_messages”,
        “validated_at”,
    ]

    buffer = io.StringIO(newline=“”)

    writer = csv.DictWriter(
        buffer,
        fieldnames=fields,
    )

    writer.writeheader()

    for result in results:
        writer.writerow({
            “file_path”: result.file_path,
            “file_name”: result.file_name,
            “extension”: result.extension,
            “file_size”: result.file_size,
            “valid”: result.valid,
            “status”: result.status,
            “format_type”: result.format_type,
            “root_type”: result.root_type,
            “record_count”: result.record_count,
            “maximum_depth”: result.maximum_depth,
            “sha256”: result.sha256 or “”,
            “schema_validated”: result.schema_validated,
            “issue_count”: len(result.issues),
            “issue_codes”: “; “.join(
                issue.code for issue in result.issues
            ),
            “issue_messages”: “; “.join(
                issue.message for issue in result.issues
            ),
            “validated_at”: result.validated_at,
        })

    _atomic_write(
        output_path,
        buffer.getvalue(),
    )


# ———————————————————————
# Logging
# ———————————————————————

def configure_logging(verbose: bool) -> None:

    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format=(
            “%(asctime)s | %(levelname)s | “
            “%(name)s | %(message)s”
        ),
    )


# ———————————————————————
# CLI
# ———————————————————————

def build_argument_parser() -> argparse.ArgumentParser:

    parser = argparse.ArgumentParser(
        prog=SCRIPT_NAME,
        description=(
            “MedOrbits Global JSON, JSONL, NDJSON and JSON Schema validator.”
        ),
    )

    parser.add_argument(
        “—source”,
        required=True,
        help=“JSON file or directory.”,
    )

    parser.add_argument(
        “—recursive”,
        action=“store_true”,
        help=“Scan subdirectories recursively.”,
    )

    parser.add_argument(
        “—schema”,
        help=“Optional JSON Schema file.”,
    )

    parser.add_argument(
        “—root-type”,
        choices=(
            “any”,
            “object”,
            “array”,
            “string”,
            “number”,
            “integer”,
            “boolean”,
            “null”,
        ),
        default=“any”,
    )

    parser.add_argument(
        “—max-size”,
        type=int,
        default=DEFAULT_MAX_FILE_SIZE,
    )

    parser.add_argument(
        “—max-depth”,
        type=int,
        default=DEFAULT_MAX_DEPTH,
    )

    parser.add_argument(
        “—max-errors”,
        type=int,
        default=DEFAULT_MAX_ERRORS,
    )

    parser.add_argument(
        “—max-files”,
        type=int,
        default=DEFAULT_MAX_FILES,
    )

    parser.add_argument(
        “—checksum”,
        action=“store_true”,
    )

    parser.add_argument(
        “—expected-sha256”,
    )

    parser.add_argument(
        “—no-bom”,
        action=“store_true”,
    )

    parser.add_argument(
        “—no-empty-lines”,
        action=“store_true”,
    )

    parser.add_argument(
        “—report”,
    )

    parser.add_argument(
        “—report-format”,
        choices=(“json”, “csv”),
        default=“json”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
    )

    parser.add_argument(
        “—verbose”,
        action=“store_true”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”{APP_NAME} {SCRIPT_VERSION}”,
    )

    return parser


def main(argv: list[str] | None = None) -> int:

    parser = build_argument_parser()
    args = parser.parse_args(argv)

    configure_logging(args.verbose)

    logger = logging.getLogger(LOGGER_NAME)

    try:
        if args.max_files <= 0:
            raise JSONConfigurationError(
                “—max-files must be greater than zero.”
            )

        if args.max_size <= 0:
            raise JSONConfigurationError(
                “—max-size must be greater than zero.”
            )

        source = Path(args.source).expanduser().absolute()

        files = discover_json_files(
            source,
            recursive=args.recursive,
            max_files=args.max_files,
        )

        if not files:
            logger.warning(“No supported JSON files found.”)
            return 1

        if args.expected_sha256 and len(files) != 1:
            raise JSONConfigurationError(
                “—expected-sha256 requires exactly one file.”
            )

        validator = JSONValidator(
            max_file_size=args.max_size,
            max_depth=args.max_depth,
            max_errors=args.max_errors,
            verify_checksum=args.checksum,
            expected_checksum=args.expected_sha256,
            strict=args.strict,
            allow_bom=not args.no_bom,
            allow_empty_lines=not args.no_empty_lines,
            expected_root_type=args.root_type,
            schema_path=args.schema,
        )

        results: list[JSONValidationResult] = []

        for file_path in files:

            result = validator.validate(file_path)
            results.append(result)

            logger.log(
                logging.INFO if result.valid else logging.ERROR,
                “%s | %s | records=%s | depth=%s”,
                result.status,
                result.file_name,
                result.record_count,
                result.maximum_depth,
            )

            if args.verbose:
                for issue in result.issues:
                    logger.debug(
                        “%s | %s | %s | line=%s | path=%s”,
                        issue.severity.upper(),
                        issue.code,
                        issue.message,
                        issue.line,
                        issue.path,
                    )

        valid_count = sum(item.valid for item in results)
        invalid_count = len(results) - valid_count

        logger.info(
            “Completed: total=%s valid=%s invalid=%s”,
            len(results),
            valid_count,
            invalid_count,
        )

        if args.report:
            report_path = Path(args.report).expanduser().absolute()

            if args.report_format == “json”:
                write_json_report(
                    results,
                    report_path,
                )
            else:
                write_csv_report(
                    results,
                    report_path,
                )

            logger.info(
                “Report saved: %s”,
                report_path,
            )

        return 0 if invalid_count == 0 else 1

    except JSONConfigurationError as exc:
        logger.error(“Configuration error: %s”, exc)
        return 2

    except JSONValidationError as exc:
        logger.error(“Validation error: %s”, exc)
        return 1

    except KeyboardInterrupt:
        logger.warning(“Validation interrupted.”)
        return 130

    except OSError as exc:
        logger.exception(“Operating-system error: %s”, exc)
        return 2

    except Exception:
        logger.exception(“Unexpected JSON validation failure.”)
        return 2


if __name__ == “__main__”:
    raise SystemExit(main())
