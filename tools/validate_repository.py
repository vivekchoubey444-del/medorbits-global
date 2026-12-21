#!/usr/bin/env python3
# =============================================================================
# MEDORBITS | REPOSITORY HEALTH CHECKER
#
# File: tools/validate_repository.py
# Version: 3.2.0
#
# Python: 3.10+
# Dependencies: Python standard library only
#
# EXIT CODES
#   0 = Validation passed
#   1 = Validation errors found
#   2 = Execution/configuration error
#
# POLICY
#   - Read-only static validation.
#   - Never imports or executes application code.
#   - Rejects symbolic-link paths.
#   - Rejects duplicate JSON object keys.
#   - Rejects non-standard JSON constants.
#   - Enforces file-count and file-size limits.
# =============================================================================

from __future__ import annotations

import argparse
import ast
import io
import json
import os
import stat
import sys
import tokenize

from collections.abc import Iterator
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


VERSION = "3.2.0"

MAX_SOURCE_FILE_SIZE = 10 * 1024 * 1024
DEFAULT_MAX_FILES = 20000
READ_CHUNK_SIZE = 1024 * 1024

IGNORED_DIRS = frozenset({
    ".git",
    ".hg",
    ".svn",
    "node_modules",
    ".venv",
    "venv",
    "__pycache__",
    "dist",
    "build",
    ".next",
    "coverage",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".tox",
    ".turbo",
    ".cache",
    "vendor",
})

REQUIRED_FILES = (
    ".github/FUNDING.yml",
    ".github/SECURITY.md",
    ".github/dependabot.yml",
    ".github/workflows/repository-validation.yml",
)

REQUIRED_DIRECTORIES = (
    ".github",
    "tools",
)

SOURCE_SUFFIXES = frozenset({
    ".json",
    ".py",
})


# =============================================================================
# EXCEPTIONS
# =============================================================================

class ValidationError(Exception):
    """Repository validation failure."""


class DuplicateJsonKeyError(ValueError):
    """Duplicate JSON object key."""


# =============================================================================
# PATH SECURITY
# =============================================================================

def lexical_absolute(path: Path | str) -> Path:
    """Return an absolute lexical path without resolving symlinks."""

    return Path(
        os.path.abspath(
            os.path.expanduser(os.fspath(path))
        )
    )


def contains_symlink(path: Path) -> bool:
    """Detect symbolic links in existing path components."""

    path = lexical_absolute(path)
    current = Path(path.anchor)

    for component in path.parts[1:]:
        current = current / component

        try:
            mode = current.lstat().st_mode

        except FileNotFoundError:
            return False

        except OSError:
            return True

        if stat.S_ISLNK(mode):
            return True

    return False


def is_inside_root(root: Path, target: Path) -> bool:
    """Check lexical path containment."""

    root = lexical_absolute(root)
    target = lexical_absolute(target)

    try:
        target.relative_to(root)
        return True

    except ValueError:
        return False


def safe_path(root: Path, target: Path) -> bool:
    """
    Check containment and reject symbolic-link components.

    Standard-library path checks cannot eliminate every possible
    filesystem race condition.
    """

    root = lexical_absolute(root)
    target = lexical_absolute(target)

    if not is_inside_root(root, target):
        return False

    if contains_symlink(root):
        return False

    if contains_symlink(target):
        return False

    try:
        root_mode = root.lstat().st_mode

        if not stat.S_ISDIR(root_mode):
            return False

    except OSError:
        return False

    return True


def resolve_repository_root(path: Path) -> Path:
    """Validate the root before canonical resolution."""

    lexical = lexical_absolute(path)

    if contains_symlink(lexical):
        raise ValidationError(
            f"Repository root contains a symbolic link: {lexical}"
        )

    try:
        root_stat = lexical.lstat()

    except OSError as exc:
        raise ValidationError(
            f"Cannot inspect repository root: {exc}"
        ) from exc

    if not stat.S_ISDIR(root_stat.st_mode):
        raise ValidationError(
            f"Repository root is not a directory: {lexical}"
        )

    try:
        return lexical.resolve(strict=True)

    except (OSError, RuntimeError, ValueError) as exc:
        raise ValidationError(
            f"Cannot resolve repository root: {exc}"
        ) from exc


def default_repository_root() -> Path:
    """Resolve the repository root from tools/validate_repository.py."""

    script = lexical_absolute(__file__)

    if contains_symlink(script):
        raise ValidationError(
            "Validator script path contains a symbolic link."
        )

    return resolve_repository_root(
        script.parent.parent
    )


# =============================================================================
# ARGUMENTS
# =============================================================================

