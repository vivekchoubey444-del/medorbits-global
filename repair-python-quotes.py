#!/usr/bin/env python3
“””
MedOrbits — Advanced Python Smart-Quote Repair
================================================

Purpose:
    Detect and repair typographic quotation marks used as Python
    string delimiters across a Git repository.

Features:
    - Git-aware discovery of tracked and untracked Python files.
    - Supports .py and .pyi files.
    - Repairs curly single and double quote delimiters.
    - Preserves smart quotes inside existing strings and comments.
    - Preserves UTF-8 BOM, file permissions and line endings.
    - Creates collision-safe .bak backups.
    - Uses atomic file replacement.
    - Supports dry-run and check-only modes.
    - Validates Python syntax after modifications.
    - Reports existing syntax errors separately.
    - Skips symlinks, excluded directories and binary files.
    - Returns meaningful exit codes for CI pipelines.

Usage:
    python repair-python-quotes.py
    python repair-python-quotes.py —dry-run
    python repair-python-quotes.py —check
    python repair-python-quotes.py —root .
    python repair-python-quotes.py —include-pyi
    python repair-python-quotes.py —no-backup

Safety:
    Backups are enabled by default.
    Existing backups are never overwritten.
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
VERSION = “2.0.0”

DEFAULT_EXCLUDED = {
    “.git”,
    “.venv”,
    “venv”,
    “env”,
    “node_modules”,
    “__pycache__”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “.tox”,
    “.nox”,
    “dist”,
    “build”,
    “.next”,
    “.nuxt”,
    “coverage”,
    “htmlcov”,
    “site-packages”,
    “vendor”,
    “third_party”,
    “generated”,
}

SMART_OPENERS = {
    “\u201c”: ‘”’,
    “\u2018”: “’”,
}

SMART_CLOSERS = {
    “\u201d”: ‘”’,
    “\u2019”: “’”,
}

UTF8_BOM = b”\xef\xbb\xbf”


@dataclass
class RepairResult:
    path: Path
    changed: bool = False
    success: bool = True
    error: str | None = None
    backup: Path | None = None
    replacements: int = 0


@dataclass
class SyntaxResult:
    path: Path
    valid: bool
    error: str | None = None


def log(message: str) -> None:
    print(message)


def is_excluded(path: PurePosixPath) -> bool:
    return bool(DEFAULT_EXCLUDED.intersection(path.parts))


def find_git_root(start: Path) -> Path:
    “””Find the Git repository root, falling back to the supplied path.”””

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

    except (
        subprocess.SubprocessError,
        OSError,
        ValueError,
    ):
        return start.resolve()


def discover_files(
    root: Path,
    include_pyi: bool = True,
) -> tuple[list[Path], str | None]:
    “””
    Discover tracked and untracked Python files.

    Git is used to respect repository ignore rules.
    “””

    command = [
        “git”,
        “ls-files”,
        “-co”,
        “—exclude-standard”,
        “-z”,
    ]

    try:
        result = subprocess.run(
            command,
            cwd=root,
            capture_output=True,
            check=True,
            timeout=30,
        )

    except FileNotFoundError:
        return [], “Git executable was not found.”

    except subprocess.CalledProcessError as exc:
        detail = exc.stderr.decode(errors=“replace”)
        return [], f”Git file discovery failed: {detail}”

    except subprocess.TimeoutExpired:
        return [], “Git file discovery timed out.”

    extensions = {“.py”}

    if include_pyi:
        extensions.add(“.pyi”)

    discovered: set[Path] = set()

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
            if not candidate.is_file():
                continue

            if candidate.is_symlink():
                continue

            resolved = candidate.resolve(strict=True)

            if not resolved.is_relative_to(root.resolve()):
                continue

            discovered.add(candidate)

        except (OSError, RuntimeError):
            continue

    return sorted(discovered), None


