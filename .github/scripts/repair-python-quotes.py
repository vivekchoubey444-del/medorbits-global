#!/usr/bin/env python3
“””
MedOrbits - Python Typographic Quote Repair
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
    - Preserves UTF-8 BOMs and file permissions.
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

# Map both opening and closing typographic marks to ASCII delimiters.
REPLACEMENTS = {
    “\u201c”: ‘”’,
    “\u201d”: ‘”’,
    “\u2018”: “’”,
    “\u2019”: “’”,
}

PROTECTED_TOKENS = {
    tokenize.STRING,
    tokenize.COMMENT,
    tokenize.NL,
    tokenize.NEWLINE,
    tokenize.INDENT,
    tokenize.DEDENT,
    tokenize.ENDMARKER,
    tokenize.ENCODING,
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
    “””Discover Python files without following directory symlinks.”””

    discovered: list[Path] = []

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
    Replace typographic quotation marks only when tokenized as invalid
    Python syntax. Existing strings and comments remain untouched.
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

    replacements: list[tuple[int, int, str]] = []

    for token in tokens:
        if token.type in PROTECTED_TOKENS:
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
                “Unexpected multiline quotation token.”
            )

        if end_column - start_column != 1:
            raise RepairError(
                “Unexpected quotation token length.”
            )

        replacements.append(
            (start_row, start_column, replacement)
        )

    if not replacements:
        try:
            ast.parse(source, filename=filename)
        except SyntaxError as error:
            raise RepairError(
                f”Source has invalid Python syntax: {error}”
            ) from error

        return source

    lines = source.splitlines(keepends=True)

    # Apply replacements from right to left on each line so that
    # earlier character positions remain valid.
    replacements.sort(
        key=lambda item: (item[0], item[1]),
        reverse=True,
    )

    for row, column, replacement in replacements:
        line_index = row - 1

        if line_index < 0 or line_index >= len(lines):
            raise RepairError(
                “Tokenizer returned an invalid source position.”
            )

        line = lines[line_index]

        if column >= len(line):
            raise RepairError(
                “Tokenizer returned an invalid character position.”
            )

        original_character = line[column]

        if original_character not in REPLACEMENTS:
            raise RepairError(
                “Source changed during token normalization.”
            )

        lines[line_index] = (
            line[:column]
            + replacement
            + line[column + 1:]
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


def create_backup(path: Path, original_bytes: bytes) -> Path:
    “””Create an exclusive backup without overwriting an existing file.”””

    backup = path.with_suffix(path.suffix + “.bak”)

    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL

    if hasattr(os, “O_NOFOLLOW”):
        flags |= os.O_NOFOLLOW

    original_stat = path.lstat()

    if not stat.S_ISREG(original_stat.st_mode):
        raise RepairError(
            “Refusing to back up a non-regular file.”
        )

    descriptor = None

    try:
        descriptor = os.open(
            backup,
            flags,
            stat.S_IMODE(original_stat.st_mode),
        )

        with os.fdopen(descriptor, “wb”) as handle:
            descriptor = None
            handle.write(original_bytes)
            handle.flush()
            os.fsync(handle.fileno())

        shutil.copystat(path, backup, follow_symlinks=False)

    except FileExistsError as error:
        raise RepairError(
            f”Backup already exists; refusing to overwrite: {backup}”
        ) from error

    except Exception:
        if descriptor is not None:
            os.close(descriptor)

        try:
            backup.unlink(missing_ok=True)
        except OSError:
            pass

        raise

    return backup


def atomic_write(path: Path, content: bytes) -> None:
    “””Write bytes through a temporary file and atomic replacement.”””

    original_stat = path.lstat()

    if not stat.S_ISREG(original_stat.st_mode):
        raise RepairError(
            “Refusing to modify a non-regular file.”
        )

    temporary_path: Path | None = None
    descriptor: int | None = None

    try:
        descriptor, temporary_name = tempfile.mkstemp(
            prefix=f”.{path.name}.”,
            suffix=“.tmp”,
            dir=path.parent,
        )

        temporary_path = Path(temporary_name)

        with os.fdopen(descriptor, “wb”) as handle:
            descriptor = None
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        # Detect replacement of the original file before committing.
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

        # Best-effort directory metadata flush.
        try:
            directory_fd = os.open(path.parent, os.O_RDONLY)
            try:
                os.fsync(directory_fd)
            finally:
                os.close(directory_fd)
        except OSError:
            pass

    finally:
        if descriptor is not None:
            os.close(descriptor)

        if temporary_path is not None:
            try:
                temporary_path.unlink(missing_ok=True)
            except OSError:
                pass


def repair_file(path: Path, write: bool) -> bool:
    “””Repair one Python file. Return True when a change is needed.”””

    if path.is_symlink() or not path.is_file():
        raise RepairError(
            “File is missing or is a symbolic link.”
        )

    original_bytes = path.read_bytes()

    bom = b”\xef\xbb\xbf” if original_bytes.startswith(b”\xef\xbb\xbf”) else b””
    source_bytes = original_bytes[len(bom):]

    try:
        original = source_bytes.decode(“utf-8”)
    except UnicodeDecodeError as error:
        raise RepairError(
            f”File is not valid UTF-8: {error}”
        ) from error

    updated = normalize_source(original, str(path))

    if original == updated:
        return False

    if not write:
        return True

    updated_bytes = bom + updated.encode(“utf-8”)

    # Verify the exact bytes that will be written.
    try:
        verification_source = updated_bytes[len(bom):].decode(“utf-8”)
        ast.parse(verification_source, filename=str(path))
    except (UnicodeDecodeError, SyntaxError) as error:
        raise RepairError(
            f”Final output validation failed: {error}”
        ) from error

    backup = create_backup(path, original_bytes)

    try:
        atomic_write(path, updated_bytes)
    except Exception:
        # Keep the backup for recovery if replacement fails.
        raise RepairError(
            f”Could not replace file. Original backup retained at {backup}: “
            f”{sys.exc_info()[1]}”
        ) from sys.exc_info()[1]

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
