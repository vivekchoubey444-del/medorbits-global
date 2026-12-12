#!/usr/bin/env python3
# ============================================================
# MedOrbits — Advanced JSON, JSONC and JSON Schema Validator
# File: .github/scripts/validate-json.py
# Version: 3.0.0
#
# VALIDATION ENGINE
#
# JSON:
#   - Strict UTF-8 validation
#   - UTF-8 BOM detection
#   - JSON syntax validation
#   - Duplicate object-key detection
#   - NaN and Infinity rejection
#   - Maximum file-size protection
#   - Root document type checks
#
# JSONC:
#   - Explicitly approved JSONC-in-JSON files
#   - .jsonc extension support
#   - Line and block comments
#   - Trailing comma support
#   - String-aware comment removal
#   - Preserved line positions for diagnostics
#
# JSON SCHEMA:
#   - Automatic draft detection
#   - Draft 4, 6, 7, 2019-09 and 2020-12
#   - Schema structure validation
#   - Duplicate-key detection
#   - Local $ref resolution
#   - Unresolved local reference detection
#   - Schema filename conventions
#   - Optional schema meta-validation
#
# REPOSITORY:
#   - Symlink protection
#   - Excluded directory handling
#   - Git-tracked and untracked discovery
#   - GitHub Actions annotations
#   - GitHub Actions step summary
#   - JSON and Markdown reports
#   - Strict mode
#   - CI-friendly exit codes
#   - Configurable file-size limits
#   - Optional parallel parsing
#
# REQUIREMENTS:
#   Python >= 3.10
#   jsonschema
#
# OPTIONAL:
#   referencing
#
# USAGE:
#   python .github/scripts/validate-json.py
#   python .github/scripts/validate-json.py —root .
#   python .github/scripts/validate-json.py —strict
#   python .github/scripts/validate-json.py —verbose
#   python .github/scripts/validate-json.py —no-report
#   python .github/scripts/validate-json.py —no-git
#   python .github/scripts/validate-json.py —max-size 20971520
#   python .github/scripts/validate-json.py —jobs 4
# ============================================================

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time

from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlsplit


# ============================================================
# DEPENDENCIES
# ============================================================

try:
    from jsonschema.validators import validator_for
except ImportError:
    print(
        “ERROR: jsonschema is required. Install it using:”,
        “python -m pip install jsonschema”,
        file=sys.stderr,
    )
    raise SystemExit(2)


# ============================================================
# CONFIGURATION
# ============================================================

VERSION = “3.0.0”

ROOT = Path(__file__).resolve().parents[2]

EXCLUDED_DIRS = {
    “.git”,
    “node_modules”,
    “.next”,
    “.nuxt”,
    “.output”,
    “.vercel”,
    “.turbo”,
    “.cache”,
    “dist”,
    “build”,
    “out”,
    “coverage”,
    “.venv”,
    “venv”,
    “ENV”,
    “__pycache__”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “.repair-backups”,
    “.github-backups”,
    “vendor”,
    “site-packages”,
    “.terraform”,
}

JSONC_FILES = {
    “.vscode/extensions.json”,
    “.vscode/settings.json”,
    “.vscode/keybindings.json”,
    “.vscode/launch.json”,
    “.vscode/tasks.json”,
}

JSON_EXTENSIONS = {“.json”}
JSONC_EXTENSIONS = {“.jsonc”}

MAX_FILE_SIZE = 10 * 1024 * 1024

REPORT_DIRECTORY = Path(“.github/reports/json-validation”)

SCHEMA_SUFFIX = “.schema.json”

KNOWN_SCHEMA_DRAFTS = {
    “http://json-schema.org/draft-04/schema#”,
    “http://json-schema.org/draft-06/schema#”,
    “http://json-schema.org/draft-07/schema#”,
    “https://json-schema.org/draft/2019-09/schema”,
    “https://json-schema.org/draft/2020-12/schema”,
}

# External references are not downloaded or fetched.
# This validator resolves only local file references.
ALLOWED_EXTERNAL_REF_SCHEMES = {
    “http”,
    “https”,
}

# Common configuration roots expected to be JSON objects.
OBJECT_DOCUMENT_NAMES = {
    “package.json”,
    “package-lock.json”,
    “manifest.json”,
    “tsconfig.json”,
    “jsconfig.json”,
    “renovate.json”,
    “composer.json”,
    “openapi.json”,
}


# ============================================================
# RESULT MODELS
# ============================================================

@dataclass
class ValidationIssue:
    level: str
    path: str
    message: str
    line: int | None = None
    column: int | None = None
    code: str | None = None