def repair_source(source: str) -> tuple[str, int]:
    “””
    Replace curly quotation marks used as string delimiters.

    Comments and the contents of existing strings are preserved.

    Handles:
        “example”       -> “example”
        ‘example’       -> ‘example’
        “example”       -> “example”
        ‘example’       -> ‘example’

    Triple curly delimiters are also supported.

    This is a conservative lexical repair, not a general-purpose
    Python parser or an automatic code-correction engine.
    “””

    output: list[str] = []

    index = 0
    length = len(source)
    replacements = 0

    quote: str | None = None
    closing_smart: str | None = None
    triple = False
    smart_delimiter = False

    while index < length:
        char = source[index]

        # ——————————————————
        # Inside an existing string literal
        # ——————————————————

        if quote is not None:

            # Preserve escaped characters.
            if char == “\\”:
                output.append(char)
                index += 1

                if index < length:
                    output.append(source[index])
                    index += 1

                continue

            # Close a smart-quoted string.
            if smart_delimiter:

                if triple:
                    smart_sequence = closing_smart * 3
                    ascii_sequence = quote * 3

                    if source.startswith(smart_sequence, index):
                        output.append(ascii_sequence)
                        index += 3
                        replacements += 3

                        quote = None
                        closing_smart = None
                        triple = False
                        smart_delimiter = False
                        continue

                    if source.startswith(ascii_sequence, index):
                        output.append(ascii_sequence)
                        index += 3

                        quote = None
                        closing_smart = None
                        triple = False
                        smart_delimiter = False
                        continue

                else:
                    if char == closing_smart or char == quote:
                        output.append(quote)

                        if char != quote:
                            replacements += 1

                        index += 1

                        quote = None
                        closing_smart = None
                        smart_delimiter = False
                        continue

            # Close a conventional ASCII string.
            elif triple:
                sequence = quote * 3

                if source.startswith(sequence, index):
                    output.append(sequence)
                    index += 3

                    quote = None
                    triple = False
                    continue

            elif char == quote:
                output.append(char)
                index += 1

                quote = None
                continue

            # Preserve string content exactly.
            output.append(char)
            index += 1
            continue

        # ——————————————————
        # Outside a string literal
        # ——————————————————

        # Preserve comments without modifying their contents.
        if char == “#”:
            newline = source.find(“\n”, index)

            if newline == -1:
                output.append(source[index:])
                break

            output.append(source[index:newline + 1])
            index = newline + 1
            continue

        # Conventional Python string delimiters.
        if char in (“’”, ‘”’):
            triple = source.startswith(char * 3, index)

            if triple:
                output.append(char * 3)
                index += 3
            else:
                output.append(char)
                index += 1

            quote = char
            smart_delimiter = False
            continue

        # Typographic opening delimiters.
        if char in SMART_OPENERS:
            quote = SMART_OPENERS[char]
            closing_smart = (
                “\u201d” if char == “\u201c” else “\u2019”
            )

            triple = source.startswith(char * 3, index)
            smart_delimiter = True

            if triple:
                output.append(quote * 3)
                index += 3
                replacements += 3
            else:
                output.append(quote)
                index += 1
                replacements += 1

            continue

        output.append(char)
        index += 1

    return “”.join(output), replacements


def read_python_file(path: Path) -> tuple[bytes, str]:
    original = path.read_bytes()

    if b”\x00” in original:
        raise ValueError(“Binary content detected.”)

    has_bom = original.startswith(UTF8_BOM)

    source = original.decode(
        “utf-8-sig”,
        errors=“strict”,
    )

    # The decoded source retains its original newline characters.
    return original, source


def make_backup(path: Path, original: bytes) -> Path:
    “””
    Create an exclusive backup.

    Existing backups are never overwritten.
    “””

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
        try:
            backup.unlink(missing_ok=True)
        except OSError:
            pass

        raise

    return backup


def atomic_write(
    path: Path,
    content: bytes,
    original_mode: int,
) -> None:
    “””Write through a temporary file and atomically replace the target.”””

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

        # Best-effort directory metadata synchronization.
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

        result.replacements = replacements

        if repaired == source:
            return result

        result.changed = True

        if dry_run:
            log(
                f”DRY-RUN: {path} “
                f”({replacements} replacement(s))”
            )
            return result

        file_mode = stat.S_IMODE(path.stat().st_mode)

        if backup_enabled:
            result.backup = make_backup(path, original)

        has_bom = original.startswith(UTF8_BOM)

        output = repaired.encode(“utf-8”)

        if has_bom:
            output = UTF8_BOM + output

        atomic_write(
            path,
            output,
            file_mode,
        )

        log(
            f”REPAIRED: {path} “
            f”({replacements} replacement(s))”
        )

        if result.backup:
            log(f”  BACKUP: {result.backup}”)

        return result

    except (
        OSError,
        UnicodeError,
        ValueError,
        RuntimeError,
    ) as exc:

        result.success = False
        result.error = str(exc)

        log(f”ERROR: {path}: {exc}”)

        return result


