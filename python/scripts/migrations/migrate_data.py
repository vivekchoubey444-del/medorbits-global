#!/usr/bin/env python3
# =============================================================================
# MEDORBITS GLOBAL
# Component : Python Migration Infrastructure
# Directory : /python/scripts/migrations/
# Filename  : migrate_data.py
# Version   : 2.0.0
# Policy    : Explicit Authorization / Dry-Run Default / Fail Closed
# Class     : Internal Operational Tool
# Encoding  : UTF-8
# Line Ends : LF
# =============================================================================
#
# 01. PURPOSE
#     Execute controlled JSON data migrations between separate source and
#     destination files.
#
# 02. SAFETY POLICY
#     - Dry-run is the default execution mode.
#     - Applying changes requires --apply.
#     - Existing destinations require --overwrite.
#     - Existing destinations are backed up before replacement.
#     - Rollback requires --authorize-rollback.
#     - Source data is never modified.
#     - Symbolic links and special files are rejected.
#     - No network access or automatic migration discovery.
#
# 03. IMPLEMENTATION RESPONSIBILITY
#     This script owns migration orchestration, validation, backup creation,
#     atomic destination writing, reporting and rollback.
#
# 04. DATA CONTRACT
#     Input and output must be JSON arrays containing JSON objects.
#     Customize transform_record() and validate_record() for the actual
#     MedOrbits data schema before applying a production migration.
#
# =============================================================================

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import os
import re
import shutil
import stat
import sys
import tempfile

from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable


# =============================================================================
# 05. APPLICATION CONFIGURATION
# =============================================================================

APPLICATION_NAME = "medorbits-data-migration"
APPLICATION_VERSION = "2.0.0"

MINIMUM_PYTHON_VERSION = (3, 10)

MAX_SOURCE_SIZE = 512 * 1024 * 1024
MAX_RECORDS = 5_000_000

BACKUP_PREFIX = "medorbits-data-backup"
TEMP_PREFIX = ".medorbits-migration-"

LOGGER = logging.getLogger(APPLICATION_NAME)


# =============================================================================
# 06. EXCEPTIONS
# =============================================================================

class MigrationError(Exception):
    """Base exception for migration failures."""


class ValidationError(MigrationError):
    """Raised when input or transformed data is invalid."""


class SecurityError(MigrationError):
    """Raised when a filesystem or authorization policy is violated."""


class BackupError(MigrationError):
    """Raised when backup creation or verification fails."""


class RollbackError(MigrationError):
    """Raised when rollback cannot be completed safely."""


# =============================================================================
# 07. DATA STRUCTURES
# =============================================================================

@dataclass(frozen=True)
class MigrationStatistics:
    source_records: int
    migrated_records: int
    skipped_records: int
    failed_records: int


@dataclass(frozen=True)
class MigrationResult:
    source: Path
    destination: Path
    source_checksum: str
    output_checksum: str
    statistics: MigrationStatistics
    backup_path: Path | None
    applied: bool


@dataclass(frozen=True)
class MigrationOptions:
    source: Path
    destination: Path
    apply: bool = False
    overwrite: bool = False
    verbose: bool = False


# =============================================================================
# 08. LOGGING
# =============================================================================

