#!/usr/bin/env python3
# =============================================================================
# MEDORBITS GLOBAL
# ADVANCED JSON / JSONC / JSON SCHEMA VALIDATOR
# =============================================================================
#
# File:
#   .github/scripts/validate-json.py
#
# Version:
#   4.0.0
#
# Policy:
#   MO-JSON-VALIDATION-004
#
# REQUIREMENTS:
#   Python >= 3.10
#   jsonschema >= 4.18
#
# FEATURES:
#   - Strict UTF-8 decoding and BOM rejection.
#   - JSON syntax and duplicate-key validation.
#   - NaN and Infinity rejection.
#   - Configurable file-size limits.
#   - JSONC comments and trailing comma support.
#   - String-aware JSONC parsing.
#   - Preserved line positions for syntax diagnostics.
#   - JSON Schema draft detection and meta-validation.
#   - Local JSON Schema file and JSON Pointer validation.
#   - No external reference fetching.
#   - Safe repository traversal and symlink exclusion.
#   - Deterministic parallel parsing.
#   - GitHub Actions annotations and step summary.
#   - Atomic JSON and Markdown reports.
#   - Strict warning mode.
#   - CI-friendly exit codes.
#
# USAGE:
#   python .github/scripts/validate-json.py
#   python .github/scripts/validate-json.py --root .
#   python .github/scripts/validate-json.py --strict
#   python .github/scripts/validate-json.py --verbose
#   python .github/scripts/validate-json.py --no-report
#   python .github/scripts/validate-json.py --no-git
#   python .github/scripts/validate-json.py --max-size 20971520
#   python .github/scripts/validate-json.py --jobs 4
#
# EXIT CODES:
#   0 = Validation successful
#   1 = Validation errors
#   2 = Configuration or fatal execution error
#   130 = Interrupted
#
# =============================================================================

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import tempfile
import time

from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlsplit


# =============================================================================
# 01. DEPENDENCIES
# =============================================================================

try:
    import jsonschema
    from jsonschema.validators import validator_for

except ImportError:
    print(
        "ERROR: jsonschema is required. Install it using:",
        "python -m pip install 'jsonschema>=4.18'",
        file=sys.stderr,
    )
    raise SystemExit(2)


# =============================================================================
# 02. APPLICATION CONFIGURATION
# =============================================================================

APPLICATION_NAME = "MedOrbits JSON Validator"
VERSION = "4.0.0"
POLICY_ID = "MO-JSON-VALIDATION-004"

DEFAULT_MAX_FILE_SIZE = 10 * 1024 * 1024
MAX_WORKERS = 32

DEFAULT_REPORT_DIRECTORY = Path(
    ".github/reports/json-validation"
)

JSON_EXTENSIONS = {".json"}
JSONC_EXTENSIONS = {".jsonc"}

JSONC_FILES = {
    ".vscode/extensions.json",
    ".vscode/settings.json",
    ".vscode/keybindings.json",
    ".vscode/launch.json",
    ".vscode/tasks.json",
}

EXCLUDED_DIRS = {
    ".git",
    "node_modules",
    ".next",
    ".nuxt",
    ".output",
    ".vercel",
    ".turbo",
    ".cache",
    "dist",
    "build",
    "out",
    "coverage",
    ".venv",
    "venv",
    "ENV",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".repair-backups",
    ".github-backups",
    "vendor",
    "site-packages",
    ".terraform",
}

EXCLUDED_FILES = {
    ".DS_Store",
    "Thumbs.db",
}

OBJECT_DOCUMENT_NAMES = {
    "package.json",
    "package-lock.json",
    "manifest.json",
    "tsconfig.json",
    "jsconfig.json",
    "renovate.json",
    "composer.json",
    "openapi.json",
}

SCHEMA_SUFFIX = ".schema.json"

KNOWN_SCHEMA_DRAFTS = {
    "http://json-schema.org/draft-04/schema#",
    "http://json-schema.org/draft-06/schema#",
    "http://json-schema.org/draft-07/schema#",
    "https://json-schema.org/draft/2019-09/schema",
    "https://json-schema.org/draft/2020-12/schema",
}

EXTERNAL_SCHEMES = {
    "http",
    "https",
}

EXIT_SUCCESS = 0
EXIT_VALIDATION_ERROR = 1
EXIT_CONFIGURATION_ERROR = 2
EXIT_INTERRUPTED = 130


# =============================================================================
# 03. DATA MODELS
# =============================================================================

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
    issues: list[ValidationIssue] = field(default_factory=list)


@dataclass
class ParsedDocument:
    path: Path
    data: Any
    file_type: str
    size: int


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


@dataclass
class ParseOutcome:
    result: FileResult
    document: ParsedDocument | None


# =============================================================================
# 04. GLOBAL RUNTIME STATE
# =============================================================================

ROOT = Path(__file__).resolve().parents[2]
MAX_FILE_SIZE = DEFAULT_MAX_FILE_SIZE

VERBOSE = False
STRICT = False
NO_GIT = False

SUMMARY = ValidationSummary()

DOCUMENTS: dict[Path, ParsedDocument] = {}


# =============================================================================
# 05. LOGGING
# =============================================================================

