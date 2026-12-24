#!/usr/bin/env python3
"""
MedOrbits Global -- Repository Data Synchronization Utility
==========================================================

Target:
    /python/scripts/data/sync_data.py

Aligned conventions:
    - Python 3.9+, standard library only.
    - Repository-root discovery and root-contained paths.
    - Dry-run by default; --apply is required for mutations.
    - SHA-256 content comparison and verified atomic copying.
    - One-way and baseline-aware two-way synchronization.
    - Conflict detection, include/exclude glob patterns and JSON reports.
    - Backups before replacement/deletion by default.
    - Deletion requires --delete plus --confirm-delete in one-way mode.
    - Two-way deletion propagation requires an established shared baseline.
    - Symbolic links and unsafe relative paths are rejected.
    - Exclusive lock files prevent concurrent runs on the same roots.
    - No shell commands, code execution, deployment or remote publishing.

The script is designed to work alongside:
    /python/scripts/ai/ai_page_and_supporting_files_creation.py

Both utilities use repository-root discovery, path containment, SHA-256
integrity checks, explicit mutation flags, atomic file replacement and
structured operational logging. They remain separate tools with separate
responsibilities.

Python: 3.9+
Dependencies: Python standard library only.
"""

from __future__ import annotations

import argparse
import fnmatch
import hashlib
import json
import logging
import os
import shutil
import stat
import sys
import tempfile
import uuid

from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath
from typing import Any, Iterator, Optional, Sequence

LOGGER = logging.getLogger("medorbits.sync_data")

APP_NAME = "MedOrbits Global"
SCRIPT_NAME = "sync_data.py"
VERSION = "2.0.0"
CHUNK_SIZE = 1024 * 1024

MAX_FILE_SIZE = 1024 * 1024 * 1024
MAX_FILES = 100_000
MAX_TOTAL_SIZE = 10 * 1024 * 1024 * 1024

MANIFEST_FILENAME = ".medorbits-sync-manifest.json"
LOCK_FILENAME = ".medorbits-sync.lock"

DEFAULT_EXCLUDES = {
    ".git",
    ".hg",
    ".svn",
    ".venv",
    "venv",
    "__pycache__",
    "node_modules",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    "dist",
    "build",
    "coverage",
    ".next",
    ".nuxt",
    ".idea",
    ".vscode",
    "backups",
    "tmp",
    "temp",
}

INTERNAL_FILENAMES = {
    MANIFEST_FILENAME,
    LOCK_FILENAME,
}


class SyncError(Exception):
    """Base synchronization exception."""


class SyncValidationError(SyncError):
    """Invalid synchronization configuration or path."""


class SyncExecutionError(SyncError):
    """Synchronization execution failure."""


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def configure_logging(verbose: bool = False) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)s | %(levelname)s | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(CHUNK_SIZE), b""):
            digest.update(chunk)
    return digest.hexdigest()


def discover_repository_root(start: Optional[Path] = None) -> Path:
    """Find the nearest Git root, falling back to the starting directory."""
    current = (start or Path.cwd()).expanduser().absolute()
    if current.is_file():
        current = current.parent
    for candidate in (current, *current.parents):
        marker = candidate / ".git"
        if marker.exists():
            return candidate.resolve(strict=True)
    return current.resolve(strict=True)


def validate_root(path: Path, label: str) -> Path:
    if path.is_symlink():
        raise SyncValidationError(f"{label} cannot be a symbolic link: {path}")
    if not path.exists():
        raise SyncValidationError(f"{label} does not exist: {path}")
    if not path.is_dir():
        raise SyncValidationError(f"{label} must be a directory: {path}")
    return path.resolve(strict=True)


def is_within(path: Path, root: Path) -> bool:
    try:
        path.resolve(strict=False).relative_to(root.resolve(strict=True))
        return True
    except ValueError:
        return False


def safe_path(
    path_value: str | Path,
    repository_root: Path,
    *,
    must_exist: bool = False,
    require_directory: bool = False,
) -> Path:
    """Resolve a path while rejecting symlink components and root escapes."""
    raw = Path(path_value).expanduser()
    candidate = raw if raw.is_absolute() else repository_root / raw

    current = candidate
    while current != current.parent:
        if current.is_symlink():
            raise SyncValidationError(f"Symbolic-link path component rejected: {current}")
        current = current.parent

    resolved = candidate.resolve(strict=must_exist)
    if not is_within(resolved, repository_root):
        raise SyncValidationError(
            f"Path must remain inside repository root {repository_root}: {candidate}"
        )
    if require_directory and (not resolved.exists() or not resolved.is_dir()):
        raise SyncValidationError(f"Directory does not exist: {resolved}")
    return resolved


