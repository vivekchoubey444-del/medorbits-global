#!/usr/bin/env python3
# =============================================================================
# MEDORBITS GLOBAL
# Unicode Smart Character Normalizer
# File: .github/scripts/normalize-unicode.py
# Version: 2.0.0
#
# PURPOSE
#   - Normalize typographic Unicode characters in source/configuration files.
#   - Replace smart quotation marks with ASCII quotation marks.
#   - Normalize Unicode dashes, hyphens and minus signs.
#   - Normalize Unicode whitespace.
#   - Remove UTF-8 byte-order marks.
#   - Remove unsupported invisible formatting characters.
#   - Remove unexpected control characters.
#   - Preserve multilingual scripts and emojis.
#   - Preserve zero-width joiners and non-joiners.
#   - Support dry-run and strict validation modes.
#
# SECURITY
#   - Never executes repository source code.
#   - Never modifies binary files.
#   - Never modifies dependency lockfiles.
#   - Never follows symbolic links.
#   - Uses strict UTF-8 decoding.
#   - Writes normalized content as UTF-8.
#
# RUNTIME
#   - Python >= 3.10
#
# =============================================================================

from __future__ import annotations

import argparse
import sys
import unicodedata
from pathlib import Path

VERSION = “2.0.0”

# =============================================================================
# SUPPORTED FILE EXTENSIONS
# =============================================================================

EXTENSIONS = {
    “.py”,
    “.pyi”,
    “.js”,
    “.mjs”,
    “.cjs”,
    “.ts”,
    “.tsx”,
    “.jsx”,
    “.json”,
    “.jsonc”,
    “.yaml”,
    “.yml”,
    “.toml”,
    “.ini”,
    “.cfg”,
    “.sh”,
    “.bash”,
    “.css”,
    “.scss”,
    “.html”,
    “.htm”,
    “.xml”,
    “.svg”,
    “.sql”,
    “.md”,
    “.txt”,
    “.properties”,
}

SPECIAL_FILES = {
    “.gitignore”,
    “.gitattributes”,
    “.editorconfig”,
    “.npmrc”,
    “.nvmrc”,
    “.node-version”,
    “Dockerfile”,
    “Makefile”,
}

EXCLUDED_DIRS = {
    “.git”,
    “node_modules”,
    “vendor”,
    “dist”,
    “build”,
    “coverage”,
    “.next”,
    “.cache”,
    “__pycache__”,
    “.venv”,
    “venv”,
}

EXCLUDED_FILES = {
    “package-lock.json”,
    “npm-shrinkwrap.json”,
    “yarn.lock”,
    “pnpm-lock.yaml”,
    “bun.lock”,
    “bun.lockb”,
}

# =============================================================================
# UNICODE REPLACEMENT MAP
#
# All replacement values are ASCII.
#
# ZWJ (U+200D) and ZWNJ (U+200C) are intentionally preserved.
# They are required for legitimate multilingual text and emoji sequences.
# =============================================================================

