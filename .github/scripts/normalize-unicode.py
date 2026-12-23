#!/usr/bin/env python3
# =============================================================================
# MEDORBITS GLOBAL
# UNICODE SMART CHARACTER NORMALIZER AND VALIDATION ENGINE
# =============================================================================
# File        : .github/scripts/normalize-unicode.py
# Version     : 3.0.0
# Policy      : MO-UNICODE-NORMALIZATION-003
# Project     : MedOrbits Global
# Runtime     : Python >= 3.10
# Dependencies: Python standard library only
#
# PURPOSE
#   - Normalize typographic Unicode characters in eligible repository files.
#   - Replace smart quotation marks with ASCII quotation marks.
#   - Normalize Unicode dashes, hyphens and minus signs.
#   - Normalize Unicode whitespace without changing line structure.
#   - Remove UTF-8 byte-order marks.
#   - Remove selected unsupported invisible formatting characters.
#   - Remove unexpected control characters.
#   - Preserve multilingual scripts, combining marks and emojis.
#   - Preserve zero-width joiners and non-joiners.
#   - Preserve emoji variation selectors and emoji tag sequences.
#   - Support dry-run, strict validation and JSON reporting.
#   - Avoid modifying dependency lockfiles and binary files.
#   - Avoid following symbolic links.
#   - Write modified files atomically.
#
# SECURITY
#   - Never executes repository source code.
#   - Never modifies binary files.
#   - Never modifies dependency lockfiles.
#   - Never follows symbolic links.
#   - Uses strict UTF-8 decoding.
#   - Does not normalize outside the specified repository root.
#   - Preserves original file permissions where possible.
#   - Does not normalize Git metadata.
#
# IMPORTANT
#   Unicode normalization is not automatically safe for every file format.
#   Review changes to source code, JSON, YAML, shell scripts and documentation.
#   This tool performs typography normalization, not full Unicode NFC/NFKC
#   canonical normalization.
#
# EXIT CODES
#   0   Completed successfully; no strict validation failure.
#   1   Strict validation failed or file processing failures occurred.
#   2   Invalid configuration or execution error.
#   130 Interrupted.
# =============================================================================

from __future__ import annotations

import argparse
import json
import os
import stat
import sys
import tempfile
import unicodedata

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any


# =============================================================================
# CONFIGURATION
# =============================================================================

VERSION = "3.0.0"
POLICY_ID = "MO-UNICODE-NORMALIZATION-003"

MAX_FILE_BYTES = 5 * 1024 * 1024
MAX_TOTAL_BYTES = 200 * 1024 * 1024

MAX_ISSUES_PER_FILE = 200

REPORT_DIRECTORY = Path(".github") / "security-reports"
DEFAULT_REPORT_NAME = "unicode-normalization.json"

# =============================================================================
# SUPPORTED FILE EXTENSIONS
# =============================================================================

EXTENSIONS = {
    ".py",
    ".pyi",
    ".js",
    ".mjs",
    ".cjs",
    ".ts",
    ".tsx",
    ".jsx",
    ".json",
    ".jsonc",
    ".yaml",
    ".yml",
    ".toml",
    ".ini",
    ".cfg",
    ".sh",
    ".bash",
    ".css",
    ".scss",
    ".html",
    ".htm",
    ".xml",
    ".svg",
    ".sql",
    ".md",
    ".mdx",
    ".txt",
    ".properties",
}

SPECIAL_FILES = {
    ".gitignore",
    ".gitattributes",
    ".editorconfig",
    ".npmrc",
    ".nvmrc",
    ".node-version",
    "Dockerfile",
    "Makefile",
}

EXCLUDED_DIRS = {
    ".git",
    ".hg",
    ".svn",
    "node_modules",
    "vendor",
    "dist",
    "build",
    "coverage",
    ".next",
    ".nuxt",
    ".output",
    ".cache",
    "__pycache__",
    ".venv",
    "venv",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".tox",
    ".idea",
    ".vscode",
    "security-backups",
}

EXCLUDED_FILES = {
    "package-lock.json",
    "npm-shrinkwrap.json",
    "yarn.lock",
    "pnpm-lock.yaml",
    "bun.lock",
    "bun.lockb",
    "poetry.lock",
    "Pipfile.lock",
    "uv.lock",
    "Cargo.lock",
    "composer.lock",
    "Gemfile.lock",
    "go.sum",
}

