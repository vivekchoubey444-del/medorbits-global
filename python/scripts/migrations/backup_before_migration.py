#!/usr/bin/env python3
"""
===============================================================================
MEDORBITS GLOBAL
===============================================================================
Component       : Migration Backup Management
Directory       : python/scripts/migrations/
Filename        : backup_before_migration.py
Version         : 1.0.0
Classification  : INTERNAL
Policy          : Backup-First / Fail-Closed / Integrity-Verified
Encoding        : UTF-8
Line Endings    : LF
Runtime         : Python >= 3.10
Dependencies    : Python Standard Library
===============================================================================

01. PURPOSE
-----------
Create verified backups of migration source resources before migration
operations are authorized.

02. CAPABILITIES
----------------
- File and directory backup.
- Recursive directory backup.
- SHA-256 integrity verification.
- Backup manifest generation.
- Source metadata recording.
- Dry-run-first execution.
- Explicit backup authorization.
- Atomic individual file backup creation.
- Existing backup collision protection.
- Symbolic-link rejection.
- Preservation of original source resources.

03. SECURITY
------------
- Never modifies source resources.
- Never follows symbolic links.
- Never overwrites existing backup files.
- Never deletes existing backups.
- Rejects unsupported filesystem objects.
- Verifies copied content before reporting success.
- Fails closed on backup integrity errors.

04. BACKUP STRUCTURE
--------------------
backup-root/
    backup-TIMESTAMP/
        files/
            original-resource
        manifest.json

05. IMPLEMENTATION
------------------
This utility creates backups only. It does not execute migrations,
modify application configurations, or automatically restore resources.

===============================================================================
"""

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import os
import shutil
import stat
import sys
import tempfile

from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Sequence


# =============================================================================
# 01. APPLICATION METADATA
# =============================================================================

APPLICATION_NAME = "medorbits-pre-migration-backup"
APPLICATION_VERSION = "1.0.0"

MINIMUM_PYTHON_VERSION = (3, 10)

MAX_FILE_SIZE = 1024 * 1024 * 1024

LOGGER_NAME = APPLICATION_NAME

LOG_FORMAT = (
    "%(asctime)s | %(levelname)s | "
    "%(name)s | %(message)s"
)


# =============================================================================
# 02. BACKUP POLICY
# =============================================================================

BACKUP_POLICY = {
    "dry_run_default": True,
    "explicit_authorization_required": True,
    "source_modification_allowed": False,
    "existing_backup_overwrite_allowed": False,
    "symbolic_links_allowed": False,
    "special_files_allowed": False,
    "sha256_verification_required": True,
    "manifest_required": True,
    "automatic_deletion_allowed": False,
    "fail_closed": True,
}


# =============================================================================
# 03. EXCEPTIONS
# =============================================================================

class BackupError(Exception):
    """Base backup exception."""


class BackupSecurityError(BackupError):
    """Backup security-policy violation."""


class BackupValidationError(BackupError):
    """Backup input validation failure."""


class BackupExecutionError(BackupError):
    """Backup execution failure."""


class BackupIntegrityError(BackupError):
    """Backup integrity verification failure."""


# =============================================================================
# 04. DATA MODELS
# =============================================================================

@dataclass(frozen=True)
class BackupContext:
    source: Path
    backup_root: Path
    backup_directory: Path
    started_at: str
    recursive: bool


@dataclass
class BackupStatistics:
    total_files: int = 0
    successful_files: int = 0
    failed_files: int = 0
    total_bytes: int = 0

    backup_directory: str | None = None
    manifest_path: str | None = None

    started_at: str | None = None
    completed_at: str | None = None

    source_checksum: str | None = None
    backup_checksum: str | None = None

    errors: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "total_files": self.total_files,
            "successful_files": self.successful_files,
            "failed_files": self.failed_files,
            "total_bytes": self.total_bytes,
            "backup_directory": self.backup_directory,
            "manifest_path": self.manifest_path,
            "started_at": self.started_at,
            "completed_at": self.completed_at,
            "source_checksum": self.source_checksum,
            "backup_checksum": self.backup_checksum,
            "errors": list(self.errors),
        }


