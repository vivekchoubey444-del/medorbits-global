#!/usr/bin/env python3
“””
MedOrbits Global — Data Backup Utility
=======================================

Creates timestamped, compressed ZIP backups with:
- Multiple source directories or files.
- SHA-256 checksums for backed-up files.
- Archive integrity verification.
- Configurable exclusion patterns.
- Sensitive-file exclusions by default.
- Automatic retention of recent backups.
- Atomic archive creation.
- Dry-run support.

Python: 3.9+
Dependencies: Python standard library only.

Examples:
    python src/python/scripts/backup_data.py

    python src/python/scripts/backup_data.py \
        —source data —source config

    python src/python/scripts/backup_data.py \
        —source data —destination backups

    python src/python/scripts/backup_data.py \
        —source data —keep-last 10

    python src/python/scripts/backup_data.py \
        —source data —dry-run

    python src/python/scripts/backup_data.py \
        —source data —include-sensitive
“””

from __future__ import annotations

import argparse
import fnmatch
import hashlib
import json
import logging
import os
import re
import stat
import sys
import tempfile
import zipfile

from datetime import datetime, timezone
from pathlib import Path
from typing import Iterable, Optional, Sequence


APP_NAME = “MedOrbits Global Backup”
VERSION = “1.0.0”

BACKUP_PREFIX = “medorbits-backup-“
MANIFEST_NAME = “backup-manifest.json”

DEFAULT_EXCLUDES = (
    “.git”,
    “.venv”,
    “venv”,
    “node_modules”,
    “__pycache__”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “.next”,
    “dist”,
    “build”,
    “coverage”,
    “backups”,
    “*.pyc”,
)

SENSITIVE_EXCLUDES = (
    “.env”,
    “.env.*”,
    “*.pem”,
    “*.key”,
    “id_rsa*”,
    “id_ed25519*”,
    “credentials.json”,
    “secrets.*”,
)

CHUNK_SIZE = 1024 * 1024

LOGGER = logging.getLogger(“medorbits.backup”)


class BackupError(Exception):
    “””Raised when a backup operation cannot be completed.”””


def configure_logging(verbose: bool = False) -> None:
    “””Configure application logging.”””

    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format=“%(asctime)s | %(levelname)s | %(message)s”,
        datefmt=“%Y-%m-%d %H:%M:%S”,
    )


def sha256_file(path: Path) -> str:
    “””Calculate a file’s SHA-256 checksum without loading it into memory.”””

    digest = hashlib.sha256()

    flags = os.O_RDONLY
    if hasattr(os, “O_NOFOLLOW”):
        flags |= os.O_NOFOLLOW

    try:
        descriptor = os.open(str(path), flags)
    except OSError as exc:
        raise BackupError(f”Cannot open file safely: {path}: {exc}”) from exc

    try:
        file_stat = os.fstat(descriptor)

        if not stat.S_ISREG(file_stat.st_mode):
            raise BackupError(f”Not a regular file: {path}”)

        with os.fdopen(descriptor, “rb”, closefd=False) as handle:
            while True:
                chunk = handle.read(CHUNK_SIZE)
                if not chunk:
                    break
                digest.update(chunk)
    finally:
        os.close(descriptor)

    return digest.hexdigest()


def is_relative_to(path: Path, parent: Path) -> bool:
    “””Return whether path is inside parent, including equality.”””

    try:
        path.relative_to(parent)
        return True
    except ValueError:
        return False


def resolve_project_path(root: Path, value: str) -> Path:
    “””Resolve a user-provided path and prevent escape from project root.”””

    candidate = Path(value).expanduser()

    if not candidate.is_absolute():
        candidate = root / candidate

    resolved = candidate.resolve(strict=True)

    if not is_relative_to(resolved, root):
        raise BackupError(
            f”Path is outside the project root: {value}”
        )

    return resolved


def matches_exclusion(
    relative_path: str,
    patterns: Sequence[str],
) -> bool:
    “””Match exclusions against the complete path or individual components.”””

    normalized = relative_path.replace(“\\”, “/“)

    for pattern in patterns:
        pattern = pattern.replace(“\\”, “/“)

        if fnmatch.fnmatch(normalized, pattern):
            return True

        if any(
            fnmatch.fnmatch(part, pattern)
            for part in normalized.split(“/“)
        ):
            return True

    return False