def configure_logging(verbose: bool = False) -> None:
    """Configure console logging."""

    level = logging.DEBUG if verbose else logging.INFO

    logging.basicConfig(
        level=level,
        format="%(asctime)s | %(levelname)s | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )


# =============================================================================
# 09. FILESYSTEM SECURITY
# =============================================================================

def reject_symlink_components(path: Path) -> None:
    """
    Reject symbolic links in every existing component of a path.

    This is a defensive check, not a complete protection against filesystem
    races. Run migrations in a trusted directory with restricted permissions.
    """

    absolute = Path(os.path.abspath(path))

    current = Path(absolute.anchor)

    for component in absolute.parts[1:]:
        current = current / component

        try:
            metadata = current.lstat()
        except FileNotFoundError:
            continue

        if stat.S_ISLNK(metadata.st_mode):
            raise SecurityError(
                f"Symbolic link is not permitted: {current}"
            )


def require_regular_file(path: Path, label: str) -> None:
    """Require an existing regular, non-symbolic-link file."""

    reject_symlink_components(path)

    try:
        metadata = path.lstat()
    except FileNotFoundError as exc:
        raise MigrationError(
            f"{label} does not exist: {path}"
        ) from exc

    if not stat.S_ISREG(metadata.st_mode):
        raise SecurityError(
            f"{label} must be a regular file: {path}"
        )


def validate_source_destination(
    source: Path,
    destination: Path,
) -> None:
    """Validate source and destination separation."""

    source = source.absolute()
    destination = destination.absolute()

    if source == destination:
        raise SecurityError(
            "Source and destination must be different files."
        )

    if destination.exists() and source.exists():
        if os.path.samefile(source, destination):
            raise SecurityError(
                "Source and destination resolve to the same file."
            )

    if not source.is_file():
        raise MigrationError(
            f"Source file is unavailable: {source}"
        )

    if not destination.parent.is_dir():
        raise MigrationError(
            "Destination parent directory does not exist: "
            f"{destination.parent}"
        )

    if destination.exists() and destination.is_dir():
        raise SecurityError(
            "Destination must be a file, not a directory."
        )

    if destination.parent == source.parent and destination == source:
        raise SecurityError(
            "Source and destination cannot overlap."
        )

    reject_symlink_components(source)
    reject_symlink_components(destination)


# =============================================================================
# 10. CHECKSUM UTILITIES
# =============================================================================

def calculate_sha256(path: Path) -> str:
    """Calculate a file's SHA-256 checksum."""

    digest = hashlib.sha256()

    with path.open("rb") as stream:
        while True:
            chunk = stream.read(1024 * 1024)

            if not chunk:
                break

            digest.update(chunk)

    return digest.hexdigest()


def calculate_bytes_sha256(content: bytes) -> str:
    """Calculate SHA-256 for in-memory content."""

    return hashlib.sha256(content).hexdigest()


# =============================================================================
# 11. STRICT JSON PARSING
# =============================================================================

def reject_duplicate_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    """Reject duplicate JSON object keys."""

    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise ValidationError(
                f"Duplicate JSON object key detected: {key}"
            )

        result[key] = value

    return result


def reject_nonstandard_constant(value: str) -> None:
    """Reject NaN and Infinity values."""

    raise ValidationError(
        f"Non-standard JSON numeric value is not allowed: {value}"
    )


def load_json_file(path: Path) -> tuple[Any, str]:
    """Load strict JSON and return parsed content and checksum."""

    require_regular_file(path, "Source")

    metadata = path.stat()

    if metadata.st_size > MAX_SOURCE_SIZE:
        raise ValidationError(
            f"Source exceeds maximum allowed size of "
            f"{MAX_SOURCE_SIZE} bytes."
        )

    source_checksum_before = calculate_sha256(path)

    try:
        with path.open(
            "r",
            encoding="utf-8",
        ) as stream:

            content = json.load(
                stream,
                object_pairs_hook=reject_duplicate_keys,
                parse_constant=reject_nonstandard_constant,
            )

    except UnicodeDecodeError as exc:
        raise ValidationError(
            "Source file is not valid UTF-8."
        ) from exc

    except json.JSONDecodeError as exc:
        raise ValidationError(
            f"Invalid JSON at line {exc.lineno}, "
            f"column {exc.colno}: {exc.msg}"
        ) from exc

    source_checksum_after = calculate_sha256(path)

    if source_checksum_before != source_checksum_after:
        raise SecurityError(
            "Source changed while it was being read."
        )

    if not isinstance(content, list):
        raise ValidationError(
            "Expected a JSON array at the root of the source file."
        )

    if len(content) > MAX_RECORDS:
        raise ValidationError(
            f"Record count exceeds maximum allowed value: {MAX_RECORDS}"
        )

    for index, record in enumerate(content):
        if not isinstance(record, dict):
            raise ValidationError(
                f"Record {index} must be a JSON object."
            )

    return content, source_checksum_after


# =============================================================================
# 12. MIGRATION TRANSFORMATION
# =============================================================================

def transform_record(
    record: dict[str, Any],
    index: int,
) -> dict[str, Any] | None:
    """
    Transform one source record.

    Replace this identity transformation with the actual MedOrbits migration
    logic. Return None only when a record is intentionally excluded.
    """

    if not isinstance(record, dict):
        raise ValidationError(
            f"Record {index} is not a JSON object."
        )

    return dict(record)


def validate_record(
    record: dict[str, Any],
    index: int,
) -> None:
    """
    Validate one transformed record.

    Add application-specific requirements here, such as required fields,
    identifiers, data types and permitted values.
    """

    if not isinstance(record, dict):
        raise ValidationError(
            f"Transformed record {index} must be a JSON object."
        )

    for key in record:
        if not isinstance(key, str):
            raise ValidationError(
                f"Record {index} contains a non-string object key."
            )


# =============================================================================
# 13. RECORD PROCESSING
# =============================================================================

def process_records(
    records: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], MigrationStatistics]:

    migrated: list[dict[str, Any]] = []
    skipped = 0

    for index, record in enumerate(records):

        try:
            transformed = transform_record(
                record,
                index,
            )

            if transformed is None:
                skipped += 1
                continue

            validate_record(
                transformed,
                index,
            )

            migrated.append(transformed)

        except Exception as exc:
            raise ValidationError(
                f"Migration failed for record {index}: {exc}"
            ) from exc

    statistics = MigrationStatistics(
        source_records=len(records),
        migrated_records=len(migrated),
        skipped_records=skipped,
        failed_records=0,
    )

    return migrated, statistics