# =============================================================================
# 05. LOGGING
# =============================================================================

def configure_logging(
    verbose: bool = False,
) -> logging.Logger:

    logger = logging.getLogger(LOGGER_NAME)

    logger.setLevel(
        logging.DEBUG if verbose else logging.INFO
    )

    logger.handlers.clear()

    handler = logging.StreamHandler(sys.stderr)

    handler.setFormatter(
        logging.Formatter(LOG_FORMAT)
    )

    logger.addHandler(handler)
    logger.propagate = False

    return logger


LOGGER = configure_logging()


# =============================================================================
# 06. GENERAL UTILITIES
# =============================================================================

def utc_timestamp() -> str:
    return datetime.now(timezone.utc).isoformat()


def timestamp_identifier() -> str:
    return datetime.now(
        timezone.utc
    ).strftime("%Y%m%dT%H%M%S%fZ")


def calculate_sha256(file_path: Path) -> str:

    digest = hashlib.sha256()

    try:

        with file_path.open("rb") as stream:

            while chunk := stream.read(1024 * 1024):
                digest.update(chunk)

    except OSError as error:

        raise BackupExecutionError(
            f"Unable to calculate checksum: {file_path}"
        ) from error

    return digest.hexdigest()


def calculate_directory_checksum(
    entries: list[dict[str, Any]],
) -> str:

    serialized = json.dumps(
        entries,
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
    ).encode("utf-8")

    return hashlib.sha256(serialized).hexdigest()


# =============================================================================
# 07. FILESYSTEM VALIDATION
# =============================================================================

def validate_directory(
    directory: Path,
    label: str,
) -> Path:

    directory = directory.expanduser().absolute()

    if directory.is_symlink():
        raise BackupSecurityError(
            f"{label} cannot be a symbolic link."
        )

    if not directory.exists() or not directory.is_dir():
        raise BackupValidationError(
            f"{label} must be an existing directory."
        )

    metadata = directory.lstat()

    if not stat.S_ISDIR(metadata.st_mode):
        raise BackupSecurityError(
            f"{label} must be a regular directory."
        )

    return directory


def validate_source(
    source: Path,
) -> Path:

    source = source.expanduser().absolute()

    if source.is_symlink():
        raise BackupSecurityError(
            "Source cannot be a symbolic link."
        )

    if not source.exists():
        raise BackupValidationError(
            f"Source does not exist: {source}"
        )

    metadata = source.lstat()

    if not (
        stat.S_ISREG(metadata.st_mode)
        or stat.S_ISDIR(metadata.st_mode)
    ):
        raise BackupSecurityError(
            "Source must be a regular file or directory."
        )

    return source


def validate_source_separation(
    source: Path,
    backup_root: Path,
) -> None:

    source_resolved = source.resolve()
    backup_resolved = backup_root.resolve()

    if source_resolved == backup_resolved:
        raise BackupSecurityError(
            "Source and backup root cannot be identical."
        )

    if source.is_dir():

        if backup_resolved.is_relative_to(source_resolved):
            raise BackupSecurityError(
                "Backup root cannot be inside the source directory."
            )

    if backup_resolved.is_relative_to(source_resolved):
        raise BackupSecurityError(
            "Backup root cannot be within the source boundary."
        )


# =============================================================================
# 08. SOURCE DISCOVERY
# =============================================================================

