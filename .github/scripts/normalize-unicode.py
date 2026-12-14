#!/usr/bin/env python3
“””
MEDORBITS GLOBAL
Unicode Smart Character Normalizer
File: .github/scripts/normalize-unicode.py
Version: 1.0.0

Normalize typographic Unicode characters in source and configuration files.
Preserve multilingual scripts and emojis.
“””

from __future__ import annotations

import argparse
import sys
import unicodedata
from pathlib import Path

VERSION = “1.0.0”

EXTENSIONS = {
    “.py”, “.pyi”, “.js”, “.mjs”, “.cjs”,
    “.ts”, “.tsx”, “.jsx”, “.json”, “.jsonc”,
    “.yaml”, “.yml”, “.toml”, “.ini”, “.cfg”,
    “.sh”, “.bash”, “.css”, “.scss”, “.html”,
    “.htm”, “.xml”, “.svg”, “.sql”, “.md”,
    “.txt”, “.env”, “.properties”,
}

SPECIAL_FILES = {
    “.gitignore”, “.gitattributes”, “.editorconfig”,
    “.npmrc”, “.nvmrc”, “.node-version”,
    “Dockerfile”, “Makefile”,
}

EXCLUDED_DIRS = {
    “.git”, “node_modules”, “vendor”, “dist”,
    “build”, “coverage”, “.next”, “.cache”,
    “__pycache__”, “.venv”, “venv”,
}

EXCLUDED_FILES = {
    “package-lock.json”, “npm-shrinkwrap.json”,
    “yarn.lock”, “pnpm-lock.yaml”,
    “bun.lock”, “bun.lockb”,
}

REPLACEMENTS = {
    # Smart double quotes
    “\u201c”: ‘”’,
    “\u201d”: ‘”’,
    “\u201e”: ‘”’,
    “\u201f”: ‘”’,
    “\u275d”: ‘”’,
    “\u275e”: ‘”’,
    “\u301d”: ‘”’,
    “\u301e”: ‘”’,
    “\u301f”: ‘”’,
    “\uff02”: ‘”’,

    # Smart single quotes and apostrophes
    “\u2018”: “’”,
    “\u2019”: “’”,
    “\u201a”: “’”,
    “\u201b”: “’”,
    “\u275b”: “’”,
    “\u275c”: “’”,
    “\uff07”: “’”,

    # Dashes and hyphens
    “\u2014”: “—“,
    “\u2013”: “-“,
    “\u2012”: “-“,
    “\u2010”: “-“,
    “\u2011”: “-“,
    “\u2043”: “-“,
    “\u2212”: “-“,
    “\u2e3a”: “—“,
    “\u2e3b”: “—“,
    “\ufe58”: “—“,
    “\ufe63”: “-“,
    “\uff0d”: “-“,

    # Ellipsis
    “\u2026”: “...”,

    # Unicode spaces
    “\u00a0”: “ “,
    “\u1680”: “ “,
    “\u2000”: “ “,
    “\u2001”: “ “,
    “\u2002”: “ “,
    “\u2003”: “ “,
    “\u2004”: “ “,
    “\u2005”: “ “,
    “\u2006”: “ “,
    “\u2007”: “ “,
    “\u2008”: “ “,
    “\u2009”: “ “,
    “\u200a”: “ “,
    “\u202f”: “ “,
    “\u205f”: “ “,
    “\u3000”: “ “,

    # Invisible formatting characters
    “\ufeff”: “”,
    “\u00ad”: “”,
    “\u034f”: “”,
    “\u061c”: “”,
    “\u180e”: “”,
    “\u200b”: “”,
    “\u200c”: “”,
    “\u200d”: “”,
    “\u2060”: “”,
    “\u2061”: “”,
    “\u2062”: “”,
    “\u2063”: “”,
    “\u2064”: “”,
    “\u2066”: “”,
    “\u2067”: “”,
    “\u2068”: “”,
    “\u2069”: “”,
    “\u202a”: “”,
    “\u202b”: “”,
    “\u202c”: “”,
    “\u202d”: “”,
    “\u202e”: “”,
}