def validate_roots(
    source: Path,
    destination: Path,
    repository_root: Optional[Path] = None,
) -> tuple[Path, Path]:
    source = validate_root(source, "Source")
    destination = validate_root(destination, "Destination")

    if source == destination:
        raise SyncValidationError("Source and destination cannot be identical.")

    if is_within(source, destination) or is_within(destination, source):
        raise SyncValidationError(
            "Source and destination cannot contain one another."
        )

    if repository_root is not None:
        if not is_within(source, repository_root):
            raise SyncValidationError("Source must be inside the repository root.")
        if not is_within(destination, repository_root):
            raise SyncValidationError("Destination must be inside the repository root.")

    return source, destination


def validate_relative_path(relative: str) -> PurePosixPath:
    """Validate a manifest/plan path independent of the host OS."""
    if not isinstance(relative, str) or not relative.strip():
        raise SyncValidationError("Empty relative path rejected.")
    if "\\" in relative:
        raise SyncValidationError(f"Backslash path rejected in manifest: {relative}")
    parsed = PurePosixPath(relative)
    if parsed.is_absolute() or any(part in {"", ".", ".."} for part in parsed.parts):
        raise SyncValidationError(f"Unsafe relative path rejected: {relative}")
    if parsed.parts and ":" in parsed.parts[0]:
        raise SyncValidationError(f"Drive-qualified path rejected: {relative}")
    if parsed.as_posix() in INTERNAL_FILENAMES:
        raise SyncValidationError(f"Internal synchronization file rejected: {relative}")
    return parsed


def safe_join(root: Path, relative: str) -> Path:
    parsed = validate_relative_path(relative)
    candidate = root.joinpath(*parsed.parts)

    # Reject symlinks at every existing component, including parents.
    current = root
    for part in parsed.parts:
        current = current / part
        if current.is_symlink():
            raise SyncExecutionError(f"Symbolic-link path component rejected: {current}")

    resolved = candidate.resolve(strict=False)
    if not is_within(resolved, root):
        raise SyncExecutionError(f"Path escapes synchronization root: {relative}")
    return resolved


def pattern_matches(relative: str, pattern: str) -> bool:
    normalized = pattern.replace("\\", "/")
    return (
        fnmatch.fnmatchcase(relative, normalized)
        or fnmatch.fnmatchcase(Path(relative).name, normalized)
    )


def should_exclude(relative: str, exclude_patterns: Sequence[str]) -> bool:
    parts = PurePosixPath(relative).parts
    if any(part in DEFAULT_EXCLUDES for part in parts):
        return True
    if any(pattern_matches(relative, pattern) for pattern in exclude_patterns):
        return True
    return False


def is_selected(
    relative: str,
    include_patterns: Sequence[str],
    exclude_patterns: Sequence[str],
) -> bool:
    if relative in INTERNAL_FILENAMES:
        return False
    if should_exclude(relative, exclude_patterns):
        return False
    if include_patterns and not any(
        pattern_matches(relative, pattern) for pattern in include_patterns
    ):
        return False
    return True


