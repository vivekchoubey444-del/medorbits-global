#!/usr/bin/env python3
#
# Normalize MedOrbits Python source to ASCII-safe syntax.
#

from __future__ import annotations

import re
import sys
import unicodedata
from pathlib import Path

REPLACEMENTS = {
    “\u201c”: ‘”’,
    “\u201d”: ‘”’,
    “\u2018”: “’”,
    “\u2019”: “’”,
    “\u2013”: “-“,
    “\u2014”: “-“,
    “\u2212”: “-“,
    “\u2022”: “*”,
    “\u00b7”: “|”,
    “\u2010”: “-“,
    “\u2011”: “-“,
    “\u2012”: “-“,
    “\u2015”: “-“,
    “\u2026”: “...”,
    “\u00a0”: “ “,
    “\u2500”: “-“,
    “\u2501”: “-“,
    “\u2550”: “=“,
    “\u2502”: “|”,
    “\u2551”: “|”,
    “\u256d”: “+”,
    “\u256e”: “+”,
    “\u2570”: “+”,
    “\u256f”: “+”,
    “\u251c”: “+”,
    “\u2524”: “+”,
    “\u253c”: “+”,
    “\u2514”: “+”,
    “\u2518”: “+”,
    “\u250c”: “+”,
    “\u2510”: “+”,
}


def normalize(source: str) -> str:
    for old, new in REPLACEMENTS.items():
        source = source.replace(old, new)

    # Convert Unicode CLI dash prefixes to valid ASCII options.
    source = re.sub(
        r”””(?<=[“’])-([a-zA-Z][a-zA-Z0-9-]*) (?=[“’])”””,
        lambda match: “—“ + match.group(1) + “ “,
        source,
    )

    # Explicitly normalize quoted command-line options.
    source = re.sub(
        r”””([“’])-([a-zA-Z][a-zA-Z0-9-]*)\1”””,
        lambda match: match.group(1) + “—“ + match.group(2) + match.group(1),
        source,
    )

    # Remove remaining non-ASCII characters through Unicode normalization.
    source = unicodedata.normalize(“NFKD”, source)
    source = source.encode(“ascii”, errors=“ignore”).decode(“ascii”)

    return source


def main() -> int:
    if len(sys.argv) != 2:
        print(
            “Usage: python normalize-lockfile-script.py <source.py>”,
            file=sys.stderr,
        )
        return 2

    path = Path(sys.argv[1])

    if path.is_symlink() or not path.is_file():
        print(f”Invalid or unsafe file: {path}”, file=sys.stderr)
        return 2

    original = path.read_text(encoding=“utf-8”)
    cleaned = normalize(original)

    # Verify syntax before replacing the original file.
    try:
        compile(cleaned, str(path), “exec”)
    except SyntaxError as exc:
        print(
            f”Normalization completed, but syntax validation failed:\n{exc}”,
            file=sys.stderr,
        )
        return 1

    backup = path.with_suffix(path.suffix + “.unicode-backup”)

    if backup.exists():
        print(f”Backup already exists: {backup}”, file=sys.stderr)
        return 2

    backup.write_text(original, encoding=“utf-8”, newline=“\n”)
    path.write_text(cleaned, encoding=“ascii”, newline=“\n”)

    print(f”Normalized: {path}”)
    print(f”Original backup: {backup}”)
    print(“Python syntax validation: PASSED”)

    return 0


if __name__ == “__main__”:
    raise SystemExit(main())
