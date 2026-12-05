
#!/usr/bin/env python3
“””
MedOrbits Duplicate Auditor
===========================

File:
    tools/duplicate_auditor.py

Version:
    2.0.0

Purpose:
    Read-only duplicate detection for a Git repository.

Features:
    1. Detect byte-identical files using SHA-256.
    2. Identify repeated filenames in different directories.
    3. Optionally detect whitespace-normalized source candidates.
    4. Include non-ignored untracked files when requested.
    5. Exclude generated and dependency directories.
    6. Export findings to JSON without overwriting existing reports.
    7. Use bounded, streaming file reads.
    8. Reject symbolic links and unsafe repository paths.
    9. Report incomplete scans and unreadable files.

Safety:
    - Never deletes files.
    - Never renames files.
    - Never modifies audited files.
    - Never runs repository source code.
    - Never installs dependencies.
    - Never performs Git write operations.

Requirements:
    Python >= 3.10
    Git available on PATH.

Usage:
    python tools/duplicate_auditor.py
    python tools/duplicate_auditor.py —repo .
    python tools/duplicate_auditor.py —include-untracked
    python tools/duplicate_auditor.py —normalized-source
    python tools/duplicate_auditor.py —output reports/duplicate-audit.json
    python tools/duplicate_auditor.py —max-files 20000
    python tools/duplicate_auditor.py —max-file-bytes 104857600
    python tools/duplicate_auditor.py —exclude-dir uploads

Exit codes:
    0: Audit completed; no duplicate content candidates detected.
    1: Audit completed; duplicate content candidates detected.
    2: Audit could not complete safely.
“””

from __future__ import annotations

import argparse
from collections import defaultdict
from collections.abc import Iterable
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import stat
import subprocess
import sys
from typing import Any


TOOL_NAME = “MedOrbits Duplicate Auditor”
VERSION = “2.0.0”

CHUNK_SIZE = 1024 * 1024
MAX_NORMALIZED_SOURCE_BYTES = 2 * 1024 * 1024

DEFAULT_MAX_FILES = 20000
DEFAULT_MAX_FILE_BYTES = 100 * 1024 * 1024

DEFAULT_EXCLUDED_DIRS = {
    “.git”,
    “.github”,
    “.venv”,
    “venv”,
    “__pycache__”,
    “.next”,
    “.nuxt”,
    “.cache”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “node_modules”,
    “vendor”,
    “dist”,
    “build”,
    “coverage”,
    “.design-audit”,
    “.design-backups”,
    “.local-agent”,
    “logs”,
    “tmp”,
    “temp”,
}

SOURCE_EXTENSIONS = {
    “.py”,
    “.js”,
    “.mjs”,
    “.cjs”,
    “.ts”,
    “.tsx”,
    “.jsx”,
    “.html”,
    “.htm”,
    “.css”,
    “.scss”,
    “.sass”,
    “.less”,
    “.json”,
    “.yml”,
    “.yaml”,
    “.sh”,
    “.bash”,
    “.sql”,
    “.md”,
    “.toml”,
    “.xml”,
    “.svg”,
}


class AuditError(RuntimeError):
    “””Raised when the audit cannot safely proceed.”””


# ———————————————————————
# Repository validation
# ———————————————————————

def is_within(path: Path, root: Path) -> bool:
    try:
        path.relative_to(root)
        return True
    except ValueError:
        return False


def validate_directory(directory: Path) -> Path:
    “””
    Validate and canonicalize a directory.

    The supplied final directory must not itself be a symlink.
    “””
    directory = directory.expanduser()

    try:
        if directory.is_symlink():
            raise AuditError(
                f”Refusing symbolic-link directory: {directory}”
            )

        resolved = directory.resolve(strict=True)

        if not resolved.is_dir():
            raise AuditError(
                f”Not a directory: {resolved}”
            )

        return resolved

    except OSError as exc:
        raise AuditError(
            f”Cannot access directory {directory}: {exc}”
        ) from exc


