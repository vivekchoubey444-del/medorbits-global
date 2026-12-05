
#!/usr/bin/env bash
# ==============================================================================
# MEDORBITS -- JSON SCHEMA VALIDATION RUNNER
# File: /SCHEMA-CHECK.sh
# Version: 2.1.0
#
# Usage:
#   bash SCHEMA-CHECK.sh
#   bash SCHEMA-CHECK.sh --strict
#   bash SCHEMA-CHECK.sh --path config
#   bash SCHEMA-CHECK.sh --path config/env.schema.json
#   bash SCHEMA-CHECK.sh --max-file-size 5242880
#   bash SCHEMA-CHECK.sh --help
#
# Safety:
#   - Read-only validation.
#   - No package installation.
#   - No file creation, deletion, or modification.
#   - No Git operations or deployment.
#   - Python standard library handles JSON syntax checks.
#   - jsonschema is optional; --strict requires it.
#   - Remote schema references are never fetched.
#
# Runtime: Bash + Python 3.10+
# ==============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"

STRICT=0
TARGET="."
MAX_FILE_SIZE=10485760

log() {
    printf '[SCHEMA-CHECK] %s\n' "$*"
}

die() {
    printf '[SCHEMA-CHECK] ERROR: %s\n' "$*" >&2
    exit 2
}

usage() {
    cat <<'HELP'
MedOrbits JSON Schema Checker

Usage:
  bash SCHEMA-CHECK.sh [OPTIONS]

Options:
  --strict              Require the Python jsonschema package.
  --path PATH           Repository-relative or in-repository absolute path.
                        Default: entire repository.
  --max-file-size BYTES Maximum JSON file size.
                        Default: 10485760 (10 MiB).
  --help, -h            Display this help.

Checks:
  - JSON syntax and UTF-8 encoding.
  - Duplicate JSON object keys.
  - Non-standard JSON constants.
  - JSON file size limits.
  - JSON Schema structural validation when jsonschema is installed.
  - Local file-based $ref and $dynamicRef targets.
  - JSON Pointer and anchor references.
  - Conventional adjacent schema/data validation.

Security:
  - Does not follow directory symlinks.
  - Rejects paths outside the repository.
  - Rejects symbolic-link JSON files.
  - Does not fetch remote references.
  - Does not install dependencies.
  - Does not modify files.
HELP
}

