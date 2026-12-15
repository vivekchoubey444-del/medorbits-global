#!/usr/bin/env python3
“””
MedOrbits | Python Smart-Quote Repair
Version: 2.1.0
Python: >= 3.12

Repairs typographic string delimiters in Git-tracked and untracked
Python files while preserving existing strings, comments, BOMs,
line endings and file permissions.

Usage:
    python scripts/repair-python-quotes.py
    python scripts/repair-python-quotes.py —dry-run
    python scripts/repair-python-quotes.py —check
    python scripts/repair-python-quotes.py —root .
    python scripts/repair-python-quotes.py —no-pyi
    python scripts/repair-python-quotes.py —no-backup
“””

from __future__ import annotations

import argparse
import os
import stat
import subprocess
import sys
import tempfile

from dataclasses import dataclass
from pathlib import Path, PurePosixPath
from typing import Sequence


APP_NAME = “MedOrbits Python Smart-Quote Repair”
VERSION = “2.1.0”
UTF8_BOM = b”\xef\xbb\xbf”

EXCLUDED_DIRS = {
    “.git”, “.venv”, “venv”, “env”, “node_modules”,
    “__pycache__”, “.pytest_cache”, “.mypy_cache”,
    “.ruff_cache”, “.tox”, “.nox”, “.hypothesis”,
    “dist”, “build”, “.next”, “.nuxt”, “coverage”,
    “htmlcov”, “site-packages”, “vendor”, “third_party”,
    “generated”,
}

SMART_QUOTES = {
    “\u201c”: (‘”’, “\u201d”),
    “\u2018”: (“’”, “\u2019”),
}


@dataclass
class RepairResult:
    path: Path
    source: str | None = None
    changed: bool = False
    success: bool = True
    error: str | None = None
    backup: Path | None = None
    replacements: int = 0


def log(message: str = “”) -> None:
    print(message)


def is_excluded(path: PurePosixPath) -> bool:
    return bool(EXCLUDED_DIRS.intersection(path.parts))


def find_git_root(start: Path) -> Path:
    “””Find the Git root, or use the supplied directory.”””

    try:
        result = subprocess.run(
            [“git”, “rev-parse”, “—show-toplevel”],
            cwd=start,
            capture_output=True,
            text=True,
            check=True,
            timeout=15,
        )
        return Path(result.stdout.strip()).resolve()

    except (OSError, subprocess.SubprocessError, ValueError):
        return start.resolve()


def discover_files(
    root: Path,
    include_pyi: bool = True,
) -> tuple[list[Path], str | None]:
    “””Discover tracked and untracked Python files.”””

    try:
        result = subprocess.run(
            [“git”, “ls-files”, “-co”, “—exclude-standard”, “-z”],
            cwd=root,
            capture_output=True,
            check=True,
            timeout=30,
        )

    except FileNotFoundError:
        return [], “Git executable was not found.”
    except subprocess.TimeoutExpired:
        return [], “Git file discovery timed out.”
    except subprocess.CalledProcessError as exc:
        detail = exc.stderr.decode(errors=“replace”)
        return [], f”Git discovery failed: {detail}”

    extensions = {“.py”, “.pyi”} if include_pyi else {“.py”}
    discovered: set[Path] = set()
    resolved_root = root.resolve()

    for raw in result.stdout.split(b”\0”):
        if not raw:
            continue

        relative = os.fsdecode(raw)
        relative_path = PurePosixPath(relative)

        if relative_path.suffix not in extensions:
            continue

        if is_excluded(relative_path):
            continue

        candidate = root / Path(relative)

        try:
            if candidate.is_symlink() or not candidate.is_file():
                continue

            resolved = candidate.resolve(strict=True)

            if not resolved.is_relative_to(resolved_root):
                continue

            discovered.add(candidate)

        except (OSError, RuntimeError):
            continue

    return sorted(discovered), None