def log(message: str) -> None:
    print(f"[json-validator] {message}", flush=True)


def debug(message: str) -> None:
    if VERBOSE:
        print(f"[DEBUG] {message}", flush=True)


def utc_timestamp() -> str:
    return datetime.now(timezone.utc).isoformat()


def relative_path(path: Path) -> str:
    try:
        return path.resolve(strict=False).relative_to(ROOT).as_posix()
    except (ValueError, OSError, RuntimeError):
        return str(path)


# =============================================================================
# 06. GITHUB ACTIONS ANNOTATIONS
# =============================================================================

def escape_workflow_property(value: str) -> str:
    return (
        str(value)
        .replace("%", "%25")
        .replace("\r", "%0D")
        .replace("\n", "%0A")
        .replace(":", "%3A")
        .replace(",", "%2C")
    )


def escape_workflow_message(value: str) -> str:
    return (
        str(value)
        .replace("%", "%25")
        .replace("\r", "%0D")
        .replace("\n", "%0A")
    )


def github_annotation(issue: ValidationIssue) -> None:
    if NO_GIT:
        return

    level = issue.level
    location = (
        f"file={escape_workflow_property(issue.path)}"
    )

    if issue.line is not None:
        location += f",line={issue.line}"

    if issue.column is not None:
        location += f",col={issue.column}"

    title = escape_workflow_property(
        "JSON validation"
    )

    message = escape_workflow_message(
        issue.message
    )

    print(
        f"::{level} {location},title={title}::{message}",
        flush=True,
    )


# =============================================================================
# 07. ISSUE MANAGEMENT
# =============================================================================

def add_issue(
    result: FileResult,
    level: str,
    message: str,
    *,
    line: int | None = None,
    column: int | None = None,
    code: str | None = None,
) -> None:
    issue = ValidationIssue(
        level=level,
        path=result.path,
        message=str(message),
        line=line,
        column=column,
        code=code,
    )

    result.issues.append(issue)


def record_issue(issue: ValidationIssue) -> None:
    SUMMARY.issues.append(issue)

    if issue.level == "error":
        SUMMARY.errors += 1

        if issue.code == "DUPLICATE_KEY":
            SUMMARY.duplicate_key_errors += 1

        if issue.code == "UNRESOLVED_REF":
            SUMMARY.unresolved_refs += 1

    elif issue.level == "warning":
        SUMMARY.warnings += 1

    github_annotation(issue)


def merge_file_result(result: FileResult) -> None:
    SUMMARY.checked += 1
    SUMMARY.files.append(result)

    if result.status == "valid":
        SUMMARY.valid += 1
    elif result.status == "invalid":
        SUMMARY.invalid += 1

    for issue in result.issues:
        record_issue(issue)


def add_global_issue(
    level: str,
    path: Path,
    message: str,
    *,
    code: str | None = None,
) -> None:
    issue = ValidationIssue(
        level=level,
        path=relative_path(path),
        message=str(message),
        code=code,
    )

    record_issue(issue)


# =============================================================================
# 08. PATH AND REPOSITORY VALIDATION
# =============================================================================

def validate_root(root: Path) -> Path:
    if root.is_symlink():
        raise ValueError(
            "Repository root cannot be a symbolic link."
        )

    resolved = root.resolve(strict=True)

    if not resolved.is_dir():
        raise ValueError(
            f"Repository root is not a directory: {resolved}"
        )

    return resolved


def is_within_root(path: Path) -> bool:
    try:
        path.resolve(strict=False).relative_to(ROOT)
        return True
    except (ValueError, OSError, RuntimeError):
        return False


def is_excluded_directory(path: Path) -> bool:
    return path.name in EXCLUDED_DIRS


def discover_files(
    extensions: set[str],
) -> list[Path]:
    """
    Discover regular JSON files without following directory symlinks.

    The traversal is deterministic and excludes paths outside ROOT.
    """

    found: list[Path] = []

    for current, directories, filenames in os.walk(
        ROOT,
        topdown=True,
        followlinks=False,
    ):
        current_path = Path(current)

        retained: list[str] = []

        for name in sorted(directories):
            candidate = current_path / name

            if name in EXCLUDED_DIRS:
                continue

            if candidate.is_symlink():
                SUMMARY.skipped += 1
                debug(
                    f"Skipped directory symlink: "
                    f"{relative_path(candidate)}"
                )
                continue

            retained.append(name)

        directories[:] = retained

        for filename in sorted(filenames):
            if filename in EXCLUDED_FILES:
                continue

            candidate = current_path / filename

            if candidate.suffix.lower() not in extensions:
                continue

            try:
                if candidate.is_symlink():
                    SUMMARY.skipped += 1
                    debug(
                        f"Skipped file symlink: "
                        f"{relative_path(candidate)}"
                    )
                    continue

                if not candidate.is_file():
                    continue

                resolved = candidate.resolve(strict=True)

                if not is_within_root(resolved):
                    SUMMARY.skipped += 1
                    continue

                found.append(resolved)

            except (OSError, ValueError, RuntimeError) as exc:
                SUMMARY.skipped += 1
                debug(
                    f"Skipped inaccessible path {candidate}: {exc}"
                )

    return sorted(set(found))


