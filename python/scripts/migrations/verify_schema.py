#!/usr/bin/env python3
# =============================================================================
# MEDORBITS GLOBAL
# Component : Python Migration Infrastructure
# Directory : /python/scripts/migrations/
# Filename  : verify_schema.py
# Version   : 2.0.0
# Policy    : Schema Verification / Read-Only / Fail Closed
# Class     : Internal Validation Tool
# Encoding  : UTF-8
# Line Ends : LF
# =============================================================================
#
# 01. PURPOSE
#     Verify JSON Schema documents and validate JSON data against them.
#
# 02. RESPONSIBILITIES
#     - Parse schema and data using strict JSON rules.
#     - Reject duplicate JSON object keys.
#     - Reject NaN and Infinity values.
#     - Verify JSON Schema syntax and structure.
#     - Verify supported JSON Schema draft.
#     - Validate data against the supplied schema.
#     - Prevent remote reference retrieval.
#     - Report validation errors with JSON paths.
#     - Provide text and JSON reporting.
#
# 03. SECURITY POLICY
#     - Read-only operation.
#     - No network access.
#     - No schema or data modification.
#     - No automatic schema discovery.
#     - No remote reference retrieval.
#     - Reject symbolic links.
#     - Fail closed on invalid schema or data.
#
# 04. IMPLEMENTATION RESPONSIBILITY
#     This utility verifies schema structure and data conformity.
#     It does not migrate data, modify schemas or certify business correctness.
#
# =============================================================================

from __future__ import annotations

import argparse
import json
import logging
import os
import re
import stat
import sys

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlparse


# =============================================================================
# 05. APPLICATION METADATA
# =============================================================================

APPLICATION_NAME = "medorbits-schema-verifier"
APPLICATION_VERSION = "2.0.0"

MINIMUM_PYTHON_VERSION = (3, 10)

MAX_SCHEMA_SIZE = 5 * 1024 * 1024
MAX_DATA_SIZE = 512 * 1024 * 1024

SUPPORTED_DRAFT = "https://json-schema.org/draft/2020-12/schema"

LOGGER = logging.getLogger(APPLICATION_NAME)


# =============================================================================
# 06. EXCEPTIONS
# =============================================================================

class SchemaVerificationError(Exception):
    """Base schema verification exception."""


class SchemaSecurityError(SchemaVerificationError):
    """Raised when a filesystem or reference security rule is violated."""


class SchemaDocumentError(SchemaVerificationError):
    """Raised when the schema document is invalid."""


class SchemaDataError(SchemaVerificationError):
    """Raised when the data document is invalid."""


# =============================================================================
# 07. DATA STRUCTURES
# =============================================================================

@dataclass
class SchemaIssue:
    """Represent an individual schema verification issue."""

    code: str
    severity: str
    message: str
    instance_path: str | None = None
    schema_path: str | None = None
    details: dict[str, Any] = field(default_factory=dict)


@dataclass
class SchemaVerificationReport:
    """Represent the complete schema verification result."""

    application: str
    version: str
    inspected_at: str
    status: str
    valid: bool
    schema_file: str
    data_file: str
    schema_draft: str | None
    schema_id: str | None
    summary: dict[str, int]
    issues: list[SchemaIssue]
    runtime: dict[str, Any]


# =============================================================================
# 08. LOGGING
# =============================================================================

def configure_logging(verbose: bool = False) -> None:
    """Configure diagnostic logging."""

    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.WARNING,
        format="%(asctime)s | %(levelname)s | %(message)s",
    )


# =============================================================================
# 09. ISSUE MANAGEMENT
# =============================================================================

def add_issue(
    issues: list[SchemaIssue],
    code: str,
    severity: str,
    message: str,
    *,
    instance_path: str | None = None,
    schema_path: str | None = None,
    details: dict[str, Any] | None = None,
) -> None:

    issues.append(
        SchemaIssue(
            code=code,
            severity=severity,
            message=message,
            instance_path=instance_path,
            schema_path=schema_path,
            details=details or {},
        )
    )


def summarize_issues(
    issues: list[SchemaIssue],
) -> dict[str, int]:

    summary = {
        "error": 0,
        "warning": 0,
        "info": 0,
    }

    for issue in issues:
        if issue.severity in summary:
            summary[issue.severity] += 1

    return summary


# =============================================================================
# 10. FILESYSTEM SECURITY
# =============================================================================