def validate_syntax(
    files: Sequence[Path],
) -> list[SyntaxResult]:
    “””Compile Python files without importing or executing them.”””

    results: list[SyntaxResult] = []

    for path in files:
        try:
            source = path.read_text(
                encoding=“utf-8-sig”,
            )

            compile(
                source,
                str(path),
                “exec”,
                dont_inherit=True,
            )

            results.append(
                SyntaxResult(
                    path=path,
                    valid=True,
                )
            )

        except (
            SyntaxError,
            UnicodeError,
            OSError,
            ValueError,
        ) as exc:

            results.append(
                SyntaxResult(
                    path=path,
                    valid=False,
                    error=str(exc),
                )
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
        help=“Show planned changes without modifying files.”,
    )

    parser.add_argument(
        “—check”,
        action=“store_true”,
        help=“Check for smart-quote issues without modifying files.”,
    )

    parser.add_argument(
        “—no-backup”,
        action=“store_true”,
        help=“Disable .bak backups. Use with caution.”,
    )

    parser.add_argument(
        “—include-pyi”,
        action=“store_true”,
        default=True,
        help=“Include Python stub files (.pyi).”,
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
        help=“Skip post-repair syntax validation.”,
    )

    return parser.parse_args()


def main() -> int:
    args = parse_arguments()

    requested_root = args.root.expanduser().resolve()

    if not requested_root.is_dir():
        log(f”ERROR: Repository directory not found: {requested_root}”)
        return 2

    root = find_git_root(requested_root)

    log(“=“ * 68)
    log(f”{APP_NAME} v{VERSION}”)
    log(“=“ * 68)
    log(f”Repository: {root}”)
    log(f”Mode: {‘CHECK’ if args.check else ‘DRY-RUN’ if args.dry_run else ‘REPAIR’}”)
    log(f”Backups: {‘disabled’ if args.no_backup else ‘enabled’}”)
    log(“”)

    files, discovery_error = discover_files(
        root,
        include_pyi=args.include_pyi,
    )

    if discovery_error:
        log(f”ERROR: {discovery_error}”)
        return 2

    if not files:
        log(“No eligible Python files found.”)
        return 0

    log(f”Python files discovered: {len(files)}”)
    log(“”)

    dry_run = args.dry_run or args.check

    repaired_count = 0
    failure_count = 0
    changed_count = 0
    replacement_count = 0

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

    log(“”)
    log(“-“ * 68)
    log(“REPAIR SUMMARY”)
    log(“-“ * 68)

    log(f”Files scanned:       {len(files)}”)
    log(f”Files requiring fix: {changed_count}”)
    log(f”Files repaired:      {repaired_count}”)
    log(f”Quote replacements:  {replacement_count}”)
    log(f”Repair failures:     {failure_count}”)

    if args.check and changed_count:
        log(“”)
        log(“CHECK FAILED: Smart-quote delimiters require repair.”)
        return 1

    if failure_count:
        log(“”)
        log(“REPAIR FAILED: Review the errors above.”)
        return 2

    if args.no_syntax_check:
        log(“”)
        log(“Syntax validation skipped by request.”)
        return 0

    log(“”)
    log(“-“ * 68)
    log(“PYTHON SYNTAX VALIDATION”)
    log(“-“ * 68)

    syntax_results = validate_syntax(files)

    syntax_errors = [
        item for item in syntax_results
        if not item.valid
    ]

    for item in syntax_errors:
        log(f”SYNTAX ERROR: {item.path}”)
        log(f”  {item.error}”)

    log(f”Files syntax-checked: {len(syntax_results)}”)
    log(f”Syntax errors:        {len(syntax_errors)}”)

    if syntax_errors:
        log(“”)
        log(
            “VALIDATION FAILED: Some files contain syntax errors. “
            “Review them manually.”
        )
        return 1

    log(“”)
    log(“SUCCESS: Python syntax validation passed.”)

    if dry_run:
        log(“DRY-RUN completed. No files were modified.”)
    else:
        log(“Repair operation completed.”)

    return 0


if __name__ == “__main__”:
    raise SystemExit(main())
