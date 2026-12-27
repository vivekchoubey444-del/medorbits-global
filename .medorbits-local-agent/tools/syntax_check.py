#!/usr/bin/env python3
"""
===============================================================================
MEDORBITS GLOBAL
File: local-agent/scripts/validate-syntax-json.py
Version: 1.4.0

PURPOSE
    Validate Python syntax and JSON files without executing project code.

RUNTIME
    Python 3.10+
    Standard library only.

FEATURES
    - Python AST syntax validation.
    - Strict JSON parsing.
    - Duplicate JSON key detection.
    - UTF-8 validation.
    - Bounded individual file reads.
    - Bounded cumulative read size.
    - Repository-root-aware scanning.
    - Symbolic-link rejection.
    - Structured JSON reporting.
    - File-extension and error analytics.
    - Explicit incomplete-scan reporting.
    - Optional timestamped JSON reports.

SAFETY
    - Does not execute Python source code.
    - Does not execute JavaScript or shell commands.
    - Does not execute other project source code.
    - Enforces individual and cumulative read limits.
    - Does not modify project source files.
    - Generates reports only when explicitly requested.
    - Does not overwrite existing reports.

LIMITATIONS
    - AST parsing checks syntax, not runtime correctness.
    - JSON validation does not validate application-specific schemas.
    - Filesystem checks cannot eliminate all concurrent filesystem races.
===============================================================================
"""

from __future__ import annotations

import argparse
import ast
import json
import os
import stat
import sys
import tempfile

from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Sequence


# =============================================================================
# VERSION AND DEFAULTS
# =============================================================================

VERSION = "1.4.0"

DEFAULT_MAX_FILES = 10_000
DEFAULT_MAX_FILE_BYTES = 2_000_000
DEFAULT_MAX_TOTAL_BYTES = 50_000_000
DEFAULT_MAX_ERRORS = 1_000

MAX_FILES_LIMIT = 100_000
MAX_FILE_BYTES_LIMIT = 10_000_000
MAX_TOTAL_BYTES_LIMIT = 500_000_000
MAX_ERRORS_LIMIT = 10_000

DEFAULT_REPORT_DIR = ".local-agent/reports"

READ_CHUNK_SIZE = 65_536

SUPPORTED_EXTENSIONS = {
    ".py",
    ".json",
}

IGNORED_DIRECTORIES = {
    ".git",
    ".hg",
    ".svn",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".venv",
    "venv",
    "node_modules",
}


# =============================================================================
# EXCEPTIONS
# =============================================================================

class SyntaxCheckError(RuntimeError):
    """Raised when a syntax-check operation cannot safely continue."""


# =============================================================================
# VALIDATION HELPERS
# =============================================================================

def validate_limit(
    name: str,
    value: int,
    minimum: int,
    maximum: int,
) -> None:
    """Validate a numeric configuration limit."""

    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError(f"{name} must be an integer")

    if not minimum <= value <= maximum:
        raise ValueError(
            f"{name} must be between {minimum} and {maximum}"
        )


def resolve_root(root_path: str | Path) -> Path:
    """Resolve and validate an existing repository directory."""

    try:
        supplied = Path(root_path).expanduser()

        if supplied.is_symlink():
            raise SyntaxCheckError(
                "Symbolic-link repository roots are not permitted."
            )

        root = supplied.resolve(strict=True)

        if not root.is_dir():
            raise SyntaxCheckError(
                "Repository root must be an existing directory."
            )

        return root

    except SyntaxCheckError:
        raise

    except (OSError, RuntimeError, ValueError, TypeError) as exc:
        raise SyntaxCheckError(
            f"Cannot resolve repository root: {exc}"
        ) from exc


def ensure_inside_root(
    target: Path,
    root: Path,
) -> None:
    """Reject paths outside the repository root."""

    try:
        target.relative_to(root)

    except ValueError as exc:
        raise SyntaxCheckError(
            "Path is outside the repository root."
        ) from exc


