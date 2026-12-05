
#!/usr/bin/env python3
"""
MedOrbits Local Agent — Syntax and JSON Validator

Check Python syntax and JSON files without executing project code.

Python 3.10+
Standard-library only.

Features:
- Python AST syntax validation.
- Strict JSON parsing.
- UTF-8 validation.
- Bounded individual file reads.
- Bounded cumulative read size.
- Repository-root-aware scanning.
- Structured JSON reporting.
- Explicit incomplete-scan reporting.

This utility does not execute Python, JavaScript, shell commands,
or any other project source code.
"""

from __future__ import annotations

import argparse
import ast
import json
import os
import stat
import sys

from pathlib import Path
from typing import Any, Sequence


VERSION = "1.2.0"

DEFAULT_MAX_FILES = 10_000
DEFAULT_MAX_FILE_BYTES = 2_000_000
DEFAULT_MAX_TOTAL_BYTES = 50_000_000
DEFAULT_MAX_ERRORS = 1_000

MAX_FILES_LIMIT = 100_000
MAX_FILE_BYTES_LIMIT = 10_000_000
MAX_TOTAL_BYTES_LIMIT = 500_000_000
MAX_ERRORS_LIMIT = 10_000

SUPPORTED_EXTENSIONS = {
    ".py",
    ".json",
}


class SyntaxCheckError(RuntimeError):
    """Raised when a syntax-check operation cannot safely continue."""


# Support both:
#   python tools/syntax_check.py
#   python -m tools.syntax_check
try:
    from .repository_manager import (
        RepositoryError,
        iter_files,
        resolve_root,
    )
except ImportError:
    try:
        from repository_manager import (
            RepositoryError,
            iter_files,
            resolve_root,
        )
    except ImportError as exc:
        raise ImportError(
            "Cannot import repository_manager.py. "
            "Ensure it exists in the tools directory."
        ) from exc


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


def reject_json_constant(value: str) -> None:
    """Reject non-standard JSON constants such as NaN and Infinity."""
    raise ValueError(
        f"Non-standard JSON constant is not permitted: {value}"
    )


def read_bounded_file(
    path: Path,
    max_bytes: int,
) -> bytes:
    """
    Read a regular file using a bounded file descriptor.

    Rejects final-component symlinks where O_NOFOLLOW is available.
    """
    validate_limit(
        "max_bytes",
        max_bytes,
        0,
        MAX_FILE_BYTES_LIMIT,
    )

    flags = os.O_RDONLY

    if hasattr(os, "O_NOFOLLOW"):
        flags |= os.O_NOFOLLOW

    descriptor: int | None = None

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
                min(65_536, remaining + 1),
            )

            if not chunk:
                break

            total += len(chunk)

            if total > max_bytes:
                raise SyntaxCheckError(
                    f"File exceeds the {max_bytes}-byte limit."
                )

            chunks.append(chunk)

        return b"".join(chunks)

    except SyntaxCheckError:
        raise
    except OSError as exc:
        raise SyntaxCheckError(
            f"Cannot safely read file: {exc}"
        ) from exc
    finally:
        if descriptor is not None:
            os.close(descriptor)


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
    """Parse strict JSON without evaluating application code."""
    try:
        json.loads(
            source,
            parse_constant=reject_json_constant,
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
    """
    raw = read_bounded_file(path, max_bytes)

    try:
        source = raw.decode("utf-8", errors="strict")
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

    max_files limits all regular files encountered by the repository
    iterator, not just Python and JSON files.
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
    files_skipped = 0
    total_bytes_read = 0

    errors: list[dict[str, str]] = []

    files_truncated = False
    bytes_truncated = False
    errors_truncated = False

    iterator = iter(iter_files(root))

    while True:
        # Check the file limit before retrieving another entry.
        if files_seen >= max_files:
            try:
                next(iterator)
                files_truncated = True
            except StopIteration:
                pass
            break

        try:
            path = next(iterator)
        except StopIteration:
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
            bytes_read = validate_source(
                path,
                relative_path,
                effective_file_limit,
            )

            total_bytes_read += bytes_read
            files_checked += 1

        except SyntaxCheckError as exc:
            message = str(exc)

            if "exceeds the" in message and "byte limit" in message:
                files_skipped += 1

                # A per-file limit violation does not necessarily
                # exhaust the cumulative budget.
                if effective_file_limit < max_file_bytes:
                    bytes_truncated = True

            else:
                files_checked += 1

                if len(errors) < max_errors:
                    errors.append({
                        "path": relative_path,
                        "message": message,
                    })
                else:
                    errors_truncated = True
                    break

        if total_bytes_read >= max_total_bytes:
            # The scan cannot continue without exceeding its budget.
            bytes_truncated = True
            break

    complete = not (
        files_truncated
        or bytes_truncated
        or errors_truncated
        or files_skipped > 0
    )

    return {
        "version": VERSION,
        "root": str(root),
        "complete": complete,
        "valid": complete and len(errors) == 0,
        "files_seen": files_seen,
        "files_checked": files_checked,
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
        "error_count": len(errors),
        "errors": errors,
        "note": (
            "Python files were parsed using ast.parse. JSON files were "
            "parsed using strict JSON parsing. No project source code "
            "was executed."
        ),
    }


def format_text_report(result: dict[str, Any]) -> str:
    """Format syntax-check results for terminal output."""
    lines = [
        f"MedOrbits Syntax Check {result['version']}",
        f"Repository: {result['root']}",
        f"Complete: {'YES' if result['complete'] else 'NO'}",
        f"Valid: {'YES' if result['valid'] else 'NO'}",
        f"Files encountered: {result['files_seen']}",
        f"Files checked: {result['files_checked']}",
        f"Files skipped: {result['files_skipped']}",
        f"Bytes read: {result['total_bytes_read']}",
        f"Errors: {result['error_count']}",
        "",
        "Results:",
    ]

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
        "—max-files",
        type=int,
        default=DEFAULT_MAX_FILES,
        help="Maximum total repository files to encounter.",
    )

    parser.add_argument(
        "—max-file-bytes",
        type=int,
        default=DEFAULT_MAX_FILE_BYTES,
        help="Maximum bytes to read from an individual file.",
    )

    parser.add_argument(
        "—max-total-bytes",
        type=int,
        default=DEFAULT_MAX_TOTAL_BYTES,
        help="Maximum cumulative bytes read.",
    )

    parser.add_argument(
        "—max-errors",
        type=int,
        default=DEFAULT_MAX_ERRORS,
        help="Maximum validation errors to retain.",
    )

    parser.add_argument(
        "—json",
        action="store_true",
        help="Print machine-readable JSON results.",
    )

    parser.add_argument(
        "—version",
        action="version",
        version=f"%(prog)s {VERSION}",
    )

    return parser


def main(argv: Sequence[str] | None = None) -> int:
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

        if args.json:
            print(
                json.dumps(
                    result,
                    indent=2,
                    ensure_ascii=False,
                    allow_nan=False,
                )
            )
        else:
            print(format_text_report(result))

        if result["error_count"] > 0:
            return 1

        if not result["complete"]:
            return 2

        return 0

    except (
        RepositoryError,
        SyntaxCheckError,
        OSError,
        ValueError,
    ) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2


__all__ = [
    "VERSION",
    "SUPPORTED_EXTENSIONS",
    "SyntaxCheckError",
    "validate_limit",
    "reject_json_constant",
    "read_bounded_file",
    "check_python",
    "check_json",
    "validate_source",
    "run_checks",
    "format_text_report",
    "build_parser",
    "main",
]


if __name__ == "__main__":
    raise SystemExit(main())