def discover_files(
    root: Path,
    include_patterns: Sequence[str],
    exclude_patterns: Sequence[str],
    max_file_size: int,
    max_files: int = MAX_FILES,
    max_total_size: int = MAX_TOTAL_SIZE,
) -> dict[str, dict[str, Any]]:
    """Discover regular files and calculate stable SHA-256 metadata."""
    results: dict[str, dict[str, Any]] = {}
    total_size = 0

    def on_error(error: OSError) -> None:
        raise SyncExecutionError(f"Directory scan failed: {error}")

    for current, directories, filenames in os.walk(
        root, topdown=True, followlinks=False, onerror=on_error
    ):
        current_path = Path(current)
        relative_dir = current_path.relative_to(root).as_posix()
        directories[:] = [
            name for name in sorted(directories)
            if name not in DEFAULT_EXCLUDES
            and not (current_path / name).is_symlink()
            and not should_exclude(
                (name if relative_dir == "." else f"{relative_dir}/{name}") + "/placeholder",
                exclude_patterns,
            )
        ]

        for filename in sorted(filenames):
            path = current_path / filename
            if path.is_symlink():
                LOGGER.warning("Skipping symbolic link: %s", path)
                continue
            if not path.is_file():
                continue

            relative = path.relative_to(root).as_posix()
            if not is_selected(relative, include_patterns, exclude_patterns):
                continue

            before = path.stat()
            if before.st_size > max_file_size:
                LOGGER.warning("Skipping oversized file: %s (%d bytes)", relative, before.st_size)
                continue

            checksum = sha256_file(path)
            after = path.stat()
            if (
                before.st_size != after.st_size
                or before.st_mtime_ns != after.st_mtime_ns
            ):
                raise SyncExecutionError(
                    f"File changed while being scanned; retry synchronization: {relative}"
                )

            total_size += after.st_size
            results[relative] = {
                "path": path,
                "size_bytes": after.st_size,
                "sha256": checksum,
                "modified_at": after.st_mtime,
                "mode": stat.S_IMODE(after.st_mode),
            }

            if len(results) > max_files:
                raise SyncValidationError(f"Maximum file count exceeded: {max_files}")
            if total_size > max_total_size:
                raise SyncValidationError(
                    f"Maximum total scan size exceeded: {max_total_size} bytes"
                )

    return results


def load_sync_manifest(path: Path) -> dict[str, Any]:
    """Load and validate the common two-way synchronization baseline."""
    if path.is_symlink():
        raise SyncValidationError(f"Synchronization manifest is a symbolic link: {path}")
    if not path.exists():
        return {}

    try:
        if path.stat().st_size > 32 * 1024 * 1024:
            raise SyncValidationError("Synchronization manifest exceeds 32 MiB.")
        with path.open("r", encoding="utf-8") as handle:
            data = json.load(handle)
    except (OSError, UnicodeError, json.JSONDecodeError) as exc:
        raise SyncValidationError(f"Invalid synchronization manifest: {exc}") from exc

    if not isinstance(data, dict):
        raise SyncValidationError("Synchronization manifest must be a JSON object.")

    metadata = data.get("metadata", {})
    files = data.get("files", {})
    if not isinstance(metadata, dict) or not isinstance(files, dict):
        raise SyncValidationError("Manifest metadata/files fields have invalid types.")

    for relative, record in files.items():
        validate_relative_path(relative)
        if not isinstance(record, dict):
            raise SyncValidationError(f"Invalid manifest record: {relative}")
        checksum = record.get("sha256")
        if (
            not isinstance(checksum, str)
            or len(checksum) != 64
            or any(ch not in "0123456789abcdef" for ch in checksum.lower())
        ):
            raise SyncValidationError(f"Invalid SHA-256 in manifest: {relative}")

    return data


def atomic_write_bytes(destination: Path, payload: bytes, overwrite: bool = True) -> None:
    destination.parent.mkdir(parents=True, exist_ok=True)
    if destination.is_symlink():
        raise SyncExecutionError(f"Refusing symbolic-link destination: {destination}")
    if destination.exists() and not overwrite:
        raise SyncExecutionError(f"Destination already exists: {destination}")

    existing_mode = None
    if destination.exists() and destination.is_file():
        existing_mode = stat.S_IMODE(destination.stat().st_mode)

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{destination.name}.", suffix=".tmp", dir=str(destination.parent)
    )
    temporary = Path(temporary_name)
    try:
        with os.fdopen(descriptor, "wb") as handle:
            handle.write(payload)
            handle.flush()
            os.fsync(handle.fileno())
        if existing_mode is not None:
            os.chmod(temporary, existing_mode)
        if destination.is_symlink():
            raise SyncExecutionError(f"Destination became a symbolic link: {destination}")
        os.replace(temporary, destination)
    finally:
        temporary.unlink(missing_ok=True)


