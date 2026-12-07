
#!/usr/bin/env python3
“””
MedOrbits JSON Repository Validator
===================================

File:
    .github/scripts/validate-json.py

Purpose:
    Validate JSON files throughout the MedOrbits repository.

Checks:
    - JSON syntax.
    - UTF-8 encoding.
    - UTF-8 BOM rejection.
    - Duplicate object keys.
    - NaN and Infinity rejection.
    - Root JSON structure.
    - File-size limits.
    - Symbolic-link rejection.
    - Repository path containment.
    - Optional JSON Schema validation.
    - Optional required JSON files.
    - Optional empty-file rejection.

Supported Python:
    >= 3.10

Dependencies:
    Standard library only by default.
    jsonschema is optional for —schema validation.

Usage:
    python .github/scripts/validate-json.py

    python .github/scripts/validate-json.py —strict

    python .github/scripts/validate-json.py \
        —schema config/env.schema.json

    python .github/scripts/validate-json.py \
        —root . \
        —required config/env.schema.json
“””

from __future__ import annotations

import argparse
import json
import sys

from dataclasses import dataclass
from pathlib import Path
from typing import Any


VERSION = “1.0.0”

MAX_FILE_SIZE = 10 * 1024 * 1024

DEFAULT_EXCLUDED_DIRECTORIES = {
    “.git”,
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
    “.nuxt”,
}

JSON_EXTENSIONS = {“.json”}


@dataclass(frozen=True)
class Issue:
    path: str
    code: str
    message: str
    line: int = 0
    column: int = 0
    severity: str = “ERROR”


@dataclass
class ValidationReport:
    checked: int = 0
    skipped: int = 0
    issues: list[Issue] | None = None

    def __post_init__(self) -> None:
        if self.issues is None:
            self.issues = []

    def add(self, issue: Issue) -> None:
        assert self.issues is not None
        self.issues.append(issue)

    @property
    def errors(self) -> int:
        assert self.issues is not None
        return sum(
            item.severity == “ERROR”
            for item in self.issues
        )

    @property
    def warnings(self) -> int:
        assert self.issues is not None
        return sum(
            item.severity == “WARNING”
            for item in self.issues
        )


def reject_duplicate_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    “””
    Reject duplicate keys instead of silently accepting
    the last occurrence.
    “””

    result = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(
                f”Duplicate JSON property: {key}”
            )

        result[key] = value

    return result


def reject_invalid_constant(value: str) -> None:
    “””
    Reject non-standard JSON constants.
    “””

    raise ValueError(
        f”Non-standard JSON numeric constant: {value}”
    )


def relative_path(path: Path, root: Path) -> str:
    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return str(path)


def is_excluded(
    path: Path,
    root: Path,
    excluded_directories: set[str],
) -> bool:
    try:
        relative = path.relative_to(root)
    except ValueError:
        return True

    return any(
        part in excluded_directories
        for part in relative.parts
    )


def discover_json_files(
    root: Path,
    excluded_directories: set[str],
    report: ValidationReport,
) -> list[Path]:

    files = []

    for path in root.rglob(“*”):
        if is_excluded(
            path,
            root,
            excluded_directories,
        ):
            continue

        try:
            if path.is_symlink():
                report.add(
                    Issue(
                        relative_path(path, root),
                        “SYMLINK”,
                        “Symbolic-link JSON files are not accepted.”,
                    )
                )
                continue

            if not path.is_file():
                continue

            if path.suffix.lower() not in JSON_EXTENSIONS:
                continue

            files.append(path)

        except OSError:
            report.add(
                Issue(
                    relative_path(path, root),
                    “FILE_ACCESS”,
                    “Unable to inspect file metadata.”,
                )
            )

    return sorted(files)