def reject_symlink_components(path: Path) -> None:
    """
    Reject symbolic links in existing filesystem path components.

    Path checks are defensive and do not eliminate every possible
    filesystem race condition.
    """

    absolute = Path(os.path.abspath(path))

    current = Path(absolute.anchor)

    for component in absolute.parts[1:]:
        current = current / component

        try:
            metadata = current.lstat()

        except FileNotFoundError:
            continue

        except OSError as exc:
            raise SchemaSecurityError(
                f"Unable to inspect path component {current}: {exc}"
            ) from exc

        if stat.S_ISLNK(metadata.st_mode):
            raise SchemaSecurityError(
                f"Symbolic link detected: {current}"
            )


def validate_input_file(
    path: Path,
    label: str,
    maximum_size: int,
) -> None:

    reject_symlink_components(path)

    try:
        metadata = path.lstat()

    except FileNotFoundError as exc:
        raise SchemaVerificationError(
            f"{label} does not exist: {path}"
        ) from exc

    except OSError as exc:
        raise SchemaSecurityError(
            f"Unable to inspect {label}: {exc}"
        ) from exc

    if not stat.S_ISREG(metadata.st_mode):
        raise SchemaSecurityError(
            f"{label} must be a regular file: {path}"
        )

    if metadata.st_size > maximum_size:
        raise SchemaVerificationError(
            f"{label} exceeds maximum size of {maximum_size} bytes."
        )

    if not os.access(path, os.R_OK):
        raise SchemaSecurityError(
            f"{label} is not readable: {path}"
        )


# =============================================================================
# 11. STRICT JSON PARSING
# =============================================================================

def reject_duplicate_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    """Reject duplicate keys in JSON objects."""

    result: dict[str, Any] = {}

    for key, value in pairs:

        if key in result:
            raise ValueError(
                f"Duplicate JSON object key: {key}"
            )

        result[key] = value

    return result


def reject_nonstandard_constant(value: str) -> None:
    """Reject non-standard JSON constants."""

    raise ValueError(
        f"Non-standard JSON constant is prohibited: {value}"
    )


def load_strict_json(
    path: Path,
    label: str,
    maximum_size: int,
) -> Any:

    validate_input_file(
        path,
        label,
        maximum_size,
    )

    try:
        with path.open(
            "r",
            encoding="utf-8",
        ) as stream:

            return json.load(
                stream,
                object_pairs_hook=reject_duplicate_keys,
                parse_constant=reject_nonstandard_constant,
            )

    except UnicodeDecodeError as exc:
        raise SchemaVerificationError(
            f"{label} must use UTF-8 encoding."
        ) from exc

    except json.JSONDecodeError as exc:
        raise SchemaVerificationError(
            f"{label} contains invalid JSON at "
            f"line {exc.lineno}, column {exc.colno}: {exc.msg}"
        ) from exc

    except ValueError as exc:
        raise SchemaVerificationError(
            f"{label} failed strict JSON parsing: {exc}"
        ) from exc

    except OSError as exc:
        raise SchemaVerificationError(
            f"Unable to read {label}: {exc}"
        ) from exc


# =============================================================================
# 12. JSON SCHEMA DEPENDENCY
# =============================================================================

def load_jsonschema_dependency() -> tuple[Any, Any, Any]:
    """
    Load the JSON Schema validation library.

    The utility requires jsonschema with Draft 2020-12 support.
    """

    try:
        import jsonschema

        from jsonschema import (
            Draft202012Validator,
            FormatChecker,
        )

        from referencing import Registry

    except ImportError as exc:
        raise SchemaVerificationError(
            "Required dependency is missing. Install it with: "
            "python -m pip install 'jsonschema>=4.18,<5'"
        ) from exc

    return (
        jsonschema,
        Draft202012Validator,
        FormatChecker,
    )


# =============================================================================
# 13. SCHEMA DRAFT VALIDATION
# =============================================================================