def collect_files(
    source: Path,
    root: Path,
    excludes: Sequence[str],
) -> list[Path]:
    “””Collect regular files without following symbolic links.”””

    if source.is_symlink():
        raise BackupError(f”Symbolic-link source is not allowed: {source}”)

    if source.is_file():
        if matches_exclusion(source.name, excludes):
            return []
        return [source]

    if not source.is_dir():
        raise BackupError(f”Source is not a file or directory: {source}”)

    collected: list[Path] = []

    for current_root, directories, filenames in os.walk(
        source,
        topdown=True,
        followlinks=False,
    ):
        current = Path(current_root)

        safe_directories = []

        for directory in directories:
            candidate = current / directory
            relative = candidate.relative_to(root).as_posix()

            if candidate.is_symlink():
                LOGGER.debug(“Skipping symbolic-link directory: %s”, candidate)
                continue

            if matches_exclusion(relative, excludes):
                LOGGER.debug(“Excluded directory: %s”, relative)
                continue

            safe_directories.append(directory)

        directories[:] = safe_directories

        for filename in filenames:
            candidate = current / filename
            relative = candidate.relative_to(root).as_posix()

            if candidate.is_symlink():
                LOGGER.debug(“Skipping symbolic-link file: %s”, relative)
                continue

            if matches_exclusion(relative, excludes):
                LOGGER.debug(“Excluded file: %s”, relative)
                continue

            try:
                file_stat = candidate.stat(follow_symlinks=False)
            except OSError as exc:
                LOGGER.warning(“Cannot inspect %s: %s”, candidate, exc)
                continue

            if not stat.S_ISREG(file_stat.st_mode):
                continue

            collected.append(candidate)

    return sorted(collected)


def open_regular_file(path: Path):
    “””Open a regular file without following symlinks where supported.”””

    flags = os.O_RDONLY
    if hasattr(os, “O_NOFOLLOW”):
        flags |= os.O_NOFOLLOW

    try:
        descriptor = os.open(str(path), flags)
    except OSError as exc:
        raise BackupError(f”Cannot safely read {path}: {exc}”) from exc

    try:
        file_stat = os.fstat(descriptor)

        if not stat.S_ISREG(file_stat.st_mode):
            raise BackupError(f”File is no longer a regular file: {path}”)

        return os.fdopen(descriptor, “rb”)
    except Exception:
        os.close(descriptor)
        raise


def archive_file(
    archive: zipfile.ZipFile,
    source_file: Path,
    archive_name: str,
) -> dict:
    “””Add a file to the archive and calculate its checksum.”””

    digest = hashlib.sha256()
    total_size = 0

    try:
        with open_regular_file(source_file) as source_handle:
            with archive.open(archive_name, “w”) as archive_handle:
                while True:
                    chunk = source_handle.read(CHUNK_SIZE)

                    if not chunk:
                        break

                    archive_handle.write(chunk)
                    digest.update(chunk)
                    total_size += len(chunk)

    except (OSError, zipfile.BadZipFile) as exc:
        raise BackupError(
            f”Failed to archive {source_file}: {exc}”
        ) from exc

    return {
        “path”: archive_name,
        “size_bytes”: total_size,
        “sha256”: digest.hexdigest(),
    }


def build_manifest(
    entries: list[dict],
    root: Path,
    source_labels: list[str],
) -> dict:
    “””Build backup metadata.”””

    total_bytes = sum(item[“size_bytes”] for item in entries)

    return {
        “application”: APP_NAME,
        “version”: VERSION,
        “created_at”: datetime.now(timezone.utc).isoformat(),
        “project_root”: root.name,
        “sources”: source_labels,
        “file_count”: len(entries),
        “total_size_bytes”: total_bytes,
        “checksum_algorithm”: “SHA-256”,
        “files”: entries,
    }


def verify_archive(archive_path: Path) -> None:
    “””Verify ZIP integrity and manifest presence.”””

    try:
        with zipfile.ZipFile(archive_path, “r”) as archive:
            bad_file = archive.testzip()

            if bad_file:
                raise BackupError(
                    f”Archive integrity check failed: {bad_file}”
                )

            if MANIFEST_NAME not in archive.namelist():
                raise BackupError(“Backup manifest is missing.”)

            manifest = json.loads(
                archive.read(MANIFEST_NAME).decode(“utf-8”)
            )

            if not isinstance(manifest, dict):
                raise BackupError(“Backup manifest has an invalid format.”)

            expected = manifest.get(“file_count”)

            if expected != len(manifest.get(“files”, [])):
                raise BackupError(“Manifest file count does not match.”)

    except (OSError, zipfile.BadZipFile, json.JSONDecodeError) as exc:
        raise BackupError(f”Archive verification failed: {exc}”) from exc