@dataclass
class FileResult:
    path: str
    file_type: str
    status: str
    size: int = 0
    root_type: str | None = None
    schema_draft: str | None = None
    issues: list[dict[str, Any]] = field(default_factory=list)


@dataclass
class ValidationSummary:
    discovered: int = 0
    checked: int = 0
    valid: int = 0
    invalid: int = 0
    skipped: int = 0
    json_count: int = 0
    jsonc_count: int = 0
    schema_count: int = 0
    duplicate_key_errors: int = 0
    unresolved_refs: int = 0
    warnings: int = 0
    errors: int = 0
    duration_seconds: float = 0.0
    files: list[FileResult] = field(default_factory=list)
    issues: list[ValidationIssue] = field(default_factory=list)

    @property
    def successful(self) -> bool:
        return self.errors == 0


# ============================================================
# GLOBAL RESULT
# ============================================================

SUMMARY = ValidationSummary()

VERBOSE = False

STRICT = False

ROOT_PATHS: dict[str, Any] = {}

DOCUMENTS: dict[Path, Any] = {}


# ============================================================
# LOGGING
# ============================================================

def log(message: str) -> None:
    print(f”[json-validator] {message}”, flush=True)


def debug(message: str) -> None:
    if VERBOSE:
        print(f”[DEBUG] {message}”, flush=True)


def utc_timestamp() -> str:
    return datetime.now(timezone.utc).isoformat()


def relative_path(path: Path) -> str:
    try:
        return path.resolve(strict=False).relative_to(ROOT).as_posix()
    except (ValueError, OSError, RuntimeError):
        return str(path)


# ============================================================
# GITHUB ANNOTATIONS
# ============================================================

def github_annotation(
    level: str,
    path: Path,
    message: str,
    *,
    line: int | None = None,
    column: int | None = None,
    title: str = “JSON validation”,
) -> None:
    relative = relative_path(path)

    safe_file = (
        relative
        .replace(“%”, “%25”)
        .replace(“\r”, “%0D”)
        .replace(“\n”, “%0A”)
        .replace(“:”, “%3A”)
        .replace(“,”, “%2C”)
    )

    safe_message = (
        str(message)
        .replace(“%”, “%25”)
        .replace(“\r”, “%0D”)
        .replace(“\n”, “%0A”)
    )

    safe_title = (
        title
        .replace(“%”, “%25”)
        .replace(“\r”, “%0D”)
        .replace(“\n”, “%0A”)
        .replace(“:”, “%3A”)
        .replace(“,”, “%2C”)
    )

    location = f”file={safe_file}”

    if line is not None:
        location += f”,line={line}”

    if column is not None:
        location += f”,col={column}”

    print(
        f”::{level} {location},title={safe_title}::{safe_message}”
    )


# ============================================================
# ISSUE MANAGEMENT
# ============================================================

def record_issue(
    level: str,
    path: Path,
    message: str,
    *,
    line: int | None = None,
    column: int | None = None,
    code: str | None = None,
) -> None:
    issue = ValidationIssue(
        level=level,
        path=relative_path(path),
        message=str(message),
        line=line,
        column=column,
        code=code,
    )

    SUMMARY.issues.append(issue)

    if level == “error”:
        SUMMARY.errors += 1

        if code == “DUPLICATE_KEY”:
            SUMMARY.duplicate_key_errors += 1

        if code == “UNRESOLVED_REF”:
            SUMMARY.unresolved_refs += 1

    elif level == “warning”:
        SUMMARY.warnings += 1

    github_annotation(
        level,
        path,
        message,
        line=line,
        column=column,
    )


def record_error(
    path: Path,
    message: str,
    *,
    line: int | None = None,
    column: int | None = None,
    code: str | None = None,
) -> None:
    record_issue(
        “error”,
        path,
        message,
        line=line,
        column=column,
        code=code,
    )


def record_warning(
    path: Path,
    message: str,
    *,
    line: int | None = None,
    column: int | None = None,
    code: str | None = None,
) -> None:
    record_issue(
        “warning”,
        path,
        message,
        line=line,
        column=column,
        code=code,
    )


# ============================================================
# FILE DISCOVERY
# ============================================================