# Environment files are deliberately excluded from automatic normalization.
# They may contain real credentials or deployment-specific configuration.
EXCLUDED_ENV_PREFIXES = (
    ".env",
)

EXCLUDED_EXACT_NAMES = {
    ".netrc",
    ".git-credentials",
    "credentials",
    "credentials.json",
    "secrets.json",
    "service-account.json",
    "service-account-key.json",
}

# =============================================================================
# UNICODE REPLACEMENT MAP
# =============================================================================
#
# All replacement values are ASCII.
#
# Zero-width joiners and non-joiners are intentionally preserved.
# Emoji variation selectors and tag characters are intentionally preserved.
#
# Typography normalization is not equivalent to Unicode NFC/NFKC.
# =============================================================================

REPLACEMENTS: dict[str, str] = {

    # -------------------------------------------------------------------------
    # Smart double quotation marks
    # -------------------------------------------------------------------------

    "\u201c": '"',
    "\u201d": '"',
    "\u201e": '"',
    "\u201f": '"',
    "\u275d": '"',
    "\u275e": '"',
    "\u301d": '"',
    "\u301e": '"',
    "\u301f": '"',
    "\uff02": '"',

    # -------------------------------------------------------------------------
    # Smart single quotation marks and apostrophes
    # -------------------------------------------------------------------------

    "\u2018": "'",
    "\u2019": "'",
    "\u201a": "'",
    "\u201b": "'",
    "\u275b": "'",
    "\u275c": "'",
    "\uff07": "'",

    # -------------------------------------------------------------------------
    # Dashes and hyphens
    # -------------------------------------------------------------------------

    "\u2014": "--",
    "\u2013": "-",
    "\u2012": "-",
    "\u2010": "-",
    "\u2011": "-",
    "\u2043": "-",
    "\u2212": "-",
    "\u2e3a": "--",
    "\u2e3b": "--",
    "\ufe58": "--",
    "\ufe63": "-",
    "\uff0d": "-",

    # -------------------------------------------------------------------------
    # Ellipsis
    # -------------------------------------------------------------------------

    "\u2026": "...",

    # -------------------------------------------------------------------------
    # Unicode spaces
    # -------------------------------------------------------------------------

    "\u00a0": " ",
    "\u1680": " ",
    "\u2000": " ",
    "\u2001": " ",
    "\u2002": " ",
    "\u2003": " ",
    "\u2004": " ",
    "\u2005": " ",
    "\u2006": " ",
    "\u2007": " ",
    "\u2008": " ",
    "\u2009": " ",
    "\u200a": " ",
    "\u202f": " ",
    "\u205f": " ",
    "\u3000": " ",

    # -------------------------------------------------------------------------
    # Byte-order mark and selected invisible formatting characters
    # -------------------------------------------------------------------------

    "\ufeff": "",
    "\u00ad": "",
    "\u034f": "",
    "\u061c": "",
    "\u180e": "",
    "\u200b": "",
    "\u2060": "",
    "\u2061": "",
    "\u2062": "",
    "\u2063": "",
    "\u2064": "",
    "\u2066": "",
    "\u2067": "",
    "\u2068": "",
    "\u2069": "",
    "\u202a": "",
    "\u202b": "",
    "\u202c": "",
    "\u202d": "",
    "\u202e": "",
}

# =============================================================================
# PRESERVED FORMAT CHARACTERS
# =============================================================================

PRESERVED_FORMAT_CHARACTERS = {
    "\u200c",  # Zero-width non-joiner
    "\u200d",  # Zero-width joiner
}

# Variation selectors are required for legitimate emoji and text presentation.
PRESERVED_VARIATION_SELECTORS = {
    "\ufe0e",
    "\ufe0f",
}

# Unicode tag characters can form valid emoji flag sequences.
PRESERVED_EMOJI_TAG_CHARACTERS = {
    "\U000e0020",
    "\U000e0021",
    "\U000e0022",
    "\U000e0023",
    "\U000e0024",
    "\U000e0025",
    "\U000e0026",
    "\U000e0027",
    "\U000e0028",
    "\U000e0029",
    "\U000e002a",
    "\U000e002b",
    "\U000e002c",
    "\U000e002d",
    "\U000e002e",
    "\U000e002f",
    "\U000e0030",
    "\U000e0031",
    "\U000e0032",
    "\U000e0033",
    "\U000e0034",
    "\U000e0035",
    "\U000e0036",
    "\U000e0037",
    "\U000e0038",
    "\U000e0039",
    "\U000e003a",
    "\U000e003b",
    "\U000e003c",
    "\U000e003d",
    "\U000e003e",
    "\U000e003f",
    "\U000e0040",
    "\U000e0041",
    "\U000e0042",
    "\U000e0043",
    "\U000e0044",
    "\U000e0045",
    "\U000e0046",
    "\U000e0047",
    "\U000e0048",
    "\U000e0049",
    "\U000e004a",
    "\U000e004b",
    "\U000e004c",
    "\U000e004d",
    "\U000e004e",
    "\U000e004f",
    "\U000e0050",
    "\U000e0051",
    "\U000e0052",
    "\U000e0053",
    "\U000e0054",
    "\U000e0055",
    "\U000e0056",
    "\U000e0057",
    "\U000e0058",
    "\U000e0059",
    "\U000e005a",
    "\U000e005b",
    "\U000e005c",
    "\U000e005d",
    "\U000e005e",
    "\U000e005f",
    "\U000e0060",
    "\U000e0061",
    "\U000e0062",
    "\U000e0063",
    "\U000e0064",
    "\U000e0065",
    "\U000e0066",
    "\U000e0067",
    "\U000e0068",
    "\U000e0069",
    "\U000e006a",
    "\U000e006b",
    "\U000e006c",
    "\U000e006d",
    "\U000e006e",
    "\U000e006f",
    "\U000e0070",
    "\U000e0071",
    "\U000e0072",
    "\U000e0073",
    "\U000e0074",
    "\U000e0075",
    "\U000e0076",
    "\U000e0077",
    "\U000e0078",
    "\U000e0079",
    "\U000e007a",
    "\U000e007b",
    "\U000e007c",
    "\U000e007d",
    "\U000e007e",
    "\U000e007f",
}

# =============================================================================
# RESULT MODELS
# =============================================================================


@dataclass
class FileResult:
    path: str
    changed: bool = False
    scanned_bytes: int = 0
    issue_count: int = 0
    issues: list[str] = field(default_factory=list)
    error: str = ""


@dataclass
class ScanSummary:
    root: str
    started_at: str

    finished_at: str = ""

    scanned: int = 0
    changed: int = 0
    skipped: int = 0
    failed: int = 0
    remaining_issues: int = 0

    scanned_bytes: int = 0

    dry_run: bool = False
    strict: bool = False

    results: list[FileResult] = field(default_factory=list)

    warnings: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)


# =============================================================================
# FILE DISCOVERY
# =============================================================================


def is_excluded_path(
    relative: Path,
) -> bool:
    if any(
        part in EXCLUDED_DIRS
        for part in relative.parts
    ):
        return True

    if relative.name in EXCLUDED_FILES:
        return True

    if relative.name in EXCLUDED_EXACT_NAMES:
        return True

    if relative.name.lower().startswith(
        EXCLUDED_ENV_PREFIXES
    ):
        return True

    return False


def is_supported_file(
    path: Path,
) -> bool:
    return (
        path.name in SPECIAL_FILES
        or path.suffix.lower() in EXTENSIONS
    )


def discover_files(
    root: Path,
) -> list[Path]:
    """Discover eligible repository files without following symlinks."""

    files: list[Path] = []

    def walk_error(exc: OSError) -> None:
        raise exc

    for current_root, directories, filenames in os.walk(
        root,
        topdown=True,
        followlinks=False,
        onerror=walk_error,
    ):
        current = Path(current_root)

        # Do not traverse excluded or symlinked directories.
        directories[:] = sorted(
            directory
            for directory in directories
            if (
                directory not in EXCLUDED_DIRS
                and not (current / directory).is_symlink()
            )
        )

        for filename in sorted(filenames):
            path = current / filename

            if path.is_symlink():
                continue

            if not path.is_file():
                continue

            try:
                relative = path.relative_to(root)
            except ValueError:
                continue

            if is_excluded_path(relative):
                continue

            if not is_supported_file(path):
                continue

            files.append(path)

    return sorted(files)


# =============================================================================
# SAFE PATH VALIDATION
# =============================================================================


def safe_repository_path(
    root: Path,
    path: Path,
) -> bool:
    """Verify that a file remains inside the repository root."""

    try:
        if path.is_symlink():
            return False

        resolved = path.resolve(strict=True)
        resolved.relative_to(root)

        if not resolved.is_file():
            return False

        current = root

        relative = path.relative_to(root)

        for part in relative.parts:
            current = current / part

            if current.is_symlink():
                return False

        return True

    except (OSError, ValueError):
        return False


# =============================================================================
# NORMALIZATION
# =============================================================================


def normalize_text(
    source: str,
) -> str:
    """
    Normalize supported Unicode typography.

    This deliberately avoids broad NFKC normalization because compatibility
    normalization can alter multilingual text, mathematical symbols,
    presentation characters and source-code identifiers.
    """

    for old, new in REPLACEMENTS.items():
        source = source.replace(old, new)

    # Normalize Unicode horizontal whitespace.
    # Preserve tabs and existing line endings.
    source = "".join(
        " "
        if char.isspace() and char not in "\t\n\r"
        else char
        for char in source
    )

    # Normalize Unicode line and paragraph separators.
    source = source.replace("\u2028", "\n")
    source = source.replace("\u2029", "\n")

    # Remove unexpected control characters.
    # Preserve tabs, line feeds and carriage returns.
    source = "".join(
        char
        for char in source
        if (
            char in "\t\n\r"
            or unicodedata.category(char) != "Cc"
        )
    )

    return source


# =============================================================================
# REMAINING ISSUE DETECTION
# =============================================================================


def is_preserved_format_character(
    char: str,
) -> bool:
    return (
        char in PRESERVED_FORMAT_CHARACTERS
        or char in PRESERVED_VARIATION_SELECTORS
        or char in PRESERVED_EMOJI_TAG_CHARACTERS
    )


def remaining_issues(
    source: str,
    *,
    max_issues: int = MAX_ISSUES_PER_FILE,
) -> list[str]:
    """Identify unsupported invisible and control characters."""

    issues: list[str] = []

    for position, char in enumerate(source):
        category = unicodedata.category(char)

        if (
            category == "Cc"
            and char not in "\t\n\r"
        ):
            issues.append(
                f"U+{ord(char):04X} "
                f"{unicodedata.name(char, 'UNKNOWN')} "
                f"at character {position}"
            )

        elif (
            category == "Cf"
            and not is_preserved_format_character(char)
        ):
            issues.append(
                f"U+{ord(char):04X} "
                f"{unicodedata.name(char, 'UNKNOWN')} "
                f"at character {position}"
            )

        elif category == "Cs":
            issues.append(
                f"U+{ord(char):04X} "
                "SURROGATE CODE POINT "
                f"at character {position}"
            )

        if len(issues) >= max_issues:
            issues.append(
                "Additional Unicode issues were omitted."
            )
            break

    return issues


# =============================================================================
# ATOMIC FILE WRITING
# =============================================================================


def atomic_write(
    path: Path,
    content: bytes,
    *,
    mode: int | None = None,
) -> None:
    """Atomically replace a regular file without following symlinks."""

    if path.is_symlink():
        raise OSError(
            "Refusing to write through a symbolic link."
        )

    if path.exists() and not path.is_file():
        raise OSError(
            "Target is not a regular file."
        )

    path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    if path.parent.is_symlink():
        raise OSError(
            "Refusing to write through a symlinked parent directory."
        )

    if mode is None:
        if path.exists():
            mode = stat.S_IMODE(path.stat().st_mode)
        else:
            mode = 0o644

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{path.name}.",
        suffix=".tmp",
        dir=path.parent,
    )

    temporary_path = Path(temporary_name)

    try:
        if hasattr(os, "fchmod"):
            os.fchmod(descriptor, mode)

        with os.fdopen(descriptor, "wb") as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        # Recheck target before replacement.
        if path.is_symlink():
            raise OSError(
                "Target became a symbolic link before replacement."
            )

        os.replace(
            temporary_path,
            path,
        )

    finally:
        temporary_path.unlink(missing_ok=True)


# =============================================================================
# FILE PROCESSING
# =============================================================================


def process_file(
    path: Path,
    root: Path,
    dry_run: bool,
) -> FileResult:
    """Normalize one eligible UTF-8 file safely."""

    relative = str(path.relative_to(root))

    result = FileResult(
        path=relative,
    )

    try:
        if not safe_repository_path(root, path):
            result.error = (
                "Unsafe, missing or symbolic-link path."
            )
            return result

        file_stat = path.stat()

        if file_stat.st_size > MAX_FILE_BYTES:
            result.error = (
                f"File exceeds maximum size of {MAX_FILE_BYTES} bytes."
            )
            return result

        flags = os.O_RDONLY

        if hasattr(os, "O_NOFOLLOW"):
            flags |= os.O_NOFOLLOW

        if hasattr(os, "O_BINARY"):
            flags |= os.O_BINARY

        descriptor = os.open(path, flags)

        with os.fdopen(descriptor, "rb") as handle:
            opened_stat = os.fstat(handle.fileno())

            if not stat.S_ISREG(opened_stat.st_mode):
                result.error = "File is not a regular file."
                return result

            if opened_stat.st_size > MAX_FILE_BYTES:
                result.error = (
                    "File exceeds maximum size during processing."
                )
                return result

            raw = handle.read(MAX_FILE_BYTES + 1)

        if len(raw) > MAX_FILE_BYTES:
            result.error = (
                "File exceeded maximum read size."
            )
            return result

        # Skip binary-like content.
        if b"\x00" in raw:
            result.error = "Binary-like content skipped."
            return result

        result.scanned_bytes = len(raw)

        original = raw

        # Remove UTF-8 BOM.
        if raw.startswith(b"\xef\xbb\xbf"):
            raw = raw[3:]

        try:
            source = raw.decode(
                "utf-8",
                errors="strict",
            )

        except UnicodeDecodeError as exc:
            result.error = (
                "Invalid UTF-8 encoding at byte position "
                f"{exc.start}."
            )
            return result

        updated = normalize_text(source)

        updated_bytes = updated.encode("utf-8")

        result.changed = updated_bytes != original

        result.issues = remaining_issues(updated)
        result.issue_count = len(result.issues)

        if result.changed and not dry_run:
            if not safe_repository_path(root, path):
                result.error = (
                    "File became unsafe before writing."
                )
                return result

            atomic_write(
                path,
                updated_bytes,
                mode=stat.S_IMODE(file_stat.st_mode),
            )

        return result

    except OSError as exc:
        result.error = (
            f"{exc.__class__.__name__}: {exc}"
        )
        return result


# =============================================================================
# REPORT GENERATION
# =============================================================================


def generate_report(
    summary: ScanSummary,
    output: Path,
) -> None:
    payload: dict[str, Any] = {
        "version": VERSION,
        "policy": POLICY_ID,
        "status": (
            "failed"
            if summary.failed
            else (
                "validation_failed"
                if summary.strict and summary.remaining_issues
                else "completed"
            )
        ),
        "started_at": summary.started_at,
        "finished_at": summary.finished_at,
        "root": summary.root,
        "options": {
            "dry_run": summary.dry_run,
            "strict": summary.strict,
        },
        "summary": {
            "files_scanned": summary.scanned,
            "files_changed": summary.changed,
            "files_skipped": summary.skipped,
            "files_failed": summary.failed,
            "remaining_issues": summary.remaining_issues,
            "bytes_scanned": summary.scanned_bytes,
        },
        "files": [
            {
                "path": item.path,
                "changed": item.changed,
                "scanned_bytes": item.scanned_bytes,
                "issue_count": item.issue_count,
                "issues": item.issues,
                "error": item.error,
            }
            for item in summary.results
        ],
        "warnings": summary.warnings,
        "errors": summary.errors,
        "limitations": [
            "This tool performs typography normalization, not NFC/NFKC.",
            "Binary files are not modified.",
            "Dependency lockfiles are excluded.",
            "Symbolic links are not followed.",
            "Files with invalid UTF-8 are not modified.",
            "Unicode normalization can change source-code semantics.",
            "Manual review and relevant project tests remain necessary.",
        ],
    }

    serialized = (
        json.dumps(
            payload,
            indent=2,
            ensure_ascii=False,
        ) + "\n"
    ).encode("utf-8")

    atomic_write(
        output,
        serialized,
        mode=0o600,
    )


# =============================================================================
# COMMAND-LINE ARGUMENTS
# =============================================================================


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Normalize Unicode smart characters in MedOrbits source, "
            "configuration and documentation files."
        )
    )

    parser.add_argument(
        "--root",
        type=Path,
        default=Path.cwd(),
        help="Repository root directory.",
    )

    parser.add_argument(
        "--dry-run",
        action="store_true",
        help=(
            "Detect normalization changes without modifying source files."
        ),
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help=(
            "Return exit code 1 when unsupported invisible/control "
            "characters remain or file processing fails."
        ),
    )

    parser.add_argument(
        "--report",
        type=Path,
        default=None,
        help=(
            "Optional JSON report output path. "
            "Default: .github/security-reports/unicode-normalization.json"
        ),
    )

    parser.add_argument(
        "--no-report",
        action="store_true",
        help="Disable JSON report generation.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"%(prog)s {VERSION}",
    )

    return parser.parse_args()


# =============================================================================
# MAIN EXECUTION
# =============================================================================


def main() -> int:
    args = parse_args()

    root_input = args.root.expanduser()

    if root_input.is_symlink() or not root_input.is_dir():
        print(
            "ERROR: Invalid or unsafe root directory.",
            file=sys.stderr,
        )
        return 2

    try:
        root = root_input.resolve(strict=True)
    except OSError:
        print(
            "ERROR: Could not resolve repository root.",
            file=sys.stderr,
        )
        return 2

    summary = ScanSummary(
        root=str(root),
        started_at=__import__("datetime").datetime.now(
            __import__("datetime").timezone.utc
        ).isoformat(),
        dry_run=args.dry_run,
        strict=args.strict,
    )

    print("=" * 76)
    print("MEDORBITS UNICODE NORMALIZATION")
    print("=" * 76)
    print(f"Version:    {VERSION}")
    print(f"Policy:     {POLICY_ID}")
    print(f"Root:       {root}")
    print(f"Dry run:    {args.dry_run}")
    print(f"Strict:     {args.strict}")
    print("=" * 76)

    try:
        files = discover_files(root)

        for path in files:
            if summary.scanned_bytes >= MAX_TOTAL_BYTES:
                summary.warnings.append(
                    "Total repository scan byte limit reached."
                )
                break

            result = process_file(
                path,
                root,
                args.dry_run,
            )

            summary.scanned += 1
            summary.scanned_bytes += result.scanned_bytes

            summary.results.append(result)

            if result.error:
                if (
                    result.error == "Binary-like content skipped."
                    or result.error.startswith(
                        "File exceeds maximum size"
                    )
                ):
                    summary.skipped += 1
                else:
                    summary.failed += 1

                print(
                    f"SKIPPED/ERROR: {result.path}: {result.error}"
                )

            if result.changed:
                summary.changed += 1

                action = (
                    "WOULD NORMALIZE"
                    if args.dry_run
                    else "NORMALIZED"
                )

                print(
                    f"{action}: {result.path}"
                )

            if result.issue_count:
                summary.remaining_issues += result.issue_count

                for issue in result.issues:
                    print(
                        f"WARNING: {result.path}: {issue}"
                    )

        summary.finished_at = (
            __import__("datetime").datetime.now(
                __import__("datetime").timezone.utc
            ).isoformat()
        )

        print()
        print("=" * 76)
        print("NORMALIZATION SUMMARY")
        print("=" * 76)
        print(f"Files scanned:       {summary.scanned}")
        print(f"Files changed:       {summary.changed}")
        print(f"Files skipped:       {summary.skipped}")
        print(f"Files failed:        {summary.failed}")
        print(f"Remaining issues:    {summary.remaining_issues}")
        print(f"Bytes scanned:       {summary.scanned_bytes}")
        print("=" * 76)

        if not args.no_report:
            report_path = (
                args.report
                if args.report is not None
                else root / REPORT_DIRECTORY / DEFAULT_REPORT_NAME
            )

            report_path = report_path.expanduser()

            if not report_path.is_absolute():
                report_path = root / report_path

            report_path = report_path.resolve()

            try:
                report_path.relative_to(root)
            except ValueError:
                print(
                    "ERROR: Report path must remain inside the repository.",
                    file=sys.stderr,
                )
                return 2

            generate_report(
                summary,
                report_path,
            )

            print(
                f"Report: {report_path.relative_to(root)}"
            )

        if args.strict and (
            summary.remaining_issues
            or summary.failed
        ):
            print(
                "ERROR: Strict Unicode validation failed.",
                file=sys.stderr,
            )
            return 1

        if summary.failed:
            print(
                "WARNING: Some files could not be processed."
            )
            return 1

        if summary.remaining_issues:
            print(
                "WARNING: Unsupported Unicode characters remain."
            )

        print(
            "Unicode normalization completed."
        )

        return 0

    except KeyboardInterrupt:
        print(
            "\nERROR: Interrupted by user.",
            file=sys.stderr,
        )
        return 130

    except OSError as exc:
        print(
            f"ERROR: {exc.__class__.__name__}: {exc}",
            file=sys.stderr,
        )
        return 2


# =============================================================================
# ENTRY POINT
# =============================================================================


if __name__ == "__main__":
    raise SystemExit(main())
