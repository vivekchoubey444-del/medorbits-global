#!/usr/bin/env python3
# =============================================================================
# MEDORBITS GLOBAL | PYTHON TYPOGRAPHIC QUOTE REPAIR ENGINE
# File: .github/scripts/repair-python-quotes.py
# Version: 4.0.0
# Policy: MO-PYTHON-QUOTE-REPAIR-001
# =============================================================================
#
# PURPOSE
#   Detect and repair typographic quotation marks incorrectly used as
#   Python source delimiters.
#
# CAPABILITIES
#   01. Token-aware quote normalization
#   02. Smart double-quote repair
#   03. Smart single-quote repair
#   04. String and comment preservation
#   05. UTF-8 BOM and PEP 263 encoding preservation
#   06. AST and tokenizer validation
#   07. Optional compile validation
#   08. Atomic source replacement
#   09. Timestamped source backups
#   10. Source hash and concurrent-change detection
#   11. Symlink and hard-link detection
#   12. Dry-run, check and write modes
#   13. Unified diff previews
#   14. JSON and Markdown reports
#   15. Filesystem and Git discovery
#   16. Configurable exclusions and file-size limits
#   17. Parallel processing
#   18. Git whitespace validation
#   19. Unattended automation mode
#   20. Detailed execution statistics
#   21. CI-friendly exit codes
#   22. Automatic repair workflow
#
# REQUIREMENTS
#   Python >= 3.10
#
# EXAMPLES
#   python .github/scripts/repair-python-quotes.py
#   python .github/scripts/repair-python-quotes.py --check
#   python .github/scripts/repair-python-quotes.py --write
#   python .github/scripts/repair-python-quotes.py --write --diff
#   python .github/scripts/repair-python-quotes.py --write --compile
#   python .github/scripts/repair-python-quotes.py --auto
#   python .github/scripts/repair-python-quotes.py --auto --write
#   python .github/scripts/repair-python-quotes.py --root .
#   python .github/scripts/repair-python-quotes.py --discovery git
#   python .github/scripts/repair-python-quotes.py --include "src/**/*.py"
#
# EXIT CODES
#   0   Success
#   1   Validation or repair failure
#   2   Invalid configuration
#   130 Interrupted
# =============================================================================

from __future__ import annotations

import argparse
import ast
import difflib
import fnmatch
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


# =============================================================================
# 01. CONFIGURATION
# =============================================================================

VERSION = "4.0.0"
POLICY = "MO-PYTHON-QUOTE-REPAIR-001"

SCRIPT_ROOT = Path(__file__).resolve().parents[2]

PYTHON_EXTENSIONS = frozenset({
    ".py",
    ".pyi",
})

DEFAULT_EXCLUDED = frozenset({
    ".git",
    ".venv",
    "venv",
    "node_modules",
    "__pycache__",
    "dist",
    "build",
    "coverage",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".next",
    ".nuxt",
    ".turbo",
    ".cache",
    "vendor",
    ".idea",
    ".vscode",
    ".github-backups",
    "site-packages",
    "htmlcov",
    ".tox",
})

DEFAULT_BACKUP_DIRECTORY = Path(
    ".github-backups/python-quote-repair"
)

DEFAULT_REPORT_DIRECTORY = Path(
    ".github/reports/python-quote-repair"
)

MAX_FILE_SIZE = 5 * 1024 * 1024
DEFAULT_WORKERS = min(8, max(1, os.cpu_count() or 1))
MAX_WORKERS = 32
DEFAULT_TIMEOUT = 120
MAX_REPORTS = 30
MAX_DIFF_LINES = 20000

EXIT_SUCCESS = 0
EXIT_FAILURE = 1
EXIT_CONFIGURATION_ERROR = 2
EXIT_INTERRUPTED = 130


# =============================================================================
# 02. TYPOGRAPHIC REPLACEMENTS
# =============================================================================

# Only typographic characters emitted as ERRORTOKEN by the Python tokenizer
# are considered malformed source delimiters.
#
# Valid Python STRING and COMMENT tokens are never modified.

REPLACEMENTS = {
    "\u201c": '"',
    "\u201d": '"',
    "\u2018": "'",
    "\u2019": "'",
}

PROTECTED_TOKENS = frozenset({
    tokenize.STRING,
    tokenize.COMMENT,
    tokenize.NL,
    tokenize.NEWLINE,
    tokenize.INDENT,
    tokenize.DEDENT,
    tokenize.ENDMARKER,
    tokenize.ENCODING,
})