def validate_file(
    path: Path,
    root: Path,
    report: ValidationReport,
    strict: bool,
    max_file_size: int,
    expected_root_type: str | None,
) -> Any | None:

    relative = relative_path(path, root)

    try:
        if path.is_symlink():
            report.add(
                Issue(
                    relative,
                    “SYMLINK”,
                    “Symbolic-link JSON files are not accepted.”,
                )
            )
            return None

        resolved = path.resolve(strict=True)

        if not resolved.is_relative_to(root.resolve()):
            report.add(
                Issue(
                    relative,
                    “PATH_ESCAPE”,
                    “File resolves outside repository root.”,
                )
            )
            return None

        size = path.stat().st_size

        if size > max_file_size:
            report.add(
                Issue(
                    relative,
                    “FILE_TOO_LARGE”,
                    f”File exceeds the {max_file_size}-byte limit.”,
                )
            )
            report.skipped += 1
            return None

        if size == 0:
            severity = “ERROR” if strict else “WARNING”

            report.add(
                Issue(
                    relative,
                    “EMPTY_FILE”,
                    “JSON file is empty.”,
                    severity=severity,
                )
            )

            return None

        raw = path.read_bytes()

        if raw.startswith(b”\xef\xbb\xbf”):
            report.add(
                Issue(
                    relative,
                    “UTF8_BOM”,
                    “UTF-8 BOM is not permitted.”,
                )
            )
            return None

        try:
            content = raw.decode(“utf-8”)
        except UnicodeDecodeError as exc:
            report.add(
                Issue(
                    relative,
                    “INVALID_UTF8”,
                    “JSON file must use valid UTF-8 encoding.”,
                    line=exc.start,
                )
            )
            return None

        try:
            data = json.loads(
                content,
                object_pairs_hook=reject_duplicate_keys,
                parse_constant=reject_invalid_constant,
            )

        except json.JSONDecodeError as exc:
            report.add(
                Issue(
                    relative,
                    “INVALID_JSON”,
                    exc.msg,
                    line=exc.lineno,
                    column=exc.colno,
                )
            )
            return None

        except ValueError as exc:
            report.add(
                Issue(
                    relative,
                    “JSON_STRUCTURE”,
                    str(exc),
                )
            )
            return None

        if expected_root_type:
            if not validate_root_type(
                data,
                expected_root_type,
            ):
                report.add(
                    Issue(
                        relative,
                        “ROOT_TYPE”,
                        f”Expected JSON root type “
                        f”{expected_root_type}.”,
                    )
                )
                return None

        report.checked += 1

        return data

    except OSError:
        report.add(
            Issue(
                relative,
                “READ_ERROR”,
                “Unable to read JSON file.”,
            )
        )
        return None


def validate_root_type(
    data: Any,
    expected: str,
) -> bool:

    type_checks = {
        “object”: lambda value: isinstance(value, dict),
        “array”: lambda value: isinstance(value, list),
        “string”: lambda value: isinstance(value, str),
        “number”: lambda value: (
            isinstance(value, (int, float))
            and not isinstance(value, bool)
        ),
        “integer”: lambda value: (
            isinstance(value, int)
            and not isinstance(value, bool)
        ),
        “boolean”: lambda value: isinstance(value, bool),
        “null”: lambda value: value is None,
    }

    checker = type_checks.get(expected)

    if checker is None:
        raise ValueError(
            f”Unsupported expected root type: {expected}”
        )

    return checker(data)


def load_schema(
    schema_path: Path,
    root: Path,
    report: ValidationReport,
) -> dict[str, Any] | None:

    if schema_path.is_symlink():
        report.add(
            Issue(
                relative_path(schema_path, root),
                “SCHEMA_SYMLINK”,
                “JSON Schema must not be a symbolic link.”,
            )
        )
        return None

    try:
        resolved = schema_path.resolve(strict=True)

        if not resolved.is_relative_to(root.resolve()):
            report.add(
                Issue(
                    relative_path(schema_path, root),
                    “SCHEMA_PATH_ESCAPE”,
                    “Schema path escapes repository root.”,
                )
            )
            return None

        if schema_path.stat().st_size > MAX_FILE_SIZE:
            report.add(
                Issue(
                    relative_path(schema_path, root),
                    “SCHEMA_TOO_LARGE”,
                    “Schema exceeds the permitted size.”,
                )
            )
            return None

        raw = schema_path.read_bytes()

        if raw.startswith(b”\xef\xbb\xbf”):
            raise ValueError(
                “Schema contains a UTF-8 BOM.”
            )

        content = raw.decode(“utf-8”)

        schema = json.loads(
            content,
            object_pairs_hook=reject_duplicate_keys,
            parse_constant=reject_invalid_constant,
        )

        if not isinstance(schema, dict):
            raise ValueError(
                “Schema root must be a JSON object.”
            )

        return schema

    except (
        OSError,
        UnicodeError,
        json.JSONDecodeError,
        ValueError,
    ) as exc:
        report.add(
            Issue(
                relative_path(schema_path, root),
                “SCHEMA_INVALID”,
                f”Unable to load JSON Schema: {exc}”,
            )
        )
        return None


def validate_with_schema(
    files: list[Path],
    root: Path,
    schema_path: Path,
    report: ValidationReport,
) -> None:

    schema = load_schema(
        schema_path,
        root,
        report,
    )

    if schema is None:
        return

    try:
        from jsonschema import (
            Draft202012Validator,
            FormatChecker,
        )

    except ImportError:
        report.add(
            Issue(
                relative_path(schema_path, root),
                “MISSING_DEPENDENCY”,
                “Install jsonschema to enable schema validation: “
                “python -m pip install jsonschema”,
            )
        )
        return

    try:
        Draft202012Validator.check_schema(schema)

        validator = Draft202012Validator(
            schema,
            format_checker=FormatChecker(),
        )

    except Exception as exc:
        report.add(
            Issue(
                relative_path(schema_path, root),
                “SCHEMA_DEFINITION”,
                f”Invalid JSON Schema definition: {exc}”,
            )
        )
        return

    for path in files:
        if path.resolve() == schema_path.resolve():
            continue

        try:
            raw = path.read_text(encoding=“utf-8”)

            data = json.loads(
                raw,
                object_pairs_hook=reject_duplicate_keys,
                parse_constant=reject_invalid_constant,
            )

            errors = sorted(
                validator.iter_errors(data),
                key=lambda item: list(item.absolute_path),
            )

            for validation_error in errors:
                location = “.”.join(
                    str(part)
                    for part in validation_error.absolute_path
                )

                message = validation_error.message

                if location:
                    message = f”{location}: {message}”

                report.add(
                    Issue(
                        relative_path(path, root),
                        “SCHEMA_VALIDATION”,
                        message,
                    )
                )

        except (
            OSError,
            UnicodeError,
            json.JSONDecodeError,
            ValueError,
        ):
            # Syntax errors are already reported by the main pass.
            continue