# =============================================================================
# 14. SERIALIZATION
# =============================================================================

def serialize_json(records: list[dict[str, Any]]) -> bytes:
    """Serialize migrated records as strict, formatted JSON."""

    try:
        output = json.dumps(
            records,
            ensure_ascii=False,
            indent=2,
            allow_nan=False,
        )

    except (TypeError, ValueError) as exc:
        raise ValidationError(
            f"Unable to serialize migration output: {exc}"
        ) from exc

    return (output + "\n").encode("utf-8")


# =============================================================================
# 15. ATOMIC FILE WRITING
# =============================================================================

def atomic_write(
    destination: Path,
    content: bytes,
    *,
    overwrite: bool,
) -> None:
    """
    Write a file using a temporary file and atomic replacement.

    For a new destination, os.link() provides no-overwrite creation.
    For an existing destination, replacement is allowed only after the
    caller has explicitly authorized overwrite and created a backup.
    """

    reject_symlink_components(destination)

    if destination.exists() and not overwrite:
        raise SecurityError(
            f"Destination already exists: {destination}"
        )

    temporary_path: Path | None = None

    try:
        descriptor, temporary_name = tempfile.mkstemp(
            prefix=TEMP_PREFIX,
            suffix=".tmp",
            dir=str(destination.parent),
        )

        temporary_path = Path(temporary_name)

        with os.fdopen(descriptor, "wb") as stream:
            stream.write(content)
            stream.flush()
            os.fsync(stream.fileno())

        if calculate_sha256(temporary_path) != calculate_bytes_sha256(
            content
        ):
            raise MigrationError(
                "Temporary output checksum verification failed."
            )

        reject_symlink_components(destination)

        if overwrite:
            if not destination.exists():
                raise SecurityError(
                    "Destination disappeared before replacement."
                )

            if not destination.is_file():
                raise SecurityError(
                    "Destination is no longer a regular file."
                )

            os.replace(
                temporary_path,
                destination,
            )

        else:
            try:
                os.link(
                    temporary_path,
                    destination,
                    follow_symlinks=False,
                )
            except FileExistsError as exc:
                raise SecurityError(
                    "Destination appeared during migration. "
                    "No file was overwritten."
                ) from exc

            temporary_path.unlink()

        temporary_path = None

        if hasattr(os, "O_DIRECTORY"):
            directory_fd = os.open(
                destination.parent,
                os.O_RDONLY | os.O_DIRECTORY,
            )

            try:
                os.fsync(directory_fd)
            finally:
                os.close(directory_fd)

    finally:
        if temporary_path is not None:
            try:
                temporary_path.unlink(missing_ok=True)
            except OSError:
                LOGGER.warning(
                    "Could not remove temporary file: %s",
                    temporary_path,
                )


# =============================================================================
# 16. BACKUP CREATION
# =============================================================================

def create_backup(destination: Path) -> Path:
    """
    Create a verified backup of an existing destination.

    The backup is stored beside the destination and uses a unique timestamp
    and random temporary suffix to avoid accidental overwrites.
    """

    require_regular_file(
        destination,
        "Existing destination",
    )

    checksum_before = calculate_sha256(destination)

    timestamp = datetime.now(
        timezone.utc
    ).strftime("%Y%m%dT%H%M%S%fZ")

    backup_path = destination.with_name(
        f"{destination.name}.{BACKUP_PREFIX}-{timestamp}.bak"
    )

    if backup_path.exists():
        raise BackupError(
            f"Backup path already exists: {backup_path}"
        )

    temporary_path: Path | None = None

    try:
        descriptor, temporary_name = tempfile.mkstemp(
            prefix=TEMP_PREFIX,
            suffix=".backup",
            dir=str(destination.parent),
        )

        temporary_path = Path(temporary_name)

        with os.fdopen(descriptor, "wb") as output:
            with destination.open("rb") as source:
                shutil.copyfileobj(
                    source,
                    output,
                    length=1024 * 1024,
                )

            output.flush()
            os.fsync(output.fileno())

        checksum_after = calculate_sha256(destination)
        backup_checksum = calculate_sha256(temporary_path)

        if checksum_before != checksum_after:
            raise BackupError(
                "Destination changed during backup creation."
            )

        if checksum_before != backup_checksum:
            raise BackupError(
                "Backup checksum does not match the original file."
            )

        os.link(
            temporary_path,
            backup_path,
            follow_symlinks=False,
        )

        temporary_path.unlink()
        temporary_path = None

        LOGGER.info(
            "Verified backup created: %s",
            backup_path,
        )

        return backup_path

    except OSError as exc:
        raise BackupError(
            f"Backup creation failed: {exc}"
        ) from exc

    finally:
        if temporary_path is not None:
            temporary_path.unlink(missing_ok=True)


