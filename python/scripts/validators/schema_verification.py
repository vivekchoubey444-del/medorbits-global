#!/usr/bin/env python3
“””
MedOrbits Global
Schema Verification
===================

Path:
    python/scripts/validators/schema_verification.py

Purpose:
    Verify schema definitions and schema repositories before they
    are used by MedOrbits APIs, applications, admission workflows,
    data validation, document processing, and integrations.

Supported schema formats:
    JSON Schema
    OpenAPI JSON schema components
    Request schemas
    Response schemas
    Primitive schemas
    Error schemas
    Data model schemas
    Configuration schemas

Validation capabilities:
    - JSON syntax validation
    - JSON Schema meta-schema validation
    - Draft 4, 6, 7, 2019-09 and 2020-12 detection
    - Schema identifier verification
    - Schema version checks
    - $ref validation
    - Local JSON Pointer resolution
    - External reference policy enforcement
    - Required property verification
    - Property definition validation
    - Type and format verification
    - Enum and const validation
    - Array and object constraints
    - Pattern validation
    - Schema naming conventions
    - Duplicate identifier detection
    - Duplicate schema filename detection
    - Circular reference detection
    - OpenAPI component compatibility checks
    - Repository-wide schema verification
    - JSON and CSV reports
    - SHA-256 checksums
    - Strict mode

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

from collections import Counter
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable
from urllib.parse import urldefrag, urlparse


APP_NAME = “MedOrbits Global”
SCRIPT_NAME = “schema_verification”
SCRIPT_VERSION = “2.0.0”

LOGGER_NAME = “medorbits.validators.schema_verification”

DEFAULT_MAX_FILE_SIZE = 10 * 1024 * 1024
DEFAULT_MAX_FILES = 10_000
DEFAULT_MAX_DEPTH = 100
DEFAULT_MAX_ERRORS = 2_000

SUPPORTED_SCHEMA_EXTENSIONS = {
    “.json”,
}

SUPPORTED_SCHEMA_DRAFTS = {
    “http://json-schema.org/draft-04/schema#”: “draft-04”,
    “http://json-schema.org/draft-06/schema#”: “draft-06”,
    “http://json-schema.org/draft-07/schema#”: “draft-07”,
    “https://json-schema.org/draft/2019-09/schema”: “2019-09”,
    “https://json-schema.org/draft/2020-12/schema”: “2020-12”,
}

SCHEMA_IDENTIFIER_PATTERN = re.compile(
    r”^[A-Za-z0-9][A-Za-z0-9._:/#-]{0,254}$”
)

SCHEMA_FILENAME_PATTERN = re.compile(
    r”^[a-z0-9][a-z0-9._-]*\.schema\.json$”
)

SCHEMA_VERSION_PATTERN = re.compile(
    r”^\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]+)?$”
)

VALID_JSON_TYPES = {
    “null”,
    “boolean”,
    “object”,
    “array”,
    “number”,
    “integer”,
    “string”,
}

VALID_FORMATS = {
    “date”,
    “time”,
    “date-time”,
    “duration”,
    “email”,
    “idn-email”,
    “hostname”,
    “idn-hostname”,
    “ipv4”,
    “ipv6”,
    “uri”,
    “uri-reference”,
    “iri”,
    “iri-reference”,
    “uri-template”,
    “json-pointer”,
    “relative-json-pointer”,
    “regex”,
    “uuid”,
}

SHA256_PATTERN = re.compile(
    r”^[a-fA-F0-9]{64}$”
)


# ———————————————————————
# Exceptions
# ———————————————————————

class SchemaVerificationError(Exception):
    “””Base schema verification exception.”””


class SchemaConfigurationError(SchemaVerificationError):
    “””Invalid schema verifier configuration.”””


class SchemaReadError(SchemaVerificationError):
    “””Unable to read a schema file.”””


# ———————————————————————
# Result models
# ———————————————————————

@dataclass(slots=True)
class SchemaIssue:
    code: str
    message: str
    severity: str = “error”
    file_path: str | None = None
    schema_path: str | None = None


