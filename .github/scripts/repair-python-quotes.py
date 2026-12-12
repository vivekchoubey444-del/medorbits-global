#!/usr/bin/env python3
“””
MedOrbits — Python Typographic Quote Repair
File: .github/scripts/repair-python-quotes.py

Purpose:
    Safely normalize typographic quotation marks in Python source files.

Features:
    - Dry-run by default.
    - Optional write mode.
    - Token-aware quote normalization.
    - Preserves legitimate strings and comments.
    - Validates Python syntax before writing.
    - Creates backups before modifications.
    - Uses atomic file replacement.
    - Skips excluded directories and symbolic links.
    - Reports failures without silently discarding changes.

Usage:
    python .github/scripts/repair-python-quotes.py
    python .github/scripts/repair-python-quotes.py —write
    python .github/scripts/repair-python-quotes.py —root .
“””

from __future__ import annotations

import argparse
import ast
import io
import os
import shutil
import stat
import sys
import tempfile
import tokenize

from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]

EXCLUDED = {
    “.git”,
    “.venv”,
    “venv”,
    “node_modules”,
    “__pycache__”,
    “dist”,
    “build”,
    “coverage”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
}

# Normalize typographic quotation marks into ASCII delimiters.
REPLACEMENTS = {
    “\u201c”: ‘”’,
    “\u201d”: ‘”’,
    “\u2018”: “’”,
    “\u2019”: “’”,
}


class RepairError(Exception):
    “””Raised when a source file cannot be safely repaired.”””


def is_excluded(path: Path, root: Path) -> bool:
    “””Return True when a path contains an excluded directory.”””

    try:
        relative = path.relative_to(root)
    except ValueError:
        return True

    return any(part in EXCLUDED for part in relative.parts)


def discover_python_files(root: Path) -> list[Path]:
    “””Discover Python source files without following directory symlinks.”””

    discovered = []

    for current, directories, filenames in os.walk(
        root,
        followlinks=False,
    ):
        current_path = Path(current)

        directories[:] = [
            directory
            for directory in directories
            if directory not in EXCLUDED
            and not (current_path / directory).is_symlink()
        ]

        for filename in filenames:
            if not filename.endswith((“.py”, “.pyi”)):
                continue

            path = current_path / filename

            if path.is_symlink() or not path.is_file():
                continue

            if is_excluded(path, root):
                continue

            discovered.append(path)

    return sorted(discovered)


def normalize_source(source: str, filename: str) -> str:
    “””
    Replace typographic quote characters only in Python syntax tokens.

    String literals and comments are intentionally preserved.
    “””

    try:
        tokens = list(
            tokenize.generate_tokens(
                io.StringIO(source).readline
            )
        )
    except (tokenize.TokenError, IndentationError) as error:
        raise RepairError(
            f”Unable to tokenize source safely: {error}”
        ) from error

    lines = source.splitlines(keepends=True)
    replacements = []

    protected_tokens = {
        tokenize.STRING,
        tokenize.COMMENT,
        tokenize.NL,
        tokenize.NEWLINE,
        tokenize.INDENT,
        tokenize.DEDENT,
        tokenize.ENDMARKER,
        tokenize.ENCODING,
    }

    for token in tokens:
        if token.type in protected_tokens:
            continue

        if token.type != tokenize.ERRORTOKEN:
            continue

        replacement = REPLACEMENTS.get(token.string)

        if replacement is None:
            continue

        start_row, start_column = token.start
        end_row, end_column = token.end

        if start_row != end_row:
            raise RepairError(
                “Unexpected multiline quote token.”
            )

        line_index = start_row - 1

        lines[line_index] = (
            lines[line_index][:start_column]
            + replacement
            + lines[line_index][end_column:]
        )

    updated = “”.join(lines)

    # Never write a repaired file that still fails Python parsing.
    try:
        ast.parse(updated, filename=filename)
    except SyntaxError as error:
        raise RepairError(
            “Repaired source still has invalid Python syntax: “
            f”{error}”
        ) from error

    return updated