def discover_repository(start: Path | None = None) -> Path:
    “””Find the Git root without changing repository state.”””
    candidate = validate_directory(start or Path.cwd())

    try:
        result = subprocess.run(
            [
                “git”,
                “-C”,
                str(candidate),
                “rev-parse”,
                “—show-toplevel”,
            ],
            capture_output=True,
            text=True,
            check=False,
            timeout=30,
        )

    except FileNotFoundError as exc:
        raise AuditError(
            “Git is not installed or unavailable on PATH.”
        ) from exc

    except subprocess.TimeoutExpired as exc:
        raise AuditError(
            “Git repository discovery timed out.”
        ) from exc

    if result.returncode != 0:
        message = result.stderr.strip()

        raise AuditError(
            message
            or (
                f”No Git repository found at or above {candidate}. “
                “Use —repo to specify a repository.”
            )
        )

    output = result.stdout.strip()

    if not output:
        raise AuditError(
            “Git returned an empty repository root.”
        )

    repository = validate_directory(Path(output))

    return repository


# ———————————————————————
# Git file discovery
# ———————————————————————

def git_file_paths(
    repo: Path,
    include_untracked: bool,
    max_files: int,
) -> list[str]:
    “””
    Get repository file paths using NUL-delimited Git output.

    NUL delimiters preserve filenames containing spaces and newlines.
    “””
    if include_untracked:
        command = [
            “git”,
            “-C”,
            str(repo),
            “ls-files”,
            “-z”,
            “—cached”,
            “—others”,
            “—exclude-standard”,
        ]
    else:
        command = [
            “git”,
            “-C”,
            str(repo),
            “ls-files”,
            “-z”,
        ]

    try:
        result = subprocess.run(
            command,
            capture_output=True,
            check=False,
            timeout=120,
        )

    except FileNotFoundError as exc:
        raise AuditError(
            “Git is unavailable.”
        ) from exc

    except subprocess.TimeoutExpired as exc:
        raise AuditError(
            “Git file discovery timed out.”
        ) from exc

    if result.returncode != 0:
        message = result.stderr.decode(
            “utf-8”,
            errors=“replace”,
        ).strip()

        raise AuditError(
            message or “Could not list repository files.”
        )

    raw_paths = [
        item for item in result.stdout.split(b”\0”)
        if item
    ]

    # Deduplicate while preserving Git’s original order.
    unique_paths = list(dict.fromkeys(raw_paths))

    if len(unique_paths) > max_files:
        raise AuditError(
            f”Repository contains {len(unique_paths)} Git paths, “
            f”exceeding —max-files={max_files}. “
            “Increase the limit to run a complete audit.”
        )

    return [
        item.decode(“utf-8”, errors=“surrogateescape”)
        for item in unique_paths
    ]


# ———————————————————————
# Path safety
# ———————————————————————

def is_excluded(
    relative: Path,
    excluded_dirs: set[str],
) -> bool:
    return any(
        part.lower() in excluded_dirs
        for part in relative.parts[:-1]
    )


def safe_repository_file(
    repo: Path,
    relative_name: str,
    excluded_dirs: set[str],
) -> Path | None:
    “””
    Return a canonical regular file inside the repository.

    Reject:
        - absolute paths
        - parent traversal
        - excluded directories
        - symbolic links
        - non-regular files
        - paths resolving outside the repository
    “””
    relative = Path(relative_name)

    if relative.is_absolute():
        return None

    if “..” in relative.parts:
        return None

    if not relative.parts:
        return None

    if is_excluded(relative, excluded_dirs):
        return None

    candidate = repo / relative

    try:
        current = repo

        # Inspect every component rather than only the final filename.
        for component in relative.parts:
            current = current / component

            try:
                info = current.lstat()
            except FileNotFoundError:
                return None

            if stat.S_ISLNK(info.st_mode):
                return None

        final_info = candidate.lstat()

        if not stat.S_ISREG(final_info.st_mode):
            return None

        resolved = candidate.resolve(strict=True)

        if not is_within(resolved, repo):
            return None

        return resolved

    except (OSError, RuntimeError, ValueError):
        return None


def iter_audit_files(
    repo: Path,
    paths: Iterable[str],
    excluded_dirs: set[str],
) -> Iterable[tuple[str, Path]]:
    “””Yield safe regular files contained in the repository.”””
    for filename in paths:
        absolute = safe_repository_file(
            repo,
            filename,
            excluded_dirs,
        )

        if absolute is None:
            continue

        relative = Path(filename).as_posix()

        yield relative, absolute


