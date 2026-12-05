
#!/usr/bin/env python3
“””
===============================================================================
MEDORBITS — JSON VALIDATOR
File: .github/scripts/validate-json.py
Version: 3.2.0

Purpose:
    Validate JSON files throughout the MedOrbits repository.

Features:
    - Recursive repository JSON validation
    - Git-tracked-only scanning option
    - Duplicate JSON object key detection
    - Rejection of NaN and Infinity
    - UTF-8 validation
    - UTF-8 BOM detection
    - File-size limits
    - Symlink protection
    - Repository path containment
    - Excluded directory handling
    - Strict incomplete-scan handling
    - CI-compatible exit codes
    - No modification of source files

Requirements:
    Python 3.10+

Usage:
    python .github/scripts/validate-json.py
    python .github/scripts/validate-json.py —recursive
    python .github/scripts/validate-json.py —recursive —strict
    python .github/scripts/validate-json.py —tracked-only —recursive
    python .github/scripts/validate-json.py —directory config
    python .github/scripts/validate-json.py —version

Exit codes:
    0 = All scanned JSON files are valid
    1 = One or more JSON validation failures
    2 = Execution error or incomplete strict scan

Note:
    This validates JSON syntax and structural parsing. It does not
    validate application-specific JSON schemas.
===============================================================================
“””

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any


# =============================================================================
# CONFIGURATION
# =============================================================================

VERSION = “3.2.0”

ROOT = Path(__file__).resolve().parents[2]

DEFAULT_DIRECTORY = ROOT

DEFAULT_MAX_FILE_SIZE = 5 * 1024 * 1024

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


# =============================================================================
# DATA MODELS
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

    files_discovered: int = 0
    files_scanned: int = 0
    files_valid: int = 0
    files_invalid: int = 0
    files_skipped: int = 0

    issues: list[ValidationIssue] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    @property
    def failed(self) -> bool:
        return self.files_invalid > 0

    @property
    def incomplete(self) -> bool:
        return self.files_skipped > 0 or bool(self.warnings)


# =============================================================================
# CUSTOM JSON EXCEPTIONS
# =============================================================================

class DuplicateKeyError(ValueError):
    “””Raised when a JSON object contains duplicate keys.”””

    def __init__(self, key: str):
        super().__init__(f”Duplicate JSON object key: {key}”)
        self.key = key


class InvalidJSONConstantError(ValueError):
    “””Raised when JSON contains a non-standard numeric constant.”””


# =============================================================================
# PATH SAFETY
# =============================================================================

def ensure_inside_repository(path: Path) -> Path:
    “””Ensure a path resolves inside the repository.”””

    root = ROOT.resolve(strict=True)
    resolved = path.resolve(strict=False)

    try:
        resolved.relative_to(root)

    except ValueError as exc:
        raise ValueError(
            “Path resolves outside the repository root.”
        ) from exc

    return resolved


def relative_path(path: Path) -> str:
    “””Return a repository-relative display path.”””

    try:
        return str(path.relative_to(ROOT))

    except ValueError:
        return str(path)


def is_excluded(path: Path) -> bool:
    “””Check whether a path belongs to an excluded directory.”””

    if any(part in EXCLUDED_DIRECTORIES for part in path.parts):
        return True

    if path.name in EXCLUDED_FILES:
        return True

    return False


def validate_regular_file(
    path: Path,
) -> tuple[bool, str | None]:
    “””Reject symlinks and paths outside the repository.”””

    try:
        if path.is_symlink():
            return False, “Symbolic link skipped”

        resolved = path.resolve(strict=True)
        resolved.relative_to(ROOT.resolve(strict=True))

        if not resolved.is_file():
            return False, “Not a regular file”

        if resolved.suffix.lower() != “.json”:
            return False, “Not a JSON file”

        return True, None

    except FileNotFoundError:
        return False, “File does not exist”

    except ValueError:
        return False, “Path escapes repository root”

    except OSError:
        return False, “Unable to inspect file”


# =============================================================================
# GIT INTEGRATION
# =============================================================================

def run_git(*arguments: str) -> bytes:
    “””Execute Git safely without invoking a shell.”””

    try:
        result = subprocess.run(
            [“git”, “-C”, str(ROOT), *arguments],
            capture_output=True,
            check=True,
            timeout=30,
        )

        return result.stdout

    except FileNotFoundError as exc:
        raise RuntimeError(
            “Git executable not found.”
        ) from exc

    except subprocess.TimeoutExpired as exc:
        raise RuntimeError(
            “Git command timed out.”
        ) from exc

    except subprocess.CalledProcessError as exc:
        raise RuntimeError(
            “Git command failed.”
        ) from exc