def validate_schema_draft(
    schema: dict[str, Any],
    issues: list[SchemaIssue],
) -> str | None:

    declared_draft = schema.get("$schema")

    if declared_draft is None:
        add_issue(
            issues,
            "SCHEMA_DRAFT_MISSING",
            "warning",
            "Schema does not explicitly declare $schema.",
        )

        return None

    if not isinstance(declared_draft, str):
        add_issue(
            issues,
            "SCHEMA_DRAFT_INVALID",
            "error",
            "$schema must be a string.",
        )

        return None

    if declared_draft != SUPPORTED_DRAFT:
        add_issue(
            issues,
            "SCHEMA_DRAFT_UNSUPPORTED",
            "error",
            (
                "Only JSON Schema Draft 2020-12 is supported. "
                f"Received: {declared_draft}"
            ),
        )

        return declared_draft

    add_issue(
        issues,
        "SCHEMA_DRAFT_VALID",
        "info",
        "JSON Schema Draft 2020-12 declared.",
    )

    return declared_draft


# =============================================================================
# 14. SCHEMA ID VALIDATION
# =============================================================================

def validate_schema_id(
    schema: dict[str, Any],
    issues: list[SchemaIssue],
) -> str | None:

    schema_id = schema.get("$id")

    if schema_id is None:
        add_issue(
            issues,
            "SCHEMA_ID_MISSING",
            "warning",
            "Schema does not declare a unique $id.",
        )

        return None

    if not isinstance(schema_id, str) or not schema_id.strip():
        add_issue(
            issues,
            "SCHEMA_ID_INVALID",
            "error",
            "$id must be a non-empty string.",
        )

        return None

    parsed = urlparse(schema_id)

    if not parsed.scheme:
        add_issue(
            issues,
            "SCHEMA_ID_INVALID",
            "error",
            "$id must be a valid absolute URI.",
        )

        return None

    add_issue(
        issues,
        "SCHEMA_ID_VALID",
        "info",
        "Schema identifier is present and absolute.",
    )

    return schema_id


# =============================================================================
# 15. SCHEMA DOCUMENT VALIDATION
# =============================================================================

def validate_schema_document(
    schema: Any,
    issues: list[SchemaIssue],
    validator_class: Any,
) -> bool:
    """Validate the schema document against its declared draft."""

    if not isinstance(schema, dict):
        add_issue(
            issues,
            "SCHEMA_ROOT_INVALID",
            "error",
            "JSON Schema root must be an object.",
        )

        return False

    draft = validate_schema_draft(
        schema,
        issues,
    )

    if draft != SUPPORTED_DRAFT:
        return False

    validate_schema_id(
        schema,
        issues,
    )

    try:
        validator_class.check_schema(
            schema
        )

    except Exception as exc:
        add_issue(
            issues,
            "SCHEMA_STRUCTURE_INVALID",
            "error",
            f"Schema structure validation failed: {exc}",
        )

        return False

    add_issue(
        issues,
        "SCHEMA_STRUCTURE_VALID",
        "info",
        "Schema structure passed Draft 2020-12 validation.",
    )

    return True


# =============================================================================
# 16. REMOTE REFERENCE PROTECTION
# =============================================================================

def inspect_schema_references(
    schema: Any,
    issues: list[SchemaIssue],
    path: str = "$",
) -> None:
    """
    Inspect schema reference keywords.

    External URI references are rejected. Local JSON Pointer references
    beginning with # are permitted.
    """

    if isinstance(schema, dict):

        for keyword in (
            "$ref",
            "$dynamicRef",
        ):

            reference = schema.get(keyword)

            if reference is None:
                continue

            if not isinstance(reference, str):
                add_issue(
                    issues,
                    "SCHEMA_REFERENCE_INVALID",
                    "error",
                    f"{keyword} must be a string.",
                    schema_path=path,
                )
                continue

            if not reference.startswith("#"):
                add_issue(
                    issues,
                    "EXTERNAL_SCHEMA_REFERENCE",
                    "error",
                    (
                        f"External schema reference is prohibited: "
                        f"{reference}"
                    ),
                    schema_path=path,
                )

        for key, value in schema.items():
            inspect_schema_references(
                value,
                issues,
                f"{path}/{key}",
            )

    elif isinstance(schema, list):

        for index, value in enumerate(schema):
            inspect_schema_references(
                value,
                issues,
                f"{path}/{index}",
            )


# =============================================================================
# 17. LOCAL REFERENCE RESOLUTION
# =============================================================================