def validate_required_files(
    root: Path,
    required_files: list[str],
    report: ValidationReport,
) -> None:

    for relative in required_files:
        candidate = Path(relative)

        if candidate.is_absolute() or “..” in candidate.parts:
            report.add(
                Issue(
                    relative,
                    “INVALID_REQUIRED_PATH”,
                    “Required file path must remain inside the repository.”,
                )
            )
            continue

        path = root / candidate

        if path.is_symlink():
            report.add(
                Issue(
                    relative,
                    “REQUIRED_SYMLINK”,
                    “Required JSON file must not be a symbolic link.”,
                )
            )
            continue

        if not path.is_file():
            report.add(
                Issue(
                    relative,
                    “MISSING_REQUIRED_FILE”,
                    “Required JSON file is missing.”,
                )
            )


def print_report(
    report: ValidationReport,
    strict: bool,
) -> int:

    assert report.issues is not None

    report.issues.sort(
        key=lambda issue: (
            issue.path,
            issue.line,
            issue.column,
            issue.code,
        )
    )

    print()

    for issue in report.issues:
        location = issue.path

        if issue.line:
            location += f”:{issue.line}”

            if issue.column:
                location += f”:{issue.column}”

        print(
            f”[{issue.severity}] {location} “
            f”[{issue.code}] {issue.message}”
        )

    print()
    print(“========== MEDORBITS JSON REPORT ==========“)
    print(f”Valid files: {report.checked}”)
    print(f”Skipped files: {report.skipped}”)
    print(f”Errors: {report.errors}”)
    print(f”Warnings: {report.warnings}”)
    print(“============================================“)

    if report.errors:
        print(“[FAIL] JSON validation failed.”)
        return 1

    if strict and report.warnings:
        print(“[FAIL] Strict mode: warnings require review.”)
        return 1

    print(“[PASS] JSON validation completed.”)
    return 0


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=“Validate JSON files in the MedOrbits repository.”
    )

    parser.add_argument(
        “—root”,
        default=“.”,
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—schema”,
        default=None,
        help=“Optional JSON Schema file for validation.”,
    )

    parser.add_argument(
        “—required”,
        action=“append”,
        default=[],
        help=(
            “Required JSON file relative to repository root. “
            “Can be supplied multiple times.”
        ),
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Treat warnings as failures.”,
    )

    parser.add_argument(
        “—max-file-size”,
        type=int,
        default=MAX_FILE_SIZE,
        help=“Maximum JSON file size in bytes.”,
    )

    parser.add_argument(
        “—expect-root-type”,
        choices=(
            “object”,
            “array”,
            “string”,
            “number”,
            “integer”,
            “boolean”,
            “null”,
        ),
        default=None,
        help=“Require every JSON file to have this root type.”,
    )

    parser.add_argument(
        “—exclude-dir”,
        action=“append”,
        default=[],
        help=“Additional directory name to exclude.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits JSON Validator {VERSION}”,
    )

    return parser.parse_args()


def main() -> int:
    args = parse_arguments()

    root = Path(args.root).resolve()

    if not root.is_dir():
        print(
            “[ERROR] Repository root is invalid.”,
            file=sys.stderr,
        )
        return 1

    if args.max_file_size <= 0:
        print(
            “[ERROR] Maximum file size must be positive.”,
            file=sys.stderr,
        )
        return 2

    report = ValidationReport()

    excluded_directories = (
        DEFAULT_EXCLUDED_DIRECTORIES
        | set(args.exclude_dir)
    )

    print(
        f”[INFO] Repository: {root}”
    )

    files = discover_json_files(
        root,
        excluded_directories,
        report,
    )

    print(
        f”[INFO] JSON files discovered: {len(files)}”
    )

    for path in files:
        validate_file(
            path,
            root,
            report,
            args.strict,
            args.max_file_size,
            args.expect_root_type,
        )

    validate_required_files(
        root,
        args.required,
        report,
    )

    if args.schema:
        schema_path = Path(args.schema)

        if not schema_path.is_absolute():
            schema_path = root / schema_path

        validate_with_schema(
            files,
            root,
            schema_path,
            report,
        )

    return print_report(
        report,
        args.strict,
    )


if __name__ == “__main__”:
    raise SystemExit(main())