def prune_old_backups(
    destination: Path,
    keep_last: int,
) -> None:
    “””Keep only the newest matching backup archives.”””

    if keep_last < 1:
        raise BackupError(“—keep-last must be at least 1.”)

    pattern = re.compile(
        rf”^{re.escape(BACKUP_PREFIX)}\d{{8}}T\d{{6}}Z(?:-\d+)?\.zip$”
    )

    backups = sorted(
        (
            item for item in destination.iterdir()
            if item.is_file()
            and not item.is_symlink()
            and pattern.fullmatch(item.name)
        ),
        key=lambda item: item.name,
        reverse=True,
    )

    for old_backup in backups[keep_last:]:
        try:
            old_backup.unlink()
            LOGGER.info(“Removed expired backup: %s”, old_backup.name)
        except OSError as exc:
            LOGGER.warning(
                “Could not remove old backup %s: %s”,
                old_backup,
                exc,
            )


def make_backup(
    root: Path,
    sources: Sequence[str],
    destination: Path,
    excludes: Sequence[str],
    keep_last: Optional[int],
    dry_run: bool,
    compression_level: int,
) -> Optional[Path]:
    “””Create and verify a backup archive.”””

    if not sources:
        raise BackupError(“At least one source must be specified.”)

    if destination.exists() and not destination.is_dir():
        raise BackupError(“Backup destination must be a directory.”)

    resolved_sources: list[tuple[str, Path]] = []

    for index, source_value in enumerate(sources, start=1):
        source = resolve_project_path(root, source_value)

        if not source.exists():
            raise BackupError(f”Source does not exist: {source_value}”)

        if not (source.is_file() or source.is_dir()):
            raise BackupError(f”Unsupported source: {source_value}”)

        if source.is_symlink():
            raise BackupError(f”Symbolic-link source not allowed: {source}”)

        if is_relative_to(destination, source):
            raise BackupError(
                “Backup destination cannot be inside a source path.”
            )

        label = source.name or f”source-{index}”

        if any(existing_label == label for existing_label, _ in resolved_sources):
            label = f”{label}-{index}”

        resolved_sources.append((label, source))

    all_files: list[tuple[str, Path]] = []

    for label, source in resolved_sources:
        files = collect_files(source, root, excludes)

        for file_path in files:
            if source.is_dir():
                relative = file_path.relative_to(source).as_posix()
            else:
                relative = file_path.name

            archive_name = f”{label}/{relative}”
            all_files.append((archive_name, file_path))

    if not all_files:
        raise BackupError(“No eligible files were found in the source paths.”)

    all_files.sort(key=lambda item: item[0])

    LOGGER.info(“Files selected: %d”, len(all_files))

    total_size = 0

    for _, file_path in all_files:
        try:
            total_size += file_path.stat(follow_symlinks=False).st_size
        except OSError:
            pass

    LOGGER.info(“Estimated uncompressed size: %s bytes”, total_size)

    if dry_run:
        for archive_name, _ in all_files:
            LOGGER.info(“[DRY RUN] %s”, archive_name)

        LOGGER.info(“[DRY RUN] No archive was created.”)
        return None

    destination.mkdir(parents=True, exist_ok=True)

    timestamp = datetime.now(timezone.utc).strftime(“%Y%m%dT%H%M%SZ”)
    archive_path = destination / f”{BACKUP_PREFIX}{timestamp}.zip”

    counter = 1
    while archive_path.exists():
        archive_path = destination / (
            f”{BACKUP_PREFIX}{timestamp}-{counter}.zip”
        )
        counter += 1

    temporary_path: Optional[Path] = None

    try:
        with tempfile.NamedTemporaryFile(
            prefix=“.medorbits-backup-“,
            suffix=“.tmp”,
            dir=destination,
            delete=False,
        ) as temporary:
            temporary_path = Path(temporary.name)

        entries: list[dict] = []

        with zipfile.ZipFile(
            temporary_path,
            mode=“w”,
            compression=zipfile.ZIP_DEFLATED,
            compresslevel=compression_level,
            allowZip64=True,
        ) as archive:

            for index, (archive_name, file_path) in enumerate(
                all_files,
                start=1,
            ):
                LOGGER.info(
                    “Backing up %d/%d: %s”,
                    index,
                    len(all_files),
                    archive_name,
                )

                entry = archive_file(
                    archive,
                    file_path,
                    archive_name,
                )
                entries.append(entry)

            manifest = build_manifest(
                entries,
                root,
                [label for label, _ in resolved_sources],
            )

            archive.writestr(
                MANIFEST_NAME,
                json.dumps(
                    manifest,
                    indent=2,
                    ensure_ascii=False,
                ),
            )

        verify_archive(temporary_path)

        # Publish only after the archive has passed verification.
        os.replace(temporary_path, archive_path)
        temporary_path = None

        LOGGER.info(“Backup created: %s”, archive_path)
        LOGGER.info(“Files backed up: %d”, len(entries))
        LOGGER.info(“Archive size: %d bytes”, archive_path.stat().st_size)

        if keep_last is not None:
            prune_old_backups(destination, keep_last)

        return archive_path

    except Exception:
        if temporary_path is not None:
            try:
                temporary_path.unlink(missing_ok=True)
            except OSError:
                LOGGER.exception(
                    “Could not remove temporary archive: %s”,
                    temporary_path,
                )
        raise


