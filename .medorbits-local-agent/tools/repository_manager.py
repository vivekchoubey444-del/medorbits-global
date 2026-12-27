#!/usr/bin/env python3
"""
MedOrbits Global - Repository Manager
======================================

File:
    local-agent/scripts/repository-manager.py

Version:
    1.4.0

Component:
    MedOrbits Local Agent

Purpose:
    Safely inspect repository structure, generate metadata-only file
    catalogs, calculate catalog analytics, and optionally write JSON
    reports inside an approved repository root.

Runtime:
    Python 3.10+
    Standard library only.

Features:
    - Safe repository-root resolution.
    - Repository-relative path validation.
    - Cross-platform absolute-path rejection.
    - Symbolic-link rejection.
    - Metadata-only file cataloguing.
    - Sensitive filename identification.
    - Configurable file limits.
    - Atomic JSON report generation.
    - Automatic timestamped reports.
    - File-extension statistics.
    - Large-file summaries.
    - Machine-readable JSON output.
    - Explicit overwrite authorization.

Security:
    - Does not read discovered file contents.
    - Rejects symbolic links during discovery.
    - Validates report destinations.
    - Rejects paths outside the repository root.
    - Creates reports only when explicitly requested.
    - Does not automatically delete files.
    - Does not overwrite existing reports by default.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import stat
import sys
import tempfile

from collections import Counter
from datetime import datetime, timezone
from pathlib import Path, PureWindowsPath
from typing import Any, Iterator


# =============================================================================
# 01. VERSION AND DEFAULTS
# =============================================================================

VERSION = "1.4.0"

DEFAULT_MAX_FILES = 10_000

MIN_MAX_FILES = 1
MAX_MAX_FILES = 100_000

MAX_REPORT_BYTES = 20 * 1024 * 1024

DEFAULT_REPORT_DIR = ".local-agent/reports"

DEFAULT_LARGE_FILE_BYTES = 50 * 1024 * 1024

MAX_LARGE_FILE_BYTES = 1024 * 1024 * 1024 * 1024


# =============================================================================
# 02. DIRECTORY EXCLUSIONS
# =============================================================================

EXCLUDED_DIRS = {
    ".git",
    ".hg",
    ".svn",
    ".idea",
    ".vscode",
    "node_modules",
    "vendor",
    "__pycache__",
    ".venv",
    "venv",
    "dist",
    "build",
    "coverage",
    ".next",
    ".nuxt",
    ".cache",
    ".turbo",
    ".pytest_cache",
    ".mypy_cache",
}


# =============================================================================
# 03. SENSITIVE FILE IDENTIFICATION
# =============================================================================

SENSITIVE_NAMES = {
    ".env",
    ".env.local",
    ".env.production",
    ".env.development",
    "id_rsa",
    "id_ed25519",
    "credentials.json",
    "secrets.json",
    "authorized_keys",
    "known_hosts",
}

SENSITIVE_SUFFIXES = (
    ".pem",
    ".key",
    ".p12",
    ".pfx",
    ".keystore",
)


# =============================================================================
# 04. EXCEPTIONS
# =============================================================================

class RepositoryError(RuntimeError):
    """Raised when a repository operation is unsafe or invalid."""


# =============================================================================
# 05. INPUT VALIDATION
# =============================================================================

def _validate_max_files(max_files: int) -> None:
    """Validate the maximum number of catalogued files."""

    if isinstance(max_files, bool) or not isinstance(max_files, int):
        raise RepositoryError("max_files must be an integer.")

    if not MIN_MAX_FILES <= max_files <= MAX_MAX_FILES:
        raise RepositoryError(
            f"max_files must be between {MIN_MAX_FILES} "
            f"and {MAX_MAX_FILES}."
        )


def _validate_root_path(root: Path) -> Path:
    """Resolve an existing, non-symlink repository directory."""

    try:
        supplied = root.expanduser()

        if supplied.is_symlink():
            raise RepositoryError(
                "Symbolic-link repository roots are not accepted."
            )

        resolved = supplied.resolve(strict=True)

    except RepositoryError:
        raise
    except (OSError, RuntimeError, ValueError) as exc:
        raise RepositoryError(
            f"Cannot resolve repository root: {root}"
        ) from exc

    if not resolved.is_dir():
        raise RepositoryError(
            f"Repository root is not a directory: {resolved}"
        )

    return resolved


# =============================================================================
# 06. REPOSITORY ROOT RESOLUTION
# =============================================================================

def resolve_root(value: str | Path) -> Path:
    """Resolve and validate the repository root."""

    try:
        return _validate_root_path(Path(value))

    except RepositoryError:
        raise

    except (OSError, RuntimeError, ValueError, TypeError) as exc:
        raise RepositoryError(
            f"Invalid repository root: {value}"
        ) from exc


# =============================================================================
# 07. RELATIVE PATH VALIDATION
# =============================================================================

def _validate_relative_path(relative: str | Path) -> Path:
    """
    Validate a repository-relative path.

    Rejects:
        - Empty paths.
        - Absolute paths.
        - Windows absolute paths.
        - Windows drive paths.
        - Parent-directory traversal.
        - Null characters.
        - Backslash-based path ambiguity.
    """

    if not isinstance(relative, (str, Path)):
        raise RepositoryError(
            "Repository-relative path must be a string or Path."
        )

    raw_value = str(relative)

    if not raw_value.strip():
        raise RepositoryError(
            "A relative path cannot be empty."
        )

    if "\x00" in raw_value:
        raise RepositoryError(
            "Null bytes are not accepted in paths."
        )

    if "\\" in raw_value:
        raise RepositoryError(
            "Backslashes are not accepted in repository-relative paths."
        )

    try:
        raw = Path(raw_value)
        windows_path = PureWindowsPath(raw_value)

    except (TypeError, ValueError) as exc:
        raise RepositoryError(
            "Invalid repository-relative path."
        ) from exc

    if raw.is_absolute() or windows_path.is_absolute() or windows_path.drive:
        raise RepositoryError(
            "Absolute paths and drive-qualified paths are not accepted."
        )

    if ".." in raw.parts:
        raise RepositoryError(
            "Parent-directory traversal is not accepted."
        )

    if not raw.parts or str(raw) in {".", ""}:
        raise RepositoryError(
            "A file path must identify a target."
        )

    return raw


# =============================================================================
# 08. SYMBOLIC-LINK VALIDATION
# =============================================================================

def _reject_symlink_components(
    root: Path,
    raw: Path,
) -> None:
    """Reject existing symbolic-link components."""

    current = root

    if current.is_symlink():
        raise RepositoryError(
            "Symbolic-link repository roots are not accepted."
        )

    for part in raw.parts:
        current = current / part

        try:
            metadata = current.lstat()

        except FileNotFoundError:
            continue

        except OSError as exc:
            raise RepositoryError(
                f"Cannot inspect path component {current}: {exc}"
            ) from exc

        if stat.S_ISLNK(metadata.st_mode):
            raise RepositoryError(
                f"Symbolic-link paths are not accepted: {current}"
            )


# =============================================================================
# 09. SAFE PATH RESOLUTION
# =============================================================================

def resolve_inside_root(
    root: Path,
    relative: str | Path,
) -> Path:
    """
    Resolve a relative path inside the repository root.

    Existing symbolic-link components are rejected.
    The resolved destination must remain within the approved root.
    """

    root = _validate_root_path(Path(root))

    raw = _validate_relative_path(relative)

    try:
        _reject_symlink_components(root, raw)

        candidate = root / raw

        resolved = candidate.resolve(strict=False)

        resolved.relative_to(root)

        return resolved

    except RepositoryError:
        raise

    except ValueError as exc:
        raise RepositoryError(
            "Path escapes the repository root."
        ) from exc

    except (OSError, RuntimeError) as exc:
        raise RepositoryError(
            f"Cannot safely resolve repository path: {relative}"
        ) from exc


# =============================================================================
# 10. SENSITIVE FILE IDENTIFICATION
# =============================================================================

def is_sensitive(path: Path) -> bool:
    """Identify filenames commonly associated with secrets."""

    name = path.name.lower()

    return (
        name in SENSITIVE_NAMES
        or name.startswith(".env.")
        or name.endswith(SENSITIVE_SUFFIXES)
    )


# =============================================================================
# 11. DIRECTORY EXCLUSION
# =============================================================================

def _is_excluded_directory(name: str) -> bool:
    """Return whether a directory should be excluded."""

    return name in EXCLUDED_DIRS


# =============================================================================
# 12. REPOSITORY FILE DISCOVERY
# =============================================================================

def iter_files(root: Path) -> Iterator[Path]:
    """
    Yield regular repository files in deterministic order.

    Excludes:
        - Configured dependency directories.
        - Build output directories.
        - Symbolic links.
        - Non-regular filesystem entries.

    File contents are never opened.

    Traversal errors are reported instead of silently ignored.
    """

    root = _validate_root_path(Path(root))

    traversal_errors: list[str] = []

    def on_walk_error(error: OSError) -> None:
        traversal_errors.append(str(error))

    for current, dirs, files in os.walk(
        root,
        topdown=True,
        followlinks=False,
        onerror=on_walk_error,
    ):
        base = Path(current)

        filtered_dirs: list[str] = []

        for name in sorted(dirs):
            directory = base / name

            if _is_excluded_directory(name):
                continue

            try:
                metadata = directory.lstat()

            except OSError as exc:
                traversal_errors.append(str(exc))
                continue

            if stat.S_ISLNK(metadata.st_mode):
                continue

            if not stat.S_ISDIR(metadata.st_mode):
                continue

            filtered_dirs.append(name)

        dirs[:] = filtered_dirs

        for name in sorted(files):
            path = base / name

            try:
                metadata = path.lstat()

            except OSError as exc:
                traversal_errors.append(str(exc))
                continue

            if stat.S_ISLNK(metadata.st_mode):
                continue

            if not stat.S_ISREG(metadata.st_mode):
                continue

            yield path

    if traversal_errors:
        raise RepositoryError(
            "Repository traversal was incomplete: "
            + "; ".join(traversal_errors[:10])
        )


# =============================================================================
# 13. CATALOG GENERATION
# =============================================================================

def build_catalog(
    root: Path,
    max_files: int = DEFAULT_MAX_FILES,
) -> dict[str, Any]:
    """
    Build a metadata-only repository catalog.

    Collected metadata:
        - Repository-relative file path.
        - File size.
        - File extension.
        - Sensitive filename indicator.

    File contents are never read.
    """

    _validate_max_files(max_files)

    root = _validate_root_path(Path(root))

    entries: list[dict[str, Any]] = []

    truncated = False

    for path in iter_files(root):

        if len(entries) >= max_files:
            truncated = True
            break

        try:
            metadata = path.lstat()

            if not stat.S_ISREG(metadata.st_mode):
                continue

            relative = path.relative_to(root).as_posix()

            entries.append(
                {
                    "path": relative,
                    "size_bytes": metadata.st_size,
                    "extension": path.suffix.lower(),
                    "sensitive_name": is_sensitive(path),
                }
            )

        except OSError as exc:
            raise RepositoryError(
                f"Cannot inspect repository file: {path}"
            ) from exc

    return {
        "version": VERSION,
        "root": str(root),
        "file_count": len(entries),
        "max_files": max_files,
        "truncated": truncated,
        "files": entries,
    }


# =============================================================================
# 14. CATALOG ANALYTICS
# =============================================================================

def build_catalog_analytics(
    catalog: dict[str, Any],
    *,
    large_file_bytes: int = DEFAULT_LARGE_FILE_BYTES,
) -> dict[str, Any]:
    """
    Generate analytics from catalog metadata.

    No file contents are read.
    """

    if (
        isinstance(large_file_bytes, bool)
        or not isinstance(large_file_bytes, int)
        or not 0 <= large_file_bytes <= MAX_LARGE_FILE_BYTES
    ):
        raise RepositoryError(
            "large_file_bytes must be a valid non-negative integer."
        )

    if not isinstance(catalog, dict):
        raise RepositoryError(
            "Catalog must be a dictionary."
        )

    files = catalog.get("files")

    if not isinstance(files, list):
        raise RepositoryError(
            "Catalog files must be a list."
        )

    extensions: Counter[str] = Counter()

    total_bytes = 0

    sensitive_files: list[str] = []

    large_files: list[dict[str, Any]] = []

    for entry in files:

        if not isinstance(entry, dict):
            raise RepositoryError(
                "Catalog contains an invalid file entry."
            )

        size = entry.get("size_bytes")

        if (
            isinstance(size, bool)
            or not isinstance(size, int)
            or size < 0
        ):
            raise RepositoryError(
                "Catalog contains an invalid file size."
            )

        path = entry.get("path")

        if not isinstance(path, str):
            raise RepositoryError(
                "Catalog contains an invalid file path."
            )

        extension = entry.get("extension") or "[no extension]"

        extensions[str(extension)] += 1

        total_bytes += size

        if entry.get("sensitive_name") is True:
            sensitive_files.append(path)

        if size >= large_file_bytes:
            large_files.append(
                {
                    "path": path,
                    "size_bytes": size,
                }
            )

    return {
        "total_files": len(files),
        "total_size_bytes": total_bytes,
        "total_size_mb": round(
            total_bytes / (1024 * 1024),
            2,
        ),
        "sensitive_filename_count": len(sensitive_files),
        "sensitive_filenames": sensitive_files,
        "large_file_threshold_bytes": large_file_bytes,
        "large_file_count": len(large_files),
        "large_files": large_files,
        "extension_counts": dict(
            sorted(extensions.items())
        ),
    }


# =============================================================================
# 15. JSON SERIALIZATION
# =============================================================================

def _serialize_report(data: dict[str, Any]) -> bytes:
    """Serialize report data as strict UTF-8 JSON."""

    if not isinstance(data, dict):
        raise RepositoryError(
            "Report data must be a dictionary."
        )

    try:
        content = json.dumps(
            data,
            indent=2,
            ensure_ascii=False,
            allow_nan=False,
        ) + "\n"

        encoded = content.encode(
            "utf-8",
            errors="strict",
        )

    except (
        TypeError,
        ValueError,
        RecursionError,
        UnicodeEncodeError,
    ) as exc:
        raise RepositoryError(
            f"Cannot serialize report as strict JSON: {exc}"
        ) from exc

    if len(encoded) > MAX_REPORT_BYTES:
        raise RepositoryError(
            f"Report exceeds the maximum size of "
            f"{MAX_REPORT_BYTES} bytes."
        )

    return encoded


# =============================================================================
# 16. REPORT WRITING
# =============================================================================

def write_report(
    root: Path,
    relative: str | Path,
    data: dict[str, Any],
    *,
    overwrite: bool = False,
) -> Path:
    """
    Write a JSON report atomically inside the repository.

    Existing files are not overwritten unless overwrite=True.

    A temporary file is created in the destination directory.

    Create-only writes use a hard link to avoid replacing an
    existing destination. The destination filesystem must support
    hard links for this operation.

    Important:
        Filesystem race protection also depends on operating-system
        permissions and the integrity of the repository directory.
    """

    if not isinstance(overwrite, bool):
        raise RepositoryError(
            "overwrite must be a boolean."
        )

    root = _validate_root_path(Path(root))

    raw = _validate_relative_path(relative)

    target = resolve_inside_root(root, raw)

    if is_sensitive(target):
        raise RepositoryError(
            "Refusing to write to a sensitive destination."
        )

    encoded = _serialize_report(data)

    # -------------------------------------------------------------------------
    # Create parent directories without following symbolic links.
    # -------------------------------------------------------------------------

    current = root

    for part in raw.parts[:-1]:

        current = current / part

        try:
            metadata = current.lstat()

            if stat.S_ISLNK(metadata.st_mode):
                raise RepositoryError(
                    f"Symbolic-link directory is not permitted: {current}"
                )

            if not stat.S_ISDIR(metadata.st_mode):
                raise RepositoryError(
                    f"Parent path is not a directory: {current}"
                )

        except FileNotFoundError:

            try:
                current.mkdir()

            except FileExistsError:
                pass

            except OSError as exc:
                raise RepositoryError(
                    f"Cannot create directory {current}: {exc}"
                ) from exc

    target = resolve_inside_root(root, raw)

    temporary_name: str | None = None

    try:

        # ---------------------------------------------------------------------
        # Write a temporary file in the destination directory.
        # ---------------------------------------------------------------------

        with tempfile.NamedTemporaryFile(
            mode="wb",
            dir=target.parent,
            prefix=f".{target.name}.",
            suffix=".tmp",
            delete=False,
        ) as stream:

            temporary_name = stream.name

            if hasattr(os, "fchmod"):
                os.fchmod(
                    stream.fileno(),
                    0o600,
                )

            stream.write(encoded)

            stream.flush()

            os.fsync(stream.fileno())

        # ---------------------------------------------------------------------
        # Revalidate destination before committing.
        # ---------------------------------------------------------------------

        target = resolve_inside_root(root, raw)

        if target.exists():

            metadata = target.lstat()

            if stat.S_ISLNK(metadata.st_mode):
                raise RepositoryError(
                    f"Symbolic-link destination is not permitted: {target}"
                )

            if not stat.S_ISREG(metadata.st_mode):
                raise RepositoryError(
                    f"Destination is not a regular file: {target}"
                )

        # ---------------------------------------------------------------------
        # Commit atomically.
        # ---------------------------------------------------------------------

        if overwrite:

            os.replace(
                temporary_name,
                target,
            )

            temporary_name = None

        else:

            # Atomic create-if-absent operation on the same filesystem.
            # Fails if the destination already exists.

            os.link(
                temporary_name,
                target,
            )

            os.unlink(temporary_name)

            temporary_name = None

        # ---------------------------------------------------------------------
        # Synchronize destination directory where supported.
        # ---------------------------------------------------------------------

        if hasattr(os, "O_DIRECTORY"):

            directory_fd: int | None = None

            try:
                directory_fd = os.open(
                    target.parent,
                    os.O_RDONLY | os.O_DIRECTORY,
                )

                os.fsync(directory_fd)

            except OSError:
                pass

            finally:
                if directory_fd is not None:
                    os.close(directory_fd)

        return target

    except RepositoryError:
        raise

    except FileExistsError as exc:
        raise RepositoryError(
            f"Report already exists. Explicit overwrite permission "
            f"is required: {target}"
        ) from exc

    except OSError as exc:
        raise RepositoryError(
            f"Cannot write report {target}: {exc}"
        ) from exc

    finally:

        if temporary_name is not None:

            try:
                Path(temporary_name).unlink(
                    missing_ok=True
                )

            except OSError:
                pass


# =============================================================================
# 17. AUTOMATIC REPORT GENERATION
# =============================================================================

def generate_automatic_report(
    root: Path,
    catalog: dict[str, Any],
    *,
    report_dir: str = DEFAULT_REPORT_DIR,
    large_file_bytes: int = DEFAULT_LARGE_FILE_BYTES,
) -> Path:
    """
    Create a timestamped repository catalog report.

    Existing reports are never overwritten.
    """

    root = _validate_root_path(Path(root))

    relative_dir = _validate_relative_path(report_dir)

    analytics = build_catalog_analytics(
        catalog,
        large_file_bytes=large_file_bytes,
    )

    timestamp = datetime.now(
        timezone.utc
    ).strftime("%Y%m%dT%H%M%SZ")

    filename = (
        f"repository-catalog-{timestamp}-{os.getpid()}.json"
    )

    report = {
        "report_type": "repository-catalog",
        "generated_at": datetime.now(
            timezone.utc
        ).isoformat(),
        "version": VERSION,
        "catalog": catalog,
        "analytics": analytics,
        "safety": {
            "file_contents_read": False,
            "files_modified": False,
            "files_deleted": False,
            "existing_reports_overwritten": False,
        },
    }

    relative_path = relative_dir / filename

    return write_report(
        root,
        relative_path,
        report,
        overwrite=False,
    )


# =============================================================================
# 18. COMMAND-LINE ARGUMENT PARSER
# =============================================================================

def build_parser() -> argparse.ArgumentParser:
    """Build the repository-manager command-line parser."""

    parser = argparse.ArgumentParser(
        description=__doc__,
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        "root",
        nargs="?",
        default=".",
        help="Repository root directory.",
    )

    parser.add_argument(
        "--catalog",
        action="store_true",
        help="Print a JSON file catalog.",
    )

    parser.add_argument(
        "--output",
        help="Write a JSON report inside the repository.",
    )

    parser.add_argument(
        "--max-files",
        type=int,
        default=DEFAULT_MAX_FILES,
        help="Maximum number of files to catalogue.",
    )

    parser.add_argument(
        "--force",
        action="store_true",
        help="Explicitly allow replacement of an existing report.",
    )

    parser.add_argument(
        "--auto-report",
        action="store_true",
        help="Generate a timestamped catalog report.",
    )

    parser.add_argument(
        "--report-dir",
        default=DEFAULT_REPORT_DIR,
        help="Repository-relative directory for automatic reports.",
    )

    parser.add_argument(
        "--analytics",
        action="store_true",
        help="Display metadata-based catalog analytics.",
    )

    parser.add_argument(
        "--large-file-mb",
        type=float,
        default=50.0,
        help="Large-file threshold in MB for analytics.",
    )

    parser.add_argument(
        "--json",
        action="store_true",
        help="Print machine-readable JSON output.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"%(prog)s {VERSION}",
    )

    return parser


# =============================================================================
# 19. COMMAND-LINE VALIDATION
# =============================================================================

def _validate_cli_arguments(
    parser: argparse.ArgumentParser,
    args: argparse.Namespace,
) -> int:
    """Validate CLI-specific options."""

    _validate_max_files(args.max_files)

    if args.force and not args.output:
        parser.error(
            "--force requires --output."
        )

    if args.output and args.auto_report:
        parser.error(
            "--output and --auto-report cannot be used together."
        )

    if (
        isinstance(args.large_file_mb, bool)
        or not isinstance(args.large_file_mb, (int, float))
        or not math.isfinite(args.large_file_mb)
        or args.large_file_mb < 0
    ):
        parser.error(
            "--large-file-mb must be a finite non-negative number."
        )

    large_file_bytes = int(
        args.large_file_mb * 1024 * 1024
    )

    if large_file_bytes > MAX_LARGE_FILE_BYTES:
        parser.error(
            "Large-file threshold exceeds the configured maximum."
        )

    if not isinstance(args.root, str) or not args.root.strip():
        parser.error(
            "Repository root must be a non-empty path."
        )

    return large_file_bytes


# =============================================================================
# 20. CLI MAIN
# =============================================================================

def main(argv: list[str] | None = None) -> int:
    """Run the repository-manager command."""

    parser = build_parser()

    args = parser.parse_args(argv)

    try:

        large_file_bytes = _validate_cli_arguments(
            parser,
            args,
        )

        root = resolve_root(args.root)

        catalog = build_catalog(
            root,
            max_files=args.max_files,
        )

        analytics = build_catalog_analytics(
            catalog,
            large_file_bytes=large_file_bytes,
        )

        report_path: str | None = None

        # ---------------------------------------------------------------------
        # Explicit report generation.
        # ---------------------------------------------------------------------

        if args.output:

            destination = write_report(
                root,
                args.output,
                catalog,
                overwrite=args.force,
            )

            report_path = destination.relative_to(
                root
            ).as_posix()

        elif args.auto_report:

            destination = generate_automatic_report(
                root,
                catalog,
                report_dir=args.report_dir,
                large_file_bytes=large_file_bytes,
            )

            report_path = destination.relative_to(
                root
            ).as_posix()

        # ---------------------------------------------------------------------
        # Machine-readable output.
        # ---------------------------------------------------------------------

        if args.json:

            output: dict[str, Any] = {
                "version": VERSION,
                "root": str(root),
                "catalog": catalog,
            }

            if args.analytics:
                output["analytics"] = analytics

            if report_path:
                output["report"] = report_path

            print(
                json.dumps(
                    output,
                    indent=2,
                    ensure_ascii=False,
                    allow_nan=False,
                )
            )

        # ---------------------------------------------------------------------
        # Catalog-only output.
        # ---------------------------------------------------------------------

        elif args.catalog:

            print(
                json.dumps(
                    catalog,
                    indent=2,
                    ensure_ascii=False,
                    allow_nan=False,
                )
            )

        # ---------------------------------------------------------------------
        # Human-readable summary.
        # ---------------------------------------------------------------------

        else:

            print(
                f"MedOrbits Repository Manager {VERSION}"
            )

            print(
                f"Repository: {root}"
            )

            print(
                f"Files inspected: {catalog['file_count']}"
            )

            print(
                f"Maximum files: {catalog['max_files']}"
            )

            print(
                f"Truncated: {catalog['truncated']}"
            )

            if args.analytics:

                print("\nCatalog analytics:")

                print(
                    f"  Total size: {analytics['total_size_mb']} MB"
                )

                print(
                    f"  Sensitive filenames: "
                    f"{analytics['sensitive_filename_count']}"
                )

                print(
                    f"  Large files: {analytics['large_file_count']}"
                )

                print("  Extension counts:")

                for extension, count in analytics[
                    "extension_counts"
                ].items():

                    print(
                        f"    {extension}: {count}"
                    )

            if report_path:

                print(
                    f"\nReport created: {report_path}"
                )

            else:

                print(
                    "\nNo files were modified."
                )

        return 0

    except RepositoryError as exc:

        print(
            f"REPOSITORY ERROR: {exc}",
            file=sys.stderr,
        )

        return 1

    except (OSError, ValueError, TypeError) as exc:

        print(
            f"ERROR: {exc}",
            file=sys.stderr,
        )

        return 1


# =============================================================================
# 21. PUBLIC API
# =============================================================================

__all__ = [
    "VERSION",
    "EXCLUDED_DIRS",
    "SENSITIVE_NAMES",
    "RepositoryError",
    "resolve_root",
    "resolve_inside_root",
    "is_sensitive",
    "iter_files",
    "build_catalog",
    "build_catalog_analytics",
    "write_report",
    "generate_automatic_report",
    "build_parser",
    "main",
]


# =============================================================================
# 22. ENTRY POINT
# =============================================================================

if __name__ == "__main__":
    raise SystemExit(main())


# =============================================================================
# END OF FILE
# MEDORBITS GLOBAL - REPOSITORY MANAGER
# =============================================================================