def discover_source_files(
    source: Path,
    recursive: bool,
) -> list[Path]:

    source = validate_source(source)

    if source.is_file():
        return [source]

    resources: list[Path] = []

    iterator = (
        source.rglob("*")
        if recursive
        else source.iterdir()
    )

    for item in iterator:

        if item.is_symlink():
            raise BackupSecurityError(
                f"Symbolic link discovered: {item}"
            )

        metadata = item.lstat()

        if stat.S_ISREG(metadata.st_mode):

            if metadata.st_size > MAX_FILE_SIZE:
                raise BackupValidationError(
                    f"File exceeds maximum permitted size: {item}"
                )

            resources.append(item)

        elif stat.S_ISDIR(metadata.st_mode):

            if not recursive:
                continue

        else:

            raise BackupSecurityError(
                f"Unsupported filesystem object: {item}"
            )

    return sorted(
        resources,
        key=lambda item: item.relative_to(source).as_posix(),
    )


# =============================================================================
# 09. ATOMIC FILE BACKUP
# =============================================================================

def atomic_backup_file(
    source: Path,
    destination: Path,
) -> dict[str, Any]:

    if source.is_symlink() or destination.is_symlink():
        raise BackupSecurityError(
            "Symbolic links are prohibited."
        )

    source_stat_before = source.lstat()

    if not stat.S_ISREG(source_stat_before.st_mode):
        raise BackupSecurityError(
            "Backup source must be a regular file."
        )

    if source_stat_before.st_size > MAX_FILE_SIZE:
        raise BackupValidationError(
            "Source file exceeds maximum backup size."
        )

    if destination.exists():
        raise BackupSecurityError(
            f"Backup already exists: {destination}"
        )

    source_checksum = calculate_sha256(source)

    file_descriptor, temporary_name = tempfile.mkstemp(
        prefix=".medorbits-backup-",
        suffix=".tmp",
        dir=destination.parent,
    )

    temporary_path = Path(temporary_name)

    try:

        with os.fdopen(file_descriptor, "wb") as target:

            with source.open("rb") as origin:

                shutil.copyfileobj(
                    origin,
                    target,
                )

            target.flush()
            os.fsync(target.fileno())

        source_stat_after = source.lstat()

        if (
            source_stat_before.st_size != source_stat_after.st_size
            or source_stat_before.st_mtime_ns
            != source_stat_after.st_mtime_ns
            or source_stat_before.st_ino
            != source_stat_after.st_ino
        ):
            raise BackupIntegrityError(
                "Source changed during backup."
            )

        backup_checksum = calculate_sha256(
            temporary_path
        )

        if source_checksum != backup_checksum:
            raise BackupIntegrityError(
                "Backup checksum does not match source."
            )

        if destination.exists() or destination.is_symlink():
            raise BackupSecurityError(
                "Backup destination changed during creation."
            )

        os.replace(
            temporary_path,
            destination,
        )

        return {
            "source": str(source),
            "backup": str(destination),
            "size_bytes": source_stat_after.st_size,
            "sha256": backup_checksum,
            "verified": True,
        }

    except Exception:

        if (
            temporary_path.exists()
            and not temporary_path.is_symlink()
        ):
            temporary_path.unlink()

        raise


# =============================================================================
# 10. BACKUP MANIFEST
# =============================================================================

def write_manifest(
    manifest_path: Path,
    manifest: dict[str, Any],
) -> None:

    if manifest_path.exists() or manifest_path.is_symlink():
        raise BackupSecurityError(
            "Manifest already exists."
        )

    file_descriptor, temporary_name = tempfile.mkstemp(
        prefix=".medorbits-manifest-",
        suffix=".tmp",
        dir=manifest_path.parent,
    )

    temporary_path = Path(temporary_name)

    try:

        with os.fdopen(
            file_descriptor,
            "w",
            encoding="utf-8",
        ) as stream:

            json.dump(
                manifest,
                stream,
                ensure_ascii=False,
                indent=2,
                allow_nan=False,
            )

            stream.write("\n")

            stream.flush()
            os.fsync(stream.fileno())

        if manifest_path.exists() or manifest_path.is_symlink():
            raise BackupSecurityError(
                "Manifest destination changed during creation."
            )

        os.replace(
            temporary_path,
            manifest_path,
        )

    except Exception:

        if temporary_path.exists():
            temporary_path.unlink()

        raise


# =============================================================================
# 11. BACKUP EXECUTION
# =============================================================================

