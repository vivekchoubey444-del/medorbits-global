
#!/usr/bin/env python3
“””
===============================================================================
MEDORBITS — JSON VALIDATOR
File: .github/scripts/validate-json.py
Version: 3.0.0

Purpose:
    Validate JSON files throughout the MedOrbits repository.

Features:
    - JSON syntax validation
    - Recursive directory scanning
    - Duplicate JSON key detection
    - Non-standard JSON constant rejection
    - UTF-8 encoding validation
    - UTF-8 BOM detection
    - Empty JSON file detection
    - Optional strict top-level validation
    - Configurable directory exclusions
    - Configurable maximum file size
    - Symlink protection
    - Repository path safety checks
    - CI-compatible reporting
    - Detailed line and column error reporting

Requirements:
    Python 3.10 or later.

Usage:
    python .github/scripts/validate-json.py
    python .github/scripts/validate-json.py —recursive
    python .github/scripts/validate-json.py —strict
    python .github/scripts/validate-json.py —directory assets/data
    python .github/scripts/validate-json.py —recursive —strict
    python .github/scripts/validate-json.py —version
    python .github/scripts/validate-json.py —help

Exit codes:
    0 = All inspected JSON files are valid
    1 = JSON validation errors detected
    2 = Execution error or incomplete strict scan

Safety:
    - Read-only validation.
    - No dependency installation.
    - No source-file modification.
    - No automatic JSON formatting.
===============================================================================
“””

from __future__ import annotations

import argparse
import json
import os
import sys

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, NoReturn


# =============================================================================
# CONFIGURATION
# =============================================================================

VERSION = “3.0.0”

ROOT = Path(__file__).resolve().parents[2]

DEFAULT_DIRECTORY = ROOT

MAX_FILE_SIZE = 10 * 1024 * 1024

EXCLUDED_DIRECTORIES = {
    “.git”,
    “.hg”,
    “.svn”,
    “node_modules”,
    “.venv”,
    “venv”,
    “__pycache__”,
    “.next”,
    “.nuxt”,
    “dist”,
    “build”,
    “coverage”,
    “.cache”,
    “.turbo”,
    “.pytest_cache”,
    “.mypy_cache”,
}

EXCLUDED_FILES = {
    “.DS_Store”,
    “Thumbs.db”,
}

EXCLUDED_SUFFIXES = {
    “.png”,
    “.jpg”,
    “.jpeg”,
    “.gif”,
    “.webp”,
    “.pdf”,
    “.zip”,
    “.gz”,
    “.woff”,
    “.woff2”,
    “.ttf”,
    “.mp4”,
    “.mp3”,
}

# Lockfiles are intentionally NOT excluded.
# They are JSON documents and should also be validated.


# =============================================================================
# EXCEPTIONS
# =============================================================================

class DuplicateJSONKeyError(ValueError):
    “””Raised when a JSON object contains duplicate keys.”””


class NonStandardJSONConstantError(ValueError):
    “””Raised when non-standard JSON constants are encountered.”””


# =============================================================================
# DATA MODEL
# =============================================================================

@dataclass
class ValidationIssue:
    “””Represent a JSON validation issue.”””

    file: str
    message: str
    line: int | None = None
    column: int | None = None


@dataclass
class ValidationReport:
    “””Collect JSON validation results.”””

    checked: int = 0
    valid: int = 0
    failed: int = 0
    skipped: int = 0

    issues: list[ValidationIssue] = field(
        default_factory=list
    )

    warnings: list[str] = field(
        default_factory=list
    )

    @property
    def success(self) -> bool:
        return self.failed == 0

    @property
    def incomplete(self) -> bool:
        return self.skipped > 0 or bool(self.warnings)

    def add_issue(
        self,
        issue: ValidationIssue,
    ) -> None:

        self.failed += 1
        self.issues.append(issue)

    def add_warning(
        self,
        message: str,
    ) -> None:

        self.warnings.append(message)


# =============================================================================
# JSON OBJECT VALIDATION
# =============================================================================