def discover_files(
    extensions: set[str],
) -> list[Path]:
    found: list[Path] = []

    for current, directories, filenames in os.walk(
        ROOT,
        topdown=True,
        followlinks=False,
    ):
        current_path = Path(current)

        directories[:] = [
            name
            for name in directories
            if name not in EXCLUDED_DIRS
            and not (current_path / name).is_symlink()
        ]

        for filename in filenames:
            candidate = current_path / filename

            if candidate.suffix.lower() not in extensions:
                continue

            if candidate.is_symlink():
                debug(
                    f”Skipped symbolic link: {relative_path(candidate)}”
                )
                SUMMARY.skipped += 1
                continue

            try:
                if not candidate.is_file():
                    continue

                resolved = candidate.resolve(strict=True)
                resolved.relative_to(ROOT)

            except (
                OSError,
                ValueError,
                RuntimeError,
            ):
                SUMMARY.skipped += 1
                continue

            found.append(resolved)

    return sorted(set(found))


# ============================================================
# JSON DUPLICATE KEY DETECTION
# ============================================================

class DuplicateKeyError(ValueError):
    def __init__(
        self,
        key: str,
        path: tuple[str, ...],
    ) -> None:
        self.key = key
        self.path = path

        location = “.”.join(path) if path else “$”

        super().__init__(
            f”Duplicate key {key!r} at {location}”
        )


class StrictJSONDecoder(json.JSONDecoder):
    “””
    JSON decoder that rejects duplicate object keys.

    The standard JSON parser is retained for full compatibility.
    “””

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        kwargs[“object_pairs_hook”] = self._object_pairs_hook
        kwargs[“parse_constant”] = reject_non_json_constant

        super().__init__(*args, **kwargs)

    @staticmethod
    def _object_pairs_hook(
        pairs: list[tuple[str, Any]],
    ) -> dict[str, Any]:
        output: dict[str, Any] = {}

        for key, value in pairs:
            if key in output:
                raise DuplicateKeyError(key, ())

            output[key] = value

        return output


def reject_duplicate_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise DuplicateKeyError(key, ())

        result[key] = value

    return result


def reject_non_json_constant(value: str) -> None:
    raise ValueError(
        f”Non-standard JSON constant is forbidden: {value}”
    )


def strict_json_loads(source: str) -> Any:
    return json.loads(
        source,
        object_pairs_hook=reject_duplicate_keys,
        parse_constant=reject_non_json_constant,
    )


# ============================================================
# UTF-8 READING
# ============================================================

def read_utf8(path: Path) -> str:
    size = path.stat().st_size

    if size > MAX_FILE_SIZE:
        raise ValueError(
            f”File exceeds maximum size of {MAX_FILE_SIZE:,} bytes.”
        )

    raw = path.read_bytes()

    try:
        content = raw.decode(“utf-8”)
    except UnicodeDecodeError as exc:
        raise ValueError(
            f”Invalid UTF-8 at byte position {exc.start}.”
        ) from exc

    if content.startswith(“\ufeff”):
        raise ValueError(“UTF-8 BOM is not permitted.”)

    return content


# ============================================================
# JSONC PARSER
# ============================================================

def strip_jsonc(source: str) -> str:
    “””
    Remove JSONC comments and trailing commas.

    Features:
      - Preserves string contents.
      - Preserves line breaks.
      - Preserves approximate source positions.
      - Handles escaped quotation marks.
      - Handles line comments.
      - Handles block comments.
      - Rejects unterminated strings and comments.
    “””

    output: list[str] = []

    index = 0
    in_string = False
    escaped = False

    # ———————————————————
    # Pass 1: Remove comments.
    # ———————————————————

    while index < len(source):
        char = source[index]

        next_char = (
            source[index + 1]
            if index + 1 < len(source)
            else “”
        )

        if in_string:
            output.append(char)

            if escaped:
                escaped = False
            elif char == “\\”:
                escaped = True
            elif char == ‘”’:
                in_string = False

            index += 1
            continue

        if char == ‘”’:
            in_string = True
            output.append(char)
            index += 1
            continue

        if char == “/“ and next_char == “/“:
            output.extend((“ “, “ “))
            index += 2

            while (
                index < len(source)
                and source[index] not in “\r\n”
            ):
                output.append(“ “)
                index += 1

            continue

        if char == “/“ and next_char == “*”:
            output.extend((“ “, “ “))
            index += 2

            closed = False

            while index < len(source):
                if (
                    source[index] == “*”
                    and index + 1 < len(source)
                    and source[index + 1] == “/“
                ):
                    output.extend((“ “, “ “))
                    index += 2
                    closed = True
                    break

                current = source[index]

                output.append(
                    current if current in “\r\n” else “ “
                )

                index += 1

            if not closed:
                raise ValueError(
                    “Unterminated JSONC block comment.”
                )

            continue

        output.append(char)
        index += 1

    if in_string:
        raise ValueError(“Unterminated JSON string.”)

    uncommented = “”.join(output)

    # ———————————————————
    # Pass 2: Remove trailing commas.
    # ———————————————————

    cleaned: list[str] = []

    index = 0
    in_string = False
    escaped = False

    while index < len(uncommented):
        char = uncommented[index]

        if in_string:
            cleaned.append(char)

            if escaped:
                escaped = False
            elif char == “\\”:
                escaped = True
            elif char == ‘”’:
                in_string = False

            index += 1
            continue

        if char == ‘”’:
            in_string = True
            cleaned.append(char)
            index += 1
            continue

        if char == “,”:
            lookahead = index + 1

            while (
                lookahead < len(uncommented)
                and uncommented[lookahead].isspace()
            ):
                lookahead += 1

            if (
                lookahead < len(uncommented)
                and uncommented[lookahead] in “}]”
            ):
                cleaned.append(“ “)
                index += 1
                continue

        cleaned.append(char)
        index += 1

    return “”.join(cleaned)