def parse_args() -> argparse.Namespace:
    """Parse and validate command-line arguments."""

    try:
        default_root = default_repository_root()

    except ValidationError as exc:
        print(
            f"ERROR: {exc}",
            file=sys.stderr,
        )
        raise SystemExit(2) from exc

    parser = argparse.ArgumentParser(
        description=(
            "Validate MedOrbits repository structure, "
            "JSON syntax and Python syntax."
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        "--root",
        type=Path,
        default=default_root,
        help="Repository root directory.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help=(
            "Treat missing recommended files and incomplete "
            "scans as errors."
        ),
    )

    parser.add_argument(
        "--quiet",
        action="store_true",
        help="Suppress per-file progress output.",
    )

    parser.add_argument(
        "--max-files",
        type=int,
        default=DEFAULT_MAX_FILES,
        help="Maximum JSON and Python source files to inspect.",
    )

    parser.add_argument(
        "--json",
        action="store_true",
        help="Output a machine-readable JSON report.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"MedOrbits Repository Health Checker {VERSION}",
    )

    args = parser.parse_args()

    if args.max_files < 1:
        parser.error("--max-files must be at least 1")

    return args


# =============================================================================
# REPOSITORY DETECTION
# =============================================================================

def is_repository_root(root: Path) -> bool:
    """
    Detect Git repositories and source archives.

    A .git directory, a .git worktree file, or a .github
    directory is accepted as a repository indicator.
    """

    indicators = (
        root / ".git",
        root / ".github",
    )

    for candidate in indicators:

        if contains_symlink(candidate):
            continue

        try:
            mode = candidate.lstat().st_mode

        except FileNotFoundError:
            continue

        except OSError as exc:
            raise ValidationError(
                f"Cannot inspect repository indicator "
                f"{candidate}: {exc}"
            ) from exc

        if candidate.name == ".git":

            if stat.S_ISDIR(mode) or stat.S_ISREG(mode):
                return True

        elif stat.S_ISDIR(mode):
            return True

    return False


# =============================================================================
# SAFE FILE READING
# =============================================================================

def read_regular_file(
    path: Path,
    root: Path,
    max_size: int = MAX_SOURCE_FILE_SIZE,
) -> bytes:
    """
    Read a regular file with a strict size limit.

    O_NOFOLLOW protects the final path component on platforms
    that support it.
    """

    if not safe_path(root, path):
        raise ValidationError(
            "Path is outside repository or contains a symbolic link."
        )

    flags = os.O_RDONLY

    if hasattr(os, "O_NOFOLLOW"):
        flags |= os.O_NOFOLLOW

    descriptor: int | None = None

    try:
        descriptor = os.open(path, flags)

        file_stat = os.fstat(descriptor)

        if not stat.S_ISREG(file_stat.st_mode):
            raise ValidationError(
                "Path is not a regular file."
            )

        if file_stat.st_size > max_size:
            raise ValidationError(
                f"File exceeds {max_size // 1024 // 1024} MB limit."
            )

        chunks: list[bytes] = []
        total = 0

        while True:
            remaining = max_size + 1 - total

            if remaining <= 0:
                raise ValidationError(
                    "File exceeds configured size limit."
                )

            chunk = os.read(
                descriptor,
                min(READ_CHUNK_SIZE, remaining),
            )

            if not chunk:
                break

            chunks.append(chunk)
            total += len(chunk)

            if total > max_size:
                raise ValidationError(
                    "File exceeds configured size limit."
                )

        return b"".join(chunks)

    except OSError as exc:
        raise ValidationError(
            f"Cannot safely read file: {exc}"
        ) from exc

    finally:
        if descriptor is not None:
            os.close(descriptor)


# =============================================================================
# FILE DISCOVERY
# =============================================================================

def discover_files(root: Path) -> Iterator[Path]:
    """Discover JSON and Python files without following symlinks."""

    if not safe_path(root, root):
        raise ValidationError(
            "Repository root is unsafe."
        )

    def handle_walk_error(error: OSError) -> None:
        raise ValidationError(
            f"Cannot scan directory {error.filename}: {error}"
        )

    for current, directories, filenames in os.walk(
        root,
        topdown=True,
        followlinks=False,
        onerror=handle_walk_error,
    ):
        current_path = Path(current)

        if not safe_path(root, current_path):
            raise ValidationError(
                f"Unsafe directory encountered: {current_path}"
            )

        kept_directories: list[str] = []

        for directory in sorted(directories):
            if directory in IGNORED_DIRS:
                continue

            candidate = current_path / directory

            if candidate.is_symlink():
                continue

            if not safe_path(root, candidate):
                continue

            try:
                mode = candidate.lstat().st_mode

            except OSError as exc:
                raise ValidationError(
                    f"Cannot inspect directory {candidate}: {exc}"
                ) from exc

            if stat.S_ISDIR(mode):
                kept_directories.append(directory)

        directories[:] = kept_directories

        for filename in sorted(filenames):
            path = current_path / filename

            if path.suffix.lower() not in SOURCE_SUFFIXES:
                continue

            if path.is_symlink():
                continue

            if not safe_path(root, path):
                continue

            try:
                mode = path.lstat().st_mode

            except OSError as exc:
                raise ValidationError(
                    f"Cannot inspect file {path}: {exc}"
                ) from exc

            if stat.S_ISREG(mode):
                yield path


