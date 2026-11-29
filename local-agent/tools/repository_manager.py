
#!/usr/bin/env python3
“””
MedOrbits Local Agent — Repository Manager

Safely inspect repository structure, generate file catalogs,
and optionally write JSON reports inside a configured repository root.

Python 3.10+
Standard-library only.

This module does not read file contents during catalog generation.
“””

from __future__ import annotations

import argparse
import json
import os
import stat
import sys
import tempfile

from pathlib import Path
from typing import Any, Iterator


VERSION = “1.2.0”

DEFAULT_MAX_FILES = 10_000
MIN_MAX_FILES = 1
MAX_MAX_FILES = 100_000
MAX_REPORT_BYTES = 20 * 1024 * 1024

EXCLUDED_DIRS = {
    “.git”,
    “.hg”,
    “.svn”,
    “.idea”,
    “.vscode”,
    “node_modules”,
    “vendor”,
    “__pycache__”,
    “.venv”,
    “venv”,
    “dist”,
    “build”,
    “coverage”,
    “.next”,
    “.nuxt”,
    “.cache”,
    “.turbo”,
    “.pytest_cache”,
    “.mypy_cache”,
}

SENSITIVE_NAMES = {
    “.env”,
    “.env.local”,
    “.env.production”,
    “.env.development”,
    “id_rsa”,
    “id_ed25519”,
    “credentials.json”,
    “secrets.json”,
    “authorized_keys”,
    “known_hosts”,
}

SENSITIVE_SUFFIXES = (
    “.pem”,
    “.key”,
    “.p12”,
    “.pfx”,
    “.keystore”,
)


class RepositoryError(RuntimeError):
    “””Raised when a repository operation is unsafe or invalid.”””


def _validate_max_files(max_files: int) -> None:
    if isinstance(max_files, bool) or not isinstance(max_files, int):
        raise RepositoryError(“max_files must be an integer.”)

    if not MIN_MAX_FILES <= max_files <= MAX_MAX_FILES:
        raise RepositoryError(
            f”max_files must be between {MIN_MAX_FILES} “
            f”and {MAX_MAX_FILES}.”
        )


def _validate_root_path(root: Path) -> Path:
    try:
        resolved = root.expanduser().resolve(strict=True)
    except (OSError, RuntimeError, ValueError) as exc:
        raise RepositoryError(
            f”Cannot resolve repository root: {root}”
        ) from exc

    if not resolved.is_dir():
        raise RepositoryError(
            f”Repository root is not a directory: {resolved}”
        )

    return resolved


def resolve_root(value: str | Path) -> Path:
    “””Resolve and validate the repository root.”””
    try:
        return _validate_root_path(Path(value))
    except RepositoryError:
        raise
    except (OSError, RuntimeError, ValueError, TypeError) as exc:
        raise RepositoryError(
            f”Invalid repository root: {value}”
        ) from exc


def _validate_relative_path(relative: str | Path) -> Path:
    “””Validate a repository-relative path.”””
    try:
        raw = Path(relative)
    except (TypeError, ValueError) as exc:
        raise RepositoryError(“Invalid repository-relative path.”) from exc

    if not str(relative).strip():
        raise RepositoryError(“A relative path cannot be empty.”)

    if raw.is_absolute():
        raise RepositoryError(“Absolute paths are not accepted.”)

    if any(part == “..” for part in raw.parts):
        raise RepositoryError(
            “Parent-directory traversal is not accepted.”
        )

    if “\x00” in str(relative):
        raise RepositoryError(“Null bytes are not accepted in paths.”)

    if not raw.parts or str(raw) in {“.”, “”}:
        raise RepositoryError(“A file path must identify a target.”)

    return raw


def _reject_symlink_components(root: Path, raw: Path) -> None:
    “””Reject existing symbolic-link components.”””
    current = root

    if current.is_symlink():
        raise RepositoryError(
            “Symbolic-link repository roots are not accepted.”
        )

    for part in raw.parts:
        current = current / part

        try:
            metadata = current.lstat()
        except FileNotFoundError:
            continue
        except OSError as exc:
            raise RepositoryError(
                f”Cannot inspect path component {current}: {exc}”
            ) from exc

        if stat.S_ISLNK(metadata.st_mode):
            raise RepositoryError(
                f”Symbolic-link paths are not accepted: {current}”
            )