def reject_duplicate_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    “””
    Reject duplicate keys during JSON decoding.

    Python’s default JSON decoder silently accepts duplicate object keys.
    This hook makes duplicate-key detection explicit.
    “””

    result: dict[str, Any] = {}

    for key, value in pairs:

        if key in result:

            raise DuplicateJSONKeyError(
                “Duplicate JSON object key detected.”
            )

        result[key] = value

    return result


def reject_non_standard_constants(
    value: str,
) -> NoReturn:
    “””Reject NaN and Infinity, which are not standard JSON values.”””

    raise NonStandardJSONConstantError(
        “Non-standard JSON constant detected.”
    )


def parse_json(content: str) -> Any:
    “””Parse JSON using strict object-key and constant validation.”””

    return json.loads(
        content,
        object_pairs_hook=reject_duplicate_keys,
        parse_constant=reject_non_standard_constants,
    )


# =============================================================================
# PATH SAFETY
# =============================================================================

def safe_repository_path(
    path: Path,
) -> Path:
    “””Resolve a path and ensure it remains inside ROOT.”””

    root = ROOT.resolve()

    resolved = path.resolve()

    try:

        resolved.relative_to(root)

    except ValueError as exc:

        raise ValueError(
            “Scan path is outside the repository root.”
        ) from exc

    return resolved


def relative_display_path(
    path: Path,
) -> str:
    “””Return a repository-relative path for reporting.”””

    try:

        return str(
            path.relative_to(ROOT)
        )

    except ValueError:

        return str(path)


# =============================================================================
# EXCLUSION RULES
# =============================================================================

def is_excluded(
    relative_path: Path,
    excluded_directories: set[str],
    excluded_files: set[str],
) -> bool:
    “””Determine whether a path should be excluded.”””

    if any(
        part in excluded_directories
        for part in relative_path.parts
    ):

        return True

    if relative_path.name in excluded_files:
        return True

    if relative_path.suffix.lower() in EXCLUDED_SUFFIXES:
        return True

    return False


# =============================================================================
# DIRECTORY DISCOVERY
# =============================================================================

def discover_json_files(
    directory: Path,
    recursive: bool,
    excluded_directories: set[str] | None = None,
    excluded_files: set[str] | None = None,
) -> list[Path]:
    “””Discover eligible JSON files without following symlinks.”””

    directory = safe_repository_path(directory)

    if not directory.exists():

        raise FileNotFoundError(
            f”Directory does not exist: {directory}”
        )

    if not directory.is_dir():

        raise NotADirectoryError(
            f”Path is not a directory: {directory}”
        )

    excluded_directories = (
        EXCLUDED_DIRECTORIES
        if excluded_directories is None
        else excluded_directories
    )

    excluded_files = (
        EXCLUDED_FILES
        if excluded_files is None
        else excluded_files
    )

    files: list[Path] = []

    def handle_walk_error(
        error: OSError,
    ) -> None:

        raise error

    for current_root, directories, filenames in os.walk(
        directory,
        topdown=True,
        followlinks=False,
        onerror=handle_walk_error,
    ):

        current_path = Path(current_root)

        # Exclude directories before descending into them.
        if recursive:

            directories[:] = [
                name
                for name in directories
                if (
                    name not in excluded_directories
                    and not (
                        current_path / name
                    ).is_symlink()
                )
            ]

        else:

            directories.clear()

        for filename in filenames:

            path = current_path / filename

            if path.is_symlink():
                continue

            if path.suffix.lower() != “.json”:
                continue

            relative_path = path.relative_to(ROOT)

            if is_excluded(
                relative_path,
                excluded_directories,
                excluded_files,
            ):

                continue

            if not path.is_file():
                continue

            files.append(path)

    return sorted(
        files,
        key=lambda item: str(item).lower(),
    )


# =============================================================================
# SINGLE FILE VALIDATION
# =============================================================================