# =============================================================================
# 09. STRICT JSON PARSING
# =============================================================================

class DuplicateKeyError(ValueError):
    def __init__(self, key: str) -> None:
        self.key = key
        super().__init__(
            f"Duplicate JSON object key: {key!r}"
        )


def reject_duplicate_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    output: dict[str, Any] = {}

    for key, value in pairs:
        if key in output:
            raise DuplicateKeyError(key)

        output[key] = value

    return output


def reject_non_json_constant(value: str) -> None:
    raise ValueError(
        f"Non-standard JSON constant is forbidden: {value}"
    )


def strict_json_loads(source: str) -> Any:
    return json.loads(
        source,
        object_pairs_hook=reject_duplicate_keys,
        parse_constant=reject_non_json_constant,
    )


# =============================================================================
# 10. UTF-8 FILE READING
# =============================================================================

def read_utf8(path: Path) -> tuple[str, int]:
    """
    Read a file with a size limit and strict UTF-8 decoding.

    The file is opened once, and the size limit is enforced while reading
    to reduce the risk of a file growing after stat().
    """

    with path.open("rb") as handle:
        raw = handle.read(MAX_FILE_SIZE + 1)

    size = len(raw)

    if size > MAX_FILE_SIZE:
        raise ValueError(
            f"File exceeds maximum size of {MAX_FILE_SIZE:,} bytes."
        )

    if raw.startswith(b"\xef\xbb\xbf"):
        raise ValueError(
            "UTF-8 BOM is not permitted."
        )

    try:
        content = raw.decode("utf-8", errors="strict")
    except UnicodeDecodeError as exc:
        raise ValueError(
            f"Invalid UTF-8 at byte position {exc.start}."
        ) from exc

    return content, size


# =============================================================================
# 11. JSONC PARSER
# =============================================================================

def strip_jsonc(source: str) -> str:
    """
    Remove JSONC comments and trailing commas.

    String contents and newline positions are preserved.
    Unterminated strings and block comments are rejected.
    """

    output: list[str] = []

    index = 0
    in_string = False
    escaped = False

    while index < len(source):
        char = source[index]

        next_char = (
            source[index + 1]
            if index + 1 < len(source)
            else ""
        )

        if in_string:
            output.append(char)

            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == '"':
                in_string = False

            index += 1
            continue

        if char == '"':
            in_string = True
            output.append(char)
            index += 1
            continue

        if char == "/" and next_char == "/":
            output.extend((" ", " "))
            index += 2

            while (
                index < len(source)
                and source[index] not in "\r\n"
            ):
                output.append(" ")
                index += 1

            continue

        if char == "/" and next_char == "*":
            output.extend((" ", " "))
            index += 2

            closed = False

            while index < len(source):
                current = source[index]

                if (
                    current == "*"
                    and index + 1 < len(source)
                    and source[index + 1] == "/"
                ):
                    output.extend((" ", " "))
                    index += 2
                    closed = True
                    break

                output.append(
                    current if current in "\r\n" else " "
                )

                index += 1

            if not closed:
                raise ValueError(
                    "Unterminated JSONC block comment."
                )

            continue

        output.append(char)
        index += 1

    if in_string:
        raise ValueError(
            "Unterminated JSON string."
        )

    uncommented = "".join(output)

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
            elif char == "\\":
                escaped = True
            elif char == '"':
                in_string = False

            index += 1
            continue

        if char == '"':
            in_string = True
            cleaned.append(char)
            index += 1
            continue

        if char == ",":
            lookahead = index + 1

            while (
                lookahead < len(uncommented)
                and uncommented[lookahead].isspace()
            ):
                lookahead += 1

            if (
                lookahead < len(uncommented)
                and uncommented[lookahead] in "}]"
            ):
                cleaned.append(" ")
                index += 1
                continue

        cleaned.append(char)
        index += 1

    return "".join(cleaned)


# =============================================================================
# 12. ROOT DOCUMENT TYPE VALIDATION
# =============================================================================

def expected_root_type(path: Path) -> str | None:
    if path.name.lower() in OBJECT_DOCUMENT_NAMES:
        return "object"

    return None


def python_root_type(data: Any) -> str:
    if data is None:
        return "null"

    if isinstance(data, bool):
        return "boolean"

    if isinstance(data, dict):
        return "object"

    if isinstance(data, list):
        return "array"

    if isinstance(data, str):
        return "string"

    if isinstance(data, (int, float)):
        return "number"

    return type(data).__name__


# =============================================================================
# 13. FILE PARSING
# =============================================================================