def resolve_inside_root(
    root: Path,
    relative: str | Path,
) -> Path:
    “””
    Resolve a relative path inside the repository root.

    Rejects absolute paths, traversal, and existing symlink components.
    “””
    root = _validate_root_path(Path(root))
    raw = _validate_relative_path(relative)

    try:
        candidate = root / raw
        resolved = candidate.resolve(strict=False)

        resolved.relative_to(root)

        _reject_symlink_components(root, raw)

        return resolved

    except RepositoryError:
        raise
    except ValueError as exc:
        raise RepositoryError(
            “Path escapes the repository root.”
        ) from exc
    except (OSError, RuntimeError) as exc:
        raise RepositoryError(
            f”Cannot safely resolve repository path: {relative}”
        ) from exc


def is_sensitive(path: Path) -> bool:
    “””Identify filenames commonly associated with secrets or credentials.”””
    name = path.name.lower()

    return (
        name in SENSITIVE_NAMES
        or name.startswith(“.env.”)
        or name.endswith(SENSITIVE_SUFFIXES)
    )


def _is_excluded_directory(name: str) -> bool:
    “””Return whether a directory should be excluded from cataloguing.”””
    return name in EXCLUDED_DIRS


def iter_files(root: Path) -> Iterator[Path]:
    “””
    Yield regular repository files in deterministic order.

    Excludes dependency directories, build outputs, symlinks,
    and non-regular files.

    File contents are never opened.
    “””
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
            “Repository traversal was incomplete: “
            + “; “.join(traversal_errors[:10])
        )


def build_catalog(
    root: Path,
    max_files: int = DEFAULT_MAX_FILES,
) -> dict[str, Any]:
    “””
    Build a metadata-only repository catalog.

    The result contains relative paths, file sizes, extensions,
    and sensitive-name indicators. File contents are not read.
    “””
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

            entries.append({
                “path”: relative,
                “size_bytes”: metadata.st_size,
                “extension”: path.suffix.lower(),
                “sensitive_name”: is_sensitive(path),
            })

        except OSError:
            # Do not silently pretend that an inaccessible file
            # was successfully inspected.
            raise RepositoryError(
                f”Cannot inspect repository file: {path}”
            )

    return {
        “version”: VERSION,
        “root”: str(root),
        “file_count”: len(entries),
        “max_files”: max_files,
        “truncated”: truncated,
        “files”: entries,
    }


def _serialize_report(data: dict[str, Any]) -> bytes:
    “””Serialize report data as strict UTF-8 JSON.”””
    if not isinstance(data, dict):
        raise RepositoryError(“Report data must be a dictionary.”)

    try:
        content = json.dumps(
            data,
            indent=2,
            ensure_ascii=False,
            allow_nan=False,
        ) + “\n”

        encoded = content.encode(“utf-8”, errors=“strict”)

    except (TypeError, ValueError, RecursionError, UnicodeEncodeError) as exc:
        raise RepositoryError(
            f”Cannot serialize report as strict JSON: {exc}”
        ) from exc

    if len(encoded) > MAX_REPORT_BYTES:
        raise RepositoryError(
            f”Report exceeds the maximum size of {MAX_REPORT_BYTES} bytes.”
        )

    return encoded