def validate_json_file(
    path: Path,
    strict: bool = False,
    max_file_size: int = MAX_FILE_SIZE,
) -> list[ValidationIssue]:
    “””Validate one JSON file.”””

    display_path = relative_display_path(path)

    try:

        if path.is_symlink():

            return [
                ValidationIssue(
                    file=display_path,
                    message=“Symbolic links are not supported.”,
                )
            ]

        safe_repository_path(path)

        # Read bytes first so encoding and BOM checks are explicit.
        with path.open(“rb”) as file:

            content_bytes = file.read(
                max_file_size + 1
            )

        if len(content_bytes) > max_file_size:

            return [
                ValidationIssue(
                    file=display_path,
                    message=(
                        f”File exceeds maximum size of “
                        f”{max_file_size} bytes.”
                    ),
                )
            ]

        if not content_bytes:

            return [
                ValidationIssue(
                    file=display_path,
                    message=“JSON file is empty.”,
                )
            ]

        if content_bytes.startswith(b”\xef\xbb\xbf”):

            return [
                ValidationIssue(
                    file=display_path,
                    message=(
                        “UTF-8 BOM detected. “
                        “Save the JSON file as UTF-8 without BOM.”
                    ),
                )
            ]

        try:

            content = content_bytes.decode(
                “utf-8”
            )

        except UnicodeDecodeError as exc:

            return [
                ValidationIssue(
                    file=display_path,
                    message=(
                        f”Invalid UTF-8 encoding at byte “
                        f”position {exc.start}.”
                    ),
                )
            ]

        if not content.strip():

            return [
                ValidationIssue(
                    file=display_path,
                    message=(
                        “JSON file contains only whitespace.”
                    ),
                )
            ]

        # Parse only once.
        parsed = parse_json(content)

        if strict and not isinstance(
            parsed,
            (dict, list),
        ):

            return [
                ValidationIssue(
                    file=display_path,
                    message=(
                        “Strict mode requires a top-level “
                        “JSON object or array.”
                    ),
                )
            ]

        return []

    except json.JSONDecodeError as exc:

        return [
            ValidationIssue(
                file=display_path,
                message=exc.msg,
                line=exc.lineno,
                column=exc.colno,
            )
        ]

    except DuplicateJSONKeyError as exc:

        return [
            ValidationIssue(
                file=display_path,
                message=str(exc),
            )
        ]

    except NonStandardJSONConstantError as exc:

        return [
            ValidationIssue(
                file=display_path,
                message=str(exc),
            )
        ]

    except (OSError, ValueError) as exc:

        return [
            ValidationIssue(
                file=display_path,
                message=f”Unable to validate file: {exc}”,
            )
        ]


# =============================================================================
# DIRECTORY VALIDATION
# =============================================================================

def validate_directory(
    directory: Path,
    recursive: bool,
    strict: bool,
    max_file_size: int,
    excluded_directories: set[str],
    excluded_files: set[str],
) -> ValidationReport:
    “””Validate all eligible JSON files in a directory.”””

    report = ValidationReport()

    files = discover_json_files(
        directory=directory,
        recursive=recursive,
        excluded_directories=excluded_directories,
        excluded_files=excluded_files,
    )

    print(
        f”[INFO] Found {len(files)} JSON file(s).”
    )

    if not files:

        report.add_warning(
            “No eligible JSON files were found.”
        )

    for path in files:

        report.checked += 1

        issues = validate_json_file(
            path=path,
            strict=strict,
            max_file_size=max_file_size,
        )

        if issues:

            report.add_issue(
                issues[0]
            )

            print(
                f”[FAIL] {relative_display_path(path)}”
            )

        else:

            report.valid += 1

            print(
                f”[PASS] {relative_display_path(path)}”
            )

    return report


# =============================================================================
# REPORTING
# =============================================================================