def atomic_copy(source: Path, destination: Path, expected_hash: str) -> None:
    """Copy, verify and atomically replace a destination file."""
    if source.is_symlink() or destination.is_symlink():
        raise SyncExecutionError("Symbolic-link source or destination rejected.")
    if not source.is_file():
        raise SyncExecutionError(f"Source is not a regular file: {source}")

    before = source.stat()
    if sha256_file(source) != expected_hash:
        raise SyncExecutionError(f"Source changed after planning: {source}")

    destination.parent.mkdir(parents=True, exist_ok=True)
    if destination.is_symlink():
        raise SyncExecutionError(f"Destination path is a symbolic link: {destination}")

    existing_mode = (
        stat.S_IMODE(destination.stat().st_mode)
        if destination.exists() and destination.is_file()
        else stat.S_IMODE(before.st_mode)
    )

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{destination.name}.", suffix=".sync", dir=str(destination.parent)
    )
    temporary = Path(temporary_name)
    try:
        with os.fdopen(descriptor, "wb") as target_handle, source.open("rb") as source_handle:
            shutil.copyfileobj(source_handle, target_handle, length=CHUNK_SIZE)
            target_handle.flush()
            os.fsync(target_handle.fileno())

        os.chmod(temporary, existing_mode)
        if sha256_file(temporary) != expected_hash:
            raise SyncExecutionError(f"Checksum mismatch during copy: {source}")

        after = source.stat()
        if (
            before.st_size != after.st_size
            or before.st_mtime_ns != after.st_mtime_ns
        ):
            raise SyncExecutionError(f"Source changed during copy: {source}")

        if destination.is_symlink():
            raise SyncExecutionError(f"Destination became a symbolic link: {destination}")
        os.replace(temporary, destination)
    finally:
        temporary.unlink(missing_ok=True)


def backup_existing_file(path: Path, backup_root: Path, relative: str) -> Optional[Path]:
    """Create a verified backup before replacement or deletion."""
    if not path.exists():
        return None
    if path.is_symlink() or not path.is_file():
        raise SyncExecutionError(f"Cannot back up non-regular file: {path}")

    destination = safe_join(backup_root, relative)
    if destination.exists() or destination.is_symlink():
        raise SyncExecutionError(f"Backup already exists: {destination}")
    destination.parent.mkdir(parents=True, exist_ok=True)

    shutil.copy2(path, destination)
    if sha256_file(path) != sha256_file(destination):
        destination.unlink(missing_ok=True)
        raise SyncExecutionError(f"Backup verification failed: {relative}")
    return destination


def make_backup_directory(root: Path, run_id: str) -> Path:
    backup_root = root / "backups" / f"sync-{run_id}"
    if backup_root.exists() or backup_root.is_symlink():
        raise SyncExecutionError(f"Backup directory already exists: {backup_root}")
    backup_root.mkdir(parents=True, exist_ok=False)
    return backup_root


@contextmanager
def synchronization_locks(roots: Sequence[Path], run_id: str) -> Iterator[None]:
    """Acquire exclusive per-root locks; stale locks fail closed for manual review."""
    lock_paths: list[Path] = []
    try:
        for root in sorted(set(roots), key=lambda item: str(item)):
            lock_path = root / LOCK_FILENAME
            flags = os.O_CREAT | os.O_EXCL | os.O_WRONLY
            if hasattr(os, "O_NOFOLLOW"):
                flags |= os.O_NOFOLLOW
            try:
                descriptor = os.open(lock_path, flags, 0o600)
            except FileExistsError as exc:
                raise SyncExecutionError(
                    f"Synchronization lock exists: {lock_path}. "
                    "Confirm no process is running before manually clearing a stale lock."
                ) from exc
            with os.fdopen(descriptor, "w", encoding="utf-8") as handle:
                json.dump(
                    {"run_id": run_id, "pid": os.getpid(), "created_at": utc_now()},
                    handle,
                )
                handle.flush()
                os.fsync(handle.fileno())
            lock_paths.append(lock_path)
        yield
    finally:
        for lock_path in reversed(lock_paths):
            try:
                if lock_path.is_file() and not lock_path.is_symlink():
                    lock_path.unlink()
            except OSError:
                LOGGER.exception("Unable to remove synchronization lock: %s", lock_path)


def build_one_way_plan(
    source_files: dict[str, dict[str, Any]],
    destination_files: dict[str, dict[str, Any]],
) -> list[dict[str, Any]]:
    plan: list[dict[str, Any]] = []
    for relative, source_record in source_files.items():
        destination_record = destination_files.get(relative)
        if destination_record is None:
            status = "new"
        elif source_record["sha256"] == destination_record["sha256"]:
            status = "unchanged"
        else:
            status = "modified"
        plan.append({
            "path": relative,
            "status": status,
            "source": source_record,
            "destination": destination_record,
        })

    for relative, destination_record in destination_files.items():
        if relative not in source_files:
            plan.append({
                "path": relative,
                "status": "destination_only",
                "source": None,
                "destination": destination_record,
            })
    return sorted(plan, key=lambda item: item["path"])