def reject_symlink_components(
    target: Path,
    root: Path,
) -> None:
    """Reject existing symbolic-link components below the repository root."""

    ensure_inside_root(target, root)

    current = root

    for component in target.relative_to(root).parts:
        current = current / component

        try:
            metadata = current.lstat()

        except FileNotFoundError:
            continue

        except OSError as exc:
            raise SyntaxCheckError(
                f"Cannot inspect filesystem path: {exc}"
            ) from exc

        if stat.S_ISLNK(metadata.st_mode):
            raise SyntaxCheckError(
                f"Symbolic-link paths are not permitted: {current}"
            )


# =============================================================================
# STRICT JSON HELPERS
# =============================================================================

def reject_json_constant(value: str) -> None:
    """Reject non-standard JSON constants such as NaN and Infinity."""

    raise ValueError(
        f"Non-standard JSON constant is not permitted: {value}"
    )


def reject_duplicate_json_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    """Reject duplicate keys in JSON objects."""

    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(
                f"Duplicate JSON object key: {key!r}"
            )

        result[key] = value

    return result


# =============================================================================
# REPOSITORY DISCOVERY
# =============================================================================

def iter_repository_files(root: Path):
    """
    Yield regular repository files in deterministic order.

    Symbolic-link directories and files are not followed.
    Ignored generated directories are excluded.
    """

    def handle_walk_error(error: OSError) -> None:
        raise SyntaxCheckError(
            f"Repository traversal failed: {error}"
        )

    for current, directories, filenames in os.walk(
        root,
        topdown=True,
        followlinks=False,
        onerror=handle_walk_error,
    ):
        current_path = Path(current)

        directories[:] = sorted(
            directory
            for directory in directories
            if directory not in IGNORED_DIRECTORIES
            and not (current_path / directory).is_symlink()
        )

        for filename in sorted(filenames):
            path = current_path / filename

            try:
                metadata = path.lstat()

            except OSError as exc:
                raise SyntaxCheckError(
                    f"Cannot inspect repository file: {exc}"
                ) from exc

            if stat.S_ISLNK(metadata.st_mode):
                continue

            if not stat.S_ISREG(metadata.st_mode):
                continue

            yield path


# =============================================================================
# BOUNDED FILE READING
# =============================================================================

def read_bounded_file(
    path: Path,
    max_bytes: int,
) -> bytes:
    """
    Read a regular file using a bounded file descriptor.

    Uses O_NOFOLLOW where supported to reject a final-component
    symbolic link at open time.
    """

    validate_limit(
        "max_bytes",
        max_bytes,
        1,
        MAX_FILE_BYTES_LIMIT,
    )

    flags = os.O_RDONLY

    if hasattr(os, "O_NOFOLLOW"):
        flags |= os.O_NOFOLLOW

    descriptor: int | None = None
    data = b""
    read_error: BaseException | None = None

    try:
        descriptor = os.open(path, flags)

        metadata = os.fstat(descriptor)

        if not stat.S_ISREG(metadata.st_mode):
            raise SyntaxCheckError(
                "Target is not a regular file."
            )

        if metadata.st_size > max_bytes:
            raise SyntaxCheckError(
                f"File exceeds the {max_bytes}-byte limit."
            )

        chunks: list[bytes] = []
        total = 0

        while True:
            remaining = max_bytes - total

            chunk = os.read(
                descriptor,
                min(READ_CHUNK_SIZE, remaining + 1),
            )

            if not chunk:
                break

            total += len(chunk)

            if total > max_bytes:
                raise SyntaxCheckError(
                    f"File exceeds the {max_bytes}-byte limit."
                )

            chunks.append(chunk)

        data = b"".join(chunks)

    except SyntaxCheckError as exc:
        read_error = exc

    except OSError as exc:
        read_error = SyntaxCheckError(
            f"Cannot safely read file: {exc}"
        )

    finally:
        if descriptor is not None:
            try:
                os.close(descriptor)

            except OSError as exc:
                if read_error is None:
                    read_error = SyntaxCheckError(
                        f"Cannot close file descriptor: {exc}"
                    )

    if read_error is not None:
        raise read_error

    return data