def build_parser() -> argparse.ArgumentParser:
    “””Build command-line argument parser.”””

    parser = argparse.ArgumentParser(
        description=“Create and verify MedOrbits Global data backups.”,
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—root”,
        default=“.”,
        help=“Project root directory.”,
    )

    parser.add_argument(
        “—source”,
        action=“append”,
        dest=“sources”,
        help=“Source file or directory, relative to project root. “
             “Can be supplied multiple times.”,
    )

    parser.add_argument(
        “—destination”,
        default=“backups”,
        help=“Backup destination directory, relative to project root.”,
    )

    parser.add_argument(
        “—exclude”,
        action=“append”,
        default=[],
        help=“Additional exclusion pattern. Can be supplied multiple times.”,
    )

    parser.add_argument(
        “—include-sensitive”,
        action=“store_true”,
        help=“Include files normally excluded as potentially sensitive.”,
    )

    parser.add_argument(
        “—keep-last”,
        type=int,
        default=None,
        help=“Retain only the newest N matching backup archives.”,
    )

    parser.add_argument(
        “—compression-level”,
        type=int,
        choices=range(0, 10),
        default=6,
        metavar=“0-9”,
        help=“ZIP compression level.”,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“List selected files without creating a backup.”,
    )

    parser.add_argument(
        “—verbose”,
        action=“store_true”,
        help=“Enable detailed logging.”,
    )

    return parser


def main(argv: Optional[Sequence[str]] = None) -> int:
    “””Application entry point.”””

    parser = build_parser()
    args = parser.parse_args(argv)

    configure_logging(args.verbose)

    try:
        root = Path(args.root).expanduser().resolve(strict=True)

        if not root.is_dir():
            raise BackupError(“Project root must be a directory.”)

        sources = args.sources or [“data”]

        destination_candidate = Path(args.destination).expanduser()

        if not destination_candidate.is_absolute():
            destination_candidate = root / destination_candidate

        destination = destination_candidate.resolve(strict=False)

        if not is_relative_to(destination, root):
            raise BackupError(
                “Backup destination must be inside the project root.”
            )

        if args.keep_last is not None and args.keep_last < 1:
            raise BackupError(“—keep-last must be at least 1.”)

        excludes = list(DEFAULT_EXCLUDES)

        if not args.include_sensitive:
            excludes.extend(SENSITIVE_EXCLUDES)

        excludes.extend(args.exclude)

        LOGGER.info(“%s v%s”, APP_NAME, VERSION)
        LOGGER.info(“Project root: %s”, root)
        LOGGER.info(“Backup destination: %s”, destination)

        result = make_backup(
            root=root,
            sources=sources,
            destination=destination,
            excludes=excludes,
            keep_last=args.keep_last,
            dry_run=args.dry_run,
            compression_level=args.compression_level,
        )

        if result:
            print(f”\nBackup successful: {result}”)

        return 0

    except BackupError as exc:
        LOGGER.error(“%s”, exc)
        return 1

    except KeyboardInterrupt:
        LOGGER.warning(“Backup interrupted by user.”)
        return 130

    except Exception:
        LOGGER.exception(“Unexpected backup failure.”)
        return 1


if __name__ == “__main__”:
    sys.exit(main())