# =============================================================================
# 03. DATA MODELS
# =============================================================================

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
    compile_passed: int = 0
    compile_failed: int = 0
    replacements: int = 0
    git_check_failed: int = 0
    reports_generated: int = 0
    results: list[FileResult] = field(default_factory=list)

    @property
    def successful(self) -> bool:
        return (
            self.failed == 0
            and self.syntax_failed == 0
            and self.compile_failed == 0
            and self.git_check_failed == 0
        )


class RepairError(Exception):
    """Raised when a source file cannot be processed safely."""


# =============================================================================
# 04. LOGGING AND UTILITIES
# =============================================================================

def log(message: str = "") -> None:
    print(f"[quote-repair] {message}", flush=True)


def log_error(message: str = "") -> None:
    print(
        f"[quote-repair] ERROR: {message}",
        file=sys.stderr,
        flush=True,
    )


def sha256_bytes(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


def utc_timestamp() -> str:
    return datetime.now(timezone.utc).isoformat()


def timestamp_slug() -> str:
    return datetime.now(timezone.utc).strftime(
        "%Y%m%dT%H%M%S%fZ"
    )


def safe_relative(path: Path, root: Path) -> str:
    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return str(path)


def is_inside_root(path: Path, root: Path) -> bool:
    try:
        path.relative_to(root)
        return True
    except ValueError:
        return False


def validate_relative_directory(
    directory: Path,
    name: str,
) -> None:
    if directory.is_absolute():
        raise RepairError(
            f"{name} must be relative to the repository root."
        )

    if not directory.parts or any(
        part in ("", ".", "..")
        for part in directory.parts
    ):
        raise RepairError(
            f"{name} contains an invalid path component."
        )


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


def unique_items(items: list[str]) -> list[str]:
    return list(dict.fromkeys(items))


# =============================================================================
# 05. SOURCE ENCODING
# =============================================================================

def decode_python_source(
    original_bytes: bytes,
) -> tuple[str, str]:
    """Detect Python source encoding using PEP 263 rules."""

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
            f"Unable to decode Python source: {exc}"
        ) from exc


def encode_python_source(
    source: str,
    encoding: str,
) -> bytes:
    try:
        return source.encode(encoding)

    except (UnicodeEncodeError, LookupError) as exc:
        raise RepairError(
            f"Unable to encode repaired source: {exc}"
        ) from exc


# =============================================================================
# 06. PYTHON VALIDATION
# =============================================================================

def validate_python_source(
    source: str,
    filename: str,
) -> None:
    """Validate tokenization and AST parsing."""

    try:
        list(
            tokenize.generate_tokens(
                io.StringIO(source).readline
            )
        )

        ast.parse(
            source,
            filename=filename,
            type_comments=True,
        )

    except (
        SyntaxError,
        tokenize.TokenError,
        IndentationError,
        ValueError,
    ) as exc:
        raise RepairError(
            f"Python syntax validation failed: {exc}"
        ) from exc


def validate_compile(
    source: str,
    filename: str,
) -> None:
    """Compile source without executing it."""

    try:
        compile(
            source,
            filename,
            "exec",
            dont_inherit=True,
        )

    except (
        SyntaxError,
        ValueError,
        TypeError,
    ) as exc:
        raise RepairError(
            f"Compile validation failed: {exc}"
        ) from exc


# =============================================================================
# 07. TOKEN-AWARE QUOTE NORMALIZATION
# =============================================================================

def normalize_source(
    source: str,
    filename: str,
) -> tuple[str, int]:
    """
    Replace typographic quotation characters only when they are
    emitted as ERRORTOKEN by the Python tokenizer.

    Existing valid strings, comments, identifiers and other tokens
    remain unchanged.
    """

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
            f"Unable to tokenize source: {exc}"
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
                "Unexpected multiline quotation token."
            )

        if end_column - start_column != 1:
            raise RepairError(
                "Unexpected quotation token length."
            )

        replacements.append((
            start_row,
            start_column,
            replacement,
        ))

    if not replacements:
        validate_python_source(source, filename)
        return source, 0

    lines = source.splitlines(keepends=True)

    for row, column, replacement in sorted(
        replacements,
        key=lambda item: (item[0], item[1]),
        reverse=True,
    ):
        line_index = row - 1

        if not 0 <= line_index < len(lines):
            raise RepairError(
                "Tokenizer returned an invalid source position."
            )

        line = lines[line_index]

        if not 0 <= column < len(line):
            raise RepairError(
                "Tokenizer returned an invalid character position."
            )

        if line[column] not in REPLACEMENTS:
            raise RepairError(
                "Source changed during quote normalization."
            )

        lines[line_index] = (
            line[:column]
            + replacement
            + line[column + 1:]
        )

    updated = "".join(lines)

    validate_python_source(
        updated,
        filename,
    )

    return updated, len(replacements)