# =============================================================================
# SOURCE VALIDATION
# =============================================================================

def check_python(
    source: str,
    filename: str,
) -> None:
    """Parse Python source without executing it."""

    try:
        ast.parse(
            source,
            filename=filename,
            mode="exec",
            type_comments=True,
        )

    except SyntaxError as exc:
        location = (
            f"line {exc.lineno}, column {exc.offset}"
            if exc.lineno is not None
            else "unknown location"
        )

        raise SyntaxCheckError(
            f"Python syntax error at {location}: {exc.msg}"
        ) from exc

    except (ValueError, TypeError, RecursionError, MemoryError) as exc:
        raise SyntaxCheckError(
            f"Python source could not be parsed: {exc}"
        ) from exc


def check_json(
    source: str,
    filename: str,
) -> None:
    """Parse strict JSON and reject duplicate object keys."""

    try:
        json.loads(
            source,
            parse_constant=reject_json_constant,
            object_pairs_hook=reject_duplicate_json_keys,
        )

    except json.JSONDecodeError as exc:
        raise SyntaxCheckError(
            f"JSON syntax error at line {exc.lineno}, "
            f"column {exc.colno}: {exc.msg}"
        ) from exc

    except (ValueError, RecursionError, MemoryError) as exc:
        raise SyntaxCheckError(
            f"JSON parsing failed: {exc}"
        ) from exc


def validate_source(
    path: Path,
    relative_path: str,
    max_bytes: int,
) -> int:
    """
    Read and validate one supported file.

    Returns the number of bytes read.

    Parsing failures occur after reading, so callers must still account
    for the returned byte count when reading and parsing are separated.
    """

    raw = read_bounded_file(
        path,
        max_bytes,
    )

    try:
        source = raw.decode(
            "utf-8",
            errors="strict",
        )

    except UnicodeDecodeError as exc:
        raise SyntaxCheckError(
            f"Invalid UTF-8 encoding at byte position {exc.start}."
        ) from exc

    suffix = path.suffix.lower()

    if suffix == ".py":
        check_python(source, relative_path)

    elif suffix == ".json":
        check_json(source, relative_path)

    else:
        raise SyntaxCheckError(
            f"Unsupported file extension: {suffix}"
        )

    return len(raw)


def read_and_validate_source(
    path: Path,
    relative_path: str,
    max_bytes: int,
) -> tuple[int, str | None]:
    """
    Read a file and return its byte count and optional validation error.

    The byte count is retained even when decoding or parsing fails.
    """

    raw = read_bounded_file(
        path,
        max_bytes,
    )

    try:
        source = raw.decode(
            "utf-8",
            errors="strict",
        )

    except UnicodeDecodeError as exc:
        return (
            len(raw),
            f"Invalid UTF-8 encoding at byte position {exc.start}.",
        )

    try:
        suffix = path.suffix.lower()

        if suffix == ".py":
            check_python(source, relative_path)

        elif suffix == ".json":
            check_json(source, relative_path)

        else:
            return (
                len(raw),
                f"Unsupported file extension: {suffix}",
            )

    except SyntaxCheckError as exc:
        return len(raw), str(exc)

    return len(raw), None


# =============================================================================
# ERROR ANALYTICS
# =============================================================================

def build_check_analytics(
    errors: list[dict[str, str]],
    files_checked: int,
    python_files_checked: int,
    json_files_checked: int,
    files_skipped: int,
    total_bytes_read: int,
) -> dict[str, Any]:
    """Build validation statistics without reading files again."""

    error_types: Counter[str] = Counter()

    for item in errors:
        message = item.get("message", "")

        if "Python syntax error" in message:
            category = "python_syntax"

        elif "Duplicate JSON object key" in message:
            category = "json_duplicate_key"

        elif "JSON syntax error" in message:
            category = "json_syntax"

        elif "Invalid UTF-8" in message:
            category = "encoding"

        elif "exceeds the" in message:
            category = "file_size"

        elif "Non-standard JSON constant" in message:
            category = "json_nonstandard_constant"

        else:
            category = "other"

        error_types[category] += 1

    return {
        "files_checked": files_checked,
        "python_files_checked": python_files_checked,
        "json_files_checked": json_files_checked,
        "files_skipped": files_skipped,
        "total_bytes_read": total_bytes_read,
        "total_size_mb": round(
            total_bytes_read / (1024 * 1024),
            2,
        ),
        "error_categories": dict(
            sorted(error_types.items())
        ),
    }