def parse_json_file(
    path: Path,
    file_type: str,
) -> ParseOutcome:
    result = FileResult(
        path=relative_path(path),
        file_type=file_type,
        status="pending",
    )

    try:
        source, size = read_utf8(path)
        result.size = size

        if file_type == "jsonc":
            source = strip_jsonc(source)

        data = strict_json_loads(source)

        result.root_type = python_root_type(data)

        expected = expected_root_type(path)

        if expected == "object" and not isinstance(data, dict):
            add_issue(
                result,
                "error",
                f"Expected a JSON object at the root of {path.name}.",
                code="ROOT_TYPE",
            )

        if path.name.endswith(SCHEMA_SUFFIX):
            result.file_type = "json-schema"

        result.status = (
            "invalid"
            if any(issue.level == "error" for issue in result.issues)
            else "valid"
        )

        return ParseOutcome(
            result=result,
            document=ParsedDocument(
                path=path,
                data=data,
                file_type=file_type,
                size=size,
            ),
        )

    except json.JSONDecodeError as exc:
        add_issue(
            result,
            "error",
            exc.msg,
            line=exc.lineno,
            column=exc.colno,
            code="JSON_SYNTAX",
        )

    except DuplicateKeyError as exc:
        add_issue(
            result,
            "error",
            str(exc),
            code="DUPLICATE_KEY",
        )

    except (OSError, UnicodeError, ValueError) as exc:
        add_issue(
            result,
            "error",
            str(exc),
            code="JSON_VALIDATION",
        )

    except Exception as exc:
        add_issue(
            result,
            "error",
            f"Unexpected parser error: {type(exc).__name__}: {exc}",
            code="INTERNAL_ERROR",
        )

    result.status = "invalid"

    return ParseOutcome(
        result=result,
        document=None,
    )


# =============================================================================
# 14. PARALLEL FILE VALIDATION
# =============================================================================

def validate_all_files(
    json_files: list[Path],
    jsonc_files: list[Path],
    jobs: int,
) -> None:
    tasks: list[tuple[Path, str]] = []

    for path in json_files:
        file_type = (
            "jsonc"
            if relative_path(path) in JSONC_FILES
            else "json"
        )

        tasks.append((path, file_type))

    for path in jsonc_files:
        tasks.append((path, "jsonc"))

    outcomes: list[ParseOutcome] = []

    if jobs == 1:
        for path, file_type in tasks:
            outcomes.append(
                parse_json_file(path, file_type)
            )

    else:
        with ThreadPoolExecutor(
            max_workers=jobs,
            thread_name_prefix="json-validator",
        ) as executor:

            futures = {
                executor.submit(
                    parse_json_file,
                    path,
                    file_type,
                ): path
                for path, file_type in tasks
            }

            for future in as_completed(futures):
                path = futures[future]

                try:
                    outcomes.append(future.result())

                except Exception as exc:
                    result = FileResult(
                        path=relative_path(path),
                        file_type="unknown",
                        status="invalid",
                    )

                    add_issue(
                        result,
                        "error",
                        f"Worker failure: {type(exc).__name__}: {exc}",
                        code="WORKER_FAILURE",
                    )

                    outcomes.append(
                        ParseOutcome(
                            result=result,
                            document=None,
                        )
                    )

    # Aggregate all results on the main thread only.
    # This avoids concurrent mutations of SUMMARY and DOCUMENTS.
    for outcome in sorted(
        outcomes,
        key=lambda item: item.result.path,
    ):
        merge_file_result(outcome.result)

        if outcome.document is not None:
            DOCUMENTS[outcome.document.path] = outcome.document

        if outcome.result.status == "valid":
            log(
                f"PASS {outcome.result.file_type.upper()}: "
                f"{outcome.result.path}"
            )

        else:
            log(
                f"FAIL {outcome.result.file_type.upper()}: "
                f"{outcome.result.path}"
            )

    SUMMARY.json_count = sum(
        1
        for item in SUMMARY.files
        if item.file_type in {"json", "json-schema"}
    )

    SUMMARY.jsonc_count = sum(
        1
        for item in SUMMARY.files
        if item.file_type == "jsonc"
    )


# =============================================================================
# 15. JSON SCHEMA IDENTIFICATION AND VALIDATION
# =============================================================================

def get_schema_files() -> list[Path]:
    return sorted(
        path
        for path in DOCUMENTS
        if path.name.endswith(SCHEMA_SUFFIX)
    )


def validate_schema_documents() -> None:
    for path in get_schema_files():
        document = DOCUMENTS[path]
        schema = document.data

        result = next(
            (
                item
                for item in SUMMARY.files
                if item.path == relative_path(path)
            ),
            None,
        )

        if result is None:
            continue

        if not isinstance(schema, (dict, bool)):
            add_issue(
                result,
                "error",
                "JSON Schema must be an object or boolean.",
                code="SCHEMA_STRUCTURE",
            )
            result.status = "invalid"
            continue

        if isinstance(schema, bool):
            result.schema_draft = "Boolean schema"
            SUMMARY.schema_count += 1
            continue

        schema_id = schema.get("$schema")

        if schema_id is not None and not isinstance(schema_id, str):
            add_issue(
                result,
                "error",
                "Schema $schema declaration must be a string.",
                code="SCHEMA_DRAFT",
            )
            result.status = "invalid"
            continue

        if isinstance(schema_id, str):
            result.schema_draft = schema_id

            if schema_id not in KNOWN_SCHEMA_DRAFTS:
                add_issue(
                    result,
                    "warning",
                    f"Unrecognized or custom JSON Schema draft: {schema_id}",
                    code="CUSTOM_SCHEMA_DRAFT",
                )

        try:
            selected_validator = validator_for(schema)

            selected_validator.check_schema(schema)

            SUMMARY.schema_count += 1

            log(
                f"PASS SCHEMA: {relative_path(path)} "
                f"({selected_validator.__name__})"
            )

        except Exception as exc:
            add_issue(
                result,
                "error",
                f"Invalid JSON Schema: {exc}",
                code="SCHEMA_INVALID",
            )
            result.status = "invalid"

    # Schema diagnostics are added after initial file aggregation.
    # Rebuild the summary diagnostics and counters from file results.
    rebuild_issue_summary()