# =============================================================================
# 08. UNIFIED DIFF
# =============================================================================

def create_diff(
    original: str,
    updated: str,
    filename: str,
) -> str:
    diff = "".join(
        difflib.unified_diff(
            original.splitlines(keepends=True),
            updated.splitlines(keepends=True),
            fromfile=f"a/{filename}",
            tofile=f"b/{filename}",
        )
    )

    lines = diff.splitlines(keepends=True)

    if len(lines) > MAX_DIFF_LINES:
        return (
            "".join(lines[:MAX_DIFF_LINES])
            + "\n[Diff truncated by configured line limit]\n"
        )

    return diff


# =============================================================================
# 09. FILESYSTEM VALIDATION
# =============================================================================

def verify_regular_file(path: Path) -> os.stat_result:
    try:
        information = path.lstat()

    except OSError as exc:
        raise RepairError(
            f"Unable to inspect source file: {exc}"
        ) from exc

    if stat.S_ISLNK(information.st_mode):
        raise RepairError(
            "Symbolic links are not accepted."
        )

    if not stat.S_ISREG(information.st_mode):
        raise RepairError(
            "Source is not a regular file."
        )

    if information.st_nlink > 1:
        raise RepairError(
            "File has multiple hard links; refusing modification."
        )

    return information


def verify_repository_path(
    path: Path,
    root: Path,
) -> None:
    try:
        resolved_root = root.resolve(strict=True)
        resolved_path = path.resolve(strict=True)

    except OSError as exc:
        raise RepairError(
            f"Unable to resolve source path: {exc}"
        ) from exc

    if not is_inside_root(resolved_path, resolved_root):
        raise RepairError(
            "Resolved source file is outside the repository."
        )

    try:
        relative = path.relative_to(root)
    except ValueError as exc:
        raise RepairError(
            "Source path is outside the repository."
        ) from exc

    current = root

    for component in relative.parts:
        current = current / component

        if current.is_symlink():
            raise RepairError(
                "Symbolic-link path component detected."
            )


def ensure_safe_directory(
    root: Path,
    relative_directory: Path,
    name: str,
) -> Path:
    validate_relative_directory(
        relative_directory,
        name,
    )

    current = root

    for component in relative_directory.parts:
        current = current / component

        if current.exists() or current.is_symlink():
            if current.is_symlink():
                raise RepairError(
                    f"{name} contains a symbolic link."
                )

            if not current.is_dir():
                raise RepairError(
                    f"{name} contains a non-directory component."
                )

        else:
            current.mkdir()

    resolved = current.resolve(strict=True)

    if not is_inside_root(resolved, root):
        raise RepairError(
            f"{name} resolves outside the repository."
        )

    return resolved


# =============================================================================
# 10. FILE DISCOVERY
# =============================================================================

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

        directories[:] = sorted(
            directory
            for directory in directories
            if directory not in excluded
            and not (current_path / directory).is_symlink()
        )

        for filename in sorted(filenames):
            candidate = current_path / filename

            if candidate.suffix.lower() not in PYTHON_EXTENSIONS:
                continue

            relative = safe_relative(candidate, root)

            if candidate.is_symlink():
                skipped.append(
                    f"{relative}: symbolic link"
                )
                continue

            try:
                information = candidate.lstat()

                if not stat.S_ISREG(information.st_mode):
                    skipped.append(
                        f"{relative}: not a regular file"
                    )
                    continue

                if information.st_size > maximum_size:
                    skipped.append(
                        f"{relative}: exceeds configured size limit"
                    )
                    continue

                if is_excluded(candidate, root, excluded):
                    continue

                discovered.append(candidate)

            except OSError as exc:
                skipped.append(
                    f"{relative}: inspection failed: {exc}"
                )

    return sorted(set(discovered)), skipped


def filter_included_files(
    files: list[Path],
    root: Path,
    patterns: list[str],
) -> list[Path]:
    if not patterns:
        return files

    selected: list[Path] = []

    for path in files:
        relative = safe_relative(path, root)

        if any(
            fnmatch.fnmatchcase(relative, pattern)
            for pattern in patterns
        ):
            selected.append(path)

    return selected


# =============================================================================
# 11. GIT FILE DISCOVERY
# =============================================================================

