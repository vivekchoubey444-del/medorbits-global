#!/usr/bin/env python3
“””
MedOrbits — Python Smart-Quote Repair
Repairs typographic quotation marks in Python source files.
Creates .bak backups before modifying files.
“””

from __future__ import annotations

import os
import subprocess
import sys
import tempfile
from pathlib import Path, PurePosixPath

ROOT = Path.cwd()

EXCLUDED = {
    “.git”,
    “.venv”,
    “venv”,
    “node_modules”,
    “__pycache__”,
    “dist”,
    “build”,
    “.next”,
    “.nuxt”,
    “coverage”,
}

QUOTE_MAP = str.maketrans({
    “\u201c”: ‘”’,  # Left double quotation mark
    “\u201d”: ‘”’,  # Right double quotation mark
    “\u2018”: “’”,  # Left single quotation mark
    “\u2019”: “’”,  # Right single quotation mark
})

def tracked_python_files() -> list[Path]:
    result = subprocess.run(
        [“git”, “ls-files”, “-co”, “—exclude-standard”, “-z”],
        cwd=ROOT,
        check=True,
        capture_output=True,
    )

    files = []

    for raw in result.stdout.split(b”\0”):
        if not raw:
            continue

        relative = os.fsdecode(raw)
        path = PurePosixPath(relative)

        if path.suffix != “.py”:
            continue

        if EXCLUDED.intersection(path.parts):
            continue

        file_path = ROOT / relative

        if file_path.is_file() and not file_path.is_symlink():
            files.append(file_path)

    return sorted(set(files))


def repair_file(path: Path) -> bool:
    try:
        original = path.read_bytes()
        source = original.decode(“utf-8-sig”)
    except (OSError, UnicodeError) as exc:
        print(f”ERROR: Cannot read {path}: {exc}”)
        return False

    repaired = source.translate(QUOTE_MAP)

    if repaired == source:
        return False

    backup = path.with_name(path.name + “.bak”)

    if backup.exists():
        print(f”ERROR: Backup already exists: {backup}”)
        return False

    try:
        backup.write_bytes(original)

        # Preserve the original BOM if one existed.
        output = repaired.encode(“utf-8”)
        if original.startswith(b”\xef\xbb\xbf”):
            output = b”\xef\xbb\xbf” + output

        fd, temporary_name = tempfile.mkstemp(
            prefix=f”.{path.name}.”,
            suffix=“.tmp”,
            dir=path.parent,
        )

        try:
            with os.fdopen(fd, “wb”) as temporary:
                temporary.write(output)

            os.replace(temporary_name, path)
        finally:
            if os.path.exists(temporary_name):
                os.unlink(temporary_name)

        print(f”REPAIRED: {path}”)
        return True

    except OSError as exc:
        print(f”ERROR: Could not repair {path}: {exc}”)
        return False


def main() -> int:
    files = tracked_python_files()
    repaired_count = 0
    failures = 0

    for path in files:
        result = repair_file(path)
        if result:
            repaired_count += 1

    print()
    print(f”Python files scanned: {len(files)}”)
    print(f”Files repaired: {repaired_count}”)

    # Verify syntax after repair.
    for path in files:
        try:
            source = path.read_text(encoding=“utf-8-sig”)
            compile(source, str(path), “exec”)
        except (SyntaxError, UnicodeError, OSError) as exc:
            print(f”SYNTAX ERROR: {path}: {exc}”)
            failures += 1

    print(f”Remaining syntax errors: {failures}”)

    if failures:
        print(“Manual review is required. No syntax errors were suppressed.”)
        return 1

    print(“Python syntax validation passed.”)
    return 0


if __name__ == “__main__”:
    raise SystemExit(main())