# =============================================================================
# 17. MIGRATION EXECUTION
# =============================================================================

def execute_migration(
    options: MigrationOptions,
) -> MigrationResult:

    source = options.source.absolute()
    destination = options.destination.absolute()

    validate_source_destination(
        source,
        destination,
    )

    if destination.exists() and not options.overwrite:
        raise SecurityError(
            "Destination already exists. Use --overwrite to authorize "
            "replacement after backup."
        )

    records, source_checksum = load_json_file(source)

    migrated_records, statistics = process_records(records)

    output_bytes = serialize_json(migrated_records)

    output_checksum = calculate_bytes_sha256(
        output_bytes
    )

    LOGGER.info(
        "Source records: %d",
        statistics.source_records,
    )

    LOGGER.info(
        "Migrated records: %d",
        statistics.migrated_records,
    )

    LOGGER.info(
        "Skipped records: %d",
        statistics.skipped_records,
    )

    LOGGER.info(
        "Output SHA-256: %s",
        output_checksum,
    )

    if not options.apply:
        LOGGER.info(
            "DRY-RUN: no destination file was written."
        )

        return MigrationResult(
            source=source,
            destination=destination,
            source_checksum=source_checksum,
            output_checksum=output_checksum,
            statistics=statistics,
            backup_path=None,
            applied=False,
        )

    if calculate_sha256(source) != source_checksum:
        raise SecurityError(
            "Source changed before migration was applied."
        )

    backup_path: Path | None = None

    if destination.exists():
        if not options.overwrite:
            raise SecurityError(
                "Destination overwrite was not authorized."
            )

        backup_path = create_backup(destination)

    atomic_write(
        destination,
        output_bytes,
        overwrite=backup_path is not None,
    )

    actual_checksum = calculate_sha256(destination)

    if actual_checksum != output_checksum:
        raise MigrationError(
            "Final destination checksum verification failed."
        )

    LOGGER.info(
        "Migration applied successfully: %s",
        destination,
    )

    if backup_path:
        LOGGER.info(
            "Original destination backup: %s",
            backup_path,
        )

    return MigrationResult(
        source=source,
        destination=destination,
        source_checksum=source_checksum,
        output_checksum=output_checksum,
        statistics=statistics,
        backup_path=backup_path,
        applied=True,
    )


# =============================================================================
# 18. ROLLBACK
# =============================================================================

def rollback_migration(
    destination: Path,
    backup: Path,
    *,
    authorized: bool,
) -> None:
    """Restore a destination from a verified backup."""

    if not authorized:
        raise RollbackError(
            "Rollback requires --authorize-rollback."
        )

    destination = destination.absolute()
    backup = backup.absolute()

    if destination == backup:
        raise RollbackError(
            "Destination and backup must be different files."
        )

    require_regular_file(
        backup,
        "Backup",
    )

    if destination.exists():
        require_regular_file(
            destination,
            "Destination",
        )

    backup_checksum = calculate_sha256(backup)

    if not re.fullmatch(
        r"[a-f0-9]{64}",
        backup_checksum,
    ):
        raise RollbackError(
            "Backup checksum validation failed."
        )

    with backup.open("rb") as stream:
        backup_content = stream.read()

    if calculate_bytes_sha256(backup_content) != backup_checksum:
        raise RollbackError(
            "Backup changed while being read."
        )

    if destination.exists():
        confirmation = input(
            "Destination will be replaced by the backup. "
            "Type RESTORE to continue: "
        )

        if confirmation != "RESTORE":
            raise RollbackError(
                "Rollback confirmation was not provided."
            )

    atomic_write(
        destination,
        backup_content,
        overwrite=destination.exists(),
    )

    if calculate_sha256(destination) != backup_checksum:
        raise RollbackError(
            "Restored destination checksum verification failed."
        )

    LOGGER.info(
        "Rollback completed successfully: %s",
        destination,
    )