# =============================================================================
# 16. LOCAL JSON SCHEMA REFERENCE RESOLUTION
# =============================================================================

def decode_json_pointer_segment(segment: str) -> str:
    if re.search(r"~(?![01])", segment):
        raise ValueError(
            f"Invalid JSON Pointer escape in segment: {segment}"
        )

    return (
        segment
        .replace("~1", "/")
        .replace("~0", "~")
    )


def resolve_json_pointer(
    document: Any,
    pointer: str,
) -> tuple[bool, Any]:
    """Resolve an RFC 6901 JSON Pointer."""

    if pointer == "":
        return True, document

    if not pointer.startswith("/"):
        return False, None

    current = document

    try:
        segments = [
            decode_json_pointer_segment(segment)
            for segment in pointer[1:].split("/")
        ]
    except ValueError:
        return False, None

    for segment in segments:
        if isinstance(current, dict):
            if segment not in current:
                return False, None

            current = current[segment]
            continue

        if isinstance(current, list):
            if not re.fullmatch(r"0|[1-9][0-9]*", segment):
                return False, None

            index = int(segment)

            if index >= len(current):
                return False, None

            current = current[index]
            continue

        return False, None

    return True, current


def resolve_local_reference(
    source_path: Path,
    reference: str,
) -> tuple[Path | None, str | None, str | None]:
    """
    Resolve a local reference into:

      (target_path, fragment, error)

    External HTTP/HTTPS references are intentionally not fetched.
    """

    if not isinstance(reference, str):
        return None, None, "Reference must be a string."

    parsed = urlsplit(reference)

    if parsed.scheme in EXTERNAL_SCHEMES:
        return None, None, None

    if parsed.scheme:
        return None, None, (
            f"Unsupported reference scheme: {parsed.scheme}"
        )

    if parsed.netloc:
        return None, None, (
            "Network-path references are not supported."
        )

    if parsed.path:
        raw_path = unquote(parsed.path)

        target = (
            source_path.parent / raw_path
        ).resolve(strict=False)

    else:
        target = source_path.resolve(strict=False)

    try:
        target.relative_to(ROOT)
    except ValueError:
        return None, None, (
            "Reference resolves outside repository root."
        )

    if target.is_symlink():
        return None, None, (
            "Symbolic-link references are not supported."
        )

    fragment = unquote(parsed.fragment)

    return target, fragment, None


def collect_references(
    value: Any,
) -> list[tuple[str, str]]:
    references: list[tuple[str, str]] = []

    if isinstance(value, dict):
        reference = value.get("$ref")

        if isinstance(reference, str):
            references.append(("$ref", reference))

        for child in value.values():
            references.extend(
                collect_references(child)
            )

    elif isinstance(value, list):
        for child in value:
            references.extend(
                collect_references(child)
            )

    return references


def load_referenced_document(
    path: Path,
) -> ParsedDocument | None:
    resolved = path.resolve(strict=False)

    existing = DOCUMENTS.get(resolved)

    if existing is not None:
        return existing

    try:
        if resolved.is_symlink():
            raise ValueError(
                "Symbolic-link reference is not supported."
            )

        if not resolved.is_file():
            return None

        if not is_within_root(resolved):
            raise ValueError(
                "Referenced document is outside repository root."
            )

        content, size = read_utf8(resolved)

        if resolved.suffix.lower() == ".jsonc":
            content = strip_jsonc(content)

        data = strict_json_loads(content)

        document = ParsedDocument(
            path=resolved,
            data=data,
            file_type="referenced-json",
            size=size,
        )

        DOCUMENTS[resolved] = document

        return document

    except Exception:
        return None


def validate_schema_references() -> None:
    for source_path in get_schema_files():
        document = DOCUMENTS[source_path]

        source_result = next(
            (
                item
                for item in SUMMARY.files
                if item.path == relative_path(source_path)
            ),
            None,
        )

        if source_result is None:
            continue

        for reference_type, reference in collect_references(
            document.data
        ):
            target, fragment, resolution_error = (
                resolve_local_reference(
                    source_path,
                    reference,
                )
            )

            if resolution_error:
                add_issue(
                    source_result,
                    "error",
                    f"{reference_type} {reference!r}: "
                    f"{resolution_error}",
                    code="UNRESOLVED_REF",
                )
                continue

            # External HTTP/HTTPS references are intentionally not fetched.
            if target is None:
                debug(
                    f"External reference not fetched: {reference}"
                )
                continue

            target_document = load_referenced_document(target)

            if target_document is None:
                add_issue(
                    source_result,
                    "error",
                    f"Unresolved local reference: {reference}",
                    code="UNRESOLVED_REF",
                )
                continue

            if fragment:
                if not fragment.startswith("/"):
                    add_issue(
                        source_result,
                        "error",
                        f"Unsupported local reference fragment: {reference}",
                        code="UNRESOLVED_REF",
                    )
                    continue

                valid, _ = resolve_json_pointer(
                    target_document.data,
                    fragment,
                )

                if not valid:
                    add_issue(
                        source_result,
                        "error",
                        f"Unresolved JSON Pointer: {reference}",
                        code="UNRESOLVED_REF",
                    )

    rebuild_issue_summary()