# =============================================================================
# JSON VALIDATION
# =============================================================================

def reject_duplicate_json_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    """Reject duplicate keys instead of silently overwriting them."""

    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise DuplicateJsonKeyError(
                f"Duplicate JSON key: {key!r}"
            )

        result[key] = value

    return result


def reject_nonstandard_json_constant(value: str) -> None:
    """Reject NaN and Infinity, which are not standard JSON."""

    raise ValueError(
        f"Non-standard JSON constant: {value}"
    )


def validate_json(
    path: Path,
    root: Path,
) -> str | None:
    """Validate UTF-8 JSON syntax and duplicate keys."""

    try:
        raw = read_regular_file(path, root)

        if raw.startswith(b"\xef\xbb\xbf"):
            raise ValueError(
                "UTF-8 BOM is not permitted."
            )

        source = raw.decode("utf-8")

        json.loads(
            source,
            object_pairs_hook=reject_duplicate_json_keys,
            parse_constant=reject_nonstandard_json_constant,
        )

    except json.JSONDecodeError as exc:
        return (
            f"line {exc.lineno}, "
            f"column {exc.colno}: {exc.msg}"
        )

    except (
        ValidationError,
        UnicodeError,
        ValueError,
        RecursionError,
    ) as exc:
        return str(exc)

    return None


# =============================================================================
# PYTHON VALIDATION
# =============================================================================

def validate_python(
    path: Path,
    root: Path,
    relative: Path,
) -> str | None:
    """
    Validate Python syntax without importing or executing code.

    ast.parse constructs an abstract syntax tree only.
    """

    try:
        raw = read_regular_file(path, root)

        encoding, _ = tokenize.detect_encoding(
            io.BytesIO(raw).readline
        )

        source = raw.decode(encoding)

        ast.parse(
            source,
            filename=relative.as_posix(),
        )

    except SyntaxError as exc:
        location = (
            f"line {exc.lineno}"
            if exc.lineno is not None
            else "unknown line"
        )

        if exc.offset is not None:
            location += f", column {exc.offset}"

        return (
            f"{location}: "
            f"{exc.msg or 'Invalid Python syntax'}"
        )

    except (
        ValidationError,
        OSError,
        UnicodeError,
        ValueError,
        LookupError,
        RecursionError,
    ) as exc:
        return str(exc)

    return None


# =============================================================================
# REQUIRED FILE VALIDATION
# =============================================================================

def check_required_paths(
    root: Path,
    strict: bool,
    errors: list[str],
    warnings: list[str],
) -> None:
    """Check recommended repository files and directories."""

    def report_missing(message: str) -> None:
        if strict:
            errors.append(message)
        else:
            warnings.append(message)

    for relative in REQUIRED_FILES:
        target = root / relative

        if not safe_path(root, target):
            report_missing(
                f"Missing, invalid, or unsafe file: {relative}"
            )
            continue

        try:
            mode = target.lstat().st_mode

        except FileNotFoundError:
            report_missing(
                f"Recommended file missing: {relative}"
            )
            continue

        except OSError as exc:
            errors.append(
                f"Cannot inspect {relative}: {exc}"
            )
            continue

        if not stat.S_ISREG(mode):
            report_missing(
                f"Invalid recommended file: {relative}"
            )

    for relative in REQUIRED_DIRECTORIES:
        target = root / relative

        if not safe_path(root, target):
            report_missing(
                f"Missing, invalid, or unsafe directory: {relative}"
            )
            continue

        try:
            mode = target.lstat().st_mode

        except FileNotFoundError:
            report_missing(
                f"Required directory missing: {relative}"
            )
            continue

        except OSError as exc:
            errors.append(
                f"Cannot inspect directory {relative}: {exc}"
            )
            continue

        if not stat.S_ISDIR(mode):
            report_missing(
                f"Invalid required directory: {relative}"
            )


# =============================================================================
# REPORTING
# =============================================================================

