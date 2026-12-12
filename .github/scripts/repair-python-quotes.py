#!/usr/bin/env python3
“””Safely normalize typographic quotes in Python source files.”””

from pathlib import Path
import argparse
import os
import shutil
import tempfile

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
}

REPLACEMENTS = {
    “\u201c”: ‘”’,
    “\u201d”: ‘”’,
    “\u2018”: “’”,
    “\u2019”: “’”,
}

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(“—write”, action=“store_true”)
    args = parser.parse_args()

    changed = 0
    failed = 0

    for path in ROOT.rglob(“*.py”):
        if any(part in EXCLUDED for part in path.relative_to(ROOT).parts):
            continue

        if path.is_symlink() or not path.is_file():
            continue

        try:
            original = path.read_text(encoding=“utf-8”)
            updated = original.translate(
                str.maketrans(REPLACEMENTS)
            )

            if original == updated:
                continue

            print(f”{‘FIX’ if args.write else ‘WOULD FIX’}: {path.relative_to(ROOT)}”)

            if args.write:
                backup = path.with_suffix(path.suffix + “.bak”)
                shutil.copy2(path, backup)

                fd, temporary = tempfile.mkstemp(
                    prefix=f”.{path.name}.”,
                    suffix=“.tmp”,
                    dir=path.parent,
                )

                try:
                    with os.fdopen(fd, “w”, encoding=“utf-8”, newline=“”) as handle:
                        handle.write(updated)

                    os.replace(temporary, path)

                except Exception:
                    if os.path.exists(temporary):
                        os.unlink(temporary)
                    raise

            changed += 1

        except (OSError, UnicodeError) as error:
            print(f”ERROR: {path}: {error}”)
            failed += 1

    print(f”\nFiles requiring correction: {changed}”)
    print(f”Errors: {failed}”)

    if not args.write:
        print(“Dry run only. Use —write to apply corrections.”)

    return 1 if failed else 0


if __name__ == “__main__”:
    raise SystemExit(main())