def build_two_way_plan(
    source_files: dict[str, dict[str, Any]],
    destination_files: dict[str, dict[str, Any]],
    previous_manifest: dict[str, Any],
) -> list[dict[str, Any]]:
    """Compare both current sides with the last common baseline."""
    previous_files = previous_manifest.get("files", {})
    all_paths = set(source_files) | set(destination_files) | set(previous_files)
    plan: list[dict[str, Any]] = []

    for relative in sorted(all_paths):
        source = source_files.get(relative)
        destination = destination_files.get(relative)
        baseline = previous_files.get(relative)
        source_hash = source["sha256"] if source else None
        destination_hash = destination["sha256"] if destination else None
        baseline_hash = baseline.get("sha256") if isinstance(baseline, dict) else None

        if source_hash == destination_hash:
            status = "unchanged" if source_hash is not None else "deleted_both"
        elif baseline_hash is None:
            if source is not None and destination is None:
                status = "source_only_new"
            elif destination is not None and source is None:
                status = "destination_only_new"
            else:
                status = "conflict"
        else:
            source_changed = source_hash != baseline_hash
            destination_changed = destination_hash != baseline_hash

            if source_changed and not destination_changed:
                status = "source_deleted" if source is None else "source_modified"
            elif destination_changed and not source_changed:
                status = "destination_deleted" if destination is None else "destination_modified"
            elif not source_changed and not destination_changed:
                status = "unchanged"
            else:
                status = "conflict"

        plan.append({
            "path": relative,
            "status": status,
            "source": source,
            "destination": destination,
        })
    return plan


def _delete_file(path: Path) -> None:
    if path.is_symlink():
        raise SyncExecutionError(f"Refusing to delete symbolic link: {path}")
    if path.exists():
        if not path.is_file():
            raise SyncExecutionError(f"Refusing to delete non-file path: {path}")
        path.unlink()


def execute_one_way(
    plan: list[dict[str, Any]],
    source_root: Path,
    destination_root: Path,
    *,
    delete: bool,
    dry_run: bool,
    backup: bool,
    run_id: str,
) -> dict[str, Any]:
    backup_root = (
        make_backup_directory(destination_root, run_id)
        if backup and not dry_run and any(
            item["status"] in {"modified", "destination_only"} for item in plan
        )
        else None
    )

    counts = {"copied": 0, "unchanged": 0, "deleted": 0, "skipped": 0, "failed": 0}
    failures: list[dict[str, str]] = []

    for item in plan:
        relative = item["path"]
        status = item["status"]
        try:
            target = safe_join(destination_root, relative)
            if status == "unchanged":
                counts["unchanged"] += 1
            elif status in {"new", "modified"}:
                if dry_run:
                    counts["copied"] += 1
                    continue
                if target.exists() and backup_root:
                    backup_existing_file(target, backup_root, relative)
                source_path = safe_join(source_root, relative)
                atomic_copy(source_path, target, item["source"]["sha256"])
                counts["copied"] += 1
            elif status == "destination_only":
                if not delete:
                    counts["skipped"] += 1
                elif dry_run:
                    counts["deleted"] += 1
                else:
                    if target.exists() and backup_root:
                        backup_existing_file(target, backup_root, relative)
                    _delete_file(target)
                    counts["deleted"] += 1
        except Exception as exc:
            LOGGER.error("Synchronization failed for %s: %s", relative, exc)
            counts["failed"] += 1
            failures.append({"path": relative, "error": str(exc)})

    return {
        "counts": counts,
        "failures": failures,
        "backup_directory": str(backup_root) if backup_root else None,
    }