def normalize_text(source: str) -> str:
    “””Normalize supported Unicode typography.”””
    for old, new in REPLACEMENTS.items():
        source = source.replace(old, new)

    # Remove unexpected control characters, preserving normal whitespace.
    source = “”.join(
        char
        for char in source
        if char in “\t\n\r”
        or unicodedata.category(char) != “Cc”
    )

    return source


def discover_files(root: Path) -> list[Path]:
    “””Discover supported text files recursively.”””
    files = []

    for path in root.rglob(“*”):
        if not path.is_file() or path.is_symlink():
            continue

        relative = path.relative_to(root)

        if any(part in EXCLUDED_DIRS for part in relative.parts):
            continue

        if path.name in EXCLUDED_FILES:
            continue

        if (
            path.name in SPECIAL_FILES
            or path.suffix.lower() in EXTENSIONS
        ):
            files.append(path)

    return sorted(files)


def remaining_issues(source: str) -> list[str]:
    “””Identify unsupported invisible/control characters.”””
    issues = []

    for position, char in enumerate(source):
        category = unicodedata.category(char)

        if category in {“Cf”, “Cc”} and char not in “\t\n\r”:
            issues.append(
                f”U+{ord(char):04X} “
                f”{unicodedata.name(char, ‘UNKNOWN’)} “
                f”at character {position}”
            )

    return issues


def process_file(
    path: Path,
    dry_run: bool,
) -> tuple[bool, list[str]]:
    “””Normalize one UTF-8 file safely.”””
    try:
        raw = path.read_bytes()

        if b”\x00” in raw:
            return False, []

        if raw.startswith(b”\xef\xbb\xbf”):
            raw = raw[3:]

        source = raw.decode(“utf-8”)
        updated = normalize_text(source)

        changed = updated != source

        if changed and not dry_run:
            path.write_text(
                updated,
                encoding=“utf-8”,
                newline=“\n”,
            )

        return changed, remaining_issues(updated)

    except (OSError, UnicodeDecodeError) as exc:
        return False, [f”ERROR: {exc}”]


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=“Normalize Unicode smart characters in source files.”
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=Path.cwd(),
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Detect changes without modifying files.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Fail if invisible or control characters remain.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {VERSION}”,
    )

    return parser.parse_args()


def main() -> int:
    args = parse_args()

    root = args.root.expanduser()

    if root.is_symlink() or not root.is_dir():
        print(“ERROR: Invalid or unsafe root directory.”, file=sys.stderr)
        return 2

    root = root.resolve()

    scanned = 0
    changed = 0
    failures = 0

    print(“=“ * 72)
    print(“MEDORBITS UNICODE NORMALIZATION”)
    print(f”Version: {VERSION}”)
    print(f”Root: {root}”)
    print(f”Dry run: {args.dry_run}”)
    print(“=“ * 72)

    for path in discover_files(root):
        scanned += 1
        was_changed, issues = process_file(path, args.dry_run)

        if was_changed:
            changed += 1
            action = “WOULD NORMALIZE” if args.dry_run else “NORMALIZED”
            print(f”{action}: {path.relative_to(root)}”)

        if issues:
            failures += len(issues)

            for issue in issues:
                print(f”WARNING: {path.relative_to(root)}: {issue}”)

    print(“\n” + “=“ * 72)
    print(“NORMALIZATION SUMMARY”)
    print(“=“ * 72)
    print(f”Files scanned: {scanned}”)
    print(f”Files changed: {changed}”)
    print(f”Remaining issues: {failures}”)
    print(“=“ * 72)

    if args.strict and failures:
        return 1

    return 0


if __name__ == “__main__”:
    raise SystemExit(main())