def atomic_write(path: Path, content: str) -> None:
    “””Write content using a temporary file and atomic replacement.”””

    original_stat = path.lstat()

    if not stat.S_ISREG(original_stat.st_mode):
        raise RepairError(“Refusing to modify a non-regular file.”)

    temporary_path = None

    try:
        descriptor, temporary_name = tempfile.mkstemp(
            prefix=f”.{path.name}.”,
            suffix=“.tmp”,
            dir=path.parent,
        )

        temporary_path = Path(temporary_name)

        with os.fdopen(
            descriptor,
            “w”,
            encoding=“utf-8”,
            newline=“”,
        ) as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        # Detect a file replacement between reading and writing.
        current_stat = path.lstat()

        if (
            current_stat.st_dev != original_stat.st_dev
            or current_stat.st_ino != original_stat.st_ino
            or not stat.S_ISREG(current_stat.st_mode)
        ):
            raise RepairError(
                “File changed during repair; refusing replacement.”
            )

        os.chmod(
            temporary_path,
            stat.S_IMODE(original_stat.st_mode),
        )

        os.replace(temporary_path, path)
        temporary_path = None

    finally:
        if temporary_path is not None:
            try:
                temporary_path.unlink(missing_ok=True)
            except OSError:
                pass


def repair_file(path: Path, write: bool) -> bool:
    “””Repair one Python file. Return True when a change is needed.”””

    if path.is_symlink() or not path.is_file():
        raise RepairError(“File is missing or is a symbolic link.”)

    original_bytes = path.read_bytes()

    try:
        original = original_bytes.decode(“utf-8-sig”)
    except UnicodeDecodeError as error:
        raise RepairError(
            f”File is not valid UTF-8: {error}”
        ) from error

    updated = normalize_source(original, str(path))

    if original == updated:
        return False

    if not write:
        return True

    backup = path.with_suffix(path.suffix + “.bak”)

    if backup.exists():
        raise RepairError(
            f”Backup already exists; refusing to overwrite: {backup}”
        )

    # Preserve the original file before replacement.
    shutil.copy2(path, backup)

    try:
        atomic_write(path, updated)
    except Exception:
        # Preserve the original if replacement fails.
        raise

    return True


def main() -> int:
    parser = argparse.ArgumentParser(
        description=(
            “Safely normalize typographic quotes in Python files.”
        )
    )

    parser.add_argument(
        “—write”,
        action=“store_true”,
        help=“Apply changes instead of performing a dry run.”,
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=ROOT,
        help=“Repository root directory.”,
    )

    args = parser.parse_args()

    root = args.root.resolve()

    if not root.is_dir():
        print(
            f”ERROR: Repository root does not exist: {root}”,
            file=sys.stderr,
        )
        return 2

    files = discover_python_files(root)

    changed = 0
    unchanged = 0
    failed = 0

    print(“MedOrbits Python Quote Repair”)
    print(“=“ * 60)
    print(f”Root: {root}”)
    print(f”Mode: {‘WRITE’ if args.write else ‘DRY RUN’}”)
    print(f”Files discovered: {len(files)}”)
    print()

    for path in files:
        try:
            requires_change = repair_file(path, args.write)

            if requires_change:
                changed += 1

                action = “FIXED” if args.write else “WOULD FIX”

                print(
                    f”{action}: {path.relative_to(root)}”
                )
            else:
                unchanged += 1

        except (OSError, UnicodeError, RepairError) as error:
            failed += 1

            print(
                f”ERROR: {path.relative_to(root)}: {error}”,
                file=sys.stderr,
            )

    print()
    print(“=“ * 60)
    print(f”Files discovered: {len(files)}”)
    print(f”Files requiring correction: {changed}”)
    print(f”Files unchanged: {unchanged}”)
    print(f”Errors: {failed}”)
    print(“=“ * 60)

    if not args.write:
        print(
            “Dry run only. Use —write to apply valid corrections.”
        )

    return 1 if failed else 0


if __name__ == “__main__”:
    raise SystemExit(main())
