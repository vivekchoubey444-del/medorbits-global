#!/usr/bin/env python3
"""
MedOrbits Global -- Data Synchronization Utility
================================================

Features:
- One-way synchronization.
- Two-way synchronization.
- SHA-256 file comparison.
- New, modified and deleted file detection.
- Conflict detection.
- Optional deletion propagation.
- Existing-file backups.
- Dry-run preview.
- Include/exclude patterns.
- Symbolic-link rejection.
- File size limits.
- Atomic file copying.
- JSON synchronization reports.
- Synchronization manifest.
- Safe relative path handling.

Python: 3.9+
Dependencies: Python standard library only.

Examples:

    # Preview one-way synchronization
    python src/python/scripts/sync_data.py \
        --source data/staging \
        --destination data/processed

    # Execute one-way synchronization
    python src/python/scripts/sync_data.py \
        --source data/staging \
        --destination data/processed \
        --apply

    # Two-way synchronization
    python src/python/scripts/sync_data.py \
        --source data/staging \
        --destination data/processed \
        --mode two-way \
        --apply

    # Synchronize selected files
    python src/python/scripts/sync_data.py \
        --source data/staging \
        --destination data/processed \
        --include "*.json" \
        --apply

    # Enable deletion propagation
    python src/python/scripts/sync_data.py \
        --source data/staging \
        --destination data/processed \
        --delete \
        --apply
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

from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional, Sequence


LOGGER = logging.getLogger("medorbits.sync_data")

APP_NAME = "MedOrbits Global"
VERSION = "1.0.0"

CHUNK_SIZE = 1024 * 1024
MAX_FILE_SIZE = 1024 * 1024 * 1024
MAX_FILES = 100_000

DEFAULT_EXCLUDES = {
    ".git",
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
}

MANIFEST_FILENAME = ".medorbits-sync-manifest.json"


class SyncError(Exception):
    """Base synchronization exception."""


class SyncValidationError(SyncError):
    """Invalid synchronization configuration."""


class SyncExecutionError(SyncError):
    """Synchronization execution failure."""


def configure_logging(verbose: bool = False) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)s | %(levelname)s | %(message)s",
    )


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open("rb") as handle:
        for chunk in iter(
            lambda: handle.read(CHUNK_SIZE),
            b"",
        ):
            digest.update(chunk)

    return digest.hexdigest()


def validate_directory(path: Path, label: str) -> Path:
    if path.is_symlink():
        raise SyncValidationError(
            f"{label} cannot be a symbolic link."
        )

    if not path.exists():
        raise SyncValidationError(
            f"{label} does not exist: {path}"
        )

    if not path.is_dir():
        raise SyncValidationError(
            f"{label} must be a directory: {path}"
        )

    return path.resolve(strict=True)


def is_within(path: Path, root: Path) -> bool:
    try:
        path.resolve(strict=False).relative_to(
            root.resolve(strict=True)
        )
        return True
    except ValueError:
        return False


def validate_roots(
    source: Path,
    destination: Path,
) -> tuple[Path, Path]:
    source = validate_directory(
        source,
        "Source",
    )

    destination = validate_directory(
        destination,
        "Destination",
    )

    if source == destination:
        raise SyncValidationError(
            "Source and destination cannot be identical."
        )

    if is_within(source, destination) or is_within(
        destination,
        source,
    ):
        raise SyncValidationError(
            "Source and destination cannot contain one another."
        )

    return source, destination


def should_exclude(
    relative: str,
    exclude_patterns: Sequence[str],
) -> bool:
    parts = Path(relative).parts

    if any(
        part in DEFAULT_EXCLUDES
        for part in parts
    ):
        return True

    if any(
        part.startswith(".")
        and part not in {
            ".well-known",
        }
        for part in parts
    ):
        return True

    return any(
        fnmatch.fnmatchcase(relative, pattern)
        or fnmatch.fnmatchcase(
            Path(relative).name,
            pattern,
        )
        for pattern in exclude_patterns
    )


def is_selected(
    relative: str,
    include_patterns: Sequence[str],
    exclude_patterns: Sequence[str],
) -> bool:
    if should_exclude(
        relative,
        exclude_patterns,
    ):
        return False

    if include_patterns and not any(
        fnmatch.fnmatchcase(relative, pattern)
        or fnmatch.fnmatchcase(
            Path(relative).name,
            pattern,
        )
        for pattern in include_patterns
    ):
        return False

    return True


def discover_files(
    root: Path,
    include_patterns: Sequence[str],
    exclude_patterns: Sequence[str],
    max_file_size: int,
) -> dict[str, dict[str, Any]]:
    """Discover regular files and calculate their checksums."""

    results = {}

    def on_error(error: OSError) -> None:
        raise SyncExecutionError(
            f"Directory scan failed: {error}"
        )

    for current, directories, filenames in os.walk(
        root,
        topdown=True,
        followlinks=False,
        onerror=on_error,
    ):
        current_path = Path(current)

        directories[:] = [
            name
            for name in directories
            if name not in DEFAULT_EXCLUDES
            and not name.startswith(".")
            and not (current_path / name).is_symlink()
        ]

        for filename in filenames:
            path = current_path / filename

            if path.is_symlink():
                LOGGER.warning(
                    "Skipping symbolic link: %s",
                    path,
                )
                continue

            if not path.is_file():
                continue

            relative = path.relative_to(
                root
            ).as_posix()

            if not is_selected(
                relative,
                include_patterns,
                exclude_patterns,
            ):
                continue

            size = path.stat().st_size

            if size > max_file_size:
                LOGGER.warning(
                    "Skipping oversized file: %s",
                    relative,
                )
                continue

            results[relative] = {
                "path": path,
                "size_bytes": size,
                "sha256": sha256_file(path),
                "modified_at": path.stat().st_mtime,
            }

            if len(results) > MAX_FILES:
                raise SyncValidationError(
                    "Maximum file count exceeded."
                )

    return results


def load_sync_manifest(
    path: Path,
) -> dict[str, Any]:
    """Load the previous synchronization baseline."""

    if path.is_symlink():
        raise SyncValidationError(
            "Synchronization manifest cannot be a symbolic link."
        )

    if not path.exists():
        return {}

    try:
        with path.open(
            "r",
            encoding="utf-8",
        ) as handle:
            data = json.load(handle)

    except (
        OSError,
        UnicodeError,
        json.JSONDecodeError,
    ) as exc:
        raise SyncValidationError(
            f"Invalid synchronization manifest: {exc}"
        ) from exc

    if not isinstance(data, dict):
        raise SyncValidationError(
            "Synchronization manifest must be an object."
        )

    files = data.get("files", {})

    if not isinstance(files, dict):
        raise SyncValidationError(
            "Manifest files field must be an object."
        )

    for relative, record in files.items():
        if (
            not isinstance(relative, str)
            or not isinstance(record, dict)
            or not isinstance(record.get("sha256"), str)
        ):
            raise SyncValidationError(
                "Invalid synchronization manifest entry."
            )

    return data


def atomic_copy(
    source: Path,
    destination: Path,
    expected_hash: str,
) -> None:
    """Copy and verify a file before atomic replacement."""

    if source.is_symlink() or destination.is_symlink():
        raise SyncExecutionError(
            "Symbolic-link source or destination rejected."
        )

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    if destination.is_symlink():
        raise SyncExecutionError(
            "Destination parent contains a symbolic link."
        )

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{destination.name}.",
        suffix=".sync",
        dir=str(destination.parent),
    )

    os.close(descriptor)

    temporary = Path(temporary_name)

    try:
        shutil.copyfile(
            source,
            temporary,
        )

        copied_hash = sha256_file(
            temporary
        )

        if copied_hash != expected_hash:
            raise SyncExecutionError(
                f"Checksum mismatch during copy: {source}"
            )

        if destination.is_symlink():
            raise SyncExecutionError(
                "Destination became a symbolic link."
            )

        os.replace(
            temporary,
            destination,
        )

    except Exception:
        temporary.unlink(missing_ok=True)
        raise


def backup_existing_file(
    path: Path,
    backup_root: Path,
    relative: str,
) -> Optional[Path]:
    """Back up a file before replacement or deletion."""

    if not path.exists():
        return None

    if path.is_symlink() or not path.is_file():
        raise SyncExecutionError(
            f"Cannot back up non-regular file: {path}"
        )

    destination = backup_root / relative

    if destination.exists() or destination.is_symlink():
        raise SyncExecutionError(
            f"Backup already exists: {destination}"
        )

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    shutil.copy2(
        path,
        destination,
    )

    if sha256_file(path) != sha256_file(destination):
        raise SyncExecutionError(
            f"Backup verification failed: {relative}"
        )

    return destination


def build_one_way_plan(
    source_files: dict[str, dict[str, Any]],
    destination_files: dict[str, dict[str, Any]],
    destination_root: Path,
) -> list[dict[str, Any]]:
    """Build a one-way synchronization plan."""

    plan = []

    for relative, source_record in source_files.items():
        destination_record = destination_files.get(
            relative
        )

        if destination_record is None:
            status = "new"

        elif (
            source_record["sha256"]
            == destination_record["sha256"]
        ):
            status = "unchanged"

        else:
            status = "modified"

        plan.append({
            "path": relative,
            "status": status,
            "source": source_record,
            "destination": (
                destination_record
            ),
            "target": destination_root / relative,
        })

    for relative, destination_record in destination_files.items():
        if relative not in source_files:
            plan.append({
                "path": relative,
                "status": "destination_only",
                "source": None,
                "destination": destination_record,
                "target": destination_root / relative,
            })

    return sorted(
        plan,
        key=lambda item: item["path"],
    )


def build_two_way_plan(
    source_files: dict[str, dict[str, Any]],
    destination_files: dict[str, dict[str, Any]],
    previous_manifest: dict[str, Any],
    source_root: Path,
    destination_root: Path,
) -> list[dict[str, Any]]:
    """
    Build a two-way synchronization plan.

    A previous common baseline is used to distinguish changes
    made independently on each side.
    """

    previous_files = previous_manifest.get(
        "files",
        {},
    )

    all_paths = (
        set(source_files)
        | set(destination_files)
        | set(previous_files)
    )

    plan = []

    for relative in sorted(all_paths):
        source = source_files.get(relative)
        destination = destination_files.get(relative)

        baseline = previous_files.get(relative)

        source_hash = (
            source["sha256"]
            if source else None
        )

        destination_hash = (
            destination["sha256"]
            if destination else None
        )

        baseline_hash = (
            baseline.get("sha256")
            if isinstance(baseline, dict)
            else None
        )

        if source_hash == destination_hash:
            status = (
                "unchanged"
                if source_hash is not None
                else "deleted_both"
            )

        elif baseline_hash is None:
            if source is not None and destination is None:
                status = "source_only_new"

            elif destination is not None and source is None:
                status = "destination_only_new"

            else:
                status = "conflict"

        else:
            source_changed = (
                source_hash != baseline_hash
            )

            destination_changed = (
                destination_hash != baseline_hash
            )

            if source_changed and not destination_changed:
                status = (
                    "source_deleted"
                    if source is None
                    else "source_modified"
                )

            elif destination_changed and not source_changed:
                status = (
                    "destination_deleted"
                    if destination is None
                    else "destination_modified"
                )

            elif not source_changed and not destination_changed:
                status = "unchanged"

            else:
                status = "conflict"

        plan.append({
            "path": relative,
            "status": status,
            "source": source,
            "destination": destination,
            "source_target": source_root / relative,
            "destination_target": destination_root / relative,
        })

    return plan


def make_backup_directory(
    root: Path,
) -> Path:
    timestamp = datetime.now(
        timezone.utc
    ).strftime("%Y%m%dT%H%M%SZ")

    backup_root = root / "backups" / (
        f"sync-{timestamp}"
    )

    backup_root.mkdir(
        parents=True,
        exist_ok=False,
    )

    return backup_root


def execute_one_way(
    plan: list[dict[str, Any]],
    source_root: Path,
    destination_root: Path,
    delete: bool,
    dry_run: bool,
    backup: bool,
) -> dict[str, Any]:
    """Execute one-way synchronization."""

    backup_root = (
        make_backup_directory(destination_root)
        if backup and not dry_run
        else None
    )

    counts = {
        "copied": 0,
        "unchanged": 0,
        "deleted": 0,
        "skipped": 0,
        "failed": 0,
    }

    failures = []

    for item in plan:
        relative = item["path"]
        status = item["status"]

        try:
            if status == "unchanged":
                counts["unchanged"] += 1
                continue

            if status in {"new", "modified"}:
                if dry_run:
                    counts["copied"] += 1
                    continue

                destination = item["target"]

                if backup_root and destination.exists():
                    backup_existing_file(
                        destination,
                        backup_root,
                        relative,
                    )

                atomic_copy(
                    item["source"]["path"],
                    destination,
                    item["source"]["sha256"],
                )

                counts["copied"] += 1
                continue

            if status == "destination_only":
                if not delete:
                    counts["skipped"] += 1
                    continue

                if dry_run:
                    counts["deleted"] += 1
                    continue

                destination = item["target"]

                if backup_root:
                    backup_existing_file(
                        destination,
                        backup_root,
                        relative,
                    )

                destination.unlink(
                    missing_ok=True
                )

                counts["deleted"] += 1

        except Exception as exc:
            LOGGER.error(
                "Synchronization failed for %s: %s",
                relative,
                exc,
            )

            counts["failed"] += 1

            failures.append({
                "path": relative,
                "error": str(exc),
            })

    return {
        "counts": counts,
        "failures": failures,
        "backup_directory": (
            str(backup_root)
            if backup_root
            else None
        ),
    }


def execute_two_way(
    plan: list[dict[str, Any]],
    source_root: Path,
    destination_root: Path,
    dry_run: bool,
    backup: bool,
    conflict_strategy: str,
) -> dict[str, Any]:
    """Execute two-way synchronization."""

    source_backup = (
        make_backup_directory(source_root)
        if backup and not dry_run
        else None
    )

    destination_backup = (
        make_backup_directory(destination_root)
        if backup and not dry_run
        else None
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

    failures = []

    for item in plan:
        relative = item["path"]
        status = item["status"]

        try:
            if status in {
                "unchanged",
                "deleted_both",
            }:
                counts["unchanged"] += 1
                continue

            if status == "conflict":
                counts["conflicts"] += 1

                if conflict_strategy == "error":
                    continue

                if conflict_strategy == "skip":
                    counts["skipped"] += 1
                    continue

                if conflict_strategy == "source":
                    status = (
                        "source_modified"
                        if item["source"]
                        else "source_deleted"
                    )

                elif conflict_strategy == "destination":
                    status = (
                        "destination_modified"
                        if item["destination"]
                        else "destination_deleted"
                    )

            if status in {
                "source_only_new",
                "source_modified",
            }:
                if dry_run:
                    counts["copied_to_destination"] += 1
                    continue

                target = item["destination_target"]

                if target.exists() and destination_backup:
                    backup_existing_file(
                        target,
                        destination_backup,
                        relative,
                    )

                atomic_copy(
                    item["source"]["path"],
                    target,
                    item["source"]["sha256"],
                )

                counts["copied_to_destination"] += 1

            elif status in {
                "destination_only_new",
                "destination_modified",
            }:
                if dry_run:
                    counts["copied_to_source"] += 1
                    continue

                target = item["source_target"]

                if target.exists() and source_backup:
                    backup_existing_file(
                        target,
                        source_backup,
                        relative,
                    )

                atomic_copy(
                    item["destination"]["path"],
                    target,
                    item["destination"]["sha256"],
                )

                counts["copied_to_source"] += 1

            elif status == "source_deleted":
                if dry_run:
                    counts["deleted"] += 1
                    continue

                target = item["destination_target"]

                if target.exists() and destination_backup:
                    backup_existing_file(
                        target,
                        destination_backup,
                        relative,
                    )

                target.unlink(missing_ok=True)
                counts["deleted"] += 1

            elif status == "destination_deleted":
                if dry_run:
                    counts["deleted"] += 1
                    continue

                target = item["source_target"]

                if target.exists() and source_backup:
                    backup_existing_file(
                        target,
                        source_backup,
                        relative,
                    )

                target.unlink(missing_ok=True)
                counts["deleted"] += 1

        except Exception as exc:
            LOGGER.error(
                "Two-way synchronization failed for %s: %s",
                relative,
                exc,
            )

            counts["failed"] += 1

            failures.append({
                "path": relative,
                "error": str(exc),
            })

    return {
        "counts": counts,
        "failures": failures,
        "source_backup": (
            str(source_backup)
            if source_backup
            else None
        ),
        "destination_backup": (
            str(destination_backup)
            if destination_backup
            else None
        ),
    }


def write_manifest(
    source_root: Path,
    destination_root: Path,
    source_files: dict[str, dict[str, Any]],
    destination_files: dict[str, dict[str, Any]],
    dry_run: bool,
) -> None:
    """Write a shared two-way synchronization baseline."""

    if dry_run:
        return

    files = {}

    for relative in (
        set(source_files)
        & set(destination_files)
    ):
        source_hash = source_files[relative]["sha256"]
        destination_hash = destination_files[relative]["sha256"]

        if source_hash == destination_hash:
            files[relative] = {
                "sha256": source_hash,
                "updated_at": utc_now(),
            }

    manifest = {
        "metadata": {
            "application": APP_NAME,
            "script": "sync_data.py",
            "version": VERSION,
            "generated_at": utc_now(),
        },
        "files": files,
    }

    content = (
        json.dumps(
            manifest,
            indent=2,
            ensure_ascii=False,
        ) + "\n"
    ).encode("utf-8")

    for root in (
        source_root,
        destination_root,
    ):
        path = root / MANIFEST_FILENAME

        if path.is_symlink():
            raise SyncExecutionError(
                f"Manifest is a symbolic link: {path}"
            )

        descriptor, temporary_name = tempfile.mkstemp(
            prefix=".medorbits-sync-",
            suffix=".tmp",
            dir=str(root),
        )

        os.close(descriptor)

        temporary = Path(temporary_name)

        try:
            with temporary.open("wb") as handle:
                handle.write(content)
                handle.flush()
                os.fsync(handle.fileno())

            if path.is_symlink():
                raise SyncExecutionError(
                    "Manifest destination became a symbolic link."
                )

            os.replace(
                temporary,
                path,
            )

        finally:
            temporary.unlink(missing_ok=True)


def write_report(
    report: dict[str, Any],
    destination: Path,
) -> None:
    if destination.is_symlink():
        raise SyncExecutionError(
            "Report destination cannot be a symbolic link."
        )

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    content = (
        json.dumps(
            report,
            indent=2,
            ensure_ascii=False,
            default=str,
        ) + "\n"
    ).encode("utf-8")

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{destination.name}.",
        suffix=".tmp",
        dir=str(destination.parent),
    )

    os.close(descriptor)
    temporary = Path(temporary_name)

    try:
        with temporary.open("wb") as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        if destination.is_symlink():
            raise SyncExecutionError(
                "Report destination became a symbolic link."
            )

        os.replace(
            temporary,
            destination,
        )

    finally:
        temporary.unlink(missing_ok=True)


def print_plan(
    plan: list[dict[str, Any]],
    mode: str,
) -> None:
    print("\nMEDORBITS DATA SYNCHRONIZATION PLAN")
    print("=" * 75)
    print(f"Mode: {mode}")

    counts = {}

    for item in plan:
        status = item["status"]

        counts[status] = (
            counts.get(status, 0) + 1
        )

        print(
            f"{status:<22} {item[‘path’]}"
        )

    print("-" * 75)

    for status, count in sorted(counts.items()):
        print(f"{status:<22}: {count}")

    print()


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "Synchronize MedOrbits Global data directories."
        )
    )

    parser.add_argument(
        "--source",
        required=True,
        help="Source directory.",
    )

    parser.add_argument(
        "--destination",
        required=True,
        help="Destination directory.",
    )

    parser.add_argument(
        "--mode",
        choices=[
            "one-way",
            "two-way",
        ],
        default="one-way",
    )

    parser.add_argument(
        "--include",
        action="append",
        default=[],
        help="Include glob pattern.",
    )

    parser.add_argument(
        "--exclude",
        action="append",
        default=[],
        help="Exclude glob pattern.",
    )

    parser.add_argument(
        "--delete",
        action="store_true",
        help="Propagate source deletions in one-way mode.",
    )

    parser.add_argument(
        "--conflict",
        choices=[
            "error",
            "skip",
            "source",
            "destination",
        ],
        default="error",
        help="Two-way conflict strategy.",
    )

    parser.add_argument(
        "--max-file-size",
        type=int,
        default=MAX_FILE_SIZE,
    )

    parser.add_argument(
        "--no-backup",
        action="store_true",
        help="Skip backups before replacing or deleting files.",
    )

    parser.add_argument(
        "--apply",
        action="store_true",
        help="Execute synchronization. Default is preview.",
    )

    parser.add_argument(
        "--report",
        help="Optional JSON report path.",
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
    )

    return parser


def main(
    argv: Optional[Sequence[str]] = None,
) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    configure_logging(args.verbose)

    if args.max_file_size < 1:
        parser.error(
            "--max-file-size must be positive."
        )

    if args.mode == "two-way" and args.delete:
        parser.error(
            "--delete is only available in one-way mode. "
            "Two-way deletion propagation uses the shared baseline."
        )

    source = Path(
        args.source
    ).expanduser()

    destination = Path(
        args.destination
    ).expanduser()

    try:
        source, destination = validate_roots(
            source,
            destination,
        )

        source_files = discover_files(
            source,
            args.include,
            args.exclude,
            args.max_file_size,
        )

        destination_files = discover_files(
            destination,
            args.include,
            args.exclude,
            args.max_file_size,
        )

        if args.mode == "one-way":
            plan = build_one_way_plan(
                source_files,
                destination_files,
                destination,
            )

        else:
            manifest_path = (
                source / MANIFEST_FILENAME
            )

            manifest = load_sync_manifest(
                manifest_path
            )

            plan = build_two_way_plan(
                source_files,
                destination_files,
                manifest,
                source,
                destination,
            )

        print_plan(
            plan,
            args.mode,
        )

        dry_run = not args.apply

        if args.mode == "one-way":
            result = execute_one_way(
                plan=plan,
                source_root=source,
                destination_root=destination,
                delete=args.delete,
                dry_run=dry_run,
                backup=not args.no_backup,
            )

        else:
            result = execute_two_way(
                plan=plan,
                source_root=source,
                destination_root=destination,
                dry_run=dry_run,
                backup=not args.no_backup,
                conflict_strategy=args.conflict,
            )

            if (
                not dry_run
                and result["counts"]["failed"] == 0
                and result["counts"]["conflicts"] == 0
            ):
                # Re-scan both directories to build the new
                # common baseline from verified file contents.
                refreshed_source = discover_files(
                    source,
                    args.include,
                    args.exclude,
                    args.max_file_size,
                )

                refreshed_destination = discover_files(
                    destination,
                    args.include,
                    args.exclude,
                    args.max_file_size,
                )

                write_manifest(
                    source,
                    destination,
                    refreshed_source,
                    refreshed_destination,
                    dry_run=False,
                )

        report = {
            "metadata": {
                "application": APP_NAME,
                "script": "sync_data.py",
                "version": VERSION,
                "generated_at": utc_now(),
            },
            "mode": args.mode,
            "source": str(source),
            "destination": str(destination),
            "dry_run": dry_run,
            "summary": result["counts"],
            "backup": {
                "source": result.get("source_backup"),
                "destination": result.get(
                    "destination_backup"
                ),
                "one_way": result.get(
                    "backup_directory"
                ),
            },
            "failures": result["failures"],
        }

        if args.report:
            report_path = Path(
                args.report
            ).expanduser()

            if not report_path.is_absolute():
                report_path = Path.cwd() / report_path

            write_report(
                report,
                report_path.resolve(),
            )

        print("\nSYNCHRONIZATION SUMMARY")
        print("=" * 42)

        for key, value in result["counts"].items():
            print(
                f"{key.replace(‘_’, ‘ ‘).title():<24}: {value}"
            )

        if dry_run:
            LOGGER.info(
                "Preview completed. No data was synchronized."
            )

        elif result["counts"]["failed"]:
            LOGGER.error(
                "Synchronization completed with errors."
            )
            return 1

        elif (
            args.mode == "two-way"
            and result["counts"]["conflicts"]
        ):
            LOGGER.warning(
                "Two-way synchronization completed with conflicts."
            )
            return 1

        else:
            LOGGER.info(
                "Synchronization completed successfully."
            )

        return 0

    except (
        SyncError,
        OSError,
        ValueError,
    ) as exc:
        LOGGER.error(
            "Synchronization failed: %s",
            exc,
        )
        return 2


if __name__ == "__main__":
    try:
        sys.exit(main())

    except KeyboardInterrupt:
        LOGGER.warning(
            "Synchronization interrupted."
        )
        sys.exit(130)
