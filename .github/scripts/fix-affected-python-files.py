#!/usr/bin/env python3
“””
MedOrbits — Affected Python Files Repair Utility
File: .github/scripts/fix-affected-python-files.py

Purpose:
    Repair typographic quotation marks in the Python files identified
    by the MedOrbits Python syntax validation workflow.

Features:
    - Targets the affected repository directories.
    - Finds tracked Python files automatically.
    - Converts typographic quotation marks to ASCII quotes.
    - Validates syntax before writing.
    - Creates .bak backups.
    - Uses atomic file replacement.
    - Preserves file permissions and line endings.
    - Supports dry-run and write modes.
    - Does not execute repaired application code.

Usage:
    python .github/scripts/fix-affected-python-files.py
    python .github/scripts/fix-affected-python-files.py —write
“””

from __future__ import annotations

import argparse
import ast
import os
import shutil
import stat
import subprocess
import sys
import tempfile

from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]

# Unicode escapes intentionally keep this script ASCII-safe.
REPLACEMENTS = str.maketrans({
    “\u201c”: ‘”’,
    “\u201d”: ‘”’,
    “\u2018”: “’”,
    “\u2019”: “’”,
})

# Directories identified by the failed CI validation.
TARGET_DIRECTORIES = (
    “.github/scripts”,
    “local-agent”,
    “python/integrations”,
    “python/scr/medorbits_tools”,
    “python/scripts”,
    “python/tests”,
    “scripts”,
    “src/python/medorbits”,
    “tools”,
)

# Individual affected files.
TARGET_FILES = (
    “deployment/health-check.py”,
    “install_pwa.py”,
    “python/main.py”,
    “repair-python-quotes.py”,
)