def repair_source(source: str) -> tuple[str, int]:
    “””
    Repair curly quotation marks used as Python string delimiters.

    Existing ASCII strings and comments are preserved. Smart quotes
    inside existing strings are not modified.

    This is a conservative lexical repair, not a complete Python parser.
    “””

    output: list[str] = []
    index = 0
    replacements = 0
    length = len(source)

    quote: str | None = None
    closing_smart: str | None = None
    triple = False
    smart_delimiter = False

    while index < length:
        char = source[index]

        if quote is not None:
            if char == “\\”:
                output.append(char)
                index += 1

                if index < length:
                    output.append(source[index])
                    index += 1

                continue

            if smart_delimiter:
                if triple:
                    smart_close = closing_smart * 3
                    ascii_close = quote * 3

                    if source.startswith(smart_close, index):
                        output.append(ascii_close)
                        index += 3
                        replacements += 3
                        quote = closing_smart = None
                        triple = smart_delimiter = False
                        continue

                    if source.startswith(ascii_close, index):
                        output.append(ascii_close)
                        index += 3
                        quote = closing_smart = None
                        triple = smart_delimiter = False
                        continue

                elif char in (closing_smart, quote):
                    output.append(quote)
                    replacements += char != quote
                    index += 1
                    quote = closing_smart = None
                    smart_delimiter = False
                    continue

            elif triple and source.startswith(quote * 3, index):
                output.append(quote * 3)
                index += 3
                quote = None
                triple = False
                continue

            elif not triple and char == quote:
                output.append(char)
                index += 1
                quote = None
                continue

            output.append(char)
            index += 1
            continue

        if char == “#”:
            newline = source.find(“\n”, index)

            if newline == -1:
                output.append(source[index:])
                break

            output.append(source[index:newline + 1])
            index = newline + 1
            continue

        if char in (“’”, ‘”’):
            triple = source.startswith(char * 3, index)
            delimiter_length = 3 if triple else 1
            output.append(char * delimiter_length)
            index += delimiter_length
            quote = char
            smart_delimiter = False
            continue

        if char in SMART_QUOTES:
            quote, closing_smart = SMART_QUOTES[char]
            triple = source.startswith(char * 3, index)
            delimiter_length = 3 if triple else 1

            output.append(quote * delimiter_length)
            index += delimiter_length
            replacements += delimiter_length
            smart_delimiter = True
            continue

        output.append(char)
        index += 1

    return “”.join(output), replacements


def read_python_file(path: Path) -> tuple[bytes, str]:
    original = path.read_bytes()

    if b”\x00” in original:
        raise ValueError(“Binary content detected.”)

    source = original.decode(“utf-8-sig”, errors=“strict”)
    return original, source


def make_backup(path: Path, original: bytes) -> Path:
    “””Create an exclusive backup without overwriting existing files.”””

    backup = path.with_name(path.name + “.bak”)
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL

    if hasattr(os, “O_BINARY”):
        flags |= os.O_BINARY

    descriptor = os.open(
        backup,
        flags,
        stat.S_IMODE(path.stat().st_mode),
    )

    try:
        with os.fdopen(descriptor, “wb”) as stream:
            stream.write(original)
            stream.flush()
            os.fsync(stream.fileno())

    except Exception:
        backup.unlink(missing_ok=True)
        raise

    return backup


def atomic_write(
    path: Path,
    content: bytes,
    original_mode: int,
) -> None:
    “””Atomically replace a file using a same-directory temporary file.”””

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f”.{path.name}.”,
        suffix=“.tmp”,
        dir=path.parent,
    )

    temporary = Path(temporary_name)

    try:
        os.fchmod(descriptor, original_mode)

        with os.fdopen(descriptor, “wb”) as stream:
            stream.write(content)
            stream.flush()
            os.fsync(stream.fileno())

        os.replace(temporary, path)

        try:
            directory_fd = os.open(path.parent, os.O_RDONLY)
            try:
                os.fsync(directory_fd)
            finally:
                os.close(directory_fd)
        except OSError:
            pass

    finally:
        temporary.unlink(missing_ok=True)


def repair_file(
    path: Path,
    dry_run: bool = False,
    backup_enabled: bool = True,
) -> RepairResult:
    result = RepairResult(path=path)

    try:
        original, source = read_python_file(path)
        repaired, replacements = repair_source(source)

        result.source = repaired
        result.replacements = replacements
        result.changed = repaired != source

        if not result.changed:
            return result

        if dry_run:
            log(f”DRY-RUN: {path} ({replacements} replacement(s))”)
            return result

        if path.is_symlink():
            raise ValueError(“Refusing to modify a symbolic link.”)

        original_mode = stat.S_IMODE(path.stat().st_mode)

        if backup_enabled:
            result.backup = make_backup(path, original)

        output = repaired.encode(“utf-8”)

        if original.startswith(UTF8_BOM):
            output = UTF8_BOM + output

        atomic_write(path, output, original_mode)

        log(f”REPAIRED: {path} ({replacements} replacement(s))”)

        if result.backup:
            log(f”  BACKUP: {result.backup}”)

    except (OSError, UnicodeError, ValueError, RuntimeError) as exc:
        result.success = False
        result.error = str(exc)
        log(f”ERROR: {path}: {exc}”)

    return result


def validate_source(path: Path, source: str) -> SyntaxResult:
    try:
        compile(
            source,
            str(path),
            “exec”,
            dont_inherit=True,
        )
        return SyntaxResult(path, True)

    except (SyntaxError, ValueError) as exc:
        return SyntaxResult(path, False, str(exc))