# =============================================================================
# AUDIT ENGINE
# =============================================================================

def run_checks(
    root_path: str | Path,
    *,
    max_files: int = DEFAULT_MAX_FILES,
    max_file_bytes: int = DEFAULT_MAX_FILE_BYTES,
    max_total_bytes: int = DEFAULT_MAX_TOTAL_BYTES,
    max_errors: int = DEFAULT_MAX_ERRORS,
) -> dict[str, Any]:
    """
    Validate Python and JSON files in a repository.

    max_files counts all regular files encountered, not only supported
    Python and JSON files.
    """

    validate_limit(
        "max_files",
        max_files,
        1,
        MAX_FILES_LIMIT,
    )

    validate_limit(
        "max_file_bytes",
        max_file_bytes,
        1,
        MAX_FILE_BYTES_LIMIT,
    )

    validate_limit(
        "max_total_bytes",
        max_total_bytes,
        1,
        MAX_TOTAL_BYTES_LIMIT,
    )

    validate_limit(
        "max_errors",
        max_errors,
        1,
        MAX_ERRORS_LIMIT,
    )

    root = resolve_root(root_path)

    files_seen = 0
    files_checked = 0
    python_files_checked = 0
    json_files_checked = 0
    files_skipped = 0
    total_bytes_read = 0

    errors: list[dict[str, str]] = []

    files_truncated = False
    bytes_truncated = False
    errors_truncated = False
    traversal_errors: list[str] = []

    iterator = iter_repository_files(root)

    while True:
        if files_seen >= max_files:
            try:
                next(iterator)
                files_truncated = True

            except StopIteration:
                pass

            except SyntaxCheckError as exc:
                traversal_errors.append(str(exc))

            break

        try:
            path = next(iterator)

        except StopIteration:
            break

        except SyntaxCheckError as exc:
            traversal_errors.append(str(exc))
            break

        files_seen += 1

        suffix = path.suffix.lower()

        if suffix not in SUPPORTED_EXTENSIONS:
            continue

        relative_path = path.relative_to(root).as_posix()

        remaining_bytes = max_total_bytes - total_bytes_read

        if remaining_bytes <= 0:
            bytes_truncated = True
            break

        effective_file_limit = min(
            max_file_bytes,
            remaining_bytes,
        )

        try:
            metadata = path.lstat()

            if not stat.S_ISREG(metadata.st_mode):
                files_skipped += 1
                continue

            if metadata.st_size > max_file_bytes:
                files_skipped += 1
                continue

            if metadata.st_size > effective_file_limit:
                files_skipped += 1
                bytes_truncated = True
                break

            reject_symlink_components(path, root)

            bytes_read, validation_error = read_and_validate_source(
                path,
                relative_path,
                effective_file_limit,
            )

            total_bytes_read += bytes_read
            files_checked += 1

            if suffix == ".py":
                python_files_checked += 1

            elif suffix == ".json":
                json_files_checked += 1

            if validation_error is not None:
                if len(errors) < max_errors:
                    errors.append({
                        "path": relative_path,
                        "message": validation_error,
                    })

                else:
                    errors_truncated = True
                    break

        except SyntaxCheckError as exc:
            message = str(exc)

            if "byte limit" in message:
                files_skipped += 1

                if effective_file_limit < max_file_bytes:
                    bytes_truncated = True
                    break

            else:
                files_skipped += 1

                if len(errors) < max_errors:
                    errors.append({
                        "path": relative_path,
                        "message": message,
                    })

                else:
                    errors_truncated = True
                    break

        except OSError as exc:
            files_skipped += 1

            if len(errors) < max_errors:
                errors.append({
                    "path": relative_path,
                    "message": f"Filesystem access error: {exc}",
                })

            else:
                errors_truncated = True
                break

        if total_bytes_read >= max_total_bytes:
            bytes_truncated = True
            break

    complete = not (
        files_truncated
        or bytes_truncated
        or errors_truncated
        or files_skipped > 0
        or traversal_errors
    )

    analytics = build_check_analytics(
        errors,
        files_checked,
        python_files_checked,
        json_files_checked,
        files_skipped,
        total_bytes_read,
    )

    return {
        "version": VERSION,
        "root": str(root),
        "generated_at": datetime.now(
            timezone.utc
        ).isoformat(),
        "complete": complete,
        "valid": complete and len(errors) == 0,
        "files_seen": files_seen,
        "files_checked": files_checked,
        "python_files_checked": python_files_checked,
        "json_files_checked": json_files_checked,
        "files_skipped": files_skipped,
        "total_bytes_read": total_bytes_read,
        "limits": {
            "max_files": max_files,
            "max_file_bytes": max_file_bytes,
            "max_total_bytes": max_total_bytes,
            "max_errors": max_errors,
        },
        "truncated": {
            "files": files_truncated,
            "bytes": bytes_truncated,
            "errors": errors_truncated,
        },
        "traversal_errors": traversal_errors,
        "error_count": len(errors),
        "analytics": analytics,
        "errors": errors,
        "safety": {
            "project_code_executed": False,
            "source_files_modified": False,
            "source_files_deleted": False,
        },
        "note": (
            "Python files were parsed using ast.parse. JSON files were "
            "parsed using strict JSON parsing with duplicate-key "
            "detection. No project source code was executed."
        ),
    }