def execute_two_way(
    plan: list[dict[str, Any]],
    source_root: Path,
    destination_root: Path,
    *,
    dry_run: bool,
    backup: bool,
    conflict_strategy: str,
    run_id: str,
) -> dict[str, Any]:
    source_mutations = any(
        item["status"] in {
            "destination_only_new", "destination_modified", "destination_deleted",
            "conflict",
        } for item in plan
    )
    destination_mutations = any(
        item["status"] in {
            "source_only_new", "source_modified", "source_deleted", "conflict",
        } for item in plan
    )

    source_backup = (
        make_backup_directory(source_root, run_id)
        if backup and not dry_run and source_mutations else None
    )
    destination_backup = (
        make_backup_directory(destination_root, run_id)
        if backup and not dry_run and destination_mutations else None
    )

    counts = {
        "copied_to_source": 0,
        "copied_to_destination": 0,
        "deleted": 0,
        "unchanged": 0,
        "conflicts": 0,
        "skipped": 0,
        "failed": 0,
    }
    failures: list[dict[str, str]] = []

    for item in plan:
        relative = item["path"]
        status = item["status"]
        if status in {"unchanged", "deleted_both"}:
            counts["unchanged"] += 1
            continue

        if status == "conflict":
            counts["conflicts"] += 1
            if conflict_strategy in {"error", "skip"}:
                counts["skipped"] += 1
                continue
            if conflict_strategy == "source":
                status = "source_modified" if item["source"] else "source_deleted"
            elif conflict_strategy == "destination":
                status = (
                    "destination_modified" if item["destination"] else "destination_deleted"
                )

        try:
            source_target = safe_join(source_root, relative)
            destination_target = safe_join(destination_root, relative)

            if status in {"source_only_new", "source_modified"}:
                if dry_run:
                    counts["copied_to_destination"] += 1
                    continue
                if destination_target.exists() and destination_backup:
                    backup_existing_file(destination_target, destination_backup, relative)
                source_path = safe_join(source_root, relative)
                atomic_copy(source_path, destination_target, item["source"]["sha256"])
                counts["copied_to_destination"] += 1

            elif status in {"destination_only_new", "destination_modified"}:
                if dry_run:
                    counts["copied_to_source"] += 1
                    continue
                if source_target.exists() and source_backup:
                    backup_existing_file(source_target, source_backup, relative)
                destination_path = safe_join(destination_root, relative)
                atomic_copy(destination_path, source_target, item["destination"]["sha256"])
                counts["copied_to_source"] += 1

            elif status == "source_deleted":
                if dry_run:
                    counts["deleted"] += 1
                    continue
                if destination_target.exists() and destination_backup:
                    backup_existing_file(destination_target, destination_backup, relative)
                _delete_file(destination_target)
                counts["deleted"] += 1

            elif status == "destination_deleted":
                if dry_run:
                    counts["deleted"] += 1
                    continue
                if source_target.exists() and source_backup:
                    backup_existing_file(source_target, source_backup, relative)
                _delete_file(source_target)
                counts["deleted"] += 1

        except Exception as exc:
            LOGGER.error("Two-way synchronization failed for %s: %s", relative, exc)
            counts["failed"] += 1
            failures.append({"path": relative, "error": str(exc)})

    return {
        "counts": counts,
        "failures": failures,
        "source_backup": str(source_backup) if source_backup else None,
        "destination_backup": str(destination_backup) if destination_backup else None,
    }


def write_shared_manifest(
    source_root: Path,
    destination_root: Path,
    source_files: dict[str, dict[str, Any]],
    destination_files: dict[str, dict[str, Any]],
    run_id: str,
) -> None:
    """Write identical verified common-baseline manifests to both roots."""
    common: dict[str, dict[str, Any]] = {}
    for relative in sorted(set(source_files) & set(destination_files)):
        source_hash = source_files[relative]["sha256"]
        destination_hash = destination_files[relative]["sha256"]
        if source_hash == destination_hash:
            common[relative] = {
                "sha256": source_hash,
                "updated_at": utc_now(),
            }

    manifest = {
        "metadata": {
            "application": APP_NAME,
            "script": SCRIPT_NAME,
            "version": VERSION,
            "run_id": run_id,
            "generated_at": utc_now(),
            "source_root": str(source_root),
            "destination_root": str(destination_root),
            "hash_algorithm": "sha256",
        },
        "files": common,
    }
    payload = (json.dumps(manifest, indent=2, ensure_ascii=False) + "\n").encode("utf-8")

    for root in (source_root, destination_root):
        path = root / MANIFEST_FILENAME
        if path.is_symlink():
            raise SyncExecutionError(f"Manifest is a symbolic link: {path}")
        atomic_write_bytes(path, payload, overwrite=True)