def write_report(
    root: Path,
    relative: str,
    data: dict[str, Any],
    *,
    overwrite: bool = False,
) -> Path:
    “””
    Write a JSON report atomically inside the repository.

    Existing files are not overwritten unless overwrite=True.

    A temporary file is created in the destination directory.
    For create-only writes, a hard link provides atomic
    create-if-absent behaviour on filesystems that support it.
    “””
    root = _validate_root_path(Path(root))
    raw = _validate_relative_path(relative)

    target = resolve_inside_root(root, raw)

    if is_sensitive(target):
        raise RepositoryError(
            “Refusing to write to a sensitive destination.”
        )

    encoded = _serialize_report(data)

    # Create missing parent directories one component at a time,
    # checking that no existing component is a symbolic link.
    current = root

    for part in raw.parts[:-1]:
        current = current / part

        try:
            metadata = current.lstat()

            if stat.S_ISLNK(metadata.st_mode):
                raise RepositoryError(
                    f”Symbolic-link directory is not permitted: {current}”
                )

            if not stat.S_ISDIR(metadata.st_mode):
                raise RepositoryError(
                    f”Parent path is not a directory: {current}”
                )

        except FileNotFoundError:
            try:
                current.mkdir()
            except FileExistsError:
                pass
            except OSError as exc:
                raise RepositoryError(
                    f”Cannot create directory {current}: {exc}”
                ) from exc

    target = resolve_inside_root(root, raw)

    temporary_name: str | None = None

    try:
        with tempfile.NamedTemporaryFile(
            mode=“wb”,
            dir=target.parent,
            prefix=f”.{target.name}.”,
            suffix=“.tmp”,
            delete=False,
        ) as stream:
            temporary_name = stream.name

            if hasattr(os, “fchmod”):
                os.fchmod(stream.fileno(), 0o600)

            stream.write(encoded)
            stream.flush()
            os.fsync(stream.fileno())

        # Check again after temporary-file creation.
        target = resolve_inside_root(root, raw)

        if target.exists():
            metadata = target.lstat()

            if stat.S_ISLNK(metadata.st_mode):
                raise RepositoryError(
                    f”Symbolic-link destination is not permitted: {target}”
                )

            if not stat.S_ISREG(metadata.st_mode):
                raise RepositoryError(
                    f”Destination is not a regular file: {target}”
                )

        elif target.is_symlink():
            raise RepositoryError(
                f”Symbolic-link destination is not permitted: {target}”
            )

        if overwrite:
            os.replace(temporary_name, target)
            temporary_name = None

        else:
            # Atomic create-if-absent. This refuses to replace
            # a file that another process creates concurrently.
            os.link(temporary_name, target)
            os.unlink(temporary_name)
            temporary_name = None

        # Best-effort directory metadata flush.
        if hasattr(os, “O_DIRECTORY”):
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
            f”Report already exists. Use explicit overwrite permission “
            f”to replace it: {target}”
        ) from exc
    except OSError as exc:
        raise RepositoryError(
            f”Cannot write report {target}: {exc}”
        ) from exc
    finally:
        if temporary_name is not None:
            try:
                Path(temporary_name).unlink(missing_ok=True)
            except OSError:
                pass


def build_parser() -> argparse.ArgumentParser:
    “””Build the repository-manager command-line parser.”””
    parser = argparse.ArgumentParser(description=__doc__)

    parser.add_argument(
        “root”,
        nargs=“?”,
        default=“.”,
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—catalog”,
        action=“store_true”,
        help=“Print a JSON file catalog.”,
    )

    parser.add_argument(
        “—output”,
        help=“Write a catalog JSON file inside the repository.”,
    )

    parser.add_argument(
        “—max-files”,
        type=int,
        default=DEFAULT_MAX_FILES,
        help=“Maximum number of files to catalogue.”,
    )

    parser.add_argument(
        “—force”,
        action=“store_true”,
        help=“Explicitly allow replacement of an existing report.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {VERSION}”,
    )

    return parser


def main(argv: list[str] | None = None) -> int:
    “””Run the repository-manager command.”””
    parser = build_parser()
    args = parser.parse_args(argv)

    try:
        _validate_max_files(args.max_files)

        if args.force and not args.output:
            parser.error(“—force requires —output.”)

        root = resolve_root(args.root)

        catalog = build_catalog(
            root,
            max_files=args.max_files,
        )

        if args.output:
            destination = write_report(
                root,
                args.output,
                catalog,
                overwrite=args.force,
            )

            print(
                f”Catalog written: “
                f”{destination.relative_to(root).as_posix()}”
            )

        elif args.catalog:
            print(
                json.dumps(
                    catalog,
                    indent=2,
                    ensure_ascii=False,
                )
            )

        else:
            print(f”Repository: {root}”)
            print(f”Files inspected: {catalog[‘file_count’]}”)
            print(f”Truncated: {catalog[‘truncated’]}”)
            print(“No files were modified.”)

        return 0

    except (RepositoryError, OSError, ValueError, TypeError) as exc:
        print(f”ERROR: {exc}”, file=sys.stderr)
        return 1


__all__ = [
    “VERSION”,
    “EXCLUDED_DIRS”,
    “SENSITIVE_NAMES”,
    “RepositoryError”,
    “resolve_root”,
    “resolve_inside_root”,
    “is_sensitive”,
    “iter_files”,
    “build_catalog”,
    “write_report”,
    “build_parser”,
    “main”,
]


if __name__ == “__main__”:
    raise SystemExit(main())