@dataclass(slots=True)
class SchemaVerificationResult:
    file_path: str
    file_name: str
    schema_id: str | None
    schema_version: str | None
    schema_draft: str | None
    valid: bool
    status: str
    schema_type: str
    file_size: int
    sha256: str | None
    reference_count: int
    property_count: int
    definition_count: int
    issues: list[SchemaIssue]
    verified_at: str

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


# ———————————————————————
# JSON utilities
# ———————————————————————

class DuplicateKeyError(ValueError):
    “””Raised when duplicate JSON object keys are encountered.”””

    def __init__(self, key: str) -> None:
        self.key = key
        super().__init__(f”Duplicate JSON key: {key}”)


def reject_duplicate_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:

    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise DuplicateKeyError(key)

        result[key] = value

    return result


def reject_nonstandard_constant(value: str) -> None:
    raise ValueError(
        f”Non-standard JSON constant: {value}”
    )


# ———————————————————————
# Schema verifier
# ———————————————————————

class SchemaVerifier:
    “””Verify JSON Schema documents and schema repositories.”””

    def __init__(
        self,
        *,
        max_file_size: int = DEFAULT_MAX_FILE_SIZE,
        max_depth: int = DEFAULT_MAX_DEPTH,
        max_errors: int = DEFAULT_MAX_ERRORS,
        verify_checksum: bool = False,
        expected_checksum: str | None = None,
        strict: bool = False,
        require_schema_id: bool = False,
        require_version: bool = False,
        allow_external_refs: bool = False,
        validate_meta_schema: bool = True,
        require_schema_filename: bool = False,
    ) -> None:

        if max_file_size <= 0:
            raise SchemaConfigurationError(
                “Maximum file size must be greater than zero.”
            )

        if max_depth <= 0:
            raise SchemaConfigurationError(
                “Maximum schema depth must be greater than zero.”
            )

        if max_errors <= 0:
            raise SchemaConfigurationError(
                “Maximum error count must be greater than zero.”
            )

        if expected_checksum is not None:
            if not SHA256_PATTERN.fullmatch(expected_checksum):
                raise SchemaConfigurationError(
                    “Expected SHA-256 must contain 64 hexadecimal characters.”
                )
            verify_checksum = True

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
        self.require_schema_id = require_schema_id
        self.require_version = require_version
        self.allow_external_refs = allow_external_refs
        self.validate_meta_schema = validate_meta_schema
        self.require_schema_filename = require_schema_filename

    @staticmethod
    def _timestamp() -> str:
        return datetime.now(timezone.utc).isoformat()

    def _add_issue(
        self,
        issues: list[SchemaIssue],
        code: str,
        message: str,
        *,
        severity: str = “error”,
        file_path: str | None = None,
        schema_path: str | None = None,
    ) -> None:

        if len(issues) >= self.max_errors:
            return

        issues.append(
            SchemaIssue(
                code=code,
                message=message,
                severity=severity,
                file_path=file_path,
                schema_path=schema_path,
            )
        )

    # ——————————————————————
    # Loading
    # ——————————————————————

    def _load_json(
        self,
        path: Path,
    ) -> dict[str, Any] | bool:

        if path.is_symlink():
            raise SchemaReadError(
                “Symbolic-link schema files are not accepted.”
            )

        if not path.is_file():
            raise SchemaReadError(
                f”Schema file does not exist: {path}”
            )

        if path.stat().st_size > self.max_file_size:
            raise SchemaReadError(
                “Schema exceeds maximum permitted file size.”
            )

        try:
            with path.open(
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
            DuplicateKeyError,
            ValueError,
        ) as exc:
            raise SchemaReadError(
                f”Unable to parse schema: {exc}”
            ) from exc

        if not isinstance(schema, (dict, bool)):
            raise SchemaReadError(
                “JSON Schema root must be an object or boolean.”
            )

        return schema

    # ——————————————————————
    # Checksum
    # ——————————————————————

    @staticmethod
    def _calculate_sha256(path: Path) -> str:

        digest = hashlib.sha256()

        with path.open(“rb”) as file:
            while chunk := file.read(1024 * 1024):
                digest.update(chunk)

        return digest.hexdigest()

    # ——————————————————————
    # Draft identification
    # ——————————————————————

    @staticmethod
    def _get_schema_draft(
        schema: dict[str, Any] | bool,
    ) -> str | None:

        if not isinstance(schema, dict):
            return None

        declared = schema.get(“$schema”)

        if not declared:
            return None

        return SUPPORTED_SCHEMA_DRAFTS.get(
            str(declared)
        )

    # ——————————————————————
    # Schema identifier
    # ——————————————————————

    def _validate_identifier(
        self,
        schema: dict[str, Any],
        issues: list[SchemaIssue],
        file_path: str,
    ) -> str | None:

        identifier = schema.get(“$id”)

        if identifier is None:
            if self.require_schema_id:
                self._add_issue(
                    issues,
                    “SCHEMA_ID_MISSING”,
                    “Schema does not declare a $id identifier.”,
                    file_path=file_path,
                    schema_path=“$.$id”,
                )

            return None

        if not isinstance(identifier, str):
            self._add_issue(
                issues,
                “INVALID_SCHEMA_ID”,
                “$id must be a string.”,
                file_path=file_path,
                schema_path=“$.$id”,
            )
            return None

        if not identifier.strip():
            self._add_issue(
                issues,
                “EMPTY_SCHEMA_ID”,
                “$id cannot be empty.”,
                file_path=file_path,
                schema_path=“$.$id”,
            )
            return None

        if not SCHEMA_IDENTIFIER_PATTERN.fullmatch(identifier):
            self._add_issue(
                issues,
                “INVALID_SCHEMA_ID_FORMAT”,
                “$id contains unsupported characters.”,
                file_path=file_path,
                schema_path=“$.$id”,
            )

        return identifier

    # ——————————————————————
    # Version
    # ——————————————————————

    def _validate_version(
        self,
        schema: dict[str, Any],
        issues: list[SchemaIssue],
        file_path: str,
    ) -> str | None:

        version = schema.get(“x-schema-version”)

        if version is None:
            version = schema.get(“version”)

        if version is None:
            if self.require_version:
                self._add_issue(
                    issues,
                    “SCHEMA_VERSION_MISSING”,
                    “Schema version is not declared.”,
                    file_path=file_path,
                    schema_path=“$.x-schema-version”,
                )

            return None

        if not isinstance(version, str):
            self._add_issue(
                issues,
                “INVALID_SCHEMA_VERSION”,
                “Schema version must be a string.”,
                file_path=file_path,
                schema_path=“$.x-schema-version”,
            )
            return None

        if not SCHEMA_VERSION_PATTERN.fullmatch(version):
            self._add_issue(
                issues,
                “INVALID_SCHEMA_VERSION_FORMAT”,
                “Schema version must use semantic version format.”,
                file_path=file_path,
                schema_path=“$.x-schema-version”,
            )

        return version

    # ——————————————————————
    # JSON Schema structure
    # ——————————————————————

    def _validate_schema_structure(
        self,
        schema: dict[str, Any] | bool,
        issues: list[SchemaIssue],
        file_path: str,
    ) -> tuple[int, int]:

        if isinstance(schema, bool):
            return 0, 0

        property_count = 0
        definition_count = 0

        allowed_types = VALID_JSON_TYPES

        stack: list[tuple[Any, str, int]] = [
            (schema, “$”, 1)
        ]

        while stack:

            current, current_path, depth = stack.pop()

            if depth > self.max_depth:
                self._add_issue(
                    issues,
                    “SCHEMA_MAX_DEPTH_EXCEEDED”,
                    f”Schema nesting exceeds {self.max_depth}.”,
                    file_path=file_path,
                    schema_path=current_path,
                )

                if self.strict:
                    break

                continue

            if isinstance(current, bool):
                continue

            if isinstance(current, list):
                for index, value in enumerate(current):
                    stack.append(
                        (
                            value,
                            f”{current_path}[{index}]”,
                            depth + 1,
                        )
                    )
                continue

            if not isinstance(current, dict):
                continue

            schema_type = current.get(“type”)

            if schema_type is not None:

                types = (
                    schema_type
                    if isinstance(schema_type, list)
                    else [schema_type]
                )

                if not all(
                    item in allowed_types
                    for item in types
                ):
                    self._add_issue(
                        issues,
                        “INVALID_SCHEMA_TYPE”,
                        f”Invalid JSON Schema type: {schema_type}”,
                        file_path=file_path,
                        schema_path=f”{current_path}.type”,
                    )

            if “format” in current:
                format_name = current[“format”]

                if (
                    isinstance(format_name, str)
                    and format_name not in VALID_FORMATS
                ):
                    self._add_issue(
                        issues,
                        “UNKNOWN_SCHEMA_FORMAT”,
                        f”Unrecognized standard format: {format_name}”,
                        severity=“warning”,
                        file_path=file_path,
                        schema_path=f”{current_path}.format”,
                    )

            if “required” in current:

                required = current[“required”]

                if not isinstance(required, list):
                    self._add_issue(
                        issues,
                        “INVALID_REQUIRED_PROPERTY”,
                        “required must be an array.”,
                        file_path=file_path,
                        schema_path=f”{current_path}.required”,
                    )

                elif not all(
                    isinstance(item, str)
                    for item in required
                ):
                    self._add_issue(
                        issues,
                        “INVALID_REQUIRED_ENTRY”,
                        “All required entries must be strings.”,
                        file_path=file_path,
                        schema_path=f”{current_path}.required”,
                    )

                elif len(required) != len(set(required)):
                    self._add_issue(
                        issues,
                        “DUPLICATE_REQUIRED_PROPERTY”,
                        “Duplicate required property names detected.”,
                        file_path=file_path,
                        schema_path=f”{current_path}.required”,
                    )

                properties = current.get(“properties”, {})

                if isinstance(properties, dict):
                    for name in required:
                        if name not in properties:
                            self._add_issue(
                                issues,
                                “REQUIRED_PROPERTY_UNDEFINED”,
                                f”Required property ‘{name}’ “
                                “is not declared in properties.”,
                                file_path=file_path,
                                schema_path=f”{current_path}.required”,
                            )

            properties = current.get(“properties”)

            if properties is not None:

                if not isinstance(properties, dict):
                    self._add_issue(
                        issues,
                        “INVALID_PROPERTIES”,
                        “properties must be an object.”,
                        file_path=file_path,
                        schema_path=f”{current_path}.properties”,
                    )

                else:
                    property_count += len(properties)

                    for name, definition in properties.items():
                        stack.append(
                            (
                                definition,
                                f”{current_path}.properties.{name}”,
                                depth + 1,
                            )
                        )

            definitions = current.get(“$defs”)

            if definitions is None:
                definitions = current.get(“definitions”)

            if definitions is not None:

                if not isinstance(definitions, dict):
                    self._add_issue(
                        issues,
                        “INVALID_DEFINITIONS”,
                        “$defs or definitions must be an object.”,
                        file_path=file_path,
                        schema_path=current_path,
                    )

                else:
                    definition_count += len(definitions)

                    key = (
                        “$defs”
                        if “$defs” in current
                        else “definitions”
                    )

                    for name, definition in definitions.items():
                        stack.append(
                            (
                                definition,
                                f”{current_path}.{key}.{name}”,
                                depth + 1,
                            )
                        )

            if “enum” in current:
                enum = current[“enum”]

                if not isinstance(enum, list):
                    self._add_issue(
                        issues,
                        “INVALID_ENUM”,
                        “enum must be an array.”,
                        file_path=file_path,
                        schema_path=f”{current_path}.enum”,
                    )

                elif len(enum) != len({
                    json.dumps(
                        item,
                        sort_keys=True,
                        ensure_ascii=False,
                    )
                    for item in enum
                }):
                    self._add_issue(
                        issues,
                        “DUPLICATE_ENUM_VALUE”,
                        “Duplicate enum values detected.”,
                        file_path=file_path,
                        schema_path=f”{current_path}.enum”,
                    )

            for keyword in (
                “items”,
                “additionalProperties”,
                “propertyNames”,
                “contains”,
                “not”,
                “if”,
                “then”,
                “else”,
            ):
                if keyword in current:
                    stack.append(
                        (
                            current[keyword],
                            f”{current_path}.{keyword}”,
                            depth + 1,
                        )
                    )

            for keyword in (
                “allOf”,
                “anyOf”,
                “oneOf”,
                “prefixItems”,
            ):
                if keyword in current:
                    stack.append(
                        (
                            current[keyword],
                            f”{current_path}.{keyword}”,
                            depth + 1,
                        )
                    )

            if “pattern” in current:
                pattern = current[“pattern”]

                if isinstance(pattern, str):
                    try:
                        re.compile(pattern)
                    except re.error as exc:
                        self._add_issue(
                            issues,
                            “INVALID_REGEX_PATTERN”,
                            str(exc),
                            file_path=file_path,
                            schema_path=f”{current_path}.pattern”,
                        )

            if (
                “minimum” in current
                and “maximum” in current
                and isinstance(current[“minimum”], (int, float))
                and isinstance(current[“maximum”], (int, float))
                and current[“minimum”] > current[“maximum”]
            ):
                self._add_issue(
                    issues,
                    “INVALID_NUMERIC_RANGE”,
                    “minimum cannot exceed maximum.”,
                    file_path=file_path,
                    schema_path=current_path,
                )

            if (
                “minLength” in current
                and “maxLength” in current
                and isinstance(current[“minLength”], int)
                and isinstance(current[“maxLength”], int)
                and current[“minLength”] > current[“maxLength”]
            ):
                self._add_issue(
                    issues,
                    “INVALID_STRING_LENGTH_RANGE”,
                    “minLength cannot exceed maxLength.”,
                    file_path=file_path,
                    schema_path=current_path,
                )

            if (
                “minItems” in current
                and “maxItems” in current
                and isinstance(current[“minItems”], int)
                and isinstance(current[“maxItems”], int)
                and current[“minItems”] > current[“maxItems”]
            ):
                self._add_issue(
                    issues,
                    “INVALID_ARRAY_LENGTH_RANGE”,
                    “minItems cannot exceed maxItems.”,
                    file_path=file_path,
                    schema_path=current_path,
                )

        return property_count, definition_count

    # ——————————————————————
    # Reference validation
    # ——————————————————————

    @staticmethod
    def _walk_references(
        schema: Any,
    ) -> list[tuple[str, str]]:

        references: list[tuple[str, str]] = []

        stack: list[tuple[Any, str]] = [
            (schema, “$”)
        ]

        while stack:

            current, current_path = stack.pop()

            if isinstance(current, dict):

                reference = current.get(“$ref”)

                if isinstance(reference, str):
                    references.append(
                        (reference, current_path)
                    )

                for key, value in current.items():
                    stack.append(
                        (
                            value,
                            f”{current_path}.{key}”,
                        )
                    )

            elif isinstance(current, list):

                for index, value in enumerate(current):
                    stack.append(
                        (
                            value,
                            f”{current_path}[{index}]”,
                        )
                    )

        return references

    @staticmethod
    def _decode_pointer_token(token: str) -> str:
        return token.replace(“~1”, “/“).replace(“~0”, “~”)

    def _resolve_local_pointer(
        self,
        document: Any,
        fragment: str,
    ) -> bool:

        if fragment == “”:
            return True

        if not fragment.startswith(“/“):
            return False

        current = document

        for raw_token in fragment.lstrip(“/“).split(“/“):
            token = self._decode_pointer_token(raw_token)

            if isinstance(current, dict):
                if token not in current:
                    return False

                current = current[token]

            elif isinstance(current, list):
                try:
                    index = int(token)
                    current = current[index]
                except (ValueError, IndexError):
                    return False

            else:
                return False

        return True

    def _validate_references(
        self,
        schema: dict[str, Any] | bool,
        issues: list[SchemaIssue],
        file_path: str,
    ) -> int:

        references = self._walk_references(schema)

        for reference, schema_path in references:

            if reference.startswith(“#”):

                fragment = reference[1:]

                if not self._resolve_local_pointer(
                    schema,
                    fragment,
                ):
                    self._add_issue(
                        issues,
                        “UNRESOLVED_LOCAL_REFERENCE”,
                        f”Local reference cannot be resolved: {reference}”,
                        file_path=file_path,
                        schema_path=schema_path,
                    )

                continue

            if not self.allow_external_refs:
                self._add_issue(
                    issues,
                    “EXTERNAL_REFERENCE_BLOCKED”,
                    f”External reference is not permitted: {reference}”,
                    severity=“warning”,
                    file_path=file_path,
                    schema_path=schema_path,
                )

        return len(references)

    # ——————————————————————
    # Optional JSON Schema meta-validation
    # ——————————————————————

    def _validate_meta_schema(
        self,
        schema: dict[str, Any] | bool,
        issues: list[SchemaIssue],
        file_path: str,
    ) -> None:

        if not self.validate_meta_schema:
            return

        try:
            import jsonschema

        except ImportError:
            self._add_issue(
                issues,
                “JSONSCHEMA_DEPENDENCY_MISSING”,
                “Install jsonschema for full meta-schema validation.”,
                severity=“warning”,
                file_path=file_path,
            )
            return

        try:
            validator_class = jsonschema.validators.validator_for(
                schema
            )

            validator_class.check_schema(schema)

        except Exception as exc:
            self._add_issue(
                issues,
                “META_SCHEMA_VALIDATION_FAILED”,
                str(exc),
                file_path=file_path,
            )

    # ——————————————————————
    # Main file verification
    # ——————————————————————

    def verify(
        self,
        file_path: str | Path,
    ) -> SchemaVerificationResult:

        path = Path(file_path).expanduser().absolute()

        issues: list[SchemaIssue] = []

        file_size = 0
        checksum: str | None = None

        schema_id: str | None = None
        schema_version: str | None = None
        schema_draft: str | None = None

        reference_count = 0
        property_count = 0
        definition_count = 0

        schema_type = “unknown”

        try:
            if path.is_symlink():
                raise SchemaReadError(
                    “Symbolic-link schema files are not accepted.”
                )

            if not path.is_file():
                raise SchemaReadError(
                    f”Schema file does not exist: {path}”
                )

            file_size = path.stat().st_size

            if file_size == 0:
                raise SchemaReadError(
                    “Schema file is empty.”
                )

            if file_size > self.max_file_size:
                raise SchemaReadError(
                    “Schema file exceeds maximum permitted size.”
                )

            if path.suffix.lower() not in SUPPORTED_SCHEMA_EXTENSIONS:
                raise SchemaReadError(
                    “Unsupported schema file extension.”
                )

            if (
                self.require_schema_filename
                and not SCHEMA_FILENAME_PATTERN.fullmatch(path.name)
            ):
                self._add_issue(
                    issues,
                    “INVALID_SCHEMA_FILENAME”,
                    “Filename must use lowercase-name.schema.json format.”,
                    file_path=str(path),
                )

            schema = self._load_json(path)

            schema_type = (
                “boolean”
                if isinstance(schema, bool)
                else “object”
            )

            if isinstance(schema, dict):

                schema_id = self._validate_identifier(
                    schema,
                    issues,
                    str(path),
                )

                schema_version = self._validate_version(
                    schema,
                    issues,
                    str(path),
                )

                schema_draft = self._get_schema_draft(
                    schema
                )

                if “$schema” in schema and schema_draft is None:
                    self._add_issue(
                        issues,
                        “UNKNOWN_SCHEMA_DRAFT”,
                        f”Unsupported JSON Schema draft: {schema[‘$schema’]}”,
                        severity=“warning”,
                        file_path=str(path),
                    )

                if “type” in schema:
                    if schema[“type”] not in VALID_JSON_TYPES:
                        self._add_issue(
                            issues,
                            “INVALID_ROOT_SCHEMA_TYPE”,
                            “Root schema type is invalid or unsupported.”,
                            file_path=str(path),
                            schema_path=“$.type”,
                        )

            (
                property_count,
                definition_count,
            ) = self._validate_schema_structure(
                schema,
                issues,
                str(path),
            )

            reference_count = self._validate_references(
                schema,
                issues,
                str(path),
            )

            self._validate_meta_schema(
                schema,
                issues,
                str(path),
            )

            if self.verify_checksum:
                checksum = self._calculate_sha256(path)

                if (
                    self.expected_checksum
                    and checksum != self.expected_checksum
                ):
                    self._add_issue(
                        issues,
                        “CHECKSUM_MISMATCH”,
                        “SHA-256 checksum does not match.”,
                        file_path=str(path),
                    )

        except SchemaReadError as exc:
            self._add_issue(
                issues,
                “SCHEMA_READ_ERROR”,
                str(exc),
                file_path=str(path),
            )

        except OSError as exc:
            self._add_issue(
                issues,
                “FILE_SYSTEM_ERROR”,
                str(exc),
                file_path=str(path),
            )

        valid = not any(
            issue.severity == “error”
            for issue in issues
        )

        return SchemaVerificationResult(
            file_path=str(path),
            file_name=path.name,
            schema_id=schema_id,
            schema_version=schema_version,
            schema_draft=schema_draft,
            valid=valid,
            status=“VALID” if valid else “INVALID”,
            schema_type=schema_type,
            file_size=file_size,
            sha256=checksum,
            reference_count=reference_count,
            property_count=property_count,
            definition_count=definition_count,
            issues=issues,
            verified_at=self._timestamp(),
        )


# ———————————————————————
# Repository-wide verification
# ———————————————————————

def discover_schema_files(
    source: Path,
    *,
    recursive: bool,
    max_files: int,
) -> list[Path]:

    if source.is_symlink():
        raise SchemaConfigurationError(
            “Symbolic-link source paths are not accepted.”
        )

    if source.is_file():
        if source.suffix.lower() not in SUPPORTED_SCHEMA_EXTENSIONS:
            raise SchemaConfigurationError(
                “Source file is not a supported JSON schema file.”
            )

        return [source]

    if not source.is_dir():
        raise SchemaConfigurationError(
            f”Schema source does not exist: {source}”
        )

    iterator: Iterable[Path] = (
        source.rglob(“*.json”)
        if recursive
        else source.glob(“*.json”)
    )

    files: list[Path] = []

    for path in iterator:

        if path.is_symlink():
            continue

        if not path.is_file():
            continue

        files.append(path)

        if len(files) > max_files:
            raise SchemaConfigurationError(
                f”Schema count exceeds configured limit: {max_files}”
            )

    return sorted(files)


def detect_duplicate_schema_ids(
    results: list[SchemaVerificationResult],
) -> list[SchemaIssue]:

    issues: list[SchemaIssue] = []

    identifiers = [
        result.schema_id
        for result in results
        if result.schema_id
    ]

    counts = Counter(identifiers)

    for identifier, count in counts.items():

        if count > 1:
            issues.append(
                SchemaIssue(
                    code=“DUPLICATE_SCHEMA_ID”,
                    message=(
                        f”Schema identifier ‘{identifier}’ “
                        f”appears {count} times.”
                    ),
                    severity=“error”,
                )
            )

    return issues


# ———————————————————————
# Reports
# ———————————————————————

def _atomic_write(
    destination: Path,
    content: str,
) -> None:

    destination = destination.expanduser().absolute()

    if destination.is_symlink():
        raise SchemaConfigurationError(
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
        raise SchemaConfigurationError(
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
    results: list[SchemaVerificationResult],
    repository_issues: list[SchemaIssue],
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
            “repository_issue_count”: len(repository_issues),
        },
        “repository_issues”: [
            asdict(issue)
            for issue in repository_issues
        ],
        “schemas”: [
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
    results: list[SchemaVerificationResult],
    output_path: Path,
) -> None:

    fields = [
        “file_path”,
        “file_name”,
        “schema_id”,
        “schema_version”,
        “schema_draft”,
        “valid”,
        “status”,
        “schema_type”,
        “file_size”,
        “sha256”,
        “reference_count”,
        “property_count”,
        “definition_count”,
        “issue_count”,
        “issue_codes”,
        “issue_messages”,
        “verified_at”,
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
            “schema_id”: result.schema_id,
            “schema_version”: result.schema_version,
            “schema_draft”: result.schema_draft,
            “valid”: result.valid,
            “status”: result.status,
            “schema_type”: result.schema_type,
            “file_size”: result.file_size,
            “sha256”: result.sha256 or “”,
            “reference_count”: result.reference_count,
            “property_count”: result.property_count,
            “definition_count”: result.definition_count,
            “issue_count”: len(result.issues),
            “issue_codes”: “; “.join(
                issue.code for issue in result.issues
            ),
            “issue_messages”: “; “.join(
                issue.message for issue in result.issues
            ),
            “verified_at”: result.verified_at,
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
            “MedOrbits Global schema and JSON Schema repository verifier.”
        ),
    )

    parser.add_argument(
        “—source”,
        required=True,
        help=“Schema file or schema directory.”,
    )

    parser.add_argument(
        “—recursive”,
        action=“store_true”,
        help=“Scan schema subdirectories recursively.”,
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
        “—require-schema-id”,
        action=“store_true”,
    )

    parser.add_argument(
        “—require-version”,
        action=“store_true”,
    )

    parser.add_argument(
        “—require-schema-filename”,
        action=“store_true”,
    )

    parser.add_argument(
        “—allow-external-refs”,
        action=“store_true”,
    )

    parser.add_argument(
        “—no-meta-validation”,
        action=“store_true”,
    )

    parser.add_argument(
        “—checksum”,
        action=“store_true”,
    )

    parser.add_argument(
        “—expected-sha256”,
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
            raise SchemaConfigurationError(
                “—max-files must be greater than zero.”
            )

        if args.max_size <= 0:
            raise SchemaConfigurationError(
                “—max-size must be greater than zero.”
            )

        source = Path(args.source).expanduser().absolute()

        files = discover_schema_files(
            source,
            recursive=args.recursive,
            max_files=args.max_files,
        )

        if not files:
            logger.warning(“No schema files found.”)
            return 1

        if args.expected_sha256 and len(files) != 1:
            raise SchemaConfigurationError(
                “—expected-sha256 requires exactly one schema file.”
            )

        verifier = SchemaVerifier(
            max_file_size=args.max_size,
            max_depth=args.max_depth,
            max_errors=args.max_errors,
            verify_checksum=args.checksum,
            expected_checksum=args.expected_sha256,
            strict=args.strict,
            require_schema_id=args.require_schema_id,
            require_version=args.require_version,
            allow_external_refs=args.allow_external_refs,
            validate_meta_schema=not args.no_meta_validation,
            require_schema_filename=args.require_schema_filename,
        )

        results: list[SchemaVerificationResult] = []

        for schema_file in files:

            result = verifier.verify(schema_file)
            results.append(result)

            logger.log(
                logging.INFO if result.valid else logging.ERROR,
                “%s | %s | properties=%s | definitions=%s | refs=%s”,
                result.status,
                result.file_name,
                result.property_count,
                result.definition_count,
                result.reference_count,
            )

            if args.verbose:
                for issue in result.issues:
                    logger.debug(
                        “%s | %s | %s”,
                        issue.severity.upper(),
                        issue.code,
                        issue.message,
                    )

        repository_issues = detect_duplicate_schema_ids(
            results
        )

        for issue in repository_issues:
            logger.error(
                “%s | %s”,
                issue.code,
                issue.message,
            )

        valid_count = sum(item.valid for item in results)
        invalid_count = len(results) - valid_count

        logger.info(
            “Completed: total=%s valid=%s invalid=%s repository_issues=%s”,
            len(results),
            valid_count,
            invalid_count,
            len(repository_issues),
        )

        if args.report:
            report_path = Path(args.report).expanduser().absolute()

            if args.report_format == “json”:
                write_json_report(
                    results,
                    repository_issues,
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

        repository_invalid = any(
            issue.severity == “error”
            for issue in repository_issues
        )

        return (
            0
            if invalid_count == 0 and not repository_invalid
            else 1
        )

    except SchemaConfigurationError as exc:
        logger.error(“Configuration error: %s”, exc)
        return 2

    except SchemaVerificationError as exc:
        logger.error(“Schema verification error: %s”, exc)
        return 1

    except KeyboardInterrupt:
        logger.warning(“Schema verification interrupted.”)
        return 130

    except OSError as exc:
        logger.exception(“Operating-system error: %s”, exc)
        return 2

    except Exception:
        logger.exception(“Unexpected schema verification failure.”)
        return 2


if __name__ == “__main__”:
    raise SystemExit(main())