def execute_backup(
    source: Path,
    backup_root: Path,
    recursive: bool = True,
    apply: bool = False,
) -> BackupStatistics:

    statistics = BackupStatistics()

    statistics.started_at = utc_timestamp()

    source = validate_source(source)

    backup_root = validate_directory(
        backup_root,
        "Backup root",
    )

    validate_source_separation(
        source,
        backup_root,
    )

    resources = discover_source_files(
        source,
        recursive,
    )

    statistics.total_files = len(resources)

    if not apply:

        LOGGER.info(
            "DRY-RUN: %s files identified for backup.",
            len(resources),
        )

        statistics.completed_at = utc_timestamp()

        return statistics

    identifier = timestamp_identifier()

    backup_directory = (
        backup_root / f"backup-{identifier}"
    )

    # Never reuse or overwrite an existing backup directory.
    backup_directory.mkdir(
        mode=0o700,
        exist_ok=False,
    )

    files_directory = backup_directory / "files"

    files_directory.mkdir(
        mode=0o700,
        exist_ok=False,
    )

    context = BackupContext(
        source=source,
        backup_root=backup_root,
        backup_directory=backup_directory,
        started_at=statistics.started_at,
        recursive=recursive,
    )

    manifest_entries: list[dict[str, Any]] = []

    try:

        for resource in resources:

            if source.is_file():

                relative_path = Path(source.name)

            else:

                relative_path = resource.relative_to(source)

            destination = files_directory / relative_path

            # All destination paths are derived from relative source paths.
            if (
                relative_path.is_absolute()
                or ".." in relative_path.parts
            ):
                raise BackupSecurityError(
                    "Unsafe backup-relative path detected."
                )

            destination.parent.mkdir(
                parents=True,
                exist_ok=True,
                mode=0o700,
            )

            entry = atomic_backup_file(
                source=resource,
                destination=destination,
            )

            entry["relative_path"] = relative_path.as_posix()

            manifest_entries.append(entry)

            statistics.successful_files += 1

            statistics.total_bytes += entry["size_bytes"]

            LOGGER.info(
                "Verified backup: %s",
                relative_path,
            )

        manifest_checksum = calculate_directory_checksum(
            manifest_entries
        )

        manifest = {
            "application": APPLICATION_NAME,
            "version": APPLICATION_VERSION,
            "backup_id": identifier,
            "backup_started_at": context.started_at,
            "backup_completed_at": utc_timestamp(),
            "source": str(source),
            "source_type": (
                "file" if source.is_file() else "directory"
            ),
            "recursive": recursive,
            "statistics": {
                "total_files": statistics.total_files,
                "successful_files": statistics.successful_files,
                "total_bytes": statistics.total_bytes,
            },
            "files": manifest_entries,
            "manifest_checksum": manifest_checksum,
            "integrity": {
                "algorithm": "SHA-256",
                "all_files_verified": True,
            },
        }

        manifest_path = backup_directory / "manifest.json"

        write_manifest(
            manifest_path,
            manifest,
        )

        statistics.backup_directory = str(
            backup_directory
        )

        statistics.manifest_path = str(
            manifest_path
        )

        statistics.backup_checksum = manifest_checksum

        statistics.completed_at = utc_timestamp()

        LOGGER.info(
            "Backup completed successfully: %s",
            backup_directory,
        )

        return statistics

    except Exception as error:

        statistics.failed_files += 1

        statistics.errors.append(
            f"{type(error).__name__}: {error}"
        )

        statistics.completed_at = utc_timestamp()

        # Preserve partial backup material for investigation.
        LOGGER.error(
            "Backup failed. Partial backup retained at: %s",
            backup_directory,
        )

        raise


# =============================================================================
# 12. BACKUP MANIFEST VERIFICATION
# =============================================================================

