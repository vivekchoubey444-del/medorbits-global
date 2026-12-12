#!/usr/bin/env python3
“””
MedOrbits - JSON, JSONC and JSON Schema Validator
File: .github/scripts/validate-json.py

Purpose:
    Validate repository JSON and JSONC configuration files.
    Detect duplicate keys, invalid UTF-8, malformed schemas,
    and incorrectly named schema files.

Requirements:
    Python 3.10+
    jsonschema

Usage:
    python .github/scripts/validate-json.py
    python .github/scripts/validate-json.py —root .
    python .github/scripts/validate-json.py —strict
“””

from __future__ import annotations

import argparse
import json
import os
import sys

from pathlib import Path
from typing import Any

try:
    from jsonschema.validators import validator_for
except ImportError:
    print(
        “ERROR: jsonschema is required. Install it using: “
        “python -m pip install jsonschema”,
        file=sys.stderr,
    )
    raise SystemExit(2)


ROOT = Path(__file__).resolve().parents[2]

EXCLUDED_DIRS = {
    “.git”,
    “node_modules”,
    “.next”,
    “.nuxt”,
    “.output”,
    “.vercel”,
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
}

# Only these .json files are permitted to contain JSONC syntax.
JSONC_FILES = {
    “.vscode/extensions.json”,
    “.vscode/settings.json”,
    “.vscode/keybindings.json”,
    “.vscode/launch.json”,
    “.vscode/tasks.json”,
}

MAX_FILE_SIZE = 10 * 1024 * 1024

errors: list[str] = []
warnings: list[str] = []
json_data: dict[Path, Any] = {}

jsonc_count = 0
schema_count = 0
json_count = 0


def relative_path(path: Path) -> str:
    “””Return a repository-relative POSIX path.”””

    try:
        return path.resolve(strict=False).relative_to(ROOT).as_posix()
    except (ValueError, OSError, RuntimeError):
        return str(path)


def github_annotation(
    level: str,
    path: Path,
    message: str,
) -> None:
    “””Print a GitHub Actions workflow annotation.”””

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

    print(f”::{level} file={safe_file}::{safe_message}”)


def record_error(
    path: Path,
    message: Exception | str,
) -> None:
    “””Record and annotate an error.”””

    result = f”{relative_path(path)}: {message}”
    errors.append(result)

    github_annotation(“error”, path, str(message))


def record_warning(
    path: Path,
    message: str,
) -> None:
    “””Record and annotate a warning.”””

    result = f”{relative_path(path)}: {message}”
    warnings.append(result)

    github_annotation(“warning”, path, message)


def discover_files(suffix: str) -> list[Path]:
    “””Discover files without following symbolic links.”””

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

            if not filename.lower().endswith(suffix.lower()):
                continue

            if candidate.is_symlink():
                continue

            try:
                if not candidate.is_file():
                    continue

                candidate.resolve(strict=True).relative_to(ROOT)
            except (OSError, ValueError, RuntimeError):
                continue

            found.append(candidate)

    return sorted(found)


def reject_duplicate_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    “””Reject duplicate object keys during JSON parsing.”””

    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(
                f”duplicate JSON object key: {key!r}”
            )

        result[key] = value

    return result


def reject_non_json_constant(value: str) -> None:
    “””Reject NaN and Infinity extensions.”””

    raise ValueError(
        f”non-standard JSON constant is not permitted: {value}”
    )


def strict_json_loads(source: str) -> Any:
    “””Parse strict JSON with duplicate-key detection.”””

    return json.loads(
        source,
        object_pairs_hook=reject_duplicate_keys,
        parse_constant=reject_non_json_constant,
    )


def read_utf8(path: Path) -> str:
    “””Read UTF-8 text and reject BOMs and oversized files.”””

    if path.stat().st_size > MAX_FILE_SIZE:
        raise ValueError(
            f”file exceeds the {MAX_FILE_SIZE}-byte size limit”
        )

    raw = path.read_bytes()
    content = raw.decode(“utf-8”)

    if content.startswith(“\ufeff”):
        raise ValueError(“UTF-8 BOM is not permitted”)

    return content


def strip_jsonc(source: str) -> str:
    “””
    Remove JSONC comments and trailing commas.

    Preserves string contents and line positions.
    Rejects unterminated strings and block comments.
    “””

    output: list[str] = []
    index = 0
    in_string = False
    escaped = False

    # Pass 1: Remove comments outside strings.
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

                current_char = source[index]

                output.append(
                    current_char
                    if current_char in “\r\n”
                    else “ “
                )

                index += 1

            if not closed:
                raise ValueError(
                    “unterminated JSONC block comment”
                )

            continue

        output.append(char)
        index += 1

    if in_string:
        raise ValueError(“unterminated JSON string”)

    uncommented = “”.join(output)

    # Pass 2: Remove trailing commas outside strings.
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