while (($#)); do
    case "$1" in
        --strict)
            STRICT=1
            ;;

        --path)
            (($# >= 2)) || die "--path requires a value"
            TARGET="$2"
            shift
            ;;

        --max-file-size)
            (($# >= 2)) || die "--max-file-size requires a value"
            MAX_FILE_SIZE="$2"
            shift
            ;;

        --help|-h)
            usage
            exit 0
            ;;

        *)
            die "Unknown argument: $1"
            ;;
    esac

    shift
done

command -v python3 >/dev/null 2>&1 ||
    die "Python 3 is required."

[[ "$MAX_FILE_SIZE" =~ ^[1-9][0-9]*$ ]] ||
    die "--max-file-size must be a positive integer."

export MEDORBITS_SCHEMA_ROOT="$ROOT"
export MEDORBITS_SCHEMA_TARGET="$TARGET"
export MEDORBITS_SCHEMA_STRICT="$STRICT"
export MEDORBITS_SCHEMA_MAX_FILE_SIZE="$MAX_FILE_SIZE"

log "Repository: $ROOT"
log "Target: $TARGET"
log "Strict mode: $STRICT"
log "Maximum file size: $MAX_FILE_SIZE bytes"

python3 <<'PY'
from __future__ import annotations

import json
import os
import re
import sys

from pathlib import Path
from urllib.parse import unquote, urldefrag


# ============================================================
# CONFIGURATION
# ============================================================

ROOT = Path(
    os.environ["MEDORBITS_SCHEMA_ROOT"]
).resolve(strict=True)

TARGET_ARG = Path(
    os.environ["MEDORBITS_SCHEMA_TARGET"]
)

STRICT = (
    os.environ.get("MEDORBITS_SCHEMA_STRICT") == "1"
)

try:
    MAX_FILE_SIZE = int(
        os.environ["MEDORBITS_SCHEMA_MAX_FILE_SIZE"]
    )
except (KeyError, ValueError):
    print("ERROR: Invalid maximum file size.")
    sys.exit(2)


EXCLUDED_DIRECTORIES = {
    ".git",
    "node_modules",
    ".venv",
    "venv",
    "__pycache__",
    "dist",
    "build",
    "coverage",
    ".next",
    ".cache",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
}

errors: list[str] = []
warnings: list[str] = []

parsed: dict[Path, object] = {}
schema_files: set[Path] = set()
json_files: list[Path] = []

HAS_JSONSCHEMA = False
jsonschema = None


# ============================================================
# OUTPUT
# ============================================================

def display_path(path: Path) -> str:
    try:
        return str(path.relative_to(ROOT))
    except ValueError:
        return str(path)


def add_error(message: str) -> None:
    errors.append(message)


def add_warning(message: str) -> None:
    warnings.append(message)


# ============================================================
# PATH SAFETY
# ============================================================

def inside_root(path: Path) -> bool:
    try:
        path.resolve(strict=False).relative_to(ROOT)
        return True
    except (ValueError, OSError, RuntimeError):
        return False


def reject_symlink_components(path: Path) -> None:
    """
    Reject symlinks in every existing path component between
    the repository root and the requested path.
    """

    try:
        relative = path.relative_to(ROOT)
    except ValueError:
        raise ValueError(
            "Path is outside the repository."
        )

    current = ROOT

    if current.is_symlink():
        raise ValueError(
            "Repository root is a symbolic link."
        )

    for part in relative.parts:
        current = current / part

        if current.is_symlink():
            raise ValueError(
                f"Symbolic-link path component is not allowed: "
                f"{display_path(current)}"
            )


def resolve_target() -> Path:
    if TARGET_ARG.is_absolute():
        candidate = TARGET_ARG
    else:
        candidate = ROOT / TARGET_ARG

    if not inside_root(candidate):
        raise ValueError(
            "Target must remain inside the repository."
        )

    reject_symlink_components(candidate)

    resolved = candidate.resolve(strict=True)

    if not inside_root(resolved):
        raise ValueError(
            "Resolved target is outside the repository."
        )

    if not resolved.exists():
        raise ValueError(
            "Target does not exist."
        )

    return resolved


try:
    TARGET = resolve_target()
except (ValueError, OSError, RuntimeError) as exc:
    print(f"ERROR: Invalid target: {exc}")
    sys.exit(2)


# ============================================================
# JSON DISCOVERY
# ============================================================

def discover_json_files(target: Path) -> list[Path]:
    if target.is_file():
        if target.suffix.lower() != ".json":
            return []

        if target.is_symlink():
            raise ValueError(
                "Symbolic-link JSON targets are not supported."
            )

        return [target]

    discovered: list[Path] = []

    for directory, dirs, names in os.walk(
        target,
        followlinks=False,
    ):
        base = Path(directory)

        filtered_dirs = []

        for name in dirs:
            child = base / name

            if name in EXCLUDED_DIRECTORIES:
                continue

            if child.is_symlink():
                continue

            if not inside_root(child):
                add_error(
                    f"{display_path(child)}: "
                    "directory escapes repository."
                )
                continue

            filtered_dirs.append(name)

        dirs[:] = filtered_dirs

        for name in names:
            path = base / name

            if path.suffix.lower() != ".json":
                continue

            if path.is_symlink():
                add_error(
                    f"{display_path(path)}: "
                    "symbolic-link JSON file skipped."
                )
                continue

            try:
                if not path.is_file():
                    continue

                if not inside_root(path):
                    add_error(
                        f"{display_path(path)}: "
                        "path escapes repository."
                    )
                    continue

                discovered.append(path)

            except OSError as exc:
                add_error(
                    f"{display_path(path)}: discovery error: {exc}"
                )

    return sorted(set(discovered))


try:
    json_files = discover_json_files(TARGET)
except (OSError, ValueError, RuntimeError) as exc:
    print(f"ERROR: JSON discovery failed: {exc}")
    sys.exit(2)


# ============================================================
# JSON PARSING
# ============================================================

def reject_duplicate_keys(pairs):
    result = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(
                f"duplicate JSON object key: {key!r}"
            )

        result[key] = value

    return result


def reject_nonstandard_constant(value):
    raise ValueError(
        f"non-standard JSON constant: {value}"
    )


def load_json(path: Path):
    reject_symlink_components(path)

    if not inside_root(path):
        raise ValueError(
            "JSON file is outside repository root."
        )

    if path.is_symlink():
        raise ValueError(
            "Symbolic-link JSON files are not supported."
        )

    if not path.is_file():
        raise ValueError(
            "Expected a regular JSON file."
        )

    size = path.stat().st_size

    if size > MAX_FILE_SIZE:
        raise ValueError(
            f"file exceeds size limit: {size} bytes "
            f"(maximum {MAX_FILE_SIZE})"
        )

    with path.open(
        "r",
        encoding="utf-8-sig",
    ) as stream:
        return json.load(
            stream,
            object_pairs_hook=reject_duplicate_keys,
            parse_constant=reject_nonstandard_constant,
        )


for path in json_files:
    try:
        document = load_json(path)
        resolved = path.resolve(strict=True)

        parsed[resolved] = document

    except (
        OSError,
        UnicodeError,
        json.JSONDecodeError,
        ValueError,
        RuntimeError,
    ) as exc:
        add_error(
            f"{display_path(path)}: {exc}"
        )


# ============================================================
# JSON SCHEMA IDENTIFICATION
# ============================================================

SCHEMA_MARKERS = {
    "$schema",
    "$id",
    "$ref",
    "$dynamicRef",
    "$anchor",
    "$dynamicAnchor",
    "$defs",
    "definitions",
    "properties",
    "patternProperties",
    "additionalProperties",
    "unevaluatedProperties",
    "required",
    "allOf",
    "anyOf",
    "oneOf",
    "not",
    "items",
    "prefixItems",
    "enum",
    "const",
    "dependentSchemas",
    "dependentRequired",
    "contains",
    "propertyNames",
    "if",
    "then",
    "else",
}


def looks_like_schema(document) -> bool:
    if not isinstance(document, dict):
        return False

    if "$schema" in document:
        return True

    if not SCHEMA_MARKERS.intersection(document):
        return False

    # A data document containing a field named "type"
    # alone is not considered a schema.
    schema_indicators = {
        "properties",
        "patternProperties",
        "$ref",
        "$defs",
        "definitions",
        "allOf",
        "anyOf",
        "oneOf",
        "additionalProperties",
        "prefixItems",
        "dependentSchemas",
    }

    return bool(
        schema_indicators.intersection(document)
    )


for path, document in parsed.items():
    if looks_like_schema(document):
        schema_files.add(path)


# ============================================================
# OPTIONAL JSON SCHEMA SUPPORT
# ============================================================

try:
    import jsonschema

    HAS_JSONSCHEMA = True

except ImportError:
    jsonschema = None
    HAS_JSONSCHEMA = False


if not HAS_JSONSCHEMA:
    message = (
        "Python package 'jsonschema' is unavailable. "
        "Semantic JSON Schema validation was skipped."
    )

    if STRICT:
        add_error(message)
    else:
        add_warning(message)


# ============================================================
# JSON POINTER VALIDATION
# ============================================================

def decode_pointer_token(token: str) -> str:
    if re.search(r"~(?![01])", token):
        raise ValueError(
            f"Invalid JSON Pointer escape: {token}"
        )

    return (
        token
        .replace("~1", "/")
        .replace("~0", "~")
    )


def resolve_json_pointer(document, fragment: str):
    if fragment == "":
        return document

    if not fragment.startswith("/"):
        raise ValueError(
            "JSON Pointer fragment must start with '/'."
        )

    current = document

    for raw_token in fragment[1:].split("/"):
        token = decode_pointer_token(raw_token)

        if isinstance(current, dict):
            if token not in current:
                raise KeyError(
                    f"JSON Pointer property does not exist: {token}"
                )

            current = current[token]

        elif isinstance(current, list):
            if token == "-" or not token.isdigit():
                raise ValueError(
                    f"Invalid JSON Pointer array index: {token}"
                )

            index = int(token)

            if index >= len(current):
                raise IndexError(
                    f"JSON Pointer array index out of range: {index}"
                )

            current = current[index]

        else:
            raise ValueError(
                f"JSON Pointer cannot traverse value: {token}"
            )

    return current


# ============================================================
# JSON SCHEMA ANCHORS
# ============================================================

def find_anchor(document, anchor: str):
    matches = []

    def walk(value):
        if isinstance(value, dict):
            if (
                value.get("$anchor") == anchor
                or value.get("$dynamicAnchor") == anchor
            ):
                matches.append(value)

            for child in value.values():
                walk(child)

        elif isinstance(value, list):
            for child in value:
                walk(child)

    walk(document)

    if not matches:
        raise KeyError(
            f"JSON Schema anchor not found: {anchor}"
        )

    if len(matches) > 1:
        raise ValueError(
            f"Duplicate JSON Schema anchor: {anchor}"
        )

    return matches[0]


# ============================================================
# LOCAL REFERENCE VALIDATION
# ============================================================

def resolve_local_reference(
    source_schema: Path,
    reference: str,
):
    if not isinstance(reference, str):
        raise ValueError(
            "Schema reference must be a string."
        )

    if not reference:
        raise ValueError(
            "Schema reference must not be empty."
        )

    # Do not retrieve remote references.
    if reference.startswith(
        ("http://", "https://", "urn:")
    ):
        add_warning(
            f"{display_path(source_schema)}: "
            f"remote reference not fetched: {reference}"
        )
        return

    base_ref, fragment = urldefrag(reference)

    if base_ref:
        decoded_path = unquote(base_ref)

        if "\\" in decoded_path:
            raise ValueError(
                "Backslashes are not permitted in local references."
            )

        if "\x00" in decoded_path:
            raise ValueError(
                "Null byte in local reference."
            )

        referenced_path = (
            source_schema.parent / decoded_path
        )

        if not inside_root(referenced_path):
            raise ValueError(
                f"Reference escapes repository: {reference}"
            )

        reject_symlink_components(
            referenced_path
        )

        referenced_path = referenced_path.resolve(
            strict=True
        )

    else:
        referenced_path = source_schema.resolve(
            strict=True
        )

    if not inside_root(referenced_path):
        raise ValueError(
            f"Reference escapes repository: {reference}"
        )

    if not referenced_path.is_file():
        raise ValueError(
            f"Reference target is not a file: {reference}"
        )

    if referenced_path.suffix.lower() != ".json":
        raise ValueError(
            f"Local reference target is not JSON: {reference}"
        )

    if referenced_path not in parsed:
        parsed[referenced_path] = load_json(
            referenced_path
        )

    referenced_document = parsed[referenced_path]

    if not fragment:
        return

    decoded_fragment = unquote(fragment)

    if decoded_fragment.startswith("/"):
        resolve_json_pointer(
            referenced_document,
            decoded_fragment,
        )
    else:
        find_anchor(
            referenced_document,
            decoded_fragment,
        )


def walk_references(
    schema_path: Path,
    document,
    pointer="$",
):
    if isinstance(document, dict):

        for keyword in ("$ref", "$dynamicRef"):
            if keyword not in document:
                continue

            try:
                resolve_local_reference(
                    schema_path,
                    document[keyword],
                )

            except (
                OSError,
                ValueError,
                KeyError,
                IndexError,
                RuntimeError,
            ) as exc:
                add_error(
                    f"{display_path(schema_path)} "
                    f"{pointer} {keyword}: {exc}"
                )

        for key, child in document.items():
            walk_references(
                schema_path,
                child,
                f"{pointer}/{key}",
            )

    elif isinstance(document, list):
        for index, child in enumerate(document):
            walk_references(
                schema_path,
                child,
                f"{pointer}/{index}",
            )


for schema_path in sorted(schema_files):
    walk_references(
        schema_path,
        parsed[schema_path],
    )


# ============================================================
# JSON SCHEMA STRUCTURE VALIDATION
# ============================================================

if HAS_JSONSCHEMA:

    for schema_path in sorted(schema_files):
        schema = parsed[schema_path]

        if not isinstance(schema, dict):
            add_error(
                f"{display_path(schema_path)}: "
                "JSON Schema root must be an object."
            )
            continue

        try:
            validator_class = (
                jsonschema.validators.validator_for(schema)
            )

            validator_class.check_schema(schema)

        except Exception as exc:
            add_error(
                f"{display_path(schema_path)}: "
                f"invalid JSON Schema: {exc}"
            )


# ============================================================
# ADJACENT SCHEMA/DATA VALIDATION
# ============================================================

def matching_data_names(schema_path: Path) -> set[str]:
    name = schema_path.name

    if name.endswith(".schema.json"):
        stem = name[:-len(".schema.json")]
    else:
        stem = schema_path.stem

    return {
        f"{stem}.json",
        f"{stem}.data.json",
        f"{stem}.sample.json",
    }


if HAS_JSONSCHEMA:

    for schema_path in sorted(schema_files):
        schema = parsed[schema_path]

        if not isinstance(schema, dict):
            continue

        try:
            validator_class = (
                jsonschema.validators.validator_for(schema)
            )

            validator = validator_class(schema)

        except Exception:
            continue

        expected_names = matching_data_names(
            schema_path
        )

        for data_path, data in sorted(parsed.items()):

            if data_path == schema_path:
                continue

            if data_path.name not in expected_names:
                continue

            try:
                issues = sorted(
                    validator.iter_errors(data),
                    key=lambda issue: (
                        list(
                            map(
                                str,
                                issue.absolute_path,
                            )
                        ),
                        issue.message,
                    ),
                )

                for issue in issues[:20]:
                    location = (
                        "/".join(
                            map(
                                str,
                                issue.absolute_path,
                            )
                        )
                        or "$"
                    )

                    add_error(
                        f"{display_path(data_path)} against "
                        f"{display_path(schema_path)} at "
                        f"{location}: {issue.message}"
                    )

                if len(issues) > 20:
                    add_warning(
                        f"{display_path(data_path)}: "
                        f"{len(issues) - 20} additional "
                        "validation errors omitted."
                    )

            except Exception as exc:
                add_error(
                    f"{display_path(data_path)} against "
                    f"{display_path(schema_path)}: {exc}"
                )


# ============================================================
# FINAL REPORT
# ============================================================

print()
print("MEDORBITS JSON SCHEMA VALIDATION")
print("--------------------------------")

print(
    f"JSON files discovered : {len(json_files)}"
)

print(
    f"JSON files parsed     : {len(parsed)}"
)

print(
    f"Schema candidates     : {len(schema_files)}"
)

print(
    "Semantic validation  : "
    + (
        "AVAILABLE"
        if HAS_JSONSCHEMA
        else "UNAVAILABLE"
    )
)

print()

for warning in warnings:
    print(f"WARN: {warning}")

for error in errors:
    print(f"FAIL: {error}")

print()
print("--------------------------------")
print(f"Errors   : {len(errors)}")
print(f"Warnings : {len(warnings)}")
print("--------------------------------")

if errors:
    print("RESULT: FAIL")
    sys.exit(1)

if warnings:
    print("RESULT: PASS WITH WARNINGS")
else:
    print("RESULT: PASS")

print(
    "JSON syntax and available schema checks completed."
)

sys.exit(0)

PY