# ———————————————————————
# Safe file access and hashing
# ———————————————————————

def open_regular_file(path: Path) -> int:
    “””
    Open a regular file without following a final-component symlink.

    Parent directory checks are performed before this function.
    This is best-effort protection against filesystem races.
    “””
    flags = os.O_RDONLY

    if hasattr(os, “O_NOFOLLOW”):
        flags |= os.O_NOFOLLOW

    descriptor = os.open(path, flags)

    try:
        info = os.fstat(descriptor)

        if not stat.S_ISREG(info.st_mode):
            raise AuditError(
                f”Not a regular file: {path}”
            )

        return descriptor

    except Exception:
        os.close(descriptor)
        raise


def hash_file(
    path: Path,
    max_file_bytes: int,
) -> tuple[str, int]:
    “””
    Calculate SHA-256 using bounded streaming reads.

    Returns:
        (sha256_hex, bytes_read)
    “””
    digest = hashlib.sha256()
    total = 0

    descriptor = open_regular_file(path)

    try:
        info = os.fstat(descriptor)

        if info.st_size > max_file_bytes:
            raise AuditError(
                f”File exceeds size limit of {max_file_bytes} bytes.”
            )

        while True:
            chunk = os.read(descriptor, CHUNK_SIZE)

            if not chunk:
                break

            total += len(chunk)

            if total > max_file_bytes:
                raise AuditError(
                    f”File grew beyond the size limit of “
                    f”{max_file_bytes} bytes during scanning.”
                )

            digest.update(chunk)

    finally:
        os.close(descriptor)

    return digest.hexdigest(), total


def read_normalized_source(
    path: Path,
    max_file_bytes: int = MAX_NORMALIZED_SOURCE_BYTES,
) -> str | None:
    “””
    Return normalized UTF-8 source text.

    Normalization:
        - Remove a UTF-8 BOM.
        - Strip leading and trailing whitespace per line.
        - Collapse repeated internal whitespace per line.
        - Remove blank lines.

    This is a heuristic, not semantic or AST equivalence.
    “””
    try:
        info = path.stat()

        if info.st_size > max_file_bytes:
            return None

        descriptor = open_regular_file(path)

        try:
            chunks: list[bytes] = []
            total = 0

            while True:
                chunk = os.read(descriptor, CHUNK_SIZE)

                if not chunk:
                    break

                total += len(chunk)

                if total > max_file_bytes:
                    return None

                chunks.append(chunk)

        finally:
            os.close(descriptor)

        content = b””.join(chunks).decode(
            “utf-8-sig”,
            errors=“strict”,
        )

    except (OSError, UnicodeError, AuditError):
        return None

    normalized_lines = [
        “ “.join(line.split())
        for line in content.splitlines()
        if line.strip()
    ]

    return “\n”.join(normalized_lines)


# ———————————————————————
# Grouping
# ———————————————————————

def group_by_key(
    records: list[dict[str, Any]],
    key_name: str,
) -> list[dict[str, Any]]:
    groups: dict[Any, list[dict[str, Any]]] = defaultdict(list)

    for record in records:
        groups[record[key_name]].append(record)

    return [
        {
            “count”: len(items),
            “files”: sorted(
                item[“path”] for item in items
            ),
            key_name: key,
        }
        for key, items in sorted(
            groups.items(),
            key=lambda item: str(item[0]),
        )
        if len(items) > 1
    ]


def build_identical_groups(
    hash_groups: dict[str, list[dict[str, Any]]],
) -> list[dict[str, Any]]:
    results = []

    for digest, records in sorted(hash_groups.items()):
        if len(records) < 2:
            continue

        results.append({
            “sha256”: digest,
            “count”: len(records),
            “files”: sorted(
                record[“path”] for record in records
            ),
            “size_bytes”: records[0][“size_bytes”],
        })

    return results


def build_normalized_groups(
    normalized_groups: dict[str, list[str]],
) -> list[dict[str, Any]]:
    results = []

    for digest, files in sorted(normalized_groups.items()):
        if len(files) < 2:
            continue

        results.append({
            “normalized_sha256”: digest,
            “count”: len(files),
            “files”: sorted(files),
            “warning”: (
                “Whitespace-normalized match only. “
                “Review manually before concluding that files “
                “are interchangeable.”
            ),
        })

    return results