def print_report(
    report: ValidationReport,
) -> None:
    “””Print a detailed JSON validation report.”””

    print()
    print(“=“ * 76)
    print(“MEDORBITS JSON VALIDATION REPORT”)
    print(“=“ * 76)

    for issue in report.issues:

        location = issue.file

        if issue.line is not None:

            location += f”:{issue.line}”

        if issue.column is not None:

            location += f”:{issue.column}”

        print(
            f”[ERROR] {location}”
        )

        print(
            f”        {issue.message}”
        )

    for warning in report.warnings:

        print(
            f”[WARNING] {warning}”
        )

    print()
    print(
        f”Files checked : {report.checked}”
    )

    print(
        f”Files valid   : {report.valid}”
    )

    print(
        f”Files failed  : {report.failed}”
    )

    print(
        f”Files skipped : {report.skipped}”
    )

    print(
        f”Warnings      : {len(report.warnings)}”
    )

    print(“=“ * 76)

    if report.failed:

        print(
            “[FAILED] JSON validation completed with errors.”
        )

    elif report.incomplete:

        print(
            “[WARNING] JSON validation was incomplete.”
        )

    else:

        print(
            “[SUCCESS] All discovered JSON files are valid.”
        )


# =============================================================================
# ARGUMENT PARSING
# =============================================================================

def parse_args() -> argparse.Namespace:
    “””Parse command-line arguments.”””

    parser = argparse.ArgumentParser(
        description=(
            “MedOrbits recursive JSON validator.”
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—directory”,
        type=Path,
        default=DEFAULT_DIRECTORY,
        help=(
            “Directory containing JSON files. “
            “Relative paths are resolved from the repository root.”
        ),
    )

    parser.add_argument(
        “—recursive”,
        action=“store_true”,
        help=(
            “Scan subdirectories recursively.”
        ),
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=(
            “Require a top-level JSON object or array. “
            “Return exit code 2 if the scan is incomplete.”
        ),
    )

    parser.add_argument(
        “—max-file-size”,
        type=int,
        default=MAX_FILE_SIZE,
        help=(
            “Maximum permitted JSON file size in bytes.”
        ),
    )

    parser.add_argument(
        “—exclude-dir”,
        action=“append”,
        default=[],
        help=(
            “Additional directory name to exclude. “
            “Can be specified multiple times.”
        ),
    )

    parser.add_argument(
        “—exclude-file”,
        action=“append”,
        default=[],
        help=(
            “Additional filename to exclude. “
            “Can be specified multiple times.”
        ),
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits JSON Validator {VERSION}”,
    )

    return parser.parse_args()


# =============================================================================
# MAIN
# =============================================================================

def main() -> int:
    “””Execute JSON validation.”””

    try:

        args = parse_args()

        if args.max_file_size <= 0:

            print(
                “[ERROR] Maximum file size must be greater than zero.”,
                file=sys.stderr,
            )

            return 2

        directory = args.directory.expanduser()

        if not directory.is_absolute():

            directory = ROOT / directory

        directory = safe_repository_path(
            directory
        )

        excluded_directories = (
            EXCLUDED_DIRECTORIES
            | set(args.exclude_dir)
        )

        excluded_files = (
            EXCLUDED_FILES
            | set(args.exclude_file)
        )

        print(
            f”[INFO] MedOrbits JSON Validator {VERSION}”
        )

        print(
            f”[INFO] Repository root: {ROOT}”
        )

        print(
            f”[INFO] Directory: {directory}”
        )

        print(
            f”[INFO] Recursive: {args.recursive}”
        )

        print(
            f”[INFO] Strict: {args.strict}”
        )

        print(
            f”[INFO] Maximum file size: {args.max_file_size} bytes”
        )

        report = validate_directory(
            directory=directory,
            recursive=args.recursive,
            strict=args.strict,
            max_file_size=args.max_file_size,
            excluded_directories=excluded_directories,
            excluded_files=excluded_files,
        )

        print_report(report)

        if report.failed:
            return 1

        if args.strict and report.incomplete:
            return 2

        return 0

    except KeyboardInterrupt:

        print(
            “\n[ERROR] JSON validation interrupted.”,
            file=sys.stderr,
        )

        return 2

    except (OSError, ValueError) as exc:

        print(
            f”[ERROR] JSON validation failed: {exc}”,
            file=sys.stderr,
        )

        return 2


if __name__ == “__main__”:
    raise SystemExit(main())


# =============================================================================
# END OF MEDORBITS JSON VALIDATOR
# =============================================================================
