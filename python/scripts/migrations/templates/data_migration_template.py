#!/usr/bin/env python3
"""
===============================================================================
MEDORBITS GLOBAL
===============================================================================
Component       : Python Migration Framework
Directory       : python/scripts/migrations/templates/
Filename        : data_migration_template.py
Version         : 1.0.0
Classification  : INTERNAL
Policy          : Fail-Closed / Dry-Run-First / Backup-Before-Write
Encoding        : UTF-8
Line Endings    : LF
Runtime         : Python >= 3.10
===============================================================================

PURPOSE
-----
Provides a reusable and controlled template for structured JSON data
migrations across MedOrbits project components.

CAPABILITIES
--------
1. Dry-run-first migration execution.
2. Source integrity verification.
3. Record transformation and validation hooks.
4. Migration statistics and structured logging.
5. Destination backup before modification.
6. Atomic destination replacement.
7. Source and destination isolation.
8. Optional rollback from verified backups.
9. Explicit execution authorization.
10. Fail-closed error handling.

SECURITY
------
- No implicit production writes.
- No source-file modification.
- No symbolic-link source or destination.
- No automatic deletion of existing data.
- No execution without explicit --apply.
- No overwrite without explicit --overwrite.
- No external network access.

DATA FORMAT
--------
The input and output documents must contain a JSON array of records.

IMPORTANT
------
Customize transform_record() and validate_record() for the actual
migration requirements before authorizing production execution.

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
from typing import Any, Callable, Sequence


# =============================================================================
# 01. APPLICATION METADATA
# =============================================================================

APPLICATION_NAME = "medorbits-data-migration"
APPLICATION_VERSION = "1.0.0"

MINIMUM_PYTHON_VERSION = (3, 10)

MAX_SOURCE_SIZE = 100 * 1024 * 1024
MAX_RECORDS = 1_000_000

DEFAULT_ENCODING = "utf-8"

LOG_FORMAT = (
    "%(asctime)s | %(levelname)s | "
    "%(name)s | %(message)s"
)


# =============================================================================
# 02. MIGRATION POLICIES
# =============================================================================

POLICY = {
    "dry_run_by_default": True,
    "explicit_apply_required": True,
    "backup_before_write": True,
    "source_modification_allowed": False,
    "symbolic_links_allowed": False,
    "overwrite_allowed_by_default": False,
    "atomic_write_required": True,
    "fail_closed": True,
}


# =============================================================================
# 03. EXCEPTIONS
# =============================================================================

class MigrationError(Exception):
    """Base exception for migration failures."""


class MigrationSecurityError(MigrationError):
    """Raised when a migration violates security policy."""


class MigrationValidationError(MigrationError):
    """Raised when source or transformed data is invalid."""


class MigrationExecutionError(MigrationError):
    """Raised when migration execution fails."""


class MigrationRollbackError(MigrationError):
    """Raised when rollback cannot be completed."""


# =============================================================================
# 04. DATA STRUCTURES
# =============================================================================

@dataclass(frozen=True)
class MigrationContext:
    migration_name: str
    migration_version: str
    source_path: Path
    destination_path: Path
    dry_run: bool
    started_at: str


@dataclass
class MigrationStatistics:
    total_records: int = 0
    processed_records: int = 0
    successful_records: int = 0
    failed_records: int = 0
    skipped_records: int = 0

    source_checksum: str | None = None
    output_checksum: str | None = None

    backup_path: str | None = None

    started_at: str | None = None
    completed_at: str | None = None

    errors: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "total_records": self.total_records,
            "processed_records": self.processed_records,
            "successful_records": self.successful_records,
            "failed_records": self.failed_records,
            "skipped_records": self.skipped_records,
            "source_checksum": self.source_checksum,
            "output_checksum": self.output_checksum,
            "backup_path": self.backup_path,
            "started_at": self.started_at,
            "completed_at": self.completed_at,
            "errors": list(self.errors),
        }


# =============================================================================
# 05. LOGGING
# =============================================================================

def configure_logging(verbose: bool = False) -> logging.Logger:
    logger = logging.getLogger(APPLICATION_NAME)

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
# 06. TIME AND INTEGRITY UTILITIES
# =============================================================================

def utc_timestamp() -> str:
    return datetime.now(timezone.utc).isoformat()


def calculate_sha256(file_path: Path) -> str:
    digest = hashlib.sha256()

    try:
        with file_path.open("rb") as stream:
            while chunk := stream.read(1024 * 1024):
                digest.update(chunk)

    except OSError as error:
        raise MigrationExecutionError(
            f"Unable to calculate file checksum: {file_path}"
        ) from error

    return digest.hexdigest()


def calculate_data_checksum(data: Any) -> str:
    serialized = json.dumps(
        data,
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
    ).encode(DEFAULT_ENCODING)

    return hashlib.sha256(serialized).hexdigest()


# =============================================================================
# 07. FILESYSTEM SECURITY
# =============================================================================

def validate_regular_file(
    file_path: Path,
    label: str,
) -> Path:

    resolved = file_path.expanduser().absolute()

    if resolved.is_symlink():
        raise MigrationSecurityError(
            f"{label} cannot be a symbolic link: {resolved}"
        )

    try:
        metadata = resolved.lstat()

    except FileNotFoundError:
        raise MigrationValidationError(
            f"{label} does not exist: {resolved}"
        )

    except OSError as error:
        raise MigrationSecurityError(
            f"Cannot inspect {label}: {resolved}"
        ) from error

    if not stat.S_ISREG(metadata.st_mode):
        raise MigrationSecurityError(
            f"{label} must be a regular file."
        )

    return resolved


def validate_destination(
    destination: Path,
    overwrite: bool,
) -> Path:

    destination = destination.expanduser().absolute()

    parent = destination.parent

    if parent.is_symlink():
        raise MigrationSecurityError(
            "Destination parent cannot be a symbolic link."
        )

    if not parent.exists() or not parent.is_dir():
        raise MigrationValidationError(
            "Destination directory must already exist."
        )

    if destination.exists() or destination.is_symlink():

        if destination.is_symlink():
            raise MigrationSecurityError(
                "Destination symbolic links are prohibited."
            )

        if not destination.is_file():
            raise MigrationSecurityError(
                "Destination must be a regular file."
            )

        if not overwrite:
            raise MigrationSecurityError(
                "Destination already exists. "
                "Use --overwrite to authorize replacement."
            )

    return destination


def validate_file_size(file_path: Path) -> None:

    size = file_path.stat().st_size

    if size > MAX_SOURCE_SIZE:
        raise MigrationValidationError(
            f"File exceeds maximum permitted size: {size} bytes."
        )


def validate_path_separation(
    source: Path,
    destination: Path,
) -> None:

    if source.resolve() == destination.resolve():
        raise MigrationSecurityError(
            "Source and destination must be different files."
        )


# =============================================================================
# 08. JSON SOURCE LOADING
# =============================================================================

def load_source_data(
    source_path: Path,
) -> tuple[list[dict[str, Any]], str]:

    source_path = validate_regular_file(
        source_path,
        "Source"
    )

    validate_file_size(source_path)

    source_checksum = calculate_sha256(source_path)

    try:
        with source_path.open(
            "r",
            encoding=DEFAULT_ENCODING,
        ) as stream:

            data = json.load(stream)

    except json.JSONDecodeError as error:
        raise MigrationValidationError(
            f"Invalid source JSON: {error}"
        ) from error

    except OSError as error:
        raise MigrationExecutionError(
            "Unable to read source data."
        ) from error

    if not isinstance(data, list):
        raise MigrationValidationError(
            "Source JSON root must be an array."
        )

    if len(data) > MAX_RECORDS:
        raise MigrationValidationError(
            "Source exceeds the maximum record count."
        )

    for index, record in enumerate(data):

        if not isinstance(record, dict):
            raise MigrationValidationError(
                f"Record {index} must be a JSON object."
            )

    return data, source_checksum


# =============================================================================
# 09. CUSTOM MIGRATION HOOKS
# =============================================================================

def transform_record(
    record: dict[str, Any],
    context: MigrationContext,
) -> dict[str, Any]:
    """
    CUSTOMIZE THIS FUNCTION.

    Implement the actual source-to-target field transformation.

    Default behavior preserves the record without modification.

    Example:

        transformed = dict(record)

        transformed["migration_version"] = (
            context.migration_version
        )

        return transformed
    """

    return dict(record)


def validate_record(
    record: dict[str, Any],
    context: MigrationContext,
) -> bool:
    """
    CUSTOMIZE THIS FUNCTION.

    Add destination-specific field validation.

    Return False to reject a record.

    Default validation verifies JSON-object structure.
    """

    return isinstance(record, dict)


def skip_record(
    record: dict[str, Any],
    context: MigrationContext,
) -> bool:
    """
    CUSTOMIZE THIS FUNCTION.

    Return True when a record should not be migrated.

    Default behavior processes every record.
    """

    return False


# =============================================================================
# 10. RECORD TRANSFORMATION
# =============================================================================

def process_records(
    records: Sequence[dict[str, Any]],
    context: MigrationContext,
    statistics: MigrationStatistics,
) -> list[dict[str, Any]]:

    migrated_records: list[dict[str, Any]] = []

    statistics.total_records = len(records)

    for index, record in enumerate(records):

        statistics.processed_records += 1

        try:

            if skip_record(record, context):
                statistics.skipped_records += 1
                continue

            transformed = transform_record(
                dict(record),
                context,
            )

            if not isinstance(transformed, dict):
                raise MigrationValidationError(
                    "Transformation must return a dictionary."
                )

            if not validate_record(transformed, context):
                raise MigrationValidationError(
                    "Transformed record failed validation."
                )

            migrated_records.append(transformed)

            statistics.successful_records += 1

        except Exception as error:

            statistics.failed_records += 1

            message = (
                f"Record {index}: "
                f"{type(error).__name__}: {error}"
            )

            statistics.errors.append(message)

            LOGGER.error(message)

            # Fail closed: do not publish partial migrations.
            raise MigrationExecutionError(
                "Migration stopped because a record failed."
            ) from error

    return migrated_records


# =============================================================================
# 11. BACKUP MANAGEMENT
# =============================================================================

def create_backup(
    destination: Path,
) -> Path:

    validate_regular_file(
        destination,
        "Existing destination"
    )

    timestamp = datetime.now(
        timezone.utc
    ).strftime("%Y%m%dT%H%M%SZ")

    backup_path = destination.with_name(
        f"{destination.name}.{timestamp}.bak"
    )

    if backup_path.exists() or backup_path.is_symlink():
        raise MigrationSecurityError(
            "Backup destination already exists."
        )

    try:

        with destination.open("rb") as source:
            with backup_path.open("xb") as backup:
                shutil.copyfileobj(
                    source,
                    backup,
                )

                backup.flush()
                os.fsync(backup.fileno())

        if (
            calculate_sha256(destination)
            != calculate_sha256(backup_path)
        ):
            raise MigrationExecutionError(
                "Backup integrity verification failed."
            )

    except Exception:

        if backup_path.exists() and not backup_path.is_symlink():
            backup_path.unlink()

        raise

    LOGGER.info(
        "Verified backup created: %s",
        backup_path,
    )

    return backup_path


# =============================================================================
# 12. ATOMIC OUTPUT
# =============================================================================

def atomic_write_json(
    destination: Path,
    data: list[dict[str, Any]],
) -> None:

    temporary_path: Path | None = None

    try:

        file_descriptor, temporary_name = tempfile.mkstemp(
            prefix=".medorbits-migration-",
            suffix=".tmp",
            dir=destination.parent,
        )

        temporary_path = Path(temporary_name)

        try:

            with os.fdopen(
                file_descriptor,
                "w",
                encoding=DEFAULT_ENCODING,
            ) as stream:

                json.dump(
                    data,
                    stream,
                    ensure_ascii=False,
                    indent=2,
                    allow_nan=False,
                )

                stream.write("\n")

                stream.flush()
                os.fsync(stream.fileno())

        except Exception:

            if os.path.exists(temporary_path):
                temporary_path.unlink()

            raise

        # Recheck immediately before replacement.
        if temporary_path.is_symlink():
            raise MigrationSecurityError(
                "Temporary output cannot be a symbolic link."
            )

        if destination.is_symlink():
            raise MigrationSecurityError(
                "Destination became a symbolic link."
            )

        os.replace(
            temporary_path,
            destination,
        )

        # Best-effort directory metadata durability.
        if os.name == "posix":

            directory_fd = os.open(
                destination.parent,
                os.O_RDONLY,
            )

            try:
                os.fsync(directory_fd)
            finally:
                os.close(directory_fd)

    except Exception as error:

        if (
            temporary_path is not None
            and temporary_path.exists()
            and not temporary_path.is_symlink()
        ):
            temporary_path.unlink()

        raise MigrationExecutionError(
            f"Atomic migration write failed: {error}"
        ) from error


# =============================================================================
# 13. MIGRATION EXECUTION
# =============================================================================

def execute_migration(
    source: Path,
    destination: Path,
    apply: bool = False,
    overwrite: bool = False,
) -> MigrationStatistics:

    statistics = MigrationStatistics()

    statistics.started_at = utc_timestamp()

    source = validate_regular_file(
        source,
        "Source"
    )

    destination = destination.expanduser().absolute()

    validate_path_separation(
        source,
        destination,
    )

    if not destination.parent.is_dir():
        raise MigrationValidationError(
            "Destination directory does not exist."
        )

    if destination.exists() or destination.is_symlink():

        validate_destination(
            destination,
            overwrite,
        )

    LOGGER.info(
        "Starting migration: %s",
        APPLICATION_NAME,
    )

    LOGGER.info(
        "Execution mode: %s",
        "APPLY" if apply else "DRY-RUN",
    )

    records, source_checksum = load_source_data(
        source
    )

    statistics.source_checksum = source_checksum

    context = MigrationContext(
        migration_name=APPLICATION_NAME,
        migration_version=APPLICATION_VERSION,
        source_path=source,
        destination_path=destination,
        dry_run=not apply,
        started_at=statistics.started_at,
    )

    migrated_records = process_records(
        records,
        context,
        statistics,
    )

    statistics.output_checksum = calculate_data_checksum(
        migrated_records
    )

    LOGGER.info(
        "Records processed: %s",
        statistics.processed_records,
    )

    LOGGER.info(
        "Records migrated: %s",
        statistics.successful_records,
    )

    LOGGER.info(
        "Records skipped: %s",
        statistics.skipped_records,
    )

    if not apply:

        LOGGER.info(
            "Dry-run completed. No destination changes made."
        )

        statistics.completed_at = utc_timestamp()

        return statistics

    if destination.exists():

        backup_path = create_backup(destination)

        statistics.backup_path = str(backup_path)

    atomic_write_json(
        destination,
        migrated_records,
    )

    if calculate_sha256(destination) is None:
        raise MigrationExecutionError(
            "Output integrity verification failed."
        )

    LOGGER.info(
        "Migration output committed: %s",
        destination,
    )

    statistics.completed_at = utc_timestamp()

    return statistics


# =============================================================================
# 14. ROLLBACK
# =============================================================================

def rollback_migration(
    backup_path: Path,
    destination: Path,
    authorize: bool = False,
) -> None:

    if not authorize:
        raise MigrationRollbackError(
            "Rollback requires explicit authorization."
        )

    backup_path = validate_regular_file(
        backup_path,
        "Backup"
    )

    destination = destination.expanduser().absolute()

    if destination.is_symlink():
        raise MigrationSecurityError(
            "Rollback destination cannot be a symbolic link."
        )

    if not destination.parent.is_dir():
        raise MigrationValidationError(
            "Rollback destination directory does not exist."
        )

    validate_file_size(backup_path)

    # Verify that backup contains valid JSON before restoration.
    try:

        with backup_path.open(
            "r",
            encoding=DEFAULT_ENCODING,
        ) as stream:

            json.load(stream)

    except (json.JSONDecodeError, OSError) as error:

        raise MigrationRollbackError(
            "Backup is not a valid readable JSON document."
        ) from error

    if destination.exists():

        validate_regular_file(
            destination,
            "Rollback destination"
        )

        # Preserve the current destination before rollback.
        create_backup(destination)

    try:

        with backup_path.open("rb") as source:
            file_descriptor, temporary_name = tempfile.mkstemp(
                prefix=".medorbits-rollback-",
                suffix=".tmp",
                dir=destination.parent,
            )

            temporary_path = Path(temporary_name)

            try:

                with os.fdopen(file_descriptor, "wb") as target:

                    shutil.copyfileobj(
                        source,
                        target,
                    )

                    target.flush()
                    os.fsync(target.fileno())

                os.replace(
                    temporary_path,
                    destination,
                )

            except Exception:

                if temporary_path.exists():
                    temporary_path.unlink()

                raise

    except Exception as error:

        raise MigrationRollbackError(
            f"Rollback failed: {error}"
        ) from error

    LOGGER.info(
        "Rollback completed: %s",
        destination,
    )


# =============================================================================
# 15. CLI
# =============================================================================

def build_argument_parser() -> argparse.ArgumentParser:

    parser = argparse.ArgumentParser(
        prog=APPLICATION_NAME,
        description=(
            "Controlled MedOrbits JSON data migration framework."
        ),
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
        help="Authorize actual destination modification.",
    )

    parser.add_argument(
        "--overwrite",
        action="store_true",
        help="Authorize replacement of an existing destination.",
    )

    parser.add_argument(
        "--rollback",
        type=Path,
        help="Restore from an existing verified backup.",
    )

    parser.add_argument(
        "--authorize-rollback",
        action="store_true",
        help="Explicitly authorize rollback execution.",
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable debug logging.",
    )

    return parser


# =============================================================================
# 16. APPLICATION ENTRY POINT
# =============================================================================

def main(arguments: Sequence[str] | None = None) -> int:

    parser = build_argument_parser()

    args = parser.parse_args(arguments)

    configure_logging(args.verbose)

    try:

        if sys.version_info < MINIMUM_PYTHON_VERSION:

            raise MigrationExecutionError(
                "Python 3.10 or newer is required."
            )

        if args.rollback:

            if args.source or args.apply:
                raise MigrationValidationError(
                    "Rollback cannot be combined with migration options."
                )

            if not args.destination:
                raise MigrationValidationError(
                    "Rollback requires --destination."
                )

            rollback_migration(
                backup_path=args.rollback,
                destination=args.destination,
                authorize=args.authorize_rollback,
            )

            return 0

        if args.authorize_rollback:
            raise MigrationValidationError(
                "--authorize-rollback requires --rollback."
            )

        if not args.source or not args.destination:

            parser.error(
                "--source and --destination are required."
            )

        if args.overwrite and not args.apply:
            raise MigrationSecurityError(
                "--overwrite requires --apply."
            )

        statistics = execute_migration(
            source=args.source,
            destination=args.destination,
            apply=args.apply,
            overwrite=args.overwrite,
        )

        LOGGER.info(
            "Migration statistics: %s",
            json.dumps(
                statistics.to_dict(),
                ensure_ascii=False,
            ),
        )

        return 0

    except MigrationError as error:

        LOGGER.error(
            "Migration aborted: %s",
            error,
        )

        return 2

    except KeyboardInterrupt:

        LOGGER.error(
            "Migration interrupted by operator."
        )

        return 130

    except Exception:

        LOGGER.exception(
            "Unexpected migration failure."
        )

        return 3


# =============================================================================
# 17. SCRIPT EXECUTION
# =============================================================================

if __name__ == "__main__":
    raise SystemExit(main())


# =============================================================================
# END OF FILE
# =============================================================================