# ———————————————————————
# Audit engine
# ———————————————————————

def audit(
    repo: Path,
    *,
    include_untracked: bool,
    normalized_source: bool,
    extra_excluded_dirs: set[str],
    max_files: int,
    max_file_bytes: int,
) -> dict[str, Any]:
    excluded_dirs = (
        DEFAULT_EXCLUDED_DIRS
        | {
            item.lower()
            for item in extra_excluded_dirs
        }
    )

    paths = git_file_paths(
        repo,
        include_untracked,
        max_files,
    )

    file_records: list[dict[str, Any]] = []

    hash_groups: dict[
        str,
        list[dict[str, Any]],
    ] = defaultdict(list)

    name_groups: dict[
        str,
        list[str],
    ] = defaultdict(list)

    normalized_groups: dict[
        str,
        list[str],
    ] = defaultdict(list)

    unreadable_files: list[dict[str, str]] = []
    oversized_files: list[dict[str, Any]] = []

    skipped_files = 0
    scanned_bytes = 0

    for relative_name, absolute_path in iter_audit_files(
        repo,
        paths,
        excluded_dirs,
    ):
        try:
            digest, size = hash_file(
                absolute_path,
                max_file_bytes,
            )

        except AuditError as exc:
            message = str(exc)

            if “exceeds size limit” in message:
                oversized_files.append({
                    “path”: relative_name,
                    “error”: message,
                })
            else:
                unreadable_files.append({
                    “path”: relative_name,
                    “error”: message,
                })

            continue

        except OSError as exc:
            unreadable_files.append({
                “path”: relative_name,
                “error”: str(exc),
            })
            continue

        record = {
            “path”: relative_name,
            “size_bytes”: size,
            “sha256”: digest,
        }

        file_records.append(record)
        hash_groups[digest].append(record)

        name_groups[
            Path(relative_name).name.casefold()
        ].append(relative_name)

        scanned_bytes += size

        if (
            normalized_source
            and Path(relative_name).suffix.lower()
            in SOURCE_EXTENSIONS
        ):
            normalized = read_normalized_source(
                absolute_path
            )

            if normalized is not None:
                normalized_digest = hashlib.sha256(
                    normalized.encode(“utf-8”)
                ).hexdigest()

                normalized_groups[
                    normalized_digest
                ].append(relative_name)

    identical_groups = build_identical_groups(hash_groups)

    repeated_name_groups = [
        {
            “filename”: name,
            “count”: len(files),
            “files”: sorted(files),
            “warning”: (
                “Repeated filename only. “
                “The files are not necessarily duplicates.”
            ),
        }
        for name, files in sorted(name_groups.items())
        if len(files) > 1
    ]

    normalized_groups_output = build_normalized_groups(
        normalized_groups
    )

    incomplete = bool(
        unreadable_files or oversized_files
    )

    return {
        “tool”: TOOL_NAME,
        “version”: VERSION,
        “generated_at_utc”: datetime.now(
            timezone.utc
        ).isoformat(),
        “repository”: str(repo),
        “mode”: {
            “include_untracked”: include_untracked,
            “normalized_source”: normalized_source,
            “excluded_directories”: sorted(excluded_dirs),
            “max_files”: max_files,
            “max_file_bytes”: max_file_bytes,
        },
        “summary”: {
            “git_paths_discovered”: len(paths),
            “files_scanned”: len(file_records),
            “files_skipped”: skipped_files,
            “total_bytes_scanned”: scanned_bytes,
            “identical_content_groups”: len(identical_groups),
            “repeated_filename_groups”: len(repeated_name_groups),
            “normalized_source_groups”: len(
                normalized_groups_output
            ),
            “unreadable_files”: len(unreadable_files),
            “oversized_files”: len(oversized_files),
            “audit_incomplete”: incomplete,
        },
        “identical_content”: identical_groups,
        “repeated_filenames”: repeated_name_groups,
        “normalized_source_candidates”: normalized_groups_output,
        “unreadable_files”: unreadable_files,
        “oversized_files”: oversized_files,
        “safety”: {
            “read_only”: True,
            “modifies_repository”: False,
            “automatic_deletion_enabled”: False,
            “automatic_renaming_enabled”: False,
            “automatic_merging_enabled”: False,
        },
    }