def build_report(
    root: Path,
    strict: bool,
    discovered_files: int,
    checked_json: int,
    checked_python: int,
    errors: list[str],
    warnings: list[str],
    exit_code: int,
) -> dict[str, Any]:
    """Build a machine-readable validation report."""

    return {
        "tool": "MedOrbits Repository Health Checker",
        "version": VERSION,
        "status": "passed" if exit_code == 0 else "failed",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "repository": str(root),
        "mode": "strict" if strict else "standard",
        "summary": {
            "files_discovered": discovered_files,
            "json_checked": checked_json,
            "python_checked": checked_python,
            "errors": len(errors),
            "warnings": len(warnings),
        },
        "errors": errors,
        "warnings": warnings,
        "exit_code": exit_code,
        "note": (
            "Static validation does not replace application "
            "tests or security audits."
        ),
    }


def print_summary(report: dict[str, Any]) -> None:
    """Print the final text validation report."""

    summary = report["summary"]

    print()
    print("=" * 64)
    print("MEDORBITS REPOSITORY HEALTH CHECK")
    print("=" * 64)

    print(f"Version:              {report['version']}")
    print(f"Timestamp:            {report['timestamp']}")
    print(f"Repository:           {report['repository']}")
    print(f"Files discovered:     {summary['files_discovered']}")
    print(f"JSON checked:         {summary['json_checked']}")
    print(f"Python checked:       {summary['python_checked']}")
    print(f"Errors:               {summary['errors']}")
    print(f"Warnings:             {summary['warnings']}")
    print(f"Strict mode:          {report['mode'].upper()}")

    print("-" * 64)

    for warning in report["warnings"]:
        print(f"[WARNING] {warning}")

    for error in report["errors"]:
        print(f"[ERROR] {error}")

    print("=" * 64)

    if report["exit_code"]:
        print("[RESULT] FAILED")
    else:
        print("[RESULT] PASSED")

        if summary["warnings"]:
            print("[NOTE] Review warnings before release.")

    print(f"[INFO] {report['note']}")


# =============================================================================
# VALIDATION ENGINE
# =============================================================================

def validate_repository(
    root: Path,
    strict: bool,
    quiet: bool,
    max_files: int,
    json_mode: bool = False,
) -> int:
    """Run read-only repository validation."""

    try:
        root = resolve_repository_root(root)

        if not is_repository_root(root):
            raise ValidationError(
                "Repository not detected. "
                "Expected a valid .git or .github entry."
            )

    except ValidationError as exc:
        if json_mode:
            print(json.dumps({
                "tool": "MedOrbits Repository Health Checker",
                "version": VERSION,
                "status": "error",
                "error": str(exc),
                "exit_code": 2,
            }, indent=2))
        else:
            print(
                f"ERROR: {exc}",
                file=sys.stderr,
            )

        return 2

    errors: list[str] = []
    warnings: list[str] = []

    discovered_files = 0
    checked_json = 0
    checked_python = 0

    truncated = False

    check_required_paths(
        root,
        strict,
        errors,
        warnings,
    )

    try:
        for path in discover_files(root):
            if discovered_files >= max_files:
                truncated = True
                break

            discovered_files += 1

            relative = path.relative_to(root)
            suffix = path.suffix.lower()

            if not quiet and not json_mode:
                print(
                    f"[CHECK] {relative.as_posix()}"
                )

            if suffix == ".json":
                checked_json += 1

                problem = validate_json(path, root)

                if problem:
                    errors.append(
                        f"Invalid JSON: "
                        f"{relative.as_posix()}: {problem}"
                    )

            elif suffix == ".py":
                checked_python += 1

                problem = validate_python(
                    path,
                    root,
                    relative,
                )

                if problem:
                    errors.append(
                        f"Invalid Python: "
                        f"{relative.as_posix()}: {problem}"
                    )

    except ValidationError as exc:
        if json_mode:
            print(json.dumps({
                "tool": "MedOrbits Repository Health Checker",
                "version": VERSION,
                "status": "error",
                "error": f"Repository scan incomplete: {exc}",
                "exit_code": 2,
            }, indent=2))
        else:
            print(
                f"ERROR: Repository scan incomplete: {exc}",
                file=sys.stderr,
            )

        return 2

    if truncated:
        message = (
            f"Maximum file limit reached ({max_files}). "
            "The repository scan is incomplete."
        )

        if strict:
            errors.append(message)
        else:
            warnings.append(message)

    exit_code = 1 if errors else 0

    report = build_report(
        root=root,
        strict=strict,
        discovered_files=discovered_files,
        checked_json=checked_json,
        checked_python=checked_python,
        errors=errors,
        warnings=warnings,
        exit_code=exit_code,
    )

    if json_mode:
        print(json.dumps(report, indent=2))
    else:
        print_summary(report)

    return exit_code


# =============================================================================
# ENTRY POINT
# =============================================================================

def main() -> int:
    """Command-line entry point."""

    args = parse_args()

    return validate_repository(
        root=args.root,
        strict=args.strict,
        quiet=args.quiet,
        max_files=args.max_files,
        json_mode=args.json,
    )


if __name__ == "__main__":
    raise SystemExit(main())