# =============================================================================
# 19. REPORTING
# =============================================================================

def print_result(result: MigrationResult) -> None:
    """Print a concise migration summary."""

    print()
    print("=" * 68)
    print("MEDORBITS DATA MIGRATION REPORT")
    print("=" * 68)

    print(f"Source              : {result.source}")
    print(f"Destination         : {result.destination}")
    print(f"Source SHA-256      : {result.source_checksum}")
    print(f"Output SHA-256      : {result.output_checksum}")

    print(
        f"Source records      : "
        f"{result.statistics.source_records}"
    )

    print(
        f"Migrated records    : "
        f"{result.statistics.migrated_records}"
    )

    print(
        f"Skipped records     : "
        f"{result.statistics.skipped_records}"
    )

    print(
        f"Failed records      : "
        f"{result.statistics.failed_records}"
    )

    print(
        f"Execution mode      : "
        f"{'APPLIED' if result.applied else 'DRY-RUN'}"
    )

    print(
        f"Backup              : "
        f"{result.backup_path or 'Not required / not created'}"
    )

    print("=" * 68)


# =============================================================================
# 20. COMMAND-LINE INTERFACE
# =============================================================================

def build_argument_parser() -> argparse.ArgumentParser:
    """Build command-line argument parser."""

    parser = argparse.ArgumentParser(
        prog="migrate_data.py",
        description=(
            "Controlled JSON data migration utility for MedOrbits Global."
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        "--source",
        type=Path,
        help="Source JSON file.",
    )

    parser.add_argument(
        "--destination",
        type=Path,
        help="Destination JSON file.",
    )

    parser.add_argument(
        "--apply",
        action="store_true",
        help="Apply the migration. Without this flag, dry-run is used.",
    )

    parser.add_argument(
        "--overwrite",
        action="store_true",
        help="Authorize replacement of an existing destination after backup.",
    )

    parser.add_argument(
        "--rollback",
        type=Path,
        metavar="BACKUP_FILE",
        help="Restore destination from a specified backup file.",
    )

    parser.add_argument(
        "--authorize-rollback",
        action="store_true",
        help="Explicitly authorize rollback.",
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable detailed diagnostic logging.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"%(prog)s {APPLICATION_VERSION}",
    )

    return parser


# =============================================================================
# 21. MAIN ENTRY POINT
# =============================================================================

def main(argv: list[str] | None = None) -> int:
    """Run the migration command."""

    parser = build_argument_parser()
    arguments = parser.parse_args(argv)

    configure_logging(
        verbose=arguments.verbose
    )

    if sys.version_info < MINIMUM_PYTHON_VERSION:
        LOGGER.error(
            "Python %s or newer is required.",
            ".".join(map(str, MINIMUM_PYTHON_VERSION)),
        )
        return 2

    try:

        if arguments.rollback:

            if not arguments.destination:
                parser.error(
                    "--destination is required with --rollback."
                )

            if arguments.source:
                parser.error(
                    "--source cannot be used with --rollback."
                )

            if arguments.apply:
                parser.error(
                    "--apply cannot be combined with --rollback."
                )

            if arguments.overwrite:
                parser.error(
                    "--overwrite cannot be combined with --rollback."
                )

            rollback_migration(
                destination=arguments.destination,
                backup=arguments.rollback,
                authorized=arguments.authorize_rollback,
            )

            return 0

        if arguments.authorize_rollback:
            parser.error(
                "--authorize-rollback requires --rollback."
            )

        if not arguments.source or not arguments.destination:
            parser.error(
                "--source and --destination are required."
            )

        options = MigrationOptions(
            source=arguments.source,
            destination=arguments.destination,
            apply=arguments.apply,
            overwrite=arguments.overwrite,
            verbose=arguments.verbose,
        )

        result = execute_migration(options)

        print_result(result)

        return 0

    except KeyboardInterrupt:
        LOGGER.error(
            "Migration interrupted by user."
        )
        return 130

    except MigrationError as exc:
        LOGGER.error(
            "Migration failed: %s",
            exc,
        )
        return 3

    except OSError as exc:
        LOGGER.error(
            "Filesystem operation failed: %s",
            exc,
        )
        return 3

    except Exception:
        LOGGER.exception(
            "Unexpected migration failure."
        )
        return 3


# =============================================================================
# 22. SCRIPT EXECUTION
# =============================================================================

if __name__ == "__main__":
    raise SystemExit(main())


# =============================================================================
# END OF FILE
# =============================================================================