# ———————————————————————
# Console report
# ———————————————————————

def print_group(
    heading: str,
    groups: list[dict[str, Any]],
    key: str | None = None,
) -> None:
    if not groups:
        return

    print(f”\n{heading}”)
    print(“-“ * 72)

    for group in groups:
        if key:
            print(f”  {key}: {group[key]}”)

        for filename in group[“files”]:
            print(f”    - {filename}”)

        if “size_bytes” in group:
            print(
                f”  Size: {group[‘size_bytes’]} bytes”
            )

        if “warning” in group:
            print(f”  NOTE: {group[‘warning’]}”)

        print()


def print_summary(report: dict[str, Any]) -> None:
    summary = report[“summary”]

    print(“=“ * 72)
    print(TOOL_NAME.upper())
    print(“=“ * 72)

    print(f”Version:                 {report[‘version’]}”)
    print(f”Repository:              {report[‘repository’]}”)
    print(f”Git paths discovered:    {summary[‘git_paths_discovered’]}”)
    print(f”Files scanned:           {summary[‘files_scanned’]}”)
    print(f”Bytes scanned:           {summary[‘total_bytes_scanned’]}”)
    print(f”Identical-content groups:{summary[‘identical_content_groups’]:>6}”)
    print(f”Repeated-filename groups:{summary[‘repeated_filename_groups’]:>6}”)
    print(f”Normalized-source groups:{summary[‘normalized_source_groups’]:>6}”)
    print(f”Unreadable files:        {summary[‘unreadable_files’]}”)
    print(f”Oversized files:         {summary[‘oversized_files’]}”)
    print(f”Audit incomplete:        {summary[‘audit_incomplete’]}”)

    print_group(
        “BYTE-IDENTICAL FILES”,
        report[“identical_content”],
        “SHA-256”,
    )

    print_group(
        “REPEATED FILENAMES - NOT NECESSARILY DUPLICATES”,
        report[“repeated_filenames”],
        “Filename”,
    )

    print_group(
        “POSSIBLE NORMALIZED-SOURCE MATCHES”,
        report[“normalized_source_candidates”],
        “Normalized SHA-256”,
    )

    if report[“unreadable_files”]:
        print(“\nUNREADABLE FILES”)
        print(“-“ * 72)

        for item in report[“unreadable_files”]:
            print(f”  {item[‘path’]}”)
            print(f”    ERROR: {item[‘error’]}”)

    if report[“oversized_files”]:
        print(“\nOVERSIZED FILES”)
        print(“-“ * 72)

        for item in report[“oversized_files”]:
            print(f”  {item[‘path’]}”)
            print(f”    ERROR: {item[‘error’]}”)

    print()
    print(“-“ * 72)
    print(“No audited files were deleted, renamed or modified.”)
    print(“No repository source code was executed.”)


# ———————————————————————
# Safe JSON report writing
# ———————————————————————

def validate_output_path(
    output: Path,
    repo: Path,
) -> Path:
    “””
    Resolve an output path and reject unsafe path components.

    Reports must remain inside the repository.
    “””
    output = output.expanduser()

    if not output.is_absolute():
        output = repo / output

    output = Path(os.path.abspath(output))

    if not is_within(output, repo):
        raise AuditError(
            “Report output must be inside the repository.”
        )

    relative = output.relative_to(repo)

    current = repo

    for component in relative.parts[:-1]:
        current = current / component

        if current.is_symlink():
            raise AuditError(
                f”Report directory contains a symlink: {current}”
            )

        if current.exists() and not current.is_dir():
            raise AuditError(
                f”Report parent is not a directory: {current}”
            )

    if output.is_symlink():
        raise AuditError(
            f”Refusing symlink report destination: {output}”
        )

    if output.exists():
        raise AuditError(
            f”Report already exists; refusing to overwrite: {output}”
        )

    return output