# =============================================================================
# ATOMIC REPORT WRITING
# =============================================================================

def validate_report_directory(
    report_dir: str | Path,
) -> Path:
    """Validate a repository-relative report directory."""

    try:
        relative = Path(report_dir)

        if relative.is_absolute() or not relative.parts:
            raise SyntaxCheckError(
                "Report directory must be a non-empty relative path."
            )

        if any(part in {".", ".."} for part in relative.parts):
            raise SyntaxCheckError(
                "Report directory cannot contain traversal components."
            )

        return relative

    except SyntaxCheckError:
        raise

    except (OSError, RuntimeError, ValueError, TypeError) as exc:
        raise SyntaxCheckError(
            f"Invalid report directory: {exc}"
        ) from exc


def write_report_atomic(
    root: Path,
    relative_path: str | Path,
    data: dict[str, Any],
) -> Path:
    """Create a JSON report without overwriting an existing file."""

    root = resolve_root(root)

    relative = Path(relative_path)

    if relative.is_absolute() or not relative.parts:
        raise SyntaxCheckError(
            "Report path must be a non-empty relative path."
        )

    if any(part in {".", ".."} for part in relative.parts):
        raise SyntaxCheckError(
            "Report path contains invalid traversal components."
        )

    target = root / relative

    ensure_inside_root(target, root)
    reject_symlink_components(target, root)

    try:
        target.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

    except OSError as exc:
        raise SyntaxCheckError(
            f"Cannot create report directory: {exc}"
        ) from exc

    reject_symlink_components(target, root)

    try:
        resolved_parent = target.parent.resolve(strict=True)
        resolved_parent.relative_to(root)

    except (OSError, RuntimeError, ValueError) as exc:
        raise SyntaxCheckError(
            "Report directory is outside the repository root."
        ) from exc

    if not resolved_parent.is_dir():
        raise SyntaxCheckError(
            "Report parent is not a directory."
        )

    if target.exists() or target.is_symlink():
        raise SyntaxCheckError(
            "Report already exists; overwriting is prohibited."
        )

    try:
        content = json.dumps(
            data,
            ensure_ascii=False,
            indent=2,
            allow_nan=False,
        ) + "\n"

        encoded = content.encode("utf-8")

    except (TypeError, ValueError, RecursionError) as exc:
        raise SyntaxCheckError(
            f"Cannot serialize validation report: {exc}"
        ) from exc

    temporary_name: str | None = None

    try:
        with tempfile.NamedTemporaryFile(
            mode="wb",
            dir=resolved_parent,
            prefix=".syntax-validation.",
            suffix=".tmp",
            delete=False,
        ) as stream:
            temporary_name = stream.name

            stream.write(encoded)
            stream.flush()
            os.fsync(stream.fileno())

        reject_symlink_components(target, root)

        try:
            os.link(
                temporary_name,
                target,
            )

        except FileExistsError as exc:
            raise SyntaxCheckError(
                "Report already exists; it was not overwritten."
            ) from exc

        except OSError as exc:
            raise SyntaxCheckError(
                "Cannot publish report atomically. "
                "The filesystem may not support hard links: "
                f"{exc}"
            ) from exc

        try:
            os.unlink(temporary_name)
            temporary_name = None

        except OSError as exc:
            raise SyntaxCheckError(
                f"Report was created, but temporary cleanup failed: {exc}"
            ) from exc

        return target

    except SyntaxCheckError:
        raise

    except OSError as exc:
        raise SyntaxCheckError(
            f"Cannot write validation report: {exc}"
        ) from exc

    finally:
        if temporary_name is not None:
            try:
                Path(temporary_name).unlink(missing_ok=True)

            except OSError:
                pass