def discover_git_files(
    root: Path,
) -> tuple[list[Path], list[str]]:
    git = shutil.which("git")

    if not git:
        return [], ["Git executable unavailable."]

    try:
        result = subprocess.run(
            [
                git,
                "ls-files",
                "--cached",
                "--others",
                "--exclude-standard",
                "-z",
            ],
            cwd=root,
            capture_output=True,
            text=False,
            timeout=DEFAULT_TIMEOUT,
            check=False,
            shell=False,
        )

    except (OSError, subprocess.SubprocessError) as exc:
        return [], [f"Git discovery failed: {exc}"]

    if result.returncode != 0:
        message = result.stderr.decode(
            "utf-8",
            errors="replace",
        ).strip()

        return [], [
            message or "Git file discovery failed."
        ]

    paths: list[Path] = []
    skipped: list[str] = []

    for raw_path in result.stdout.split(b"\0"):
        if not raw_path:
            continue

        try:
            relative = os.fsdecode(raw_path)

            if Path(relative).suffix.lower() not in PYTHON_EXTENSIONS:
                continue

            candidate = root / relative

            if candidate.is_symlink():
                skipped.append(
                    f"{relative}: symbolic link"
                )
                continue

            if candidate.is_file():
                paths.append(candidate)

        except (OSError, ValueError) as exc:
            skipped.append(
                f"Invalid Git path: {exc}"
            )

    return sorted(set(paths)), skipped


def discover_files(
    root: Path,
    excluded: set[str],
    maximum_size: int,
    mode: str,
) -> tuple[list[Path], list[str]]:
    if mode == "filesystem":
        return discover_python_files(
            root,
            excluded,
            maximum_size,
        )

    git_files, git_skips = discover_git_files(root)

    selected: list[Path] = []
    skipped = list(git_skips)

    for path in git_files:
        if is_excluded(path, root, excluded):
            continue

        try:
            information = path.lstat()

            if not stat.S_ISREG(information.st_mode):
                skipped.append(
                    f"{safe_relative(path, root)}: not a regular file"
                )
                continue

            if information.st_size > maximum_size:
                skipped.append(
                    f"{safe_relative(path, root)}: exceeds size limit"
                )
                continue

            selected.append(path)

        except OSError as exc:
            skipped.append(
                f"{safe_relative(path, root)}: {exc}"
            )

    return sorted(set(selected)), skipped


# =============================================================================
# 12. BACKUP MANAGEMENT
# =============================================================================