def save_report(
    report: dict[str, Any],
    output: Path,
    repo: Path,
) -> Path:
    “””
    Write a new JSON report exclusively.

    Existing files are never overwritten.
    “””
    output = validate_output_path(output, repo)

    output.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    # Recheck after directory creation.
    output = validate_output_path(output, repo)

    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL

    if hasattr(os, “O_NOFOLLOW”):
        flags |= os.O_NOFOLLOW

    descriptor = os.open(
        output,
        flags,
        0o600,
    )

    try:
        content = json.dumps(
            report,
            indent=2,
            ensure_ascii=False,
        ) + “\n”

        encoded = content.encode(“utf-8”)
        view = memoryview(encoded)

        while view:
            written = os.write(descriptor, view)
            view = view[written:]

        os.fsync(descriptor)

    except Exception:
        os.close(descriptor)

        try:
            output.unlink(missing_ok=True)
        except OSError:
            pass

        raise

    else:
        os.close(descriptor)

    return output


# ———————————————————————
# CLI
# ———————————————————————

def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            “Read-only duplicate detection for a Git repository.”
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—repo”,
        type=Path,
        help=“Repository directory; defaults to the current directory.”,
    )

    parser.add_argument(
        “—include-untracked”,
        action=“store_true”,
        help=(
            “Also inspect non-ignored untracked files. “
            “Ignored files remain excluded.”
        ),
    )

    parser.add_argument(
        “—normalized-source”,
        action=“store_true”,
        help=(
            “Find source files matching after whitespace normalization. “
            “This is heuristic, not semantic comparison.”
        ),
    )

    parser.add_argument(
        “—exclude-dir”,
        action=“append”,
        default=[],
        metavar=“NAME”,
        help=(
            “Additional directory name to exclude. “
            “Can be supplied more than once.”
        ),
    )

    parser.add_argument(
        “—output”,
        type=Path,
        help=(
            “Write JSON report to a new file inside the repository. “
            “Existing files are never overwritten.”
        ),
    )

    parser.add_argument(
        “—max-files”,
        type=int,
        default=DEFAULT_MAX_FILES,
        help=“Maximum Git paths accepted for the audit.”,
    )

    parser.add_argument(
        “—max-file-bytes”,
        type=int,
        default=DEFAULT_MAX_FILE_BYTES,
        help=“Maximum size of each file to hash.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {VERSION}”,
    )

    return parser


# ———————————————————————
# Main
# ———————————————————————

def main() -> int:
    parser = build_parser()
    args = parser.parse_args()

    if args.max_files < 1:
        parser.error(“—max-files must be greater than zero.”)

    if args.max_file_bytes < 1:
        parser.error(“—max-file-bytes must be greater than zero.”)

    extra_excluded: set[str] = set()

    for value in args.exclude_dir:
        name = value.strip()

        if not name:
            continue

        if (
            name in {“.”, “..”}
            or “/“ in name
            or “\\” in name
            or “\0” in name
        ):
            parser.error(
                f”Invalid directory name for —exclude-dir: {value!r}”
            )

        extra_excluded.add(name.lower())

    try:
        start = args.repo if args.repo else Path.cwd()
        repo = discover_repository(start)

        report = audit(
            repo,
            include_untracked=args.include_untracked,
            normalized_source=args.normalized_source,
            extra_excluded_dirs=extra_excluded,
            max_files=args.max_files,
            max_file_bytes=args.max_file_bytes,
        )

        print_summary(report)

        if args.output:
            output = save_report(
                report,
                args.output,
                repo,
            )

            print(f”\nJSON report saved: {output}”)

        summary = report[“summary”]

        # Repeated filenames alone do not mean duplicate content.
        duplicate_found = (
            summary[“identical_content_groups”] > 0
            or summary[“normalized_source_groups”] > 0
        )

        if summary[“audit_incomplete”]:
            print(
                “\nERROR: Audit was incomplete. “
                “Review unreadable and oversized file reports.”,
                file=sys.stderr,
            )
            return 2

        if duplicate_found:
            print(
                “\nRESULT: Duplicate content candidates detected.”
            )
            return 1

        print(
            “\nRESULT: No duplicate content candidates detected.”
        )
        return 0

    except (
        AuditError,
        OSError,
        ValueError,
        subprocess.SubprocessError,
    ) as exc:
        print(
            f”{TOOL_NAME}: {exc}”,
            file=sys.stderr,
        )
        return 2


if __name__ == “__main__”:
    raise SystemExit(main())