def verify_backup(
    backup_directory: Path,
) -> bool:

    backup_directory = validate_directory(
        backup_directory,
        "Backup directory",
    )

    manifest_path = backup_directory / "manifest.json"

    if manifest_path.is_symlink():
        raise BackupSecurityError(
            "Manifest cannot be a symbolic link."
        )

    if not manifest_path.is_file():
        raise BackupValidationError(
            "Backup manifest is missing."
        )

    try:

        with manifest_path.open(
            "r",
            encoding="utf-8",
        ) as stream:

            manifest = json.load(stream)

    except (OSError, json.JSONDecodeError) as error:

        raise BackupValidationError(
            "Backup manifest is invalid."
        ) from error

    if manifest.get("application") != APPLICATION_NAME:
        raise BackupValidationError(
            "Backup manifest application mismatch."
        )

    entries = manifest.get("files")

    if not isinstance(entries, list):
        raise BackupValidationError(
            "Backup manifest file list is invalid."
        )

    if (
        calculate_directory_checksum(entries)
        != manifest.get("manifest_checksum")
    ):
        raise BackupIntegrityError(
            "Manifest checksum mismatch."
        )

    for entry in entries:

        relative_path = Path(entry["relative_path"])

        if (
            relative_path.is_absolute()
            or ".." in relative_path.parts
        ):
            raise BackupSecurityError(
                "Unsafe path in backup manifest."
            )

        backup_file = (
            backup_directory / "files" / relative_path
        )

        if backup_file.is_symlink():
            raise BackupSecurityError(
                "Backup file cannot be a symbolic link."
            )

        if not backup_file.is_file():
            raise BackupIntegrityError(
                f"Backup file missing: {relative_path}"
            )

        if calculate_sha256(backup_file) != entry["sha256"]:
            raise BackupIntegrityError(
                f"Backup integrity failure: {relative_path}"
            )

    LOGGER.info(
        "Backup integrity verification successful."
    )

    return True


# =============================================================================
# 13. COMMAND-LINE INTERFACE
# =============================================================================

def build_parser() -> argparse.ArgumentParser:

    parser = argparse.ArgumentParser(
        prog=APPLICATION_NAME,
        description=(
            "Create integrity-verified pre-migration backups."
        ),
    )

    parser.add_argument(
        "--source",
        type=Path,
        required=True,
        help="Source file or directory.",
    )

    parser.add_argument(
        "--backup-root",
        type=Path,
        required=True,
        help="Existing backup destination directory.",
    )

    parser.add_argument(
        "--apply",
        action="store_true",
        help="Authorize actual backup creation.",
    )

    parser.add_argument(
        "--no-recursive",
        action="store_true",
        help="Back up only immediate directory files.",
    )

    parser.add_argument(
        "--verify",
        type=Path,
        help="Verify an existing backup directory.",
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable debug logging.",
    )

    return parser


# =============================================================================
# 14. MAIN
# =============================================================================

def main(
    arguments: Sequence[str] | None = None,
) -> int:

    parser = build_parser()

    args = parser.parse_args(arguments)

    configure_logging(args.verbose)

    try:

        if sys.version_info < (3, 10):
            raise BackupExecutionError(
                "Python 3.10 or newer is required."
            )

        if args.verify:

            verify_backup(
                args.verify
            )

            return 0

        statistics = execute_backup(
            source=args.source,
            backup_root=args.backup_root,
            recursive=not args.no_recursive,
            apply=args.apply,
        )

        LOGGER.info(
            "Backup statistics: %s",
            json.dumps(
                statistics.to_dict(),
                ensure_ascii=False,
            ),
        )

        return 0

    except BackupError as error:

        LOGGER.error(
            "Backup operation aborted: %s",
            error,
        )

        return 2

    except KeyboardInterrupt:

        LOGGER.error(
            "Backup interrupted by operator."
        )

        return 130

    except Exception:

        LOGGER.exception(
            "Unexpected backup failure."
        )

        return 3


# =============================================================================
# 15. ENTRY POINT
# =============================================================================

if __name__ == "__main__":
    raise SystemExit(main())


# =============================================================================
# END OF FILE
# =============================================================================