def generate_validation_report(
    root: Path,
    result: dict[str, Any],
    *,
    report_dir: str = DEFAULT_REPORT_DIR,
) -> Path:
    """Generate a timestamped JSON syntax-validation report."""

    root = resolve_root(root)
    relative_dir = validate_report_directory(report_dir)

    timestamp = datetime.now(timezone.utc).strftime(
        "%Y%m%dT%H%M%SZ"
    )

    filename = (
        f"syntax-validation-{timestamp}-{os.getpid()}.json"
    )

    report = {
        "report_type": "syntax-json-validation",
        "version": VERSION,
        "generated_at": datetime.now(
            timezone.utc
        ).isoformat(),
        "repository_root": str(root),
        "validation": result,
        "report_safety": {
            "project_code_executed": False,
            "source_files_modified": False,
            "source_files_deleted": False,
            "existing_reports_overwritten": False,
        },
    }

    return write_report_atomic(
        root,
        relative_dir / filename,
        report,
    )


# =============================================================================
# TERMINAL REPORT
# =============================================================================

def format_text_report(
    result: dict[str, Any],
) -> str:
    """Format syntax-check results for terminal output."""

    analytics = result["analytics"]

    lines = [
        f"MedOrbits Syntax Check {result['version']}",
        f"Repository: {result['root']}",
        f"Complete: {'YES' if result['complete'] else 'NO'}",
        f"Valid: {'YES' if result['valid'] else 'NO'}",
        f"Files encountered: {result['files_seen']}",
        f"Files checked: {result['files_checked']}",
        f"Python files checked: {result['python_files_checked']}",
        f"JSON files checked: {result['json_files_checked']}",
        f"Files skipped: {result['files_skipped']}",
        f"Bytes read: {result['total_bytes_read']}",
        f"Errors: {result['error_count']}",
        "",
        "Error analytics:",
    ]

    if analytics["error_categories"]:
        for category, count in analytics["error_categories"].items():
            lines.append(f"  {category}: {count}")

    else:
        lines.append("  No errors recorded.")

    lines.extend([
        "",
        "Results:",
    ])

    if result["errors"]:
        for item in result["errors"]:
            lines.append(
                f"ERROR: {item['path']}: {item['message']}"
            )

    elif result["complete"]:
        lines.append(
            "No Python syntax or JSON parsing errors detected."
        )

    else:
        lines.append(
            "No parsing errors were recorded, but the scan was incomplete."
        )

    if result["traversal_errors"]:
        lines.extend([
            "",
            "Traversal errors:",
        ])

        for error in result["traversal_errors"]:
            lines.append(f"  {error}")

    if not result["complete"]:
        lines.extend([
            "",
            "WARNING: One or more scan limits were reached, "
            "or files could not be checked.",
        ])

    lines.extend([
        "",
        result["note"],
    ])

    return "\n".join(lines)