EXCLUDED_DIRECTORIES = {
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


def is_target(path: Path) -> bool:
    “””Check whether a repository-relative path is in scope.”””

    relative = path.as_posix()

    if relative in TARGET_FILES:
        return True

    return any(
        relative == directory
        or relative.startswith(directory + “/“)
        for directory in TARGET_DIRECTORIES
    )


def is_excluded(path: Path) -> bool:
    “””Reject files inside excluded directories.”””

    return any(
        part in EXCLUDED_DIRECTORIES
        for part in path.parts
    )


def discover_files() -> list[Path]:
    “””Find tracked affected Python files.”””

    result = subprocess.run(
        [
            “git”,
            “-C”,
            str(ROOT),
            “ls-files”,
            “-z”,
            “—“,
            “*.py”,
        ],
        check=True,
        capture_output=True,
    )

    files = []

    for item in result.stdout.split(b”\0”):
        if not item:
            continue

        relative = Path(
            item.decode(“utf-8”, errors=“surrogateescape”)
        )

        if not is_target(relative):
            continue

        if is_excluded(relative):
            continue

        path = ROOT / relative

        if path.is_symlink() or not path.is_file():
            continue

        files.append(path)

    return sorted(files)


def read_source(path: Path) -> tuple[str, bool]:
    “””Read UTF-8 source while preserving a UTF-8 BOM if present.”””

    raw = path.read_bytes()

    has_bom = raw.startswith(b”\xef\xbb\xbf”)

    try:
        source = raw.decode(“utf-8-sig”)
    except UnicodeDecodeError as error:
        raise ValueError(
            f”Invalid UTF-8 encoding: {error}”
        ) from error

    return source, has_bom


def normalize_source(source: str) -> str:
    “””Normalize typographic quotation characters.”””

    return source.translate(REPLACEMENTS)


def validate_source(source: str, filename: str) -> None:
    “””Check Python syntax without executing the source.”””

    try:
        ast.parse(source, filename=filename)
    except SyntaxError as error:
        raise ValueError(
            f”Python syntax validation failed: {error}”
        ) from error


def atomic_write(
    path: Path,
    content: bytes,
    original_stat: os.stat_result,
) -> None:
    “””Safely replace a file using an atomic rename.”””

    temporary_path = None

    try:
        descriptor, temporary_name = tempfile.mkstemp(
            prefix=f”.{path.name}.”,
            suffix=“.tmp”,
            dir=path.parent,
        )

        temporary_path = Path(temporary_name)

        with os.fdopen(descriptor, “wb”) as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        current_stat = path.lstat()

        if (
            path.is_symlink()
            or not stat.S_ISREG(current_stat.st_mode)
            or current_stat.st_dev != original_stat.st_dev
            or current_stat.st_ino != original_stat.st_ino
            or current_stat.st_size != original_stat.st_size
            or current_stat.st_mtime_ns != original_stat.st_mtime_ns
        ):
            raise RuntimeError(
                “File changed during repair; replacement cancelled.”
            )

        os.chmod(
            temporary_path,
            stat.S_IMODE(original_stat.st_mode),
        )

        os.replace(temporary_path, path)
        temporary_path = None

    finally:
        if temporary_path is not None:
            temporary_path.unlink(missing_ok=True)


def repair_file(path: Path, write: bool) -> str:
    “””Repair and validate one affected file.”””

    if path.is_symlink() or not path.is_file():
        raise ValueError(“File is missing or is a symbolic link.”)

    original_stat = path.lstat()
    original, has_bom = read_source(path)

    updated = normalize_source(original)

    if updated == original:
        return “UNCHANGED”

    # Refuse to save changes that still have invalid Python syntax.
    validate_source(updated, str(path))

    if not write:
        return “WOULD FIX”

    backup = path.with_name(path.name + “.bak”)

    if backup.exists():
        raise FileExistsError(
            f”Backup already exists: {backup}”
        )

    # Preserve original bytes in the backup.
    shutil.copy2(path, backup)

    encoded = updated.encode(“utf-8”)

    if has_bom:
        encoded = b”\xef\xbb\xbf” + encoded

    try:
        atomic_write(path, encoded, original_stat)
    except Exception:
        # Do not delete the backup if the replacement fails.
        raise

    return “FIXED”


def main() -> int:
    parser = argparse.ArgumentParser(
        description=(
            “Repair typographic quotes in affected MedOrbits Python files.”
        )
    )

    parser.add_argument(
        “—write”,
        action=“store_true”,
        help=“Apply changes. Without this option, only report them.”,
    )

    args = parser.parse_args()

    if not ROOT.is_dir():
        print(f”ERROR: Repository root not found: {ROOT}”)
        return 2

    try:
        files = discover_files()
    except subprocess.CalledProcessError as error:
        print(
            f”ERROR: Unable to discover tracked files: {error}”,
            file=sys.stderr,
        )
        return 2

    print(“=“ * 72)
    print(“MEDORBITS PYTHON SOURCE REPAIR”)
    print(“=“ * 72)
    print(f”Repository: {ROOT}”)
    print(f”Mode: {‘WRITE’ if args.write else ‘DRY RUN’}”)
    print(f”Files discovered: {len(files)}”)
    print()

    fixed = 0
    unchanged = 0
    failed = 0

    for path in files:
        relative = path.relative_to(ROOT)

        try:
            result = repair_file(path, args.write)

            if result == “UNCHANGED”:
                unchanged += 1
            else:
                fixed += 1

            print(f”{result}: {relative}”)

        except Exception as error:
            failed += 1
            safe_error = str(error).replace(“\n”, “ “)

            print(
                f”ERROR: {relative}: {safe_error}”,
                file=sys.stderr,
            )

    print()
    print(“=“ * 72)
    print(“REPAIR SUMMARY”)
    print(“=“ * 72)
    print(f”Files discovered : {len(files)}”)
    print(f”Files fixed      : {fixed}”)
    print(f”Files unchanged  : {unchanged}”)
    print(f”Files failed     : {failed}”)
    print(“=“ * 72)

    if not args.write:
        print()
        print(“DRY RUN: No source files were modified.”)
        print(“Run with —write to apply valid corrections.”)

    if failed:
        print()
        print(“Some files require manual investigation.”)
        return 1

    return 0


if __name__ == “__main__”:
    raise SystemExit(main())