# =============================================================================
# 17. SCHEMA FILENAME CONVENTIONS
# =============================================================================

def validate_schema_filenames() -> None:
    for path in DOCUMENTS:
        name = path.name.lower()

        result = next(
            (
                item
                for item in SUMMARY.files
                if item.path == relative_path(path)
            ),
            None,
        )

        if result is None:
            continue

        if ".shema.json" in name:
            add_issue(
                result,
                "warning",
                "Possible schema filename typo. Use '.schema.json'.",
                code="SCHEMA_FILENAME",
            )

        if name.endswith(".schema.json.json"):
            add_issue(
                result,
                "warning",
                "Repeated .json extension in schema filename.",
                code="SCHEMA_FILENAME",
            )

    rebuild_issue_summary()


# =============================================================================
# 18. PACKAGE METADATA VALIDATION
# =============================================================================

def get_document(path: Path) -> Any:
    document = DOCUMENTS.get(path.resolve(strict=False))

    if document is None:
        return None

    return document.data


def validate_package_relationships() -> None:
    package_path = (ROOT / "package.json").resolve()
    lock_path = (ROOT / "package-lock.json").resolve()

    if not package_path.is_file():
        return

    package = get_document(package_path)

    if not isinstance(package, dict):
        return

    package_result = next(
        (
            item
            for item in SUMMARY.files
            if item.path == relative_path(package_path)
        ),
        None,
    )

    if package_result is None:
        return

    if not lock_path.is_file():
        add_issue(
            package_result,
            "warning",
            "package-lock.json is missing.",
            code="LOCKFILE_MISSING",
        )
        rebuild_issue_summary()
        return

    lock = get_document(lock_path)

    if not isinstance(lock, dict):
        return

    for key in ("name", "version"):
        package_value = package.get(key)
        lock_value = lock.get(key)

        if (
            package_value is not None
            and lock_value is not None
            and package_value != lock_value
        ):
            add_issue(
                package_result,
                "error",
                f"package-lock {key} does not match package.json.",
                code="LOCKFILE_MISMATCH",
            )

    lock_version = lock.get("lockfileVersion")

    if lock_version not in (1, 2, 3):
        add_issue(
            package_result,
            "error",
            "Unsupported package-lock lockfileVersion.",
            code="LOCKFILE_VERSION",
        )

    rebuild_issue_summary()


# =============================================================================
# 19. SUMMARY RECONCILIATION
# =============================================================================

def rebuild_issue_summary() -> None:
    """
    Rebuild diagnostics and counters from file results.

    This is called after post-parse validation adds diagnostics.
    """

    SUMMARY.issues = []

    SUMMARY.errors = 0
    SUMMARY.warnings = 0
    SUMMARY.duplicate_key_errors = 0
    SUMMARY.unresolved_refs = 0

    for result in SUMMARY.files:
        for issue in result.issues:
            SUMMARY.issues.append(issue)

            if issue.level == "error":
                SUMMARY.errors += 1

                if issue.code == "DUPLICATE_KEY":
                    SUMMARY.duplicate_key_errors += 1

                if issue.code == "UNRESOLVED_REF":
                    SUMMARY.unresolved_refs += 1

            elif issue.level == "warning":
                SUMMARY.warnings += 1

        if any(
            issue.level == "error"
            for issue in result.issues
        ):
            result.status = "invalid"

    SUMMARY.valid = sum(
        1
        for result in SUMMARY.files
        if result.status == "valid"
    )

    SUMMARY.invalid = sum(
        1
        for result in SUMMARY.files
        if result.status == "invalid"
    )


# =============================================================================
# 20. STRICT MODE
# =============================================================================

def apply_strict_mode() -> None:
    if not STRICT:
        return

    for result in SUMMARY.files:
        for issue in result.issues:
            if issue.level == "warning":
                issue.level = "error"

    rebuild_issue_summary()


# =============================================================================
# 21. ATOMIC FILE WRITING
# =============================================================================

def atomic_write_text(
    destination: Path,
    content: str,
) -> None:
    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    if destination.is_symlink():
        raise OSError(
            f"Refusing to overwrite symbolic link: {destination}"
        )

    temporary_path: Path | None = None

    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            newline="\n",
            dir=destination.parent,
            prefix=f".{destination.name}.",
            suffix=".tmp",
            delete=False,
        ) as handle:
            temporary_path = Path(handle.name)

            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        os.replace(
            temporary_path,
            destination,
        )

    finally:
        if (
            temporary_path is not None
            and temporary_path.exists()
        ):
            temporary_path.unlink(missing_ok=True)