# =============================================================================
# ARGUMENT PARSER
# =============================================================================

def build_parser() -> argparse.ArgumentParser:
    """Build the command-line argument parser."""

    parser = argparse.ArgumentParser(
        description=__doc__,
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        "root",
        nargs="?",
        default=".",
        help="Repository root directory.",
    )

    parser.add_argument(
        "--max-files",
        type=int,
        default=DEFAULT_MAX_FILES,
        help="Maximum total repository files to encounter.",
    )

    parser.add_argument(
        "--max-file-bytes",
        type=int,
        default=DEFAULT_MAX_FILE_BYTES,
        help="Maximum bytes to read from an individual file.",
    )

    parser.add_argument(
        "--max-total-bytes",
        type=int,
        default=DEFAULT_MAX_TOTAL_BYTES,
        help="Maximum cumulative bytes read.",
    )

    parser.add_argument(
        "--max-errors",
        type=int,
        default=DEFAULT_MAX_ERRORS,
        help="Maximum validation errors to retain.",
    )

    parser.add_argument(
        "--json",
        action="store_true",
        help="Print machine-readable JSON results.",
    )

    parser.add_argument(
        "--auto-report",
        action="store_true",
        help="Generate a timestamped JSON validation report.",
    )

    parser.add_argument(
        "--report-dir",
        default=DEFAULT_REPORT_DIR,
        help="Repository-relative directory for generated reports.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"%(prog)s {VERSION}",
    )

    return parser


# =============================================================================
# APPLICATION ENTRY POINT
# =============================================================================

def main(
    argv: Sequence[str] | None = None,
) -> int:
    """Run the repository syntax checker."""

    parser = build_parser()
    args = parser.parse_args(argv)

    try:
        result = run_checks(
            args.root,
            max_files=args.max_files,
            max_file_bytes=args.max_file_bytes,
            max_total_bytes=args.max_total_bytes,
            max_errors=args.max_errors,
        )

        report_path: Path | None = None

        if args.auto_report:
            report_path = generate_validation_report(
                Path(result["root"]),
                result,
                report_dir=args.report_dir,
            )

        if args.json:
            output = dict(result)

            if report_path is not None:
                output["report_path"] = (
                    report_path.relative_to(
                        Path(result["root"])
                    ).as_posix()
                )

            print(
                json.dumps(
                    output,
                    indent=2,
                    ensure_ascii=False,
                    allow_nan=False,
                )
            )

        else:
            print(format_text_report(result))

            if report_path is not None:
                relative_report = report_path.relative_to(
                    Path(result["root"])
                ).as_posix()

                print(
                    f"\nValidation report created: {relative_report}"
                )

        if result["error_count"] > 0:
            return 1

        if not result["complete"]:
            return 2

        return 0

    except (
        SyntaxCheckError,
        OSError,
        ValueError,
        TypeError,
    ) as exc:
        print(
            f"ERROR: {exc}",
            file=sys.stderr,
        )

        return 2


# =============================================================================
# PUBLIC API
# =============================================================================

__all__ = [
    "VERSION",
    "SUPPORTED_EXTENSIONS",
    "SyntaxCheckError",
    "validate_limit",
    "resolve_root",
    "ensure_inside_root",
    "reject_symlink_components",
    "reject_json_constant",
    "reject_duplicate_json_keys",
    "iter_repository_files",
    "read_bounded_file",
    "check_python",
    "check_json",
    "validate_source",
    "read_and_validate_source",
    "build_check_analytics",
    "run_checks",
    "validate_report_directory",
    "write_report_atomic",
    "generate_validation_report",
    "format_text_report",
    "build_parser",
    "main",
]


if __name__ == "__main__":
    raise SystemExit(main())