def write_report(report: dict[str, Any], destination: Path) -> None:
    payload = (json.dumps(report, indent=2, ensure_ascii=False, default=str) + "\n").encode("utf-8")
    atomic_write_bytes(destination, payload, overwrite=True)


def print_plan(plan: list[dict[str, Any]], mode: str) -> None:
    print("\nMEDORBITS DATA SYNCHRONIZATION PLAN")
    print("=" * 78)
    print(f"Mode: {mode}")
    counts: dict[str, int] = {}
    for item in plan:
        status = item["status"]
        counts[status] = counts.get(status, 0) + 1
        print(f"{status:<24} {item['path']}")
    print("-" * 78)
    for status, count in sorted(counts.items()):
        print(f"{status:<24}: {count}")
    print()


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Synchronize MedOrbits repository data directories."
    )
    parser.add_argument(
        "--root",
        help="Repository root. Defaults to the nearest Git root or current directory.",
    )
    parser.add_argument("--source", required=True, help="Source directory, relative to --root or absolute inside it.")
    parser.add_argument("--destination", required=True, help="Destination directory, relative to --root or absolute inside it.")
    parser.add_argument("--mode", choices=["one-way", "two-way"], default="one-way")
    parser.add_argument("--include", action="append", default=[], help="Include glob; repeatable.")
    parser.add_argument("--exclude", action="append", default=[], help="Exclude glob; repeatable.")
    parser.add_argument("--delete", action="store_true", help="Propagate source-only absence to destination in one-way mode.")
    parser.add_argument("--confirm-delete", action="store_true", help="Required with --delete --apply.")
    parser.add_argument(
        "--conflict",
        choices=["error", "skip", "source", "destination"],
        default="error",
        help="Two-way conflict strategy. 'source' or 'destination' resolves in favour of that side.",
    )
    parser.add_argument("--max-file-size", type=int, default=MAX_FILE_SIZE)
    parser.add_argument("--max-files", type=int, default=MAX_FILES)
    parser.add_argument("--max-total-size", type=int, default=MAX_TOTAL_SIZE)
    parser.add_argument("--no-backup", action="store_true", help="Disable pre-mutation backups.")
    parser.add_argument("--allow-no-backup", action="store_true", help="Explicitly approve running without backups.")
    parser.add_argument("--apply", action="store_true", help="Execute synchronization; default is preview only.")
    parser.add_argument("--report", help="Optional JSON report path, relative to repository root.")
    parser.add_argument("--verbose", action="store_true")
    return parser


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    configure_logging(args.verbose)

    if args.max_file_size < 1 or args.max_files < 1 or args.max_total_size < 1:
        parser.error("--max-file-size, --max-files and --max-total-size must be positive.")
    if args.mode == "two-way" and args.delete:
        parser.error("--delete is one-way only; two-way deletion uses the shared baseline.")
    if args.apply and args.delete and not args.confirm_delete:
        parser.error("--delete --apply requires --confirm-delete.")
    if args.no_backup and args.apply and not args.allow_no_backup:
        parser.error("--no-backup --apply requires --allow-no-backup.")
    if args.allow_no_backup and not args.no_backup:
        parser.error("--allow-no-backup is only valid with --no-backup.")
    if args.conflict in {"source", "destination"} and args.mode != "two-way":
        parser.error("--conflict source/destination is only valid in two-way mode.")

    run_id = str(uuid.uuid4())
    repository_root = (
        validate_root(Path(args.root).expanduser(), "Repository root")
        if args.root
        else discover_repository_root()
    )

    try:
        source = safe_path(
            args.source, repository_root, must_exist=True, require_directory=True
        )
        destination = safe_path(
            args.destination, repository_root, must_exist=True, require_directory=True
        )
        source, destination = validate_roots(source, destination, repository_root)

        LOGGER.info("%s %s | run=%s", APP_NAME, VERSION, run_id)
        LOGGER.info("Repository root: %s", repository_root)
        LOGGER.info("Source: %s", source)
        LOGGER.info("Destination: %s", destination)

        source_files = discover_files(
            source, args.include, args.exclude,
            args.max_file_size, args.max_files, args.max_total_size,
        )
        destination_files = discover_files(
            destination, args.include, args.exclude,
            args.max_file_size, args.max_files, args.max_total_size,
        )

        if args.mode == "one-way":
            plan = build_one_way_plan(source_files, destination_files)
        else:
            source_manifest = load_sync_manifest(source / MANIFEST_FILENAME)
            destination_manifest = load_sync_manifest(destination / MANIFEST_FILENAME)
            if source_manifest and destination_manifest:
                source_run = source_manifest.get("metadata", {}).get("run_id")
                destination_run = destination_manifest.get("metadata", {}).get("run_id")
                if source_run and destination_run and source_run != destination_run:
                    raise SyncValidationError(
                        "Source and destination manifests do not share the same baseline. "
                        "Resolve or restore the correct pair before two-way synchronization."
                    )
            manifest = source_manifest or destination_manifest
            plan = build_two_way_plan(source_files, destination_files, manifest)

        print_plan(plan, args.mode)
        dry_run = not args.apply
        backup_enabled = not args.no_backup

        if dry_run:
            if args.mode == "one-way":
                result = {
                    "counts": {
                        "copied": sum(item["status"] in {"new", "modified"} for item in plan),
                        "unchanged": sum(item["status"] == "unchanged" for item in plan),
                        "deleted": sum(item["status"] == "destination_only" for item in plan) if args.delete else 0,
                        "skipped": sum(item["status"] == "destination_only" for item in plan) if not args.delete else 0,
                        "failed": 0,
                    },
                    "failures": [],
                    "backup_directory": None,
                }
            else:
                # Run the executor's planning branch; it performs no mutations.
                result = execute_two_way(
                    plan, source, destination, dry_run=True,
                    backup=False, conflict_strategy=args.conflict, run_id=run_id,
                )
        else:
            with synchronization_locks((source, destination), run_id):
                if args.mode == "one-way":
                    result = execute_one_way(
                        plan, source, destination,
                        delete=args.delete, dry_run=False,
                        backup=backup_enabled, run_id=run_id,
                    )
                else:
                    result = execute_two_way(
                        plan, source, destination,
                        dry_run=False, backup=backup_enabled,
                        conflict_strategy=args.conflict, run_id=run_id,
                    )
                    if result["counts"]["failed"] == 0 and result["counts"]["conflicts"] == 0:
                        refreshed_source = discover_files(
                            source, args.include, args.exclude,
                            args.max_file_size, args.max_files, args.max_total_size,
                        )
                        refreshed_destination = discover_files(
                            destination, args.include, args.exclude,
                            args.max_file_size, args.max_files, args.max_total_size,
                        )
                        write_shared_manifest(
                            source, destination,
                            refreshed_source, refreshed_destination, run_id,
                        )

        report = {
            "metadata": {
                "application": APP_NAME,
                "script": SCRIPT_NAME,
                "version": VERSION,
                "run_id": run_id,
                "generated_at": utc_now(),
                "hash_algorithm": "sha256",
            },
            "repository_root": str(repository_root),
            "mode": args.mode,
            "source": str(source),
            "destination": str(destination),
            "dry_run": dry_run,
            "include_patterns": args.include,
            "exclude_patterns": args.exclude,
            "summary": result["counts"],
            "backup": {
                "one_way": result.get("backup_directory"),
                "source": result.get("source_backup"),
                "destination": result.get("destination_backup"),
            },
            "failures": result["failures"],
        }

        if args.report:
            report_path = safe_path(args.report, repository_root, must_exist=False)
            write_report(report, report_path)
            LOGGER.info("JSON report written: %s", report_path)

        print("\nSYNCHRONIZATION SUMMARY")
        print("=" * 44)
        for key, value in result["counts"].items():
            print(f"{key.replace('_', ' ').title():<26}: {value}")

        if dry_run:
            LOGGER.info("Preview completed. No synchronization changes were made.")
        elif result["counts"]["failed"]:
            LOGGER.error("Synchronization completed with errors.")
            return 1
        elif args.mode == "two-way" and result["counts"]["conflicts"]:
            LOGGER.warning("Two-way synchronization completed with unresolved conflicts.")
            return 1
        else:
            LOGGER.info("Synchronization completed successfully.")

        return 0

    except (SyncError, OSError, ValueError, TypeError) as exc:
        LOGGER.error("Synchronization failed: %s", exc)
        return 2


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        LOGGER.warning("Synchronization interrupted.")
        sys.exit(130)