# =============================================================================
# 22. REPORT PAYLOAD
# =============================================================================

def create_report_payload() -> dict[str, Any]:
    return {
        "application": APPLICATION_NAME,
        "version": VERSION,
        "policy_id": POLICY_ID,
        "timestamp": utc_timestamp(),
        "repository": str(ROOT),
        "status": (
            "passed"
            if SUMMARY.successful
            else "failed"
        ),
        "summary": {
            "discovered": SUMMARY.discovered,
            "checked": SUMMARY.checked,
            "valid": SUMMARY.valid,
            "invalid": SUMMARY.invalid,
            "skipped": SUMMARY.skipped,
            "json": SUMMARY.json_count,
            "jsonc": SUMMARY.jsonc_count,
            "schemas": SUMMARY.schema_count,
            "duplicate_key_errors": SUMMARY.duplicate_key_errors,
            "unresolved_refs": SUMMARY.unresolved_refs,
            "warnings": SUMMARY.warnings,
            "errors": SUMMARY.errors,
            "duration_seconds": round(
                SUMMARY.duration_seconds,
                3,
            ),
        },
        "files": [
            asdict(result)
            for result in SUMMARY.files
        ],
        "issues": [
            asdict(issue)
            for issue in SUMMARY.issues
        ],
    }


# =============================================================================
# 23. MARKDOWN REPORT
# =============================================================================

def create_markdown_report(
    payload: dict[str, Any],
) -> str:
    summary = payload["summary"]

    lines = [
        "# MedOrbits JSON Validation Report",
        "",
        f"- Version: `{VERSION}`",
        f"- Policy: `{POLICY_ID}`",
        f"- Timestamp: `{payload['timestamp']}`",
        f"- Repository: `{ROOT}`",
        f"- Status: **{payload['status'].upper()}**",
        "",
        "## Summary",
        "",
        "| Metric | Result |",
        "|:--|--:|",
    ]

    for key, value in summary.items():
        lines.append(
            f"| {key.replace('_', ' ').title()} | {value} |"
        )

    lines.extend([
        "",
        "## File results",
        "",
    ])

    for result in SUMMARY.files:
        lines.append(
            f"- **{result.status.upper()}** "
            f"`{result.path}` ({result.file_type})"
        )

    lines.extend([
        "",
        "## Diagnostics",
        "",
    ])

    if not SUMMARY.issues:
        lines.append("- No issues detected.")
    else:
        for issue in SUMMARY.issues:
            location = issue.path

            if issue.line is not None:
                location += f":{issue.line}"

                if issue.column is not None:
                    location += f":{issue.column}"

            message = issue.message.replace("\n", " ")

            lines.append(
                f"- **{issue.level.upper()}** "
                f"`{location}` - {message}"
            )

    lines.extend([
        "",
        "---",
        "",
        f"Generated by {APPLICATION_NAME} v{VERSION}.",
    ])

    return "\n".join(lines) + "\n"


# =============================================================================
# 24. REPORT GENERATION
# =============================================================================

def generate_reports() -> None:
    report_directory = ROOT / DEFAULT_REPORT_DIRECTORY

    json_report = (
        report_directory / "json-validation-report.json"
    )

    markdown_report = (
        report_directory / "json-validation-report.md"
    )

    payload = create_report_payload()

    atomic_write_text(
        json_report,
        json.dumps(
            payload,
            indent=2,
            ensure_ascii=False,
        ) + "\n",
    )

    atomic_write_text(
        markdown_report,
        create_markdown_report(payload),
    )

    log(
        f"JSON report: {relative_path(json_report)}"
    )

    log(
        f"Markdown report: {relative_path(markdown_report)}"
    )


# =============================================================================
# 25. GITHUB STEP SUMMARY
# =============================================================================

def write_github_summary() -> None:
    if NO_GIT:
        return

    summary_path = os.environ.get("GITHUB_STEP_SUMMARY")

    if not summary_path:
        return

    payload = create_report_payload()

    content = create_markdown_report(payload)

    destination = Path(summary_path)

    if destination.is_symlink():
        log(
            "WARNING: GitHub step summary path is a symbolic link."
        )
        return

    try:
        with destination.open(
            "a",
            encoding="utf-8",
            newline="\n",
        ) as handle:
            handle.write(content)
            handle.write("\n")

    except OSError as exc:
        log(
            f"WARNING: Unable to write GitHub step summary: {exc}"
        )


# =============================================================================
# 26. ARGUMENT PARSER
# =============================================================================

def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Advanced MedOrbits JSON, JSONC and JSON Schema validator."
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        "--root",
        type=Path,
        default=ROOT,
        help="Repository root directory.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Treat warnings as validation errors.",
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Print diagnostic details.",
    )

    parser.add_argument(
        "--no-report",
        action="store_true",
        help="Disable JSON and Markdown report generation.",
    )

    parser.add_argument(
        "--no-git",
        action="store_true",
        help="Disable GitHub Actions annotations and step summary.",
    )

    parser.add_argument(
        "--max-size",
        type=int,
        default=DEFAULT_MAX_FILE_SIZE,
        help="Maximum JSON file size in bytes.",
    )

    parser.add_argument(
        "--jobs",
        type=int,
        default=1,
        help="Number of parallel JSON parsing workers.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"{APPLICATION_NAME} {VERSION}",
    )

    return parser.parse_args()


