#!/usr/bin/env python3
“””
MedOrbits — Affected Python Files Repair
File: .github/scripts/fix-affected-python-files.py

Repairs typographic quotation marks in affected Python source files.

Usage:
    python .github/scripts/fix-affected-python-files.py
    python .github/scripts/fix-affected-python-files.py —write
“””

from __future__ import annotations

import argparse
import ast
import os
import stat
import subprocess
import sys
import tempfile

from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]

REPLACEMENTS = str.maketrans({
    “\u201c”: ‘”’,
    “\u201d”: ‘”’,
    “\u2018”: “’”,
    “\u2019”: “’”,
})

TARGET_DIRECTORIES = (
    “.github/scripts”,
    “deployment”,
    “local-agent”,
    “python/integrations”,
    “python/scr/medorbits_tools”,
    “python/scripts”,
    “python/tests”,
    “scripts”,
    “src/python/medorbits”,
    “tools”,
)

TARGET_FILES = {
    “install_pwa.py”,
    “repair-python-quotes.py”,
}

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


def discover_files() -> list[Path]:
    “””Discover tracked and untracked Python files in the repair scope.”””

    result = subprocess.run(
        [
            “git”,
            “-C”,
            str(ROOT),
            “ls-files”,
            “-z”,
            “-c”,
            “-o”,
            “—exclude-standard”,
            “—“,
            “*.py”,
            “*.pyi”,
        ],
        check=True,
        capture_output=True,
    )

    files = set()

    for item in result.stdout.split(b”\0”):
        if not item:
            continue

        relative = Path(
            item.decode(“utf-8”, errors=“surrogateescape”)
        )

        if any(part in EXCLUDED for part in relative.parts):
            continue

        relative_text = relative.as_posix()

        in_directory = any(
            relative_text.startswith(directory + “/“)
            for directory in TARGET_DIRECTORIES
        )

        if relative_text not in TARGET_FILES and not in_directory:
            continue

        path = ROOT / relative

        if path.is_symlink() or not path.is_file():
            continue

        files.add(path)

    return sorted(files)


def replace_quotes(source: str) -> str:
    “””Normalize typographic quotation characters.”””

    return source.translate(REPLACEMENTS)


def validate_syntax(source: str, filename: str) -> str | None:
    “””Return a syntax error message, or None when valid.”””

    try:
        ast.parse(source, filename=filename)
        return None
    except SyntaxError as error:
        return (
            f”line {error.lineno}: {error.msg}”
        )


def write_atomically(
    path: Path,
    content: bytes,
    original_stat: os.stat_result,
) -> None:
    “””Replace a file atomically after checking its identity.”””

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
                “Source file changed during repair.”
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


def repair_file(path: Path, write: bool) -> tuple[str, str | None]:
    “””Repair one file and report its resulting syntax status.”””

    original_stat = path.lstat()

    if not stat.S_ISREG(original_stat.st_mode):
        raise RuntimeError(“Not a regular file.”)

    raw = path.read_bytes()
    has_bom = raw.startswith(b”\xef\xbb\xbf”)

    source = raw.decode(“utf-8-sig”)
    updated = replace_quotes(source)

    if updated == source:
        syntax_error = validate_syntax(source, str(path))
        return “UNCHANGED”, syntax_error

    syntax_error = validate_syntax(updated, str(path))

    if not write:
        return “WOULD FIX”, syntax_error

    backup = path.with_name(path.name + “.bak”)

    if backup.exists():
        raise FileExistsError(
            f”Backup already exists: {backup}”
        )

    # Preserve the original file before changing it.
    backup.write_bytes(raw)

    content = updated.encode(“utf-8”)

    if has_bom:
        content = b”\xef\xbb\xbf” + content

    write_atomically(path, content, original_stat)

    return “FIXED”, syntax_error


def main() -> int:
    parser = argparse.ArgumentParser(
        description=“Repair affected MedOrbits Python files.”
    )

    parser.add_argument(
        “—write”,
        action=“store_true”,
        help=“Apply changes. Default is dry-run.”,
    )

    args = parser.parse_args()

    try:
        files = discover_files()
    except subprocess.CalledProcessError as error:
        print(
            f”ERROR: Git file discovery failed: {error}”,
            file=sys.stderr,
        )
        return 2

    repaired = 0
    unchanged = 0
    failed = 0
    syntax_errors = []

    print(“=“ * 68)
    print(“MEDORBITS PYTHON QUOTE REPAIR”)
    print(“=“ * 68)
    print(f”Repository: {ROOT}”)
    print(f”Mode: {‘WRITE’ if args.write else ‘DRY RUN’}”)
    print(f”Files discovered: {len(files)}”)
    print()

    for path in files:
        relative = path.relative_to(ROOT)

        try:
            status, syntax_error = repair_file(
                path,
                args.write,
            )

            print(f”{status}: {relative}”)

            if status in {“FIXED”, “WOULD FIX”}:
                repaired += 1
            else:
                unchanged += 1

            if syntax_error:
                syntax_errors.append(
                    (relative, syntax_error)
                )

        except Exception as error:
            failed += 1
            print(
                f”ERROR: {relative}: {error}”,
                file=sys.stderr,
            )

    print()
    print(“=“ * 68)
    print(“REPAIR SUMMARY”)
    print(“=“ * 68)
    print(f”Files discovered: {len(files)}”)
    print(f”Files repaired / requiring repair: {repaired}”)
    print(f”Files unchanged: {unchanged}”)
    print(f”Repair failures: {failed}”)
    print(f”Remaining syntax errors: {len(syntax_errors)}”)
    print(“=“ * 68)

    if not args.write:
        print()
        print(“DRY RUN ONLY. Run with —write to apply changes.”)

    if syntax_errors:
        print()
        print(“FILES REQUIRING ADDITIONAL SYNTAX CORRECTIONS:”)

        for filename, error in syntax_errors:
            print(f”{filename}: {error}”)

    return 1 if failed or syntax_errors else 0


if __name__ == “__main__”:
    raise SystemExit(main())