def build_local_registry(
    schema: dict[str, Any],
    registry_class: Any,
) -> Any:
    """
    Build a registry that refuses remote resource retrieval.

    Local references within the supplied root schema are resolved using
    the schema document itself.
    """

    schema_id = schema.get("$id")

    if isinstance(schema_id, str) and schema_id:
        registry = registry_class().with_resource(
            schema_id,
            resource_from_schema(schema),
        )
    else:
        registry = registry_class()

    def reject_remote_retrieval(uri: str) -> Any:
        raise SchemaSecurityError(
            f"Remote schema retrieval is prohibited: {uri}"
        )

    return registry.with_retrieval(
        reject_remote_retrieval
    )


def resource_from_schema(schema: dict[str, Any]) -> Any:
    """Wrap the root schema as a referencing resource."""

    from referencing import Resource

    return Resource.from_contents(
        schema
    )


# =============================================================================
# 18. JSON PATH FORMATTING
# =============================================================================

def format_json_path(path: Any) -> str:

    parts = list(path)

    if not parts:
        return "$"

    formatted = "$"

    for part in parts:

        if isinstance(part, int):
            formatted += f"[{part}]"

        elif isinstance(part, str) and re.fullmatch(
            r"[A-Za-z_][A-Za-z0-9_]*",
            part,
        ):
            formatted += f".{part}"

        else:
            formatted += f"[{json.dumps(part, ensure_ascii=False)}]"

    return formatted


# =============================================================================
# 19. DATA VALIDATION
# =============================================================================

def validate_data_against_schema(
    schema: dict[str, Any],
    data: Any,
    issues: list[SchemaIssue],
    validator_class: Any,
    format_checker: Any,
    registry_class: Any,
) -> bool:

    inspect_schema_references(
        schema,
        issues,
    )

    if any(
        issue.severity == "error"
        and issue.code in {
            "EXTERNAL_SCHEMA_REFERENCE",
            "SCHEMA_REFERENCE_INVALID",
        }
        for issue in issues
    ):
        return False

    try:
        registry = build_local_registry(
            schema,
            registry_class,
        )

        validator = validator_class(
            schema,
            registry=registry,
            format_checker=format_checker(),
        )

        validation_errors = sorted(
            validator.iter_errors(data),
            key=lambda error: (
                list(error.absolute_path),
                list(error.absolute_schema_path),
            ),
        )

    except SchemaSecurityError:
        raise

    except Exception as exc:
        add_issue(
            issues,
            "VALIDATOR_INITIALIZATION_FAILED",
            "error",
            f"Unable to initialize schema validator: {exc}",
        )

        return False

    if validation_errors:

        for error in validation_errors:

            add_issue(
                issues,
                "DATA_SCHEMA_MISMATCH",
                "error",
                error.message,
                instance_path=format_json_path(
                    error.absolute_path
                ),
                schema_path=format_json_path(
                    error.absolute_schema_path
                ),
                details={
                    "validator": error.validator,
                    "validator_value": error.validator_value,
                },
            )

        return False

    add_issue(
        issues,
        "DATA_SCHEMA_VALID",
        "info",
        "JSON data conforms to the supplied schema.",
    )

    return True


# =============================================================================
# 20. VERIFICATION ORCHESTRATION
# =============================================================================

def verify_schema(
    schema_path: Path,
    data_path: Path,
) -> SchemaVerificationReport:

    issues: list[SchemaIssue] = []

    schema_path = schema_path.absolute()
    data_path = data_path.absolute()

    if schema_path == data_path:
        raise SchemaSecurityError(
            "Schema and data must be separate files."
        )

    jsonschema, validator_class, format_checker = (
        load_jsonschema_dependency()
    )

    from referencing import Registry

    schema = load_strict_json(
        schema_path,
        "Schema",
        MAX_SCHEMA_SIZE,
    )

    data = load_strict_json(
        data_path,
        "Data",
        MAX_DATA_SIZE,
    )

    schema_valid = validate_schema_document(
        schema,
        issues,
        validator_class,
    )

    schema_id = (
        schema.get("$id")
        if isinstance(schema, dict)
        and isinstance(schema.get("$id"), str)
        else None
    )

    schema_draft = (
        schema.get("$schema")
        if isinstance(schema, dict)
        and isinstance(schema.get("$schema"), str)
        else None
    )

    data_valid = False

    if schema_valid:
        data_valid = validate_data_against_schema(
            schema,
            data,
            issues,
            validator_class,
            format_checker,
            Registry,
        )

    summary = {
        "error": 0,
        "warning": 0,
        "info": 0,
    }

    summary.update(
        summarize_issues(issues)
    )

    valid = schema_valid and data_valid and summary["error"] == 0

    status = "VALID" if valid else "FAILED"

    return SchemaVerificationReport(
        application=APPLICATION_NAME,
        version=APPLICATION_VERSION,
        inspected_at=datetime.now(
            timezone.utc
        ).isoformat(),
        status=status,
        valid=valid,
        schema_file=str(schema_path),
        data_file=str(data_path),
        schema_draft=schema_draft,
        schema_id=schema_id,
        summary=summary,
        issues=issues,
        runtime={
            "python_version": ".".join(
                map(str, sys.version_info[:3])
            ),
            "jsonschema_version": jsonschema.__version__,
            "minimum_python_version": "3.10",
        },
    )