# =============================================================================
# 27. FINAL CONSOLE SUMMARY
# =============================================================================

def print_summary() -> None:
    print()
    print("=" * 68)
    print("MEDORBITS JSON VALIDATION SUMMARY")
    print("=" * 68)

    print(f"Discovered:            {SUMMARY.discovered}")
    print(f"Checked:               {SUMMARY.checked}")
    print(f"Valid:                 {SUMMARY.valid}")
    print(f"Invalid:               {SUMMARY.invalid}")
    print(f"Skipped:               {SUMMARY.skipped}")

    print(f"JSON:                  {SUMMARY.json_count}")
    print(f"JSONC:                 {SUMMARY.jsonc_count}")
    print(f"Schemas validated:     {SUMMARY.schema_count}")

    print(f"Duplicate keys:        {SUMMARY.duplicate_key_errors}")
    print(f"Unresolved references: {SUMMARY.unresolved_refs}")

    print(f"Warnings:              {SUMMARY.warnings}")
    print(f"Errors:                {SUMMARY.errors}")

    print(
        f"Duration:              "
        f"{SUMMARY.duration_seconds:.2f}s"
    )

    print("-" * 68)

    print(
        "RESULT: "
        + ("PASSED" if SUMMARY.successful else "FAILED")
    )

    print("=" * 68)


# =============================================================================
# 28. MAIN
# =============================================================================

def main() -> int:
    global ROOT
    global MAX_FILE_SIZE
    global VERBOSE
    global STRICT
    global NO_GIT
    global SUMMARY
    global DOCUMENTS

    started = time.perf_counter()

    args = parse_arguments()

    VERBOSE = args.verbose
    STRICT = args.strict
    NO_GIT = args.no_git

    if args.max_size <= 0:
        print(
            "ERROR: --max-size must be greater than zero.",
            file=sys.stderr,
        )
        return EXIT_CONFIGURATION_ERROR

    if args.jobs < 1 or args.jobs > MAX_WORKERS:
        print(
            f"ERROR: --jobs must be between 1 and {MAX_WORKERS}.",
            file=sys.stderr,
        )
        return EXIT_CONFIGURATION_ERROR

    try:
        ROOT = validate_root(args.root)
    except (OSError, ValueError, RuntimeError) as exc:
        print(
            f"ERROR: Invalid repository root: {exc}",
            file=sys.stderr,
        )
        return EXIT_CONFIGURATION_ERROR

    MAX_FILE_SIZE = args.max_size

    SUMMARY = ValidationSummary()
    DOCUMENTS = {}

    print()
    print("=" * 68)
    print("MEDORBITS JSON / JSONC / JSON SCHEMA VALIDATOR")
    print("=" * 68)

    print(f"Version:       {VERSION}")
    print(f"Policy:        {POLICY_ID}")
    print(f"Repository:    {ROOT}")
    print(f"Strict mode:   {STRICT}")
    print(f"Max size:      {MAX_FILE_SIZE:,} bytes")
    print(f"Workers:       {args.jobs}")

    print("=" * 68)
    print()

    try:
        json_files = discover_files(JSON_EXTENSIONS)
        jsonc_files = discover_files(JSONC_EXTENSIONS)

        SUMMARY.discovered = (
            len(json_files) + len(jsonc_files)
        )

        log(
            f"Discovered {len(json_files)} JSON files "
            f"and {len(jsonc_files)} JSONC files."
        )

        validate_all_files(
            json_files,
            jsonc_files,
            args.jobs,
        )

        log("Validating JSON Schema documents.")
        validate_schema_documents()

        log("Validating local JSON Schema references.")
        validate_schema_references()

        log("Validating schema filename conventions.")
        validate_schema_filenames()

        log("Validating package metadata relationships.")
        validate_package_relationships()

        apply_strict_mode()

    except KeyboardInterrupt:
        print(
            "\nValidation interrupted.",
            file=sys.stderr,
        )
        return EXIT_INTERRUPTED

    except Exception as exc:
        print(
            f"[FATAL] {type(exc).__name__}: {exc}",
            file=sys.stderr,
        )
        return EXIT_CONFIGURATION_ERROR

    SUMMARY.duration_seconds = (
        time.perf_counter() - started
    )

    if not args.no_report:
        try:
            generate_reports()

        except OSError as exc:
            add_global_issue(
                "error",
                ROOT,
                f"Report generation failed: {exc}",
                code="REPORT_FAILURE",
            )

    if not args.no_git:
        write_github_summary()

    print_summary()

    return (
        EXIT_SUCCESS
        if SUMMARY.successful
        else EXIT_VALIDATION_ERROR
    )


# =============================================================================
# 29. ENTRY POINT
# =============================================================================

if __name__ == "__main__":
    raise SystemExit(main())


# =============================================================================
# END OF MEDORBITS JSON VALIDATOR
# =============================================================================