def get_tracked_json_files(
    directory: Path,
) -> list[Path]:
    “””Return Git-tracked JSON files under the selected directory.”””

    output = run_git(“ls-files”, “-z”)

    files: list[Path] = []

    for item in output.split(b”\x00”):
        if not item:
            continue

        relative = Path(os.fsdecode(item))

        if relative.is_absolute() or “..” in relative.parts:
            continue

        if relative.suffix.lower() != “.json”:
            continue

        if is_excluded(relative):
            continue

        absolute = ROOT / relative

        try:
            absolute.relative_to(directory)
        except ValueError:
            continue

        valid, _ = validate_regular_file(absolute)

        if valid:
            files.append(absolute)

    return sorted(
        set(files),
        key=lambda item: str(item).lower(),
    )


# =============================================================================
# FILE DISCOVERY
# =============================================================================

def get_working_tree_files(
    directory: Path,
    recursive: bool,
) -> tuple[list[Path], list[str]]:
    “””
    Discover JSON files in the working tree.

    When recursive is False, only direct children are scanned.
    Symbolic links are never followed.
    “””

    directory = ensure_inside_repository(directory)

    if not directory.exists():
        raise FileNotFoundError(
            f”Directory does not exist: {directory}”
        )

    if directory.is_symlink():
        raise ValueError(
            “Scan directory cannot be a symbolic link.”
        )

    if not directory.is_dir():
        raise NotADirectoryError(
            f”Not a directory: {directory}”
        )

    files: list[Path] = []
    warnings: list[str] = []

    if recursive:

        def on_walk_error(error: OSError) -> None:
            warnings.append(
                f”Directory traversal failed: {error}”
            )

        for current_root, directories, filenames in os.walk(
            directory,
            topdown=True,
            followlinks=False,
            onerror=on_walk_error,
        ):
            current = Path(current_root)

            directories[:] = [
                name
                for name in directories
                if (
                    name not in EXCLUDED_DIRECTORIES
                    and not (current / name).is_symlink()
                )
            ]

            for filename in filenames:
                path = current / filename

                if path.suffix.lower() != “.json”:
                    continue

                if path.is_symlink():
                    warnings.append(
                        f”Symbolic link skipped: {relative_path(path)}”
                    )
                    continue

                if is_excluded(path.relative_to(ROOT)):
                    continue

                valid, error = validate_regular_file(path)

                if valid:
                    files.append(path)
                elif error:
                    warnings.append(
                        f”{relative_path(path)}: {error}”
                    )

    else:
        try:
            entries = sorted(
                directory.iterdir(),
                key=lambda item: item.name.lower(),
            )

        except OSError as exc:
            raise RuntimeError(
                “Unable to list scan directory.”
            ) from exc

        for path in entries:
            if path.suffix.lower() != “.json”:
                continue

            if path.is_symlink():
                warnings.append(
                    f”Symbolic link skipped: {relative_path(path)}”
                )
                continue

            if is_excluded(path.relative_to(ROOT)):
                continue

            valid, error = validate_regular_file(path)

            if valid:
                files.append(path)
            elif error:
                warnings.append(
                    f”{relative_path(path)}: {error}”
                )

    return sorted(
        set(files),
        key=lambda item: str(item).lower(),
    ), warnings


# =============================================================================
# JSON PARSING
# =============================================================================

def reject_duplicate_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    “””Reject duplicate keys in JSON objects.”””

    result = {}

    for key, value in pairs:
        if key in result:
            raise DuplicateKeyError(key)

        result[key] = value

    return result


def reject_nonstandard_constant(value: str):
    “””Reject NaN, Infinity and -Infinity.”””

    raise InvalidJSONConstantError(
        f”Non-standard JSON numeric constant: {value}”
    )


def parse_json(content: str) -> Any:
    “””Parse JSON with strict duplicate-key and constant handling.”””

    return json.loads(
        content,
        object_pairs_hook=reject_duplicate_keys,
        parse_constant=reject_nonstandard_constant,
    )


# =============================================================================
# JSON FILE VALIDATION
# =============================================================================

def validate_json_file(
    path: Path,
    max_file_size: int,
) -> tuple[bool, str | None, int | None, int | None]:
    “””
    Validate one JSON file.

    Returns:
        (is_valid, error_message, line, column)
    “””

    valid, error = validate_regular_file(path)

    if not valid:
        return False, error, None, None

    try:
        size = path.stat().st_size

        if size > max_file_size:
            return (
                False,
                f”File exceeds size limit ({max_file_size} bytes).”,
                None,
                None,
            )

        data = path.read_bytes()

        if data.startswith(b”\xef\xbb\xbf”):
            return (
                False,
                “UTF-8 BOM detected. Save JSON as UTF-8 without BOM.”,
                1,
                1,
            )

        content = data.decode(“utf-8”)

        parse_json(content)

        return True, None, None, None

    except UnicodeDecodeError as exc:
        return (
            False,
            “Invalid UTF-8 encoding.”,
            exc.start,
            None,
        )

    except DuplicateKeyError as exc:
        # Do not expose potentially sensitive JSON values.
        return (
            False,
            f”Duplicate object key detected: {exc.key}”,
            None,
            None,
        )

    except InvalidJSONConstantError as exc:
        return (
            False,
            str(exc),
            None,
            None,
        )

    except json.JSONDecodeError as exc:
        return (
            False,
            exc.msg,
            exc.lineno,
            exc.colno,
        )

    except OSError:
        return (
            False,
            “Unable to read file.”,
            None,
            None,
        )

    except RecursionError:
        return (
            False,
            “JSON nesting exceeds the parser recursion limit.”,
            None,
            None,
        )

    except ValueError:
        return (
            False,
            “JSON validation failed.”,
            None,
            None,
        )