def handle_json_error(
    path: Path,
    exc: Exception,
) -> None:
    “””Record JSON errors with line and column where available.”””

    if isinstance(exc, json.JSONDecodeError):
        message = (
            f”{exc.msg} (line {exc.lineno}, column {exc.colno})”
        )
    else:
        message = str(exc)

    record_error(path, message)


def validate_json_files() -> list[Path]:
    “””Validate JSON files and explicitly approved JSONC-in-JSON files.”””

    global jsonc_count, json_count

    json_files = discover_files(“.json”)

    for path in json_files:
        relative = relative_path(path)
        is_jsonc = relative in JSONC_FILES

        try:
            content = read_utf8(path)

            if is_jsonc:
                content = strip_jsonc(content)

            data = strict_json_loads(content)
            json_data[path] = data

            if is_jsonc:
                jsonc_count += 1
                print(f”PASS JSONC: {relative}”)
            else:
                json_count += 1
                print(f”PASS JSON: {relative}”)

        except (
            OSError,
            UnicodeError,
            json.JSONDecodeError,
            ValueError,
        ) as exc:
            handle_json_error(path, exc)

    return json_files


def validate_jsonc_files() -> None:
    “””Validate files with the explicit .jsonc extension.”””

    global jsonc_count

    jsonc_files = discover_files(“.jsonc”)

    for path in jsonc_files:
        try:
            content = strip_jsonc(read_utf8(path))
            strict_json_loads(content)

            jsonc_count += 1
            print(f”PASS JSONC: {relative_path(path)}”)

        except (
            OSError,
            UnicodeError,
            json.JSONDecodeError,
            ValueError,
        ) as exc:
            handle_json_error(path, exc)


def validate_schemas(json_files: list[Path]) -> None:
    “””Validate JSON Schema documents against their declared draft.”””

    global schema_count

    schema_files = [
        path
        for path in json_files
        if path.name.endswith(“.schema.json”)
    ]

    for path in schema_files:
        if path not in json_data:
            continue

        schema = json_data[path]

        if not isinstance(schema, (dict, bool)):
            record_error(
                path,
                “JSON Schema must be an object or boolean”,
            )
            continue

        try:
            selected_validator = validator_for(schema)
            selected_validator.check_schema(schema)

            schema_count += 1

            print(
                f”PASS SCHEMA: {relative_path(path)} “
                f”({selected_validator.__name__})”
            )

        except Exception as exc:
            record_error(
                path,
                f”invalid JSON Schema: {exc}”,
            )


def validate_schema_filenames(
    json_files: list[Path],
) -> None:
    “””Detect common schema filename spelling mistakes.”””

    for path in json_files:
        if path.name.endswith(“.shema.json”):
            record_warning(
                path,
                “filename contains ‘.shema.json’; “
                “review whether it should be ‘.schema.json’”,
            )


def parse_arguments() -> argparse.Namespace:
    “””Parse command-line options.”””

    parser = argparse.ArgumentParser(
        description=“Validate MedOrbits JSON, JSONC and JSON Schema files.”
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

    return parser.parse_args()


def main() -> int:
    “””Run the complete JSON validation process.”””

    global ROOT

    args = parse_arguments()
    ROOT = args.root.expanduser().resolve()

    if not ROOT.is_dir():
        print(
            f”ERROR: Repository root does not exist: {ROOT}”,
            file=sys.stderr,
        )
        return 2

    print(“=“ * 64)
    print(“MEDORBITS JSON VALIDATION”)
    print(“=“ * 64)

    try:
        json_files = validate_json_files()

        validate_jsonc_files()

        validate_schemas(json_files)

        validate_schema_filenames(json_files)

    except KeyboardInterrupt:
        print(“\nJSON validation interrupted.”, file=sys.stderr)
        return 2

    except Exception as exc:
        print(
            f”ERROR: Unexpected validator failure: {exc}”,
            file=sys.stderr,
        )
        return 2

    if args.strict and warnings:
        for warning in warnings:
            errors.append(f”STRICT MODE: {warning}”)

    print()
    print(“=“ * 64)
    print(“VALIDATION SUMMARY”)
    print(“=“ * 64)

    print(f”JSON files discovered: {len(json_files)}”)
    print(f”JSON files parsed: {json_count}”)
    print(f”JSONC files parsed: {jsonc_count}”)

    discovered_schemas = sum(
        path.name.endswith(“.schema.json”)
        for path in json_files
    )

    print(f”JSON schemas discovered: {discovered_schemas}”)
    print(f”JSON schemas validated: {schema_count}”)
    print(f”Warnings: {len(warnings)}”)
    print(f”Errors: {len(errors)}”)

    if warnings:
        print(“\nWARNINGS:”)

        for warning in warnings:
            print(f” - {warning}”)

    if errors:
        print(“\nVALIDATION ERRORS:”)

        for error in errors:
            print(f” - {error}”)

        print(“\nJSON validation failed.”)
        return 1

    print()
    print(“All JSON, JSONC and JSON Schema checks passed.”)

    return 0


if __name__ == “__main__”:
    sys.exit(main())