def create_backup(
    path: Path,
    original_bytes: bytes,
    root: Path,
    backup_directory: Path,
    original_stat: os.stat_result,
) -> Path:
    destination = ensure_safe_directory(
        root,
        backup_directory,
        "Backup directory",
    )

    relative = path.relative_to(root)
    backup = destination / timestamp_slug() / relative

    backup.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL

    if hasattr(os, "O_NOFOLLOW"):
        flags |= os.O_NOFOLLOW

    descriptor: int | None = None

    try:
        descriptor = os.open(
            backup,
            flags,
            stat.S_IMODE(original_stat.st_mode),
        )

        with os.fdopen(descriptor, "wb") as handle:
            descriptor = None
            handle.write(original_bytes)
            handle.flush()
            os.fsync(handle.fileno())

        shutil.copystat(
            path,
            backup,
            follow_symlinks=False,
        )

        if sha256_bytes(backup.read_bytes()) != sha256_bytes(
            original_bytes
        ):
            raise RepairError(
                "Backup integrity verification failed."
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


# =============================================================================
# 13. ATOMIC FILE REPLACEMENT
# =============================================================================

def atomic_write(
    path: Path,
    content: bytes,
    expected_hash: str,
    original_stat: os.stat_result,
) -> None:
    """Replace source atomically after verifying the original file."""

    temporary_path: Path | None = None
    descriptor: int | None = None

    try:
        current_stat = verify_regular_file(path)

        if (
            current_stat.st_dev != original_stat.st_dev
            or current_stat.st_ino != original_stat.st_ino
        ):
            raise RepairError(
                "File identity changed during repair."
            )

        current_bytes = path.read_bytes()

        if sha256_bytes(current_bytes) != expected_hash:
            raise RepairError(
                "File content changed during repair."
            )

        descriptor, temporary_name = tempfile.mkstemp(
            prefix=f".{path.name}.",
            suffix=".tmp",
            dir=path.parent,
        )

        temporary_path = Path(temporary_name)

        with os.fdopen(descriptor, "wb") as handle:
            descriptor = None
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        shutil.copystat(
            path,
            temporary_path,
            follow_symlinks=False,
        )

        current_stat = verify_regular_file(path)

        if (
            current_stat.st_dev != original_stat.st_dev
            or current_stat.st_ino != original_stat.st_ino
            or sha256_bytes(path.read_bytes()) != expected_hash
        ):
            raise RepairError(
                "Source changed before atomic replacement."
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


# =============================================================================
# 14. SINGLE-FILE PROCESSING
# =============================================================================

def process_file(
    path: Path,
    root: Path,
    *,
    mode: str,
    show_diff: bool,
    run_compile: bool,
    no_backup: bool,
    backup_directory: Path,
    maximum_size: int,
) -> FileResult:
    relative = safe_relative(path, root)

    result = FileResult(
        path=relative,
        status="pending",
    )

    verify_repository_path(path, root)
    original_stat = verify_regular_file(path)

    if original_stat.st_size > maximum_size:
        raise RepairError(
            "File exceeds the configured maximum size."
        )

    original_bytes = path.read_bytes()
    original_hash = sha256_bytes(original_bytes)

    result.original_hash = original_hash

    source, encoding = decode_python_source(
        original_bytes
    )

    result.encoding = encoding

    if mode == "check":
        validate_python_source(
            source,
            relative,
        )

        if run_compile:
            validate_compile(
                source,
                relative,
            )

        result.status = "syntax-valid"
        result.updated_hash = original_hash
        return result

    updated, replacement_count = normalize_source(
        source,
        relative,
    )

    result.replacements = replacement_count

    updated_bytes = encode_python_source(
        updated,
        encoding,
    )

    final_source, _ = decode_python_source(
        updated_bytes
    )

    validate_python_source(
        final_source,
        relative,
    )

    if run_compile:
        validate_compile(
            final_source,
            relative,
        )

    result.updated_hash = sha256_bytes(updated_bytes)

    if source == updated:
        result.status = "unchanged"
        return result

    if show_diff:
        result.diff = create_diff(
            source,
            updated,
            relative,
        )

    if mode == "dry-run":
        result.status = "would-repair"
        return result

    if not no_backup:
        backup = create_backup(
            path,
            original_bytes,
            root,
            backup_directory,
            original_stat,
        )

        result.backup = safe_relative(
            backup,
            root,
        )

    try:
        atomic_write(
            path,
            updated_bytes,
            expected_hash=original_hash,
            original_stat=original_stat,
        )

    except Exception as exc:
        backup_message = (
            f" Backup retained at {result.backup}."
            if result.backup
            else ""
        )

        raise RepairError(
            f"Replacement failed: {exc}.{backup_message}"
        ) from exc

    result.status = "repaired"
    return result


# =============================================================================
# 15. PARALLEL PROCESSING
# =============================================================================

def process_files(
    files: list[Path],
    root: Path,
    args: argparse.Namespace,
    mode: str,
) -> list[FileResult]:
    def worker(path: Path) -> FileResult:
        try:
            return process_file(
                path,
                root,
                mode=mode,
                show_diff=args.diff,
                run_compile=args.compile,
                no_backup=args.no_backup,
                backup_directory=args.backup_dir,
                maximum_size=args.max_size,
            )

        except Exception as exc:
            return FileResult(
                path=safe_relative(path, root),
                status="failed",
                errors=[str(exc)],
            )

    if args.workers == 1 or len(files) < 2:
        return [
            worker(path)
            for path in files
        ]

    with ThreadPoolExecutor(
        max_workers=args.workers,
        thread_name_prefix="quote-repair",
    ) as executor:
        return list(
            executor.map(worker, files)
        )


# =============================================================================
# 16. GIT WHITESPACE VALIDATION
# =============================================================================

def validate_git_whitespace(
    root: Path,
) -> tuple[bool, str]:
    git = shutil.which("git")

    if not git:
        return True, "Git unavailable; whitespace check skipped."

    if not (root / ".git").exists():
        return True, "Git metadata unavailable; check skipped."

    try:
        completed = subprocess.run(
            [
                git,
                "diff",
                "--check",
            ],
            cwd=root,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=DEFAULT_TIMEOUT,
            check=False,
            shell=False,
        )

    except (
        OSError,
        subprocess.SubprocessError,
    ) as exc:
        return False, str(exc)

    output = "\n".join(
        item
        for item in (
            completed.stdout.strip(),
            completed.stderr.strip(),
        )
        if item
    )

    return completed.returncode == 0, output


# =============================================================================
# 17. REPORT MANAGEMENT
# =============================================================================

def atomic_report_write(
    path: Path,
    content: str,
) -> None:
    """Write a report through a temporary file."""

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{path.name}.",
        suffix=".tmp",
        dir=path.parent,
    )

    temporary_path = Path(temporary_name)

    try:
        with os.fdopen(
            descriptor,
            "w",
            encoding="utf-8",
            newline="\n",
        ) as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        os.replace(
            temporary_path,
            path,
        )

    finally:
        temporary_path.unlink(missing_ok=True)


def build_report_payload(
    root: Path,
    summary: RepairSummary,
    mode: str,
) -> dict[str, Any]:
    return {
        "tool": "MedOrbits Python Typographic Quote Repair",
        "version": VERSION,
        "policy": POLICY,
        "timestamp": utc_timestamp(),
        "repository": str(root),
        "mode": mode,
        "status": (
            "passed" if summary.successful else "failed"
        ),
        "summary": {
            "discovered": summary.discovered,
            "checked": summary.checked,
            "requiring_repair": summary.requiring_repair,
            "repaired": summary.repaired,
            "unchanged": summary.unchanged,
            "skipped": summary.skipped,
            "failed": summary.failed,
            "syntax_passed": summary.syntax_passed,
            "syntax_failed": summary.syntax_failed,
            "compile_passed": summary.compile_passed,
            "compile_failed": summary.compile_failed,
            "git_check_failed": summary.git_check_failed,
            "replacements": summary.replacements,
        },
        "files": [
            asdict(item)
            for item in summary.results
        ],
    }


def render_markdown_report(
    payload: dict[str, Any],
) -> str:
    summary = payload["summary"]

    lines = [
        "# MedOrbits Python Quote Repair Report",
        "",
        f"- Version: `{VERSION}`",
        f"- Policy: `{POLICY}`",
        f"- Timestamp: `{payload['timestamp']}`",
        f"- Repository: `{payload['repository']}`",
        f"- Mode: `{payload['mode']}`",
        f"- Status: **{payload['status'].upper()}**",
        "",
        "## Summary",
        "",
        "| Metric | Count |",
        "|---|---:|",
    ]

    for key, value in summary.items():
        lines.append(
            f"| {key.replace('_', ' ').title()} | {value} |"
        )

    lines.extend([
        "",
        "## File results",
        "",
    ])

    for item in payload["files"]:
        lines.extend([
            f"### `{item['path']}`",
            "",
            f"- Status: `{item['status']}`",
            f"- Replacements: {item['replacements']}",
            f"- Encoding: `{item['encoding'] or 'unknown'}`",
        ])

        if item["backup"]:
            lines.append(
                f"- Backup: `{item['backup']}`"
            )

        for error in item["errors"]:
            lines.append(
                f"- Error: {error}"
            )

        lines.append("")

    return "\n".join(lines) + "\n"


def prune_old_reports(
    directory: Path,
    maximum: int,
) -> None:
    """Retain the newest report pairs."""

    reports = sorted(
        directory.glob("quote-repair-*.json"),
        key=lambda path: path.stat().st_mtime,
        reverse=True,
    )

    for old_report in reports[maximum:]:
        stem = old_report.stem

        try:
            old_report.unlink()

            markdown = directory / f"{stem}.md"
            markdown.unlink(missing_ok=True)

        except OSError:
            pass


def generate_report(
    root: Path,
    summary: RepairSummary,
    *,
    mode: str,
    report_directory: Path,
) -> tuple[Path, Path]:
    destination = ensure_safe_directory(
        root,
        report_directory,
        "Report directory",
    )

    stamp = timestamp_slug()

    json_path = destination / f"quote-repair-{stamp}.json"
    markdown_path = destination / f"quote-repair-{stamp}.md"

    payload = build_report_payload(
        root,
        summary,
        mode,
    )

    json_content = json.dumps(
        payload,
        indent=2,
        ensure_ascii=False,
    ) + "\n"

    markdown_content = render_markdown_report(
        payload
    )

    atomic_report_write(
        json_path,
        json_content,
    )

    try:
        atomic_report_write(
            markdown_path,
            markdown_content,
        )

    except Exception:
        json_path.unlink(missing_ok=True)
        raise

    prune_old_reports(
        destination,
        MAX_REPORTS,
    )

    summary.reports_generated += 2

    return json_path, markdown_path


# =============================================================================
# 18. SUMMARY AGGREGATION
# =============================================================================

def aggregate_results(
    summary: RepairSummary,
    results: list[FileResult],
    *,
    compile_enabled: bool,
) -> None:
    summary.results = results
    summary.checked = len(results)

    for result in results:
        if result.status == "failed":
            summary.failed += 1
            summary.syntax_failed += 1

            if compile_enabled:
                summary.compile_failed += 1

            continue

        summary.syntax_passed += 1

        if compile_enabled:
            summary.compile_passed += 1

        if result.status in ("syntax-valid", "unchanged"):
            summary.unchanged += 1

        elif result.status == "would-repair":
            summary.requiring_repair += 1

        elif result.status == "repaired":
            summary.repaired += 1

        summary.replacements += result.replacements


def print_file_results(
    results: list[FileResult],
    *,
    show_diff: bool,
) -> None:
    for result in results:
        if result.status == "failed":
            for error in result.errors:
                log_error(
                    f"{result.path}: {error}"
                )

            continue

        if result.status == "syntax-valid":
            log(f"[VALID] {result.path}")

        elif result.status == "unchanged":
            log(f"[OK] {result.path}")

        elif result.status == "would-repair":
            log(
                f"[WOULD REPAIR] {result.path} "
                f"({result.replacements} replacements)"
            )

        elif result.status == "repaired":
            log(
                f"[REPAIRED] {result.path} "
                f"({result.replacements} replacements)"
            )

        if show_diff and result.diff:
            print(result.diff, end="")


def print_summary(summary: RepairSummary) -> None:
    print()
    print("=" * 68)
    print("MEDORBITS QUOTE REPAIR SUMMARY")
    print("=" * 68)

    metrics = (
        ("Discovered", summary.discovered),
        ("Checked", summary.checked),
        ("Requiring repair", summary.requiring_repair),
        ("Repaired", summary.repaired),
        ("Unchanged", summary.unchanged),
        ("Skipped", summary.skipped),
        ("Failed", summary.failed),
        ("Syntax passed", summary.syntax_passed),
        ("Syntax failed", summary.syntax_failed),
        ("Compile passed", summary.compile_passed),
        ("Compile failed", summary.compile_failed),
        ("Git check failures", summary.git_check_failed),
        ("Replacements", summary.replacements),
        ("Reports generated", summary.reports_generated),
    )

    for label, value in metrics:
        print(f"{label + ':':24} {value}")

    print("-" * 68)
    print(
        f"RESULT: {'PASSED' if summary.successful else 'FAILED'}"
    )
    print("=" * 68)


# =============================================================================
# 19. ARGUMENT PARSER
# =============================================================================

def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "MedOrbits advanced Python typographic quote "
            "repair and validation engine."
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        "--root",
        type=Path,
        default=SCRIPT_ROOT,
        help="Repository root.",
    )

    parser.add_argument(
        "--write",
        action="store_true",
        help="Apply validated corrections.",
    )

    parser.add_argument(
        "--check",
        action="store_true",
        help="Validate source without repairing.",
    )

    parser.add_argument(
        "--auto",
        action="store_true",
        help="Enable unattended repair mode.",
    )

    parser.add_argument(
        "--diff",
        action="store_true",
        help="Print unified diff previews.",
    )

    parser.add_argument(
        "--compile",
        action="store_true",
        help="Compile candidate source without executing it.",
    )

    parser.add_argument(
        "--no-report",
        action="store_true",
        help="Disable report generation.",
    )

    parser.add_argument(
        "--no-git-check",
        action="store_true",
        help="Disable Git whitespace validation.",
    )

    parser.add_argument(
        "--no-backup",
        action="store_true",
        help="Disable source backups.",
    )

    parser.add_argument(
        "--backup-dir",
        type=Path,
        default=DEFAULT_BACKUP_DIRECTORY,
        help="Backup directory relative to repository root.",
    )

    parser.add_argument(
        "--report-dir",
        type=Path,
        default=DEFAULT_REPORT_DIRECTORY,
        help="Report directory relative to repository root.",
    )

    parser.add_argument(
        "--exclude",
        action="append",
        default=[],
        help="Additional excluded directory name. Repeatable.",
    )

    parser.add_argument(
        "--include",
        action="append",
        default=[],
        help="Only process matching relative paths. Repeatable.",
    )

    parser.add_argument(
        "--discovery",
        choices=("filesystem", "git"),
        default="filesystem",
        help="Select filesystem or Git-based discovery.",
    )

    parser.add_argument(
        "--max-size",
        type=int,
        default=MAX_FILE_SIZE,
        help="Maximum source-file size in bytes.",
    )

    parser.add_argument(
        "--workers",
        type=int,
        default=DEFAULT_WORKERS,
        help="Maximum concurrent processing workers.",
    )

    parser.add_argument(
        "--fail-on-change",
        action="store_true",
        help="Fail when dry-run detects repair candidates.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"MedOrbits Quote Repair {VERSION}",
    )

    return parser.parse_args()