@dataclass
class SyntaxResult:
    path: Path
    valid: bool
    error: str | None = None


def validate_syntax(
    files: Sequence[Path],
    repaired_sources: dict[Path, str],
) -> list[SyntaxResult]:
    “””Compile repaired source without importing or executing it.”””

    results = []

    for path in files:
        try:
            source = repaired_sources.get(path)

            if source is None:
                _, source = read_python_file(path)

            results.append(validate_source(path, source))

        except (OSError, UnicodeError, ValueError) as exc:
            results.append(
                SyntaxResult(path, False, str(exc))
            )

    return results


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=APP_NAME,
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=Path.cwd(),
        help=“Repository directory.”,
    )
    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Preview repairs without modifying files.”,
    )
    parser.add_argument(
        “—check”,
        action=“store_true”,
        help=“Return failure if smart-quote repairs are required.”,
    )
    parser.add_argument(
        “—no-backup”,
        action=“store_true”,
        help=“Disable backup creation.”,
    )
    parser.add_argument(
        “—include-pyi”,
        action=“store_true”,
        default=True,
        help=“Include Python stub files.”,
    )
    parser.add_argument(
        “—no-pyi”,
        action=“store_false”,
        dest=“include_pyi”,
        help=“Exclude Python stub files.”,
    )
    parser.add_argument(
        “—no-syntax-check”,
        action=“store_true”,
        help=“Skip syntax validation.”,
    )

    return parser.parse_args()


def main() -> int:
    args = parse_arguments()
    requested_root = args.root.expanduser().resolve()

    if not requested_root.is_dir():
        log(f”ERROR: Directory not found: {requested_root}”)
        return 2

    root = find_git_root(requested_root)
    dry_run = args.dry_run or args.check

    log(“=“ * 60)
    log(f”{APP_NAME} v{VERSION}”)
    log(“=“ * 60)
    log(f”Repository: {root}”)
    log(f”Mode: {‘CHECK’ if args.check else ‘DRY-RUN’ if dry_run else ‘REPAIR’}”)
    log(f”Backups: {‘disabled’ if args.no_backup else ‘enabled’}”)
    log()

    files, error = discover_files(
        root,
        include_pyi=args.include_pyi,
    )

    if error:
        log(f”ERROR: {error}”)
        return 2

    if not files:
        log(“No eligible Python files found.”)
        return 0

    repaired_sources: dict[Path, str] = {}
    changed_count = 0
    repaired_count = 0
    replacement_count = 0
    failure_count = 0

    log(f”Files discovered: {len(files)}”)
    log()

    for path in files:
        result = repair_file(
            path,
            dry_run=dry_run,
            backup_enabled=not args.no_backup,
        )

        if result.changed:
            changed_count += 1
            replacement_count += result.replacements

        if result.changed and result.success and not dry_run:
            repaired_count += 1

        if not result.success:
            failure_count += 1

        if result.success and result.source is not None:
            repaired_sources[path] = result.source

    log()
    log(“-“ * 60)
    log(“REPAIR SUMMARY”)
    log(“-“ * 60)
    log(f”Files scanned:       {len(files)}”)
    log(f”Files requiring fix: {changed_count}”)
    log(f”Files repaired:      {repaired_count}”)
    log(f”Quote replacements:  {replacement_count}”)
    log(f”Repair failures:     {failure_count}”)

    if failure_count:
        log(“Repair failed. Review the errors above.”)
        return 2

    if args.check and changed_count:
        log(“CHECK FAILED: Smart-quote repairs are required.”)
        return 1

    if args.no_syntax_check:
        log(“Syntax validation skipped.”)
        return 0

    log()
    log(“-“ * 60)
    log(“PYTHON SYNTAX VALIDATION”)
    log(“-“ * 60)

    syntax_results = validate_syntax(
        files,
        repaired_sources,
    )

    syntax_errors = [
        item for item in syntax_results
        if not item.valid
    ]

    for item in syntax_errors:
        log(f”SYNTAX ERROR: {item.path}”)
        log(f”  {item.error}”)

    log(f”Files checked: {len(syntax_results)}”)
    log(f”Syntax errors: {len(syntax_errors)}”)

    if syntax_errors:
        log(“VALIDATION FAILED.”)
        return 1

    log(“SUCCESS: Python syntax validation passed.”)

    if dry_run:
        log(“DRY-RUN completed. No files were modified.”)
    else:
        log(“Repair operation completed.”)

    return 0


if __name__ == “__main__”:
    raise SystemExit(main())