# =============================================================================
# REPORTING
# =============================================================================

def add_issue(
    report: ValidationReport,
    path: Path,
    message: str,
    line: int | None = None,
    column: int | None = None,
) -> None:
    report.issues.append(
        ValidationIssue(
            file=relative_path(path),
            message=message,
            line=line,
            column=column,
        )
    )


def print_report(report: ValidationReport) -> None:
    “””Display a complete JSON validation report.”””

    print()
    print(“=“ * 76)
    print(“MEDORBITS JSON VALIDATION REPORT”)
    print(“=“ * 76)

    if report.issues:
        for issue in report.issues:
            location = issue.file

            if issue.line is not None:
                location += f”:{issue.line}”

                if issue.column is not None:
                    location += f”:{issue.column}”

            print(f”[INVALID] {location}”)
            print(f”  Reason: {issue.message}”)

    elif report.files_valid:
        print(“[PASS] All scanned JSON files are valid.”)

    else:
        print(“[INFO] No JSON files found.”)

    if report.warnings:
        print()
        print(“SCAN WARNINGS:”)

        for warning in report.warnings:
            print(f”[WARNING] {warning}”)

    print()
    print(f”Files discovered : {report.files_discovered}”)
    print(f”Files scanned    : {report.files_scanned}”)
    print(f”Files valid      : {report.files_valid}”)
    print(f”Files invalid    : {report.files_invalid}”)
    print(f”Files skipped    : {report.files_skipped}”)
    print(f”Warnings         : {len(report.warnings)}”)
    print(“=“ * 76)

    if report.failed:
        print(“[FAILED] JSON validation errors detected.”)

    elif report.incomplete:
        print(“[WARNING] JSON validation was incomplete.”)

    else:
        print(“[SUCCESS] JSON validation completed.”)


# =============================================================================
# SCANNING ENGINE
# =============================================================================

def scan_json_files(
    files: list[Path],
    initial_warnings: list[str],
    max_file_size: int,
) -> ValidationReport:
    “””Validate discovered JSON files.”””

    report = ValidationReport(
        files_discovered=len(files),
        warnings=list(initial_warnings),
    )

    report.files_skipped = len(initial_warnings)

    for path in files:
        report.files_scanned += 1

        valid, message, line, column = validate_json_file(
            path,
            max_file_size,
        )

        if valid:
            report.files_valid += 1
            continue

        report.files_invalid += 1

        add_issue(
            report,
            path,
            message or “Unknown JSON validation error.”,
            line,
            column,
        )

    return report


# =============================================================================
# ARGUMENT PARSING
# =============================================================================

def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=“MedOrbits repository JSON validator.”,
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—recursive”,
        action=“store_true”,
        help=“Scan JSON files in all eligible subdirectories.”,
    )

    parser.add_argument(
        “—tracked-only”,
        action=“store_true”,
        help=“Scan only Git-tracked JSON files.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Return exit code 2 when the scan is incomplete.”,
    )

    parser.add_argument(
        “—directory”,
        type=Path,
        default=DEFAULT_DIRECTORY,
        help=“Directory to scan.”,
    )

    parser.add_argument(
        “—max-file-size”,
        type=int,
        default=DEFAULT_MAX_FILE_SIZE,
        help=“Maximum JSON file size in bytes.”,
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
    try:
        args = parse_args()

        if args.max_file_size <= 0:
            print(
                “[ERROR] Maximum file size must be positive.”,
                file=sys.stderr,
            )
            return 2

        directory = args.directory.expanduser()

        if not directory.is_absolute():
            directory = ROOT / directory

        directory = ensure_inside_repository(directory)

        if not directory.exists() or not directory.is_dir():
            print(
                “[ERROR] Scan directory does not exist or is not a directory.”,
                file=sys.stderr,
            )
            return 2

        print(f”[INFO] MedOrbits JSON Validator {VERSION}”)
        print(f”[INFO] Repository: {ROOT}”)
        print(f”[INFO] Scan directory: {directory}”)
        print(f”[INFO] Recursive: {args.recursive}”)
        print(f”[INFO] Tracked only: {args.tracked_only}”)
        print(f”[INFO] Strict mode: {args.strict}”)
        print(f”[INFO] Maximum file size: {args.max_file_size} bytes”)

        if args.tracked_only:
            files = get_tracked_json_files(directory)
            warnings = []
        else:
            files, warnings = get_working_tree_files(
                directory,
                args.recursive,
            )

        print(f”[INFO] Discovered {len(files)} JSON file(s).”)

        report = scan_json_files(
            files=files,
            initial_warnings=warnings,
            max_file_size=args.max_file_size,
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

    except (OSError, RuntimeError, ValueError) as exc:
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