REPLACEMENTS = {

    # -————————————————————————
    # Smart double quotation marks
    # -————————————————————————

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

    # -————————————————————————
    # Smart single quotation marks and apostrophes
    # -————————————————————————

    “\u2018”: “’”,
    “\u2019”: “’”,
    “\u201a”: “’”,
    “\u201b”: “’”,
    “\u275b”: “’”,
    “\u275c”: “’”,
    “\uff07”: “’”,

    # -————————————————————————
    # Dashes and hyphens
    # -————————————————————————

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

    # -————————————————————————
    # Ellipsis
    # -————————————————————————

    “\u2026”: “...”,

    # -————————————————————————
    # Unicode spaces
    # -————————————————————————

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

    # -————————————————————————
    # Byte-order mark and unsupported invisible characters
    # -————————————————————————

    “\ufeff”: “”,
    “\u00ad”: “”,
    “\u034f”: “”,
    “\u061c”: “”,
    “\u180e”: “”,
    “\u200b”: “”,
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

# =============================================================================
# PRESERVED FORMAT CHARACTERS
# =============================================================================

PRESERVED_FORMAT_CHARACTERS = {
    “\u200c”,  # Zero-width non-joiner
    “\u200d”,  # Zero-width joiner
}

# =============================================================================
# FILE DISCOVERY
# =============================================================================


def discover_files(root: Path) -> list[Path]:
    “””Discover supported tracked-style repository files recursively.”””

    files: list[Path] = []

    for path in root.rglob(“*”):

        if path.is_symlink() or not path.is_file():
            continue

        try:
            relative = path.relative_to(root)
        except ValueError:
            continue

        if any(
            part in EXCLUDED_DIRS
            for part in relative.parts
        ):
            continue

        if path.name in EXCLUDED_FILES:
            continue

        is_environment_file = path.name.startswith(“.env”)

        if (
            path.name in SPECIAL_FILES
            or path.suffix.lower() in EXTENSIONS
            or is_environment_file
        ):
            files.append(path)

    return sorted(files)


# =============================================================================
# NORMALIZATION
# =============================================================================


def normalize_text(source: str) -> str:
    “””Normalize supported Unicode typography while preserving scripts.”””

    for old, new in REPLACEMENTS.items():
        source = source.replace(old, new)

    # Normalize Unicode horizontal whitespace.
    # Preserve tabs and existing line breaks.
    source = “”.join(
        “ “
        if char.isspace() and char not in “\t\n\r”
        else char
        for char in source
    )

    # Normalize Unicode line and paragraph separators.
    source = source.replace(“\u2028”, “\n”)
    source = source.replace(“\u2029”, “\n”)

    # Remove unexpected control characters.
    # Preserve tabs, line feeds and carriage returns.
    source = “”.join(
        char
        for char in source
        if char in “\t\n\r”
        or unicodedata.category(char) != “Cc”
    )

    return source


# =============================================================================
# REMAINING ISSUE DETECTION
# =============================================================================


def remaining_issues(source: str) -> list[str]:
    “””Identify unsupported invisible and control characters.”””

    issues: list[str] = []

    for position, char in enumerate(source):

        category = unicodedata.category(char)

        if category == “Cc” and char not in “\t\n\r”:
            issues.append(
                f”U+{ord(char):04X} “
                f”{unicodedata.name(char, ‘UNKNOWN’)} “
                f”at character {position}”
            )

        elif (
            category == “Cf”
            and char not in PRESERVED_FORMAT_CHARACTERS
        ):
            issues.append(
                f”U+{ord(char):04X} “
                f”{unicodedata.name(char, ‘UNKNOWN’)} “
                f”at character {position}”
            )

    return issues


# =============================================================================
# FILE PROCESSING
# =============================================================================


def process_file(
    path: Path,
    dry_run: bool,
) -> tuple[bool, list[str]]:
    “””Normalize one UTF-8 file safely.”””

    try:

        if path.is_symlink() or not path.is_file():
            return False, []

        raw = path.read_bytes()

        # Skip binary-like content.
        if b”\x00” in raw:
            return False, []

        original = raw

        # Remove UTF-8 BOM.
        if raw.startswith(b”\xef\xbb\xbf”):
            raw = raw[3:]

        try:
            source = raw.decode(“utf-8”, errors=“strict”)

        except UnicodeDecodeError as exc:
            return False, [
                f”ERROR: Invalid UTF-8 encoding: {exc}”
            ]

        updated = normalize_text(source)

        # Compare encoded content against the original bytes.
        # This ensures BOM-only changes are detected.
        updated_bytes = updated.encode(“utf-8”)

        changed = updated_bytes != original

        if changed and not dry_run:

            if path.is_symlink():
                return False, [
                    “ERROR: Refusing to write through a symbolic link.”
                ]

            path.write_bytes(updated_bytes)

        issues = remaining_issues(updated)

        return changed, issues

    except OSError as exc:
        return False, [
            f”ERROR: {exc}”
        ]


# =============================================================================
# COMMAND-LINE ARGUMENTS
# =============================================================================


def parse_args() -> argparse.Namespace:
    “””Parse command-line arguments.”””

    parser = argparse.ArgumentParser(
        description=(
            “Normalize Unicode smart characters in “
            “MedOrbits source and configuration files.”
        )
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
        help=“Detect normalization changes without modifying files.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Fail if unsupported invisible/control characters remain.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {VERSION}”,
    )

    return parser.parse_args()


# =============================================================================
# MAIN EXECUTION
# =============================================================================


def main() -> int:
    “””Run the Unicode normalization process.”””

    args = parse_args()

    root = args.root.expanduser()

    if root.is_symlink() or not root.is_dir():
        print(
            “ERROR: Invalid or unsafe root directory.”,
            file=sys.stderr,
        )
        return 2

    root = root.resolve()

    scanned = 0
    changed = 0
    failures = 0
    skipped = 0

    print(“=“ * 76)
    print(“MEDORBITS UNICODE NORMALIZATION”)
    print(“=“ * 76)
    print(f”Version: {VERSION}”)
    print(f”Root: {root}”)
    print(f”Dry run: {args.dry_run}”)
    print(f”Strict mode: {args.strict}”)
    print(“=“ * 76)

    for path in discover_files(root):

        scanned += 1

        was_changed, issues = process_file(
            path,
            args.dry_run,
        )

        relative = path.relative_to(root)

        if was_changed:

            changed += 1

            action = (
                “WOULD NORMALIZE”
                if args.dry_run
                else “NORMALIZED”
            )

            print(f”{action}: {relative}”)

        if issues:

            failures += len(issues)

            for issue in issues:
                print(
                    f”WARNING: {relative}: {issue}”
                )

        if not was_changed and not issues:
            # This is informational only; the file may also be unchanged.
            pass

    # =========================================================================
    # SUMMARY
    # =========================================================================

    print()
    print(“=“ * 76)
    print(“NORMALIZATION SUMMARY”)
    print(“=“ * 76)
    print(f”Files scanned:       {scanned}”)
    print(f”Files changed:       {changed}”)
    print(f”Remaining issues:    {failures}”)
    print(“=“ * 76)

    if args.strict and failures:
        print(
            “ERROR: Strict Unicode validation failed.”,
            file=sys.stderr,
        )
        return 1

    if failures:
        print(
            “WARNING: Unsupported Unicode characters remain.”
        )

    print(“Unicode normalization completed.”)

    return 0


# =============================================================================
# ENTRY POINT
# =============================================================================


if __name__ == “__main__”:
    raise SystemExit(main())