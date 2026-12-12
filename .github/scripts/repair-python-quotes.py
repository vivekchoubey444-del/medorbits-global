#!/usr/bin/env python3
# ============================================================
# MedOrbits — Advanced Python Typographic Quote Repair Engine
# File: .github/scripts/repair-python-quotes.py
# Version: 2.0.0
#
# FEATURES
#   1. Token-aware typographic quote normalization
#   2. Smart double-quote repair: “ ”
#   3. Smart single-quote repair: ‘ ’
#   4. Preserves legitimate strings and comments
#   5. Preserves UTF-8 BOM and Python encoding declarations
#   6. Python AST syntax validation
#   7. Tokenization validation
#   8. Atomic file replacement
#   9. Automatic timestamped backups
#  10. File permission and metadata preservation
#  11. Concurrent-change detection before replacement
#  12. Hard-link and symbolic-link protection
#  13. Dry-run and write modes
#  14. Unified diff preview
#  15. JSON and Markdown reports
#  16. Git-tracked and untracked file discovery
#  17. Configurable exclusions and file-size limits
#  18. Optional compile validation
#  19. Git whitespace validation
#  20. Detailed failure reporting
#
# REQUIREMENTS
#   Python >= 3.10
#
# DEFAULT:
#   Dry-run. No source files are modified.
#
# USAGE
#   python .github/scripts/repair-python-quotes.py
#   python .github/scripts/repair-python-quotes.py —write
#   python .github/scripts/repair-python-quotes.py —check
#   python .github/scripts/repair-python-quotes.py —root .
#   python .github/scripts/repair-python-quotes.py —write —diff
#   python .github/scripts/repair-python-quotes.py —write —compile
#   python .github/scripts/repair-python-quotes.py —no-report
# ============================================================

from __future__ import annotations

import argparse
import ast
import difflib
import hashlib
import io
import json
import os
import shutil
import stat
import subprocess
import sys
import tempfile
import tokenize

from concurrent.futures import ThreadPoolExecutor
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


VERSION = “2.0.0”

SCRIPT_ROOT = Path(__file__).resolve().parents[2]

DEFAULT_EXCLUDED = {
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
    “.next”,
    “.nuxt”,
    “.turbo”,
    “.cache”,
    “vendor”,
    “.idea”,
    “.vscode”,
    “.github-backups”,
    “site-packages”,
    “htmlcov”,
    “.tox”,
}

PYTHON_EXTENSIONS = {“.py”, “.pyi”}

# Only these token types are considered protected.
# Smart quotes inside strings and comments are intentionally preserved.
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

# Opening and closing typographic marks are normalized to
# ordinary Python string delimiters.
REPLACEMENTS = {
    “\u201c”: ‘”’,
    “\u201d”: ‘”’,
    “\u2018”: “’”,
    “\u2019”: “’”,
}

MAX_FILE_SIZE = 5 * 1024 * 1024
DEFAULT_WORKERS = min(8, max(1, os.cpu_count() or 1))

BACKUP_DIRECTORY = Path(
    “.github-backups/python-quote-repair”
)

REPORT_DIRECTORY = Path(
    “.github/reports/python-quote-repair”
)


# ============================================================
# DATA MODELS
# ============================================================

@dataclass
class FileResult:
    path: str
    status: str
    replacements: int = 0
    original_hash: str | None = None
    updated_hash: str | None = None
    backup: str | None = None
    encoding: str | None = None
    errors: list[str] = field(default_factory=list)
    diff: str | None = None


@dataclass
class RepairSummary:
    discovered: int = 0
    checked: int = 0
    requiring_repair: int = 0
    repaired: int = 0
    unchanged: int = 0
    skipped: int = 0
    failed: int = 0
    syntax_passed: int = 0
    syntax_failed: int = 0
    replacements: int = 0
    results: list[FileResult] = field(default_factory=list)

    @property
    def successful(self) -> bool:
        return self.failed == 0 and self.syntax_failed == 0


class RepairError(Exception):
    “””Raised when a source file cannot safely be repaired.”””


# ============================================================
# GENERAL HELPERS
# ============================================================

def log(message: str) -> None:
    print(f”[quote-repair] {message}”, flush=True)


def sha256_bytes(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


def utc_timestamp() -> str:
    return datetime.now(timezone.utc).isoformat()


def is_excluded(
    path: Path,
    root: Path,
    excluded: set[str],
) -> bool:
    try:
        relative = path.relative_to(root)
    except ValueError:
        return True

    return any(
        part in excluded
        for part in relative.parts
    )


def safe_relative(path: Path, root: Path) -> str:
    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return str(path)


# ============================================================
# FILE DISCOVERY
# ============================================================

def discover_python_files(
    root: Path,
    excluded: set[str],
    maximum_size: int,
) -> tuple[list[Path], list[str]]:
    discovered: list[Path] = []
    skipped: list[str] = []

    for current, directories, filenames in os.walk(
        root,
        followlinks=False,
    ):
        current_path = Path(current)

        directories[:] = [
            directory
            for directory in directories
            if directory not in excluded
            and not (current_path / directory).is_symlink()
        ]

        for filename in filenames:
            if Path(filename).suffix.lower() not in PYTHON_EXTENSIONS:
                continue

            path = current_path / filename

            if path.is_symlink():
                skipped.append(
                    f”{safe_relative(path, root)}: symbolic link”
                )
                continue

            if not path.is_file():
                continue

            if is_excluded(path, root, excluded):
                continue

            try:
                if path.stat().st_size > maximum_size:
                    skipped.append(
                        f”{safe_relative(path, root)}: file exceeds size limit”
                    )
                    continue
            except OSError as exc:
                skipped.append(
                    f”{safe_relative(path, root)}: stat failed: {exc}”
                )
                continue

            discovered.append(path.resolve())

    return sorted(set(discovered)), skipped


# ============================================================
# SOURCE ENCODING
# ============================================================

def decode_python_source(
    original_bytes: bytes,
) -> tuple[str, str]:
    “””
    Detect the source encoding using Python’s own tokenizer.

    This supports:
      - UTF-8
      - UTF-8 BOM
      - PEP 263 encoding declarations
      - Other supported Python source encodings
    “””

    try:
        encoding, _ = tokenize.detect_encoding(
            io.BytesIO(original_bytes).readline
        )

        source = original_bytes.decode(encoding)

        return source, encoding

    except (
        SyntaxError,
        UnicodeDecodeError,
        LookupError,
    ) as exc:
        raise RepairError(
            f”Unable to decode Python source: {exc}”
        ) from exc


def encode_python_source(
    source: str,
    encoding: str,
) -> bytes:
    try:
        return source.encode(encoding)
    except (UnicodeEncodeError, LookupError) as exc:
        raise RepairError(
            f”Unable to encode repaired source: {exc}”
        ) from exc


# ============================================================
# TOKEN-AWARE NORMALIZATION
# ============================================================

def normalize_source(
    source: str,
    filename: str,
) -> tuple[str, int]:
    “””
    Normalize typographic quote characters only when Python’s
    tokenizer identifies them as ERRORTOKEN characters.

    Existing Python strings and comments are protected.

    If other syntax errors exist, the repaired output must still
    pass AST validation before it can be written.
    “””

    try:
        tokens = list(
            tokenize.generate_tokens(
                io.StringIO(source).readline
            )
        )

    except (
        tokenize.TokenError,
        IndentationError,
        SyntaxError,
    ) as exc:
        raise RepairError(
            f”Unable to tokenize source safely: {exc}”
        ) from exc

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
        validate_python_source(source, filename)
        return source, 0

    lines = source.splitlines(keepends=True)

    replacements.sort(
        key=lambda item: (item[0], item[1]),
        reverse=True,
    )

    for row, column, replacement in replacements:
        line_index = row - 1

        if not 0 <= line_index < len(lines):
            raise RepairError(
                “Tokenizer returned an invalid source position.”
            )

        line = lines[line_index]

        if not 0 <= column < len(line):
            raise RepairError(
                “Tokenizer returned an invalid character position.”
            )

        original_character = line[column]

        if original_character not in REPLACEMENTS:
            raise RepairError(
                “Source changed during quote normalization.”
            )

        lines[line_index] = (
            line[:column]
            + replacement
            + line[column + 1:]
        )

    updated = “”.join(lines)

    validate_python_source(updated, filename)

    return updated, len(replacements)


# ============================================================
# PYTHON VALIDATION
# ============================================================

def validate_python_source(
    source: str,
    filename: str,
) -> None:
    try:
        ast.parse(
            source,
            filename=filename,
        )

        # Additional tokenizer pass catches lexical issues.
        list(
            tokenize.generate_tokens(
                io.StringIO(source).readline
            )
        )

    except (
        SyntaxError,
        tokenize.TokenError,
        IndentationError,
        ValueError,
    ) as exc:
        raise RepairError(
            f”Python syntax validation failed: {exc}”
        ) from exc


# ============================================================
# UNIFIED DIFF
# ============================================================

def create_diff(
    original: str,
    updated: str,
    filename: str,
) -> str:
    return “”.join(
        difflib.unified_diff(
            original.splitlines(keepends=True),
            updated.splitlines(keepends=True),
            fromfile=f”a/{filename}”,
            tofile=f”b/{filename}”,
        )
    )


# ============================================================
# BACKUP MANAGEMENT
# ============================================================

def create_backup(
    path: Path,
    original_bytes: bytes,
    root: Path,
    backup_directory: Path,
) -> Path:
    timestamp = datetime.now(
        timezone.utc
    ).strftime(“%Y%m%dT%H%M%S%fZ”)

    relative = path.relative_to(root)

    backup = (
        root
        / backup_directory
        / timestamp
        / relative
    )

    backup.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    original_stat = path.lstat()

    if not stat.S_ISREG(original_stat.st_mode):
        raise RepairError(
            “Refusing to back up a non-regular file.”
        )

    if backup.exists() or backup.is_symlink():
        raise RepairError(
            f”Backup already exists: {backup}”
        )

    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL

    if hasattr(os, “O_NOFOLLOW”):
        flags |= os.O_NOFOLLOW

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

        shutil.copystat(
            path,
            backup,
            follow_symlinks=False,
        )

    except Exception:
        if descriptor is not None:
            os.close(descriptor)

        try:
            backup.unlink(missing_ok=True)
        except OSError:
            pass

        raise

    return backup


# ============================================================
# ATOMIC WRITING
# ============================================================

def atomic_write(
    path: Path,
    content: bytes,
    expected_hash: str,
) -> None:
    “””
    Replace the original file atomically.

    The original file is checked immediately before replacement.
    If its contents have changed since reading, replacement stops.
    “””

    original_stat = path.lstat()

    if not stat.S_ISREG(original_stat.st_mode):
        raise RepairError(
            “Refusing to modify a non-regular file.”
        )

    if original_stat.st_nlink > 1:
        raise RepairError(
            “File has multiple hard links; refusing atomic replacement.”
        )

    current_hash = sha256_bytes(path.read_bytes())

    if current_hash != expected_hash:
        raise RepairError(
            “File changed during repair; refusing replacement.”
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

        current_stat = path.lstat()

        if (
            current_stat.st_dev != original_stat.st_dev
            or current_stat.st_ino != original_stat.st_ino
            or not stat.S_ISREG(current_stat.st_mode)
        ):
            raise RepairError(
                “File identity changed during repair.”
            )

        if sha256_bytes(path.read_bytes()) != expected_hash:
            raise RepairError(
                “File content changed before replacement.”
            )

        shutil.copystat(
            path,
            temporary_path,
            follow_symlinks=False,
        )

        os.replace(
            temporary_path,
            path,
        )

        temporary_path = None

        try:
            directory_fd = os.open(
                path.parent,
                os.O_RDONLY,
            )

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


# ============================================================
# SINGLE FILE REPAIR
# ============================================================

def repair_file(
    path: Path,
    root: Path,
    *,
    write: bool,
    show_diff: bool,
    backup_directory: Path,
) -> FileResult:
    relative = safe_relative(path, root)

    result = FileResult(
        path=relative,
        status=“pending”,
    )

    if path.is_symlink() or not path.is_file():
        raise RepairError(
            “File is missing or is a symbolic link.”
        )

    original_stat = path.lstat()

    if not stat.S_ISREG(original_stat.st_mode):
        raise RepairError(
            “Refusing non-regular file.”
        )

    original_bytes = path.read_bytes()
    original_hash = sha256_bytes(original_bytes)

    result.original_hash = original_hash

    source, encoding = decode_python_source(original_bytes)
    result.encoding = encoding

    updated, replacement_count = normalize_source(
        source,
        relative,
    )

    result.replacements = replacement_count

    if source == updated:
        result.status = “unchanged”
        result.updated_hash = original_hash
        return result

    updated_bytes = encode_python_source(
        updated,
        encoding,
    )

    # Validate the exact bytes that will be written.
    final_source, _ = decode_python_source(updated_bytes)
    validate_python_source(final_source, relative)

    result.updated_hash = sha256_bytes(updated_bytes)

    if show_diff:
        result.diff = create_diff(
            source,
            updated,
            relative,
        )

    if not write:
        result.status = “would-repair”
        return result

    if original_stat.st_nlink > 1:
        raise RepairError(
            “File has multiple hard links; refusing modification.”
        )

    backup = create_backup(
        path,
        original_bytes,
        root,
        backup_directory,
    )

    result.backup = safe_relative(backup, root)

    try:
        atomic_write(
            path,
            updated_bytes,
            expected_hash=original_hash,
        )

    except Exception as exc:
        raise RepairError(
            f”Replacement failed; backup retained at “
            f”{result.backup}: {exc}”
        ) from exc

    result.status = “repaired”

    return result


# ============================================================
# OPTIONAL COMPILE VALIDATION
# ============================================================

def validate_compile(
    files: list[Path],
    root: Path,
) -> tuple[int, int, list[str]]:
    passed = 0
    failed = 0
    errors: list[str] = []

    for path in files:
        if path.is_symlink():
            continue

        try:
            source, _ = decode_python_source(
                path.read_bytes()
            )

            compile(
                source,
                safe_relative(path, root),
                “exec”,
                dont_inherit=True,
            )

            passed += 1

        except Exception as exc:
            failed += 1
            errors.append(
                f”{safe_relative(path, root)}: {exc}”
            )

    return passed, failed, errors


# ============================================================
# GIT VALIDATION
# ============================================================

def validate_git_whitespace(
    root: Path,
) -> tuple[bool, str]:
    git = shutil.which(“git”)

    if not git or not (root / “.git”).exists():
        return True, “Git metadata unavailable; check skipped.”

    try:
        completed = subprocess.run(
            [git, “diff”, “—check”],
            cwd=root,
            capture_output=True,
            text=True,
            encoding=“utf-8”,
            errors=“replace”,
            timeout=120,
            check=False,
            shell=False,
        )

    except (
        OSError,
        subprocess.SubprocessError,
    ) as exc:
        return False, str(exc)

    output = “\n”.join(
        item for item in (
            completed.stdout.strip(),
            completed.stderr.strip(),
        ) if item
    )

    return completed.returncode == 0, output


# ============================================================
# REPORT GENERATION
# ============================================================

def generate_report(
    root: Path,
    summary: RepairSummary,
    *,
    write: bool,
    report_directory: Path,
) -> tuple[Path, Path]:
    destination = root / report_directory

    destination.mkdir(
        parents=True,
        exist_ok=True,
    )

    timestamp = utc_timestamp()

    payload = {
        “tool”: “MedOrbits Python Typographic Quote Repair”,
        “version”: VERSION,
        “timestamp”: timestamp,
        “repository”: str(root),
        “mode”: “write” if write else “dry-run”,
        “status”: “passed” if summary.successful else “failed”,
        “summary”: {
            “discovered”: summary.discovered,
            “checked”: summary.checked,
            “requiring_repair”: summary.requiring_repair,
            “repaired”: summary.repaired,
            “unchanged”: summary.unchanged,
            “skipped”: summary.skipped,
            “failed”: summary.failed,
            “syntax_passed”: summary.syntax_passed,
            “syntax_failed”: summary.syntax_failed,
            “replacements”: summary.replacements,
        },
        “files”: [
            asdict(item)
            for item in summary.results
        ],
    }

    json_path = destination / “quote-repair-report.json”
    markdown_path = destination / “quote-repair-report.md”

    json_path.write_text(
        json.dumps(payload, indent=2, ensure_ascii=False) + “\n”,
        encoding=“utf-8”,
    )

    lines = [
        “# MedOrbits Python Quote Repair Report”,
        “”,
        f”- Version: `{VERSION}`”,
        f”- Timestamp: `{timestamp}`”,
        f”- Repository: `{root}`”,
        f”- Mode: `{payload[‘mode’]}`”,
        f”- Status: **{payload[‘status’].upper()}**”,
        “”,
        “## Summary”,
        “”,
        “| Metric | Count |”,
        “|—|—:|”,
        f”| Discovered | {summary.discovered} |”,
        f”| Checked | {summary.checked} |”,
        f”| Requiring repair | {summary.requiring_repair} |”,
        f”| Repaired | {summary.repaired} |”,
        f”| Unchanged | {summary.unchanged} |”,
        f”| Skipped | {summary.skipped} |”,
        f”| Failed | {summary.failed} |”,
        f”| Syntax passed | {summary.syntax_passed} |”,
        f”| Syntax failed | {summary.syntax_failed} |”,
        f”| Replacements | {summary.replacements} |”,
        “”,
        “## File results”,
        “”,
    ]

    for item in summary.results:
        lines.extend([
            f”### `{item.path}`”,
            “”,
            f”- Status: `{item.status}`”,
            f”- Replacements: `{item.replacements}`”,
            f”- Encoding: `{item.encoding or ‘unknown’}`”,
        ])

        if item.backup:
            lines.append(f”- Backup: `{item.backup}`”)

        for error in item.errors:
            lines.append(f”- Error: {error}”)

        lines.append(“”)

    markdown_path.write_text(
        “\n”.join(lines) + “\n”,
        encoding=“utf-8”,
    )

    return json_path, markdown_path


# ============================================================
# ARGUMENT PARSER
# ============================================================

def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            “MedOrbits advanced Python typographic quote “
            “repair and validation engine.”
        )
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=SCRIPT_ROOT,
        help=“Repository root.”,
    )

    parser.add_argument(
        “—write”,
        action=“store_true”,
        help=“Apply validated corrections.”,
    )

    parser.add_argument(
        “—check”,
        action=“store_true”,
        help=“Validate Python syntax without modifying files.”,
    )

    parser.add_argument(
        “—diff”,
        action=“store_true”,
        help=“Print unified diff previews.”,
    )

    parser.add_argument(
        “—compile”,
        action=“store_true”,
        help=“Run Python compile validation.”,
    )

    parser.add_argument(
        “—no-report”,
        action=“store_true”,
        help=“Disable report generation.”,
    )

    parser.add_argument(
        “—no-git-check”,
        action=“store_true”,
        help=“Disable Git whitespace validation.”,
    )

    parser.add_argument(
        “—no-backup”,
        action=“store_true”,
        help=“Disable backups. Only valid with explicit —write.”,
    )

    parser.add_argument(
        “—backup-dir”,
        type=Path,
        default=BACKUP_DIRECTORY,
        help=“Backup directory relative to repository root.”,
    )

    parser.add_argument(
        “—report-dir”,
        type=Path,
        default=REPORT_DIRECTORY,
        help=“Report directory relative to repository root.”,
    )

    parser.add_argument(
        “—exclude”,
        action=“append”,
        default=[],
        help=“Additional excluded directory name. Repeatable.”,
    )

    parser.add_argument(
        “—include”,
        action=“append”,
        default=[],
        help=“Only process matching relative paths. Repeatable.”,
    )

    parser.add_argument(
        “—max-size”,
        type=int,
        default=MAX_FILE_SIZE,
        help=“Maximum source-file size in bytes.”,
    )

    parser.add_argument(
        “—workers”,
        type=int,
        default=DEFAULT_WORKERS,
        help=“Reserved worker limit for future extensions.”,
    )

    parser.add_argument(
        “—fail-on-change”,
        action=“store_true”,
        help=“Return exit code 1 if dry-run finds changes.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits Quote Repair {VERSION}”,
    )

    return parser.parse_args()


# ============================================================
# MAIN
# ============================================================

def main() -> int:
    args = parse_arguments()

    if args.write and args.check:
        print(
            “ERROR: —write and —check cannot be combined.”,
            file=sys.stderr,
        )
        return 2

    if args.no_backup and not args.write:
        print(
            “ERROR: —no-backup requires explicit —write.”,
            file=sys.stderr,
        )
        return 2

    if args.max_size <= 0:
        print(
            “ERROR: —max-size must be greater than zero.”,
            file=sys.stderr,
        )
        return 2

    if args.workers < 1:
        print(
            “ERROR: —workers must be at least 1.”,
            file=sys.stderr,
        )
        return 2

    root = args.root.expanduser().resolve()

    if not root.is_dir():
        print(
            f”ERROR: Repository root does not exist: {root}”,
            file=sys.stderr,
        )
        return 2

    excluded = DEFAULT_EXCLUDED | set(args.exclude)

    summary = RepairSummary()

    print()
    print(“=“ * 68)
    print(“MEDORBITS PYTHON TYPOGRAPHIC QUOTE REPAIR”)
    print(“=“ * 68)
    print(f”Version:    {VERSION}”)
    print(f”Root:       {root}”)
    print(f”Mode:       {‘WRITE’ if args.write else ‘CHECK’ if args.check else ‘DRY RUN’}”)
    print(f”Backup:     {‘Disabled’ if args.no_backup else ‘Enabled’}”)
    print(f”Max size:   {args.max_size:,} bytes”)
    print(“=“ * 68)
    print()

    files, discovery_skips = discover_python_files(
        root,
        excluded,
        args.max_size,
    )

    summary.discovered = len(files)
    summary.skipped = len(discovery_skips)

    for message in discovery_skips:
        print(f”[SKIPPED] {message}”)

    if args.include:
        selected = []

        for path in files:
            relative = safe_relative(path, root)

            if any(
                path.match(pattern)
                or relative == pattern
                for pattern in args.include
            ):
                selected.append(path)

        files = selected

    print(f”Files selected: {len(files)}”)
    print()

    for path in files:
        relative = safe_relative(path, root)

        try:
            if args.check:
                source, encoding = decode_python_source(
                    path.read_bytes()
                )

                validate_python_source(source, relative)

                summary.checked += 1
                summary.syntax_passed += 1
                summary.unchanged += 1

                result = FileResult(
                    path=relative,
                    status=“syntax-valid”,
                    encoding=encoding,
                    original_hash=sha256_bytes(path.read_bytes()),
                    updated_hash=sha256_bytes(path.read_bytes()),
                )

            else:
                result = repair_file(
                    path,
                    root,
                    write=args.write,
                    show_diff=args.diff,
                    backup_directory=args.backup_dir,
                )

                summary.checked += 1

                if result.status == “unchanged”:
                    summary.unchanged += 1
                    summary.syntax_passed += 1

                elif result.status == “would-repair”:
                    summary.requiring_repair += 1
                    summary.syntax_passed += 1

                elif result.status == “repaired”:
                    summary.repaired += 1
                    summary.syntax_passed += 1

                summary.replacements += result.replacements

            if result.status in {
                “would-repair”,
                “repaired”,
            }:
                print(
                    f”[{result.status.upper()}] {relative} “
                    f”({result.replacements} replacements)”
                )

            elif result.status == “unchanged”:
                print(f”[OK] {relative}”)

            if args.diff and result.diff:
                print(result.diff, end=“”)

            summary.results.append(result)

        except (
            OSError,
            UnicodeError,
            RepairError,
        ) as exc:
            summary.checked += 1
            summary.failed += 1
            summary.syntax_failed += 1

            result = FileResult(
                path=relative,
                status=“failed”,
                errors=[str(exc)],
            )

            summary.results.append(result)

            print(
                f”[ERROR] {relative}: {exc}”,
                file=sys.stderr,
            )

    # Optional full compile validation.
    if args.compile:
        print()
        log(“Running compile validation.”)

        compile_passed, compile_failed, compile_errors = (
            validate_compile(files, root)
        )

        summary.syntax_passed = compile_passed
        summary.syntax_failed += compile_failed

        for error in compile_errors:
            print(f”[COMPILE ERROR] {error}”, file=sys.stderr)

        if compile_failed:
            summary.failed += compile_failed

    # Optional Git whitespace check.
    if not args.no_git_check:
        print()
        log(“Checking Git whitespace.”)

        git_ok, git_message = validate_git_whitespace(root)

        if git_message:
            print(git_message)

        if not git_ok:
            summary.failed += 1

    # Generate reports.
    if not args.no_report:
        try:
            json_report, markdown_report = generate_report(
                root,
                summary,
                write=args.write,
                report_directory=args.report_dir,
            )

            print()
            log(f”JSON report: {json_report}”)
            log(f”Markdown report: {markdown_report}”)

        except OSError as exc:
            summary.failed += 1
            print(
                f”[REPORT ERROR] {exc}”,
                file=sys.stderr,
            )

    # Final summary.
    print()
    print(“=“ * 68)
    print(“MEDORBITS QUOTE REPAIR SUMMARY”)
    print(“=“ * 68)

    print(f”Discovered:          {summary.discovered}”)
    print(f”Checked:             {summary.checked}”)
    print(f”Requiring repair:    {summary.requiring_repair}”)
    print(f”Repaired:            {summary.repaired}”)
    print(f”Unchanged:           {summary.unchanged}”)
    print(f”Skipped:             {summary.skipped}”)
    print(f”Failed:              {summary.failed}”)
    print(f”Syntax passed:       {summary.syntax_passed}”)
    print(f”Syntax failed:       {summary.syntax_failed}”)
    print(f”Replacements:        {summary.replacements}”)

    print(“-“ * 68)

    successful = summary.successful

    print(
        “RESULT: “
        + (“PASSED” if successful else “FAILED”)
    )

    print(“=“ * 68)

    if not args.write and not args.check:
        print(
            “\nDry-run completed. Use —write to apply validated corrections.”
        )

    if (
        args.fail_on_change
        and not args.write
        and summary.requiring_repair > 0
    ):
        return 1

    return 0 if successful else 1


if __name__ == “__main__”:
    raise SystemExit(main())