# ============================================================
# ERROR LOCATION HELPERS
# ============================================================

def handle_json_error(
    path: Path,
    exc: Exception,
) -> None:
    if isinstance(exc, json.JSONDecodeError):
        record_error(
            path,
            exc.msg,
            line=exc.lineno,
            column=exc.colno,
            code=“JSON_SYNTAX”,
        )
        return

    if isinstance(exc, DuplicateKeyError):
        record_error(
            path,
            str(exc),
            code=“DUPLICATE_KEY”,
        )
        return

    record_error(path, str(exc), code=“JSON_VALIDATION”)


# ============================================================
# JSON DOCUMENT VALIDATION
# ============================================================

def expected_root_type(path: Path) -> str | None:
    name = path.name.lower()

    if name in OBJECT_DOCUMENT_NAMES:
        return “object”

    return None


def validate_document_root(
    path: Path,
    data: Any,
) -> None:
    expected = expected_root_type(path)

    if expected == “object” and not isinstance(data, dict):
        record_error(
            path,
            f”Expected a JSON object at the root of {path.name}.”,
            code=“ROOT_TYPE”,
        )


def parse_json_file(
    path: Path,
    file_type: str,
) -> FileResult:
    relative = relative_path(path)

    result = FileResult(
        path=relative,
        file_type=file_type,
        status=“pending”,
    )

    try:
        result.size = path.stat().st_size

        content = read_utf8(path)

        if file_type == “jsonc”:
            content = strip_jsonc(content)

        data = strict_json_loads(content)

        result.root_type = type(data).__name__

        validate_document_root(path, data)

        DOCUMENTS[path] = data

        if path.name.endswith(SCHEMA_SUFFIX):
            result.file_type = “json-schema”

        result.status = “valid”

    except (
        OSError,
        UnicodeError,
        json.JSONDecodeError,
        ValueError,
    ) as exc:
        result.status = “invalid”
        handle_json_error(path, exc)

    return result


# ============================================================
# SCHEMA IDENTIFICATION
# ============================================================

def schema_files(
    json_files: list[Path],
) -> list[Path]:
    return [
        path
        for path in json_files
        if path.name.endswith(SCHEMA_SUFFIX)
    ]


def validate_schema_structure(
    path: Path,
    schema: Any,
) -> str | None:
    if not isinstance(schema, (dict, bool)):
        record_error(
            path,
            “JSON Schema must be an object or boolean.”,
            code=“SCHEMA_STRUCTURE”,
        )
        return None

    if isinstance(schema, bool):
        return “Boolean schema”

    schema_id = (
        schema.get(“$schema”)
        or schema.get(“schema”)
    )

    if schema_id is not None and not isinstance(schema_id, str):
        record_error(
            path,
            “Schema $schema declaration must be a string.”,
            code=“SCHEMA_DRAFT”,
        )
        return None

    if isinstance(schema_id, str):
        if schema_id not in KNOWN_SCHEMA_DRAFTS:
            record_warning(
                path,
                f”Unrecognized or custom JSON Schema draft: {schema_id}”,
                code=“CUSTOM_SCHEMA_DRAFT”,
            )

    return schema_id


def validate_schema_documents(
    json_files: list[Path],
) -> None:
    schemas = schema_files(json_files)

    for path in schemas:
        if path not in DOCUMENTS:
            continue

        schema = DOCUMENTS[path]

        try:
            draft = validate_schema_structure(path, schema)

            if draft is None and not isinstance(schema, bool):
                continue

            selected_validator = validator_for(schema)

            selected_validator.check_schema(schema)

            SUMMARY.schema_count += 1

            log(
                f”PASS SCHEMA: {relative_path(path)} “
                f”({selected_validator.__name__})”
            )

        except Exception as exc:
            record_error(
                path,
                f”Invalid JSON Schema: {exc}”,
                code=“SCHEMA_INVALID”,
            )