# =============================================================================
# 20. ARGUMENT VALIDATION
# =============================================================================

def validate_arguments(
    args: argparse.Namespace,
) -> None:
    if args.write and args.check:
        raise RepairError(
            "--write and --check cannot be combined."
        )

    if args.no_backup and not args.write:
        raise RepairError(
            "--no-backup requires explicit --write."
        )

    if args.max_size <= 0:
        raise RepairError(
            "--max-size must be greater than zero."
        )

    if not 1 <= args.workers <= MAX_WORKERS:
        raise RepairError(
            f"--workers must be between 1 and {MAX_WORKERS}."
        )

    if args.check and args.fail_on_change:
        raise RepairError(
            "--fail-on-change is not applicable to --check."
        )

    validate_relative_directory(
        args.backup_dir,
        "Backup directory",
    )

    validate_relative_directory(
        args.report_dir,
        "Report directory",
    )

    if args.backup_dir == args.report_dir:
        raise RepairError(
            "Backup and report directories must be different."
        )

    for pattern in args.include:
        if not pattern or Path(pattern).is_absolute():
            raise RepairError(
                f"Invalid include pattern: {pattern!r}"
            )


# =============================================================================
# 21. MAIN EXECUTION
# =============================================================================

def main() -> int:
    args = parse_arguments()

    try:
        validate_arguments(args)

        root = args.root.expanduser().resolve(strict=True)

        if not root.is_dir():
            raise RepairError(
                f"Repository root is not a directory: {root}"
            )

        excluded = set(DEFAULT_EXCLUDED)
        excluded.update(args.exclude)

    except (OSError, RepairError) as exc:
        log_error(str(exc))
        return EXIT_CONFIGURATION_ERROR

    mode = (
        "write"
        if args.write or args.auto
        else "check"
        if args.check
        else "dry-run"
    )

    if args.auto:
        args.write = True
        mode = "write"

    print()
    print("=" * 68)
    print("MEDORBITS PYTHON TYPOGRAPHIC QUOTE REPAIR")
    print("=" * 68)
    print(f"Version:      {VERSION}")
    print(f"Policy:       {POLICY}")
    print(f"Root:         {root}")
    print(f"Mode:         {mode.upper()}")
    print(f"Discovery:    {args.discovery}")
    print(f"Workers:      {args.workers}")
    print(f"Backup:       {'Disabled' if args.no_backup else 'Enabled'}")
    print(f"Maximum size: {args.max_size:,} bytes")
    print("=" * 68)
    print()

    # -------------------------------------------------------------------------
    # Discovery
    # -------------------------------------------------------------------------

    try:
        files, discovery_skips = discover_files(
            root,
            excluded,
            args.max_size,
            args.discovery,
        )

        files = filter_included_files(
            files,
            root,
            args.include,
        )

    except Exception as exc:
        log_error(f"File discovery failed: {exc}")
        return EXIT_CONFIGURATION_ERROR

    summary = RepairSummary(
        discovered=len(files),
        skipped=len(discovery_skips),
    )

    for message in discovery_skips:
        log(f"[SKIPPED] {message}")

    log(f"Files selected: {len(files)}")

    # -------------------------------------------------------------------------
    # File processing
    # -------------------------------------------------------------------------

    results = process_files(
        files,
        root,
        args,
        mode,
    )

    print_file_results(
        results,
        show_diff=args.diff,
    )

    aggregate_results(
        summary,
        results,
        compile_enabled=args.compile,
    )

    # -------------------------------------------------------------------------
    # Git whitespace validation
    # -------------------------------------------------------------------------

    if not args.no_git_check:
        log("Checking Git whitespace.")

        git_ok, git_message = validate_git_whitespace(root)

        if git_message:
            print(git_message)

        if not git_ok:
            summary.git_check_failed += 1

    # -------------------------------------------------------------------------
    # Report generation
    # -------------------------------------------------------------------------

    if not args.no_report:
        try:
            json_report, markdown_report = generate_report(
                root,
                summary,
                mode=mode,
                report_directory=args.report_dir,
            )

            log(f"JSON report: {json_report}")
            log(f"Markdown report: {markdown_report}")

        except Exception as exc:
            summary.failed += 1
            log_error(f"Report generation failed: {exc}")

    # -------------------------------------------------------------------------
    # Final summary
    # -------------------------------------------------------------------------

    print_summary(summary)

    if mode == "dry-run":
        print(
            "\nDry-run completed. Use --write to apply validated corrections."
        )

    # -------------------------------------------------------------------------
    # Exit status
    # -------------------------------------------------------------------------

    if (
        args.fail_on_change
        and mode == "dry-run"
        and summary.requiring_repair > 0
    ):
        return EXIT_FAILURE

    return (
        EXIT_SUCCESS
        if summary.successful
        else EXIT_FAILURE
    )


# =============================================================================
# 22. PROCESS ENTRY POINT
# =============================================================================

if __name__ == "__main__":
    try:
        raise SystemExit(main())

    except KeyboardInterrupt:
        log_error("Interrupted by user.")
        raise SystemExit(EXIT_INTERRUPTED)

    except Exception as exc:
        log_error(f"Unexpected execution failure: {exc}")
        raise SystemExit(EXIT_FAILURE)


# =============================================================================
# END OF MEDORBITS PYTHON TYPOGRAPHIC QUOTE REPAIR ENGINE
# POLICY: MO-PYTHON-QUOTE-REPAIR-001
# VERSION: 4.0.0
# =============================================================================