# =============================================================================
# 21. REPORTING
# =============================================================================

def print_text_report(
    report: SchemaVerificationReport,
) -> None:

    print()
    print("=" * 76)
    print("MEDORBITS GLOBAL | JSON SCHEMA VERIFICATION")
    print("=" * 76)

    print(f"Application    : {report.application}")
    print(f"Version        : {report.version}")
    print(f"Inspected at   : {report.inspected_at}")
    print(f"Status         : {report.status}")
    print(f"Valid          : {'YES' if report.valid else 'NO'}")
    print(f"Schema file    : {report.schema_file}")
    print(f"Data file      : {report.data_file}")
    print(f"Schema draft   : {report.schema_draft or 'Not declared'}")
    print(f"Schema ID      : {report.schema_id or 'Not declared'}")

    print("-" * 76)

    for issue in report.issues:

        location = ""

        if issue.instance_path:
            location += f" | data: {issue.instance_path}"

        if issue.schema_path:
            location += f" | schema: {issue.schema_path}"

        print(
            f"[{issue.severity.upper():7}] "
            f"{issue.code}: {issue.message}{location}"
        )

    print("-" * 76)

    print(
        "Errors: {error} | Warnings: {warning} | "
        "Info: {info}".format(**report.summary)
    )

    print("=" * 76)


def print_json_report(
    report: SchemaVerificationReport,
) -> None:

    print(
        json.dumps(
            asdict(report),
            indent=2,
            ensure_ascii=False,
        )
    )


# =============================================================================
# 22. COMMAND-LINE INTERFACE
# =============================================================================

def build_argument_parser() -> argparse.ArgumentParser:

    parser = argparse.ArgumentParser(
        prog="verify_schema.py",
        description=(
            "Verify a JSON Schema and validate a JSON data file against it."
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        "--schema",
        type=Path,
        required=True,
        help="JSON Schema document to verify.",
    )

    parser.add_argument(
        "--data",
        type=Path,
        required=True,
        help="JSON data document to validate.",
    )

    parser.add_argument(
        "--format",
        choices=("text", "json"),
        default="text",
        help="Verification report format.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Treat warnings as a failed verification.",
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable diagnostic logging.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"%(prog)s {APPLICATION_VERSION}",
    )

    return parser


# =============================================================================
# 23. MAIN ENTRY POINT
# =============================================================================

def main(argv: list[str] | None = None) -> int:

    parser = build_argument_parser()

    arguments = parser.parse_args(argv)

    configure_logging(
        arguments.verbose
    )

    if sys.version_info < MINIMUM_PYTHON_VERSION:
        LOGGER.error(
            "Python 3.10 or newer is required."
        )
        return 2

    try:

        report = verify_schema(
            schema_path=arguments.schema,
            data_path=arguments.data,
        )

        if arguments.format == "json":
            print_json_report(report)
        else:
            print_text_report(report)

        if not report.valid:
            return 2

        if arguments.strict and report.summary["warning"]:
            return 2

        return 0

    except KeyboardInterrupt:
        LOGGER.error(
            "Schema verification interrupted."
        )
        return 130

    except SchemaSecurityError as exc:
        LOGGER.error(
            "Schema security validation failed: %s",
            exc,
        )
        return 3

    except SchemaVerificationError as exc:
        LOGGER.error(
            "Schema verification failed: %s",
            exc,
        )
        return 2

    except Exception:
        LOGGER.exception(
            "Unexpected schema verification failure."
        )
        return 3


# =============================================================================
# 24. SCRIPT EXECUTION
# =============================================================================

if __name__ == "__main__":
    raise SystemExit(main())


# =============================================================================
# END OF FILE
# =============================================================================