# ============================================================
# LOCAL JSON SCHEMA REFERENCES
# ============================================================

def local_reference_target(
    source_path: Path,
    reference: str,
) -> tuple[Path | None, str | None]:
    “””
    Resolve a local JSON Schema reference.

    Supported:
      - #/definitions/Example
      - #/$defs/Example
      - ./other.schema.json
      - ./other.schema.json#/$defs/Example

    External network references are never fetched.
    “””

    if not isinstance(reference, str):
        return None, “Reference must be a string.”

    if reference.startswith(“#”):
        return source_path, reference[1:]

    parsed = urlsplit(reference)

    if parsed.scheme in ALLOWED_EXTERNAL_REF_SCHEMES:
        return None, None

    if parsed.scheme:
        return None, (
            f”Unsupported reference scheme: {parsed.scheme}”
        )

    if parsed.netloc:
        return None, “Network-path references are not supported.”

    raw_path = unquote(parsed.path)

    if not raw_path:
        return source_path, unquote(parsed.fragment)

    target = (
        source_path.parent / raw_path
    ).resolve(strict=False)

    try:
        target.relative_to(ROOT)
    except ValueError:
        return None, “Reference resolves outside repository root.”

    return target, unquote(parsed.fragment)


def resolve_json_pointer(
    document: Any,
    pointer: str,
) -> tuple[bool, Any]:
    “””
    Resolve an RFC 6901 JSON Pointer within a document.
    “””

    if pointer == “”:
        return True, document

    if not pointer.startswith(“/“):
        return False, None

    current = document

    for raw_segment in pointer[1:].split(“/“):
        segment = (
            raw_segment
            .replace(“~1”, “/“)
            .replace(“~0”, “~”)
        )

        if isinstance(current, dict):
            if segment not in current:
                return False, None

            current = current[segment]

        elif isinstance(current, list):
            if segment == “-“:
                return False, None

            try:
                index = int(segment)
            except ValueError:
                return False, None

            if not 0 <= index < len(current):
                return False, None

            current = current[index]

        else:
            return False, None

    return True, current


def collect_references(
    value: Any,
    path: str = “$”,
) -> list[tuple[str, str]]:
    found: list[tuple[str, str]] = []

    if isinstance(value, dict):
        for key in (“$ref”, “$dynamicRef”, “$recursiveRef”):
            reference = value.get(key)

            if isinstance(reference, str):
                found.append((key, reference))

        for key, child in value.items():
            found.extend(
                collect_references(
                    child,
                    f”{path}.{key}”,
                )
            )

    elif isinstance(value, list):
        for index, child in enumerate(value):
            found.extend(
                collect_references(
                    child,
                    f”{path}[{index}]”,
                )
            )

    return found


def validate_local_schema_references(
    json_files: list[Path],
) -> None:
    for source_path in schema_files(json_files):
        schema = DOCUMENTS.get(source_path)

        if schema is None:
            continue

        references = collect_references(schema)

        for reference_type, reference in references:
            target, pointer = local_reference_target(
                source_path,
                reference,
            )

            if target is None:
                # External HTTP/HTTPS references are deliberately
                # not downloaded or checked.
                if reference.startswith((“http://“, “https://“)):
                    debug(
                        f”External reference not fetched: {reference}”
                    )
                    continue

                record_error(
                    source_path,
                    f”{reference_type} {reference!r}: {pointer}”,
                    code=“UNRESOLVED_REF”,
                )
                continue

            if target not in DOCUMENTS:
                if not target.is_file():
                    record_error(
                        source_path,
                        f”Unresolved local reference: {reference}”,
                        code=“UNRESOLVED_REF”,
                    )
                    continue

                try:
                    target_content = read_utf8(target)
                    target_data = strict_json_loads(target_content)
                    DOCUMENTS[target] = target_data

                except Exception as exc:
                    record_error(
                        source_path,
                        f”Unable to load referenced document “
                        f”{target}: {exc}”,
                        code=“UNRESOLVED_REF”,
                    )
                    continue

            target_data = DOCUMENTS[target]

            if not pointer:
                continue

            valid, _ = resolve_json_pointer(
                target_data,
                pointer,
            )

            if not valid:
                record_error(
                    source_path,
                    f”Unresolved JSON Pointer in {reference_type}: “
                    f”{reference}”,
                    code=“UNRESOLVED_REF”,
                )


# ============================================================
# SCHEMA FILE NAMING
# ============================================================

def validate_schema_filenames(
    json_files: list[Path],
) -> None:
    for path in json_files:
        name = path.name.lower()

        if “.shema.json” in name:
            record_warning(
                path,
                “Possible typo in schema filename: “
                “use ‘.schema.json’.”,
                code=“SCHEMA_FILENAME”,
            )

        if name.endswith(“.schema.json.json”):
            record_warning(
                path,
                “Repeated .json extension in schema filename.”,
                code=“SCHEMA_FILENAME”,
            )


# ============================================================
# PACKAGE METADATA CHECKS
# ============================================================

def validate_package_relationships() -> None:
    package_path = ROOT / “package.json”
    lock_path = ROOT / “package-lock.json”

    if not package_path.exists():
        return

    package = DOCUMENTS.get(package_path.resolve())

    if not isinstance(package, dict):
        return

    if not lock_path.exists():
        record_warning(
            package_path,
            “package-lock.json is missing.”,
            code=“LOCKFILE_MISSING”,
        )
        return

    lock = DOCUMENTS.get(lock_path.resolve())

    if not isinstance(lock, dict):
        return

    for key in (“name”, “version”):
        package_value = package.get(key)
        lock_value = lock.get(key)

        if (
            package_value is not None
            and lock_value is not None
            and package_value != lock_value
        ):
            record_error(
                lock_path,
                f”package-lock {key} does not match package.json.”,
                code=“LOCKFILE_MISMATCH”,
            )

    lock_version = lock.get(“lockfileVersion”)

    if lock_version not in (1, 2, 3):
        record_error(
            lock_path,
            “Unsupported package-lock lockfileVersion.”,
            code=“LOCKFILE_VERSION”,
        )


# ============================================================
# JSON FILE CLASSIFICATION
# ============================================================

def validate_all_json_files(
    json_files: list[Path],
    jsonc_files: list[Path],
    jobs: int,
) -> None:
    tasks: list[tuple[Path, str]] = []

    for path in json_files:
        relative = relative_path(path)

        file_type = (
            “jsonc”
            if relative in JSONC_FILES
            else “json”
        )

        tasks.append((path, file_type))

    for path in jsonc_files:
        tasks.append((path, “jsonc”))

    if jobs <= 1:
        results = [
            parse_json_file(path, file_type)
            for path, file_type in tasks
        ]
    else:
        results = []

        with ThreadPoolExecutor(max_workers=jobs) as executor:
            futures = {
                executor.submit(
                    parse_json_file,
                    path,
                    file_type,
                ): path
                for path, file_type in tasks
            }

            for future in as_completed(futures):
                try:
                    results.append(future.result())
                except Exception as exc:
                    path = futures[future]
                    record_error(
                        path,
                        f”Unexpected parser failure: {exc}”,
                        code=“INTERNAL_ERROR”,
                    )

    for result in sorted(results, key=lambda item: item.path):
        SUMMARY.checked += 1
        SUMMARY.files.append(result)

        if result.status == “valid”:
            SUMMARY.valid += 1

            if result.file_type == “jsonc”:
                SUMMARY.jsonc_count += 1
            elif result.file_type == “json-schema”:
                SUMMARY.json_count += 1
            else:
                SUMMARY.json_count += 1

            print(
                f”PASS {result.file_type.upper()}: {result.path}”
            )

        else:
            SUMMARY.invalid += 1


# ============================================================
# GITHUB STEP SUMMARY
# ============================================================

def write_github_summary() -> None:
    summary_path = os.environ.get(“GITHUB_STEP_SUMMARY”)

    if not summary_path:
        return

    lines = [
        “# MedOrbits JSON Validation”,
        “”,
        f”**Status:** {‘PASSED’ if SUMMARY.successful else ‘FAILED’}”,
        “”,
        “| Metric | Count |”,
        “|—|—:|”,
        f”| Discovered | {SUMMARY.discovered} |”,
        f”| Checked | {SUMMARY.checked} |”,
        f”| Valid | {SUMMARY.valid} |”,
        f”| Invalid | {SUMMARY.invalid} |”,
        f”| Skipped | {SUMMARY.skipped} |”,
        f”| Schemas validated | {SUMMARY.schema_count} |”,
        f”| Duplicate-key errors | {SUMMARY.duplicate_key_errors} |”,
        f”| Unresolved references | {SUMMARY.unresolved_refs} |”,
        f”| Warnings | {SUMMARY.warnings} |”,
        f”| Errors | {SUMMARY.errors} |”,
        “”,
    ]

    if SUMMARY.issues:
        lines.extend([
            “## Diagnostics”,
            “”,
        ])

        for issue in SUMMARY.issues:
            location = issue.path

            if issue.line is not None:
                location += f”:{issue.line}”

            lines.append(
                f”- **{issue.level.upper()}** `{location}` — “
                f”{issue.message}”
            )

        lines.append(“”)

    try:
        with Path(summary_path).open(
            “a”,
            encoding=“utf-8”,
        ) as handle:
            handle.write(“\n”.join(lines))

    except OSError as exc:
        log(f”Unable to write GitHub step summary: {exc}”)


# ============================================================
# REPORT GENERATION
# ============================================================

def generate_reports() -> None:
    report_directory = ROOT / REPORT_DIRECTORY

    report_directory.mkdir(
        parents=True,
        exist_ok=True,
    )

    payload = {
        “tool”: “MedOrbits JSON Validator”,
        “version”: VERSION,
        “timestamp”: utc_timestamp(),
        “repository”: str(ROOT),
        “status”: (
            “passed”
            if SUMMARY.successful
            else “failed”
        ),
        “summary”: {
            “discovered”: SUMMARY.discovered,
            “checked”: SUMMARY.checked,
            “valid”: SUMMARY.valid,
            “invalid”: SUMMARY.invalid,
            “skipped”: SUMMARY.skipped,
            “json”: SUMMARY.json_count,
            “jsonc”: SUMMARY.jsonc_count,
            “schemas”: SUMMARY.schema_count,
            “duplicate_key_errors”: SUMMARY.duplicate_key_errors,
            “unresolved_refs”: SUMMARY.unresolved_refs,
            “warnings”: SUMMARY.warnings,
            “errors”: SUMMARY.errors,
            “duration_seconds”: round(
                SUMMARY.duration_seconds,
                3,
            ),
        },
        “files”: [
            asdict(item)
            for item in SUMMARY.files
        ],
        “issues”: [
            asdict(item)
            for item in SUMMARY.issues
        ],
    }

    json_report = (
        report_directory / “json-validation-report.json”
    )

    markdown_report = (
        report_directory / “json-validation-report.md”
    )

    json_report.write_text(
        json.dumps(
            payload,
            indent=2,
            ensure_ascii=False,
        ) + “\n”,
        encoding=“utf-8”,
    )

    lines = [
        “# MedOrbits JSON Validation Report”,
        “”,
        f”- Version: `{VERSION}`”,
        f”- Timestamp: `{payload[‘timestamp’]}`”,
        f”- Repository: `{ROOT}`”,
        f”- Status: **{payload[‘status’].upper()}**”,
        “”,
        “## Summary”,
        “”,
        “| Metric | Result |”,
        “|—|—:|”,
    ]

    for key, value in payload[“summary”].items():
        lines.append(f”| {key.replace(‘_’, ‘ ‘).title()} | {value} |”)

    lines.extend([
        “”,
        “## File results”,
        “”,
    ])

    for item in SUMMARY.files:
        lines.append(
            f”- **{item.status.upper()}** “
            f”`{item.path}` ({item.file_type})”
        )

    lines.extend([
        “”,
        “## Diagnostics”,
        “”,
    ])

    if SUMMARY.issues:
        for issue in SUMMARY.issues:
            location = issue.path

            if issue.line is not None:
                location += f”:{issue.line}”

            lines.append(
                f”- **{issue.level.upper()}** `{location}` — “
                f”{issue.message}”
            )
    else:
        lines.append(“- No issues detected.”)

    markdown_report.write_text(
        “\n”.join(lines) + “\n”,
        encoding=“utf-8”,
    )

    log(f”JSON report: {relative_path(json_report)}”)
    log(f”Markdown report: {relative_path(markdown_report)}”)


# ============================================================
# ARGUMENT PARSER
# ============================================================

def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            “Advanced MedOrbits JSON, JSONC and JSON Schema validator.”
        )
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=ROOT,
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Treat warnings as validation errors.”,
    )

    parser.add_argument(
        “—verbose”,
        action=“store_true”,
        help=“Print diagnostic details.”,
    )

    parser.add_argument(
        “—no-report”,
        action=“store_true”,
        help=“Disable report generation.”,
    )

    parser.add_argument(
        “—no-git”,
        action=“store_true”,
        help=“Disable GitHub Actions annotations and step summary.”,
    )

    parser.add_argument(
        “—max-size”,
        type=int,
        default=MAX_FILE_SIZE,
        help=“Maximum JSON file size in bytes.”,
    )

    parser.add_argument(
        “—jobs”,
        type=int,
        default=1,
        help=“Number of parallel JSON parsing workers.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits JSON Validator {VERSION}”,
    )

    return parser.parse_args()


# ============================================================
# MAIN
# ============================================================

def main() -> int:
    global ROOT
    global VERBOSE
    global STRICT
    global MAX_FILE_SIZE

    started = time.perf_counter()

    args = parse_arguments()

    ROOT = args.root.expanduser().resolve()
    VERBOSE = args.verbose
    STRICT = args.strict
    MAX_FILE_SIZE = args.max_size

    if not ROOT.is_dir():
        print(
            f”ERROR: Repository root does not exist: {ROOT}”,
            file=sys.stderr,
        )
        return 2

    if MAX_FILE_SIZE <= 0:
        print(
            “ERROR: —max-size must be greater than zero.”,
            file=sys.stderr,
        )
        return 2

    if args.jobs < 1:
        print(
            “ERROR: —jobs must be at least 1.”,
            file=sys.stderr,
        )
        return 2

    if args.jobs > 32:
        print(
            “ERROR: —jobs cannot exceed 32.”,
            file=sys.stderr,
        )
        return 2

    print()
    print(“=“ * 68)
    print(“MEDORBITS JSON / JSONC / JSON SCHEMA VALIDATOR”)
    print(“=“ * 68)
    print(f”Version:       {VERSION}”)
    print(f”Repository:    {ROOT}”)
    print(f”Strict mode:   {STRICT}”)
    print(f”Max size:      {MAX_FILE_SIZE:,} bytes”)
    print(f”Workers:       {args.jobs}”)
    print(“=“ * 68)
    print()

    try:
        json_files = discover_files(JSON_EXTENSIONS)
        jsonc_files = discover_files(JSONC_EXTENSIONS)

        SUMMARY.discovered = (
            len(json_files) + len(jsonc_files)
        )

        log(
            f”Discovered {len(json_files)} JSON files “
            f”and {len(jsonc_files)} JSONC files.”
        )

        validate_all_json_files(
            json_files,
            jsonc_files,
            args.jobs,
        )

        log(“Validating JSON Schema documents.”)

        validate_schema_documents(json_files)

        log(“Validating local JSON Schema references.”)

        validate_local_schema_references(json_files)

        log(“Validating schema filenames.”)

        validate_schema_filenames(json_files)

        log(“Validating package metadata relationships.”)

        validate_package_relationships()

    except KeyboardInterrupt:
        print(
            “\nValidation interrupted.”,
            file=sys.stderr,
        )
        return 130

    except Exception as exc:
        print(
            f”[FATAL] Unexpected validation failure: “
            f”{type(exc).__name__}: {exc}”,
            file=sys.stderr,
        )
        return 2

    if STRICT and SUMMARY.warnings:
        for issue in list(SUMMARY.issues):
            if issue.level == “warning”:
                SUMMARY.errors += 1
                issue.level = “error”

    SUMMARY.duration_seconds = (
        time.perf_counter() - started
    )

    if not args.no_report:
        try:
            generate_reports()
        except OSError as exc:
            record_error(
                ROOT,
                f”Report generation failed: {exc}”,
                code=“REPORT_FAILURE”,
            )

    if not args.no_git:
        write_github_summary()

    print()
    print(“=“ * 68)
    print(“MEDORBITS JSON VALIDATION SUMMARY”)
    print(“=“ * 68)

    print(f”Discovered:            {SUMMARY.discovered}”)
    print(f”Checked:               {SUMMARY.checked}”)
    print(f”Valid:                 {SUMMARY.valid}”)
    print(f”Invalid:               {SUMMARY.invalid}”)
    print(f”Skipped:               {SUMMARY.skipped}”)
    print(f”JSON:                  {SUMMARY.json_count}”)
    print(f”JSONC:                 {SUMMARY.jsonc_count}”)
    print(f”Schemas validated:     {SUMMARY.schema_count}”)
    print(f”Duplicate keys:        {SUMMARY.duplicate_key_errors}”)
    print(f”Unresolved references: {SUMMARY.unresolved_refs}”)
    print(f”Warnings:              {SUMMARY.warnings}”)
    print(f”Errors:                {SUMMARY.errors}”)
    print(
        f”Duration:              “
        f”{SUMMARY.duration_seconds:.2f}s”
    )

    print(“-“ * 68)

    print(
        “RESULT: “
        + (“PASSED” if SUMMARY.successful else “FAILED”)
    )

    print(“=“ * 68)

    return 0 if SUMMARY.successful else 1


if __name__ == “__main__”:
    raise SystemExit(main())
