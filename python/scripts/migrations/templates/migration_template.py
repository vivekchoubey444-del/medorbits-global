#!/usr/bin/env python3
"""
===============================================================================
MEDORBITS GLOBAL
===============================================================================
Component       : Migration Framework
Directory       : python/scripts/migrations/templates/
Filename        : migration_template.py
Version         : 1.0.0
Classification  : INTERNAL
Policy          : Fail-Closed / Dry-Run-First / Explicit Authorization
Encoding        : UTF-8
Line Endings    : LF
Runtime         : Python >= 3.10
Dependencies    : Python Standard Library
===============================================================================

01. PURPOSE
-----------
Provides a reusable foundation for controlled migration operations across
MedOrbits Global project components.

02. SUPPORTED MIGRATION TYPES
-----------------------------
- File migration
- Directory migration
- Configuration migration
- Structured-data migration
- Repository-resource migration
- Metadata migration

03. EXECUTION POLICY
--------------------
- Dry-run is the default execution mode.
- Actual modifications require explicit authorization.
- Existing destinations cannot be overwritten implicitly.
- Backups are required before replacing existing files.
- Source resources are read-only.
- Symbolic links are rejected.
- Failed migrations must not be reported as successful.
- Rollback requires explicit authorization.

04. SECURITY
------------
- Validate resource types and paths.
- Reject unsafe filesystem operations.
- Prevent source/destination identity conflicts.
- Preserve existing destination data.
- Verify copied-file integrity.
- Avoid automatic deletion.
- Use atomic replacement where supported.

05. IMPLEMENTATION RESPONSIBILITY
---------------------------------
Customize the migration hooks for the actual migration requirements.
Do not execute this template directly as a production migration without
defining and reviewing the migration-specific operations.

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

APPLICATION_NAME = "medorbits-migration"
APPLICATION_VERSION = "1.0.0"

MINIMUM_PYTHON_VERSION = (3, 10)

MAX_RESOURCE_SIZE = 100 * 1024 * 1024

LOGGER_NAME = APPLICATION_NAME

LOG_FORMAT = (
    "%(asctime)s | %(levelname)s | "
    "%(name)s | %(message)s"
)


# =============================================================================
# 02. MIGRATION POLICY
# =============================================================================

MIGRATION_POLICY = {
    "dry_run_default": True,
    "explicit_authorization_required": True,
    "backup_before_overwrite": True,
    "source_modification_allowed": False,
    "symbolic_links_allowed": False,
    "overwrite_default": False,
    "automatic_deletion_allowed": False,
    "rollback_authorization_required": True,
    "fail_closed": True,
}


# =============================================================================
# 03. EXCEPTIONS
# =============================================================================

class MigrationError(Exception):
    """Base migration exception."""


class MigrationSecurityError(MigrationError):
    """Security-policy violation."""


class MigrationValidationError(MigrationError):
    """Migration validation failure."""


class MigrationExecutionError(MigrationError):
    """Migration execution failure."""


class MigrationRollbackError(MigrationError):
    """Migration rollback failure."""


# =============================================================================
# 04. DATA MODELS
# =============================================================================

@dataclass(frozen=True)
class MigrationDefinition:
    name: str
    version: str
    description: str
    migration_type: str


@dataclass(frozen=True)
class MigrationContext:
    definition: MigrationDefinition
    source: Path | None
    destination: Path | None
    dry_run: bool
    started_at: str


@dataclass
class MigrationResult:
    migration_name: str
    migration_version: str

    status: str = "pending"

    total_resources: int = 0
    successful_resources: int = 0
    failed_resources: int = 0
    skipped_resources: int = 0

    source_checksum: str | None = None
    destination_checksum: str | None = None

    backup_path: str | None = None

    started_at: str | None = None
    completed_at: str | None = None

    errors: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "migration_name": self.migration_name,
            "migration_version": self.migration_version,
            "status": self.status,
            "total_resources": self.total_resources,
            "successful_resources": self.successful_resources,
            "failed_resources": self.failed_resources,
            "skipped_resources": self.skipped_resources,
            "source_checksum": self.source_checksum,
            "destination_checksum": self.destination_checksum,
            "backup_path": self.backup_path,
            "started_at": self.started_at,
            "completed_at": self.completed_at,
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


def calculate_sha256(file_path: Path) -> str:

    digest = hashlib.sha256()

    try:

        with file_path.open("rb") as stream:

            while chunk := stream.read(1024 * 1024):
                digest.update(chunk)

    except OSError as error:

        raise MigrationExecutionError(
            f"Unable to calculate checksum: {file_path}"
        ) from error

    return digest.hexdigest()


def validate_regular_file(
    file_path: Path,
    label: str,
) -> Path:

    file_path = file_path.expanduser().absolute()

    if file_path.is_symlink():
        raise MigrationSecurityError(
            f"{label} cannot be a symbolic link."
        )

    try:
        metadata = file_path.lstat()

    except OSError as error:
        raise MigrationValidationError(
            f"Unable to inspect {label}: {file_path}"
        ) from error

    if not stat.S_ISREG(metadata.st_mode):
        raise MigrationSecurityError(
            f"{label} must be a regular file."
        )

    if metadata.st_size > MAX_RESOURCE_SIZE:
        raise MigrationValidationError(
            f"{label} exceeds maximum resource size."
        )

    return file_path


def validate_directory(
    directory: Path,
    label: str,
) -> Path:

    directory = directory.expanduser().absolute()

    if directory.is_symlink():
        raise MigrationSecurityError(
            f"{label} cannot be a symbolic link."
        )

    if not directory.exists() or not directory.is_dir():
        raise MigrationValidationError(
            f"{label} must be an existing directory."
        )

    return directory


def validate_resource_separation(
    source: Path,
    destination: Path,
) -> None:

    if source.resolve() == destination.resolve():
        raise MigrationSecurityError(
            "Source and destination cannot be identical."
        )

    if source.is_dir():

        if destination.resolve().is_relative_to(source.resolve()):
            raise MigrationSecurityError(
                "Destination cannot be inside the source directory."
            )


# =============================================================================
# 07. RESOURCE DISCOVERY
# =============================================================================

def discover_resources(
    source: Path,
    recursive: bool = False,
) -> list[Path]:

    source = validate_directory(
        source,
        "Source directory",
    )

    resources = []

    iterator = source.rglob("*") if recursive else source.iterdir()

    for item in iterator:

        if item.is_symlink():
            raise MigrationSecurityError(
                f"Symbolic link discovered: {item}"
            )

        if item.is_file():

            validate_regular_file(
                item,
                "Migration resource",
            )

            resources.append(item)

        elif item.is_dir() and not recursive:
            continue

        elif not item.is_dir():
            raise MigrationSecurityError(
                f"Unsupported resource type: {item}"
            )

    return sorted(resources)


# =============================================================================
# 08. MIGRATION HOOKS
# =============================================================================

def validate_source(
    context: MigrationContext,
) -> bool:
    """
    CUSTOMIZE:
    Validate source resource availability and compatibility.
    """

    return True


def prepare_migration(
    context: MigrationContext,
) -> None:
    """
    CUSTOMIZE:
    Perform non-destructive migration preparation.
    """

    return None


def transform_resource(
    source: Path,
    destination: Path,
    context: MigrationContext,
) -> None:
    """
    CUSTOMIZE:
    Implement the actual resource transformation.

    Default implementation performs a file copy.

    For specialized migrations, replace this hook with the appropriate
    conversion, parsing, normalization or transformation operation.
    """

    if not source.is_file():
        raise MigrationValidationError(
            "Default transformation only supports regular files."
        )

    destination.parent.mkdir(
        parents=False,
        exist_ok=True,
    )

    shutil.copyfile(
        source,
        destination,
    )


def validate_destination(
    destination: Path,
    context: MigrationContext,
) -> bool:
    """
    CUSTOMIZE:
    Verify destination compatibility after transformation.
    """

    return destination.is_file()


def finalize_migration(
    context: MigrationContext,
    result: MigrationResult,
) -> None:
    """
    CUSTOMIZE:
    Implement optional non-destructive post-migration operations.
    """

    return None


# =============================================================================
# 09. BACKUP MANAGEMENT
# =============================================================================

def create_backup(
    destination: Path,
) -> Path:

    destination = validate_regular_file(
        destination,
        "Existing destination",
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

        if calculate_sha256(destination) != calculate_sha256(backup_path):
            raise MigrationExecutionError(
                "Backup integrity verification failed."
            )

    except Exception:

        if backup_path.exists() and not backup_path.is_symlink():
            backup_path.unlink()

        raise

    return backup_path


# =============================================================================
# 10. ATOMIC FILE OPERATIONS
# =============================================================================

def atomic_copy(
    source: Path,
    destination: Path,
) -> None:

    source = validate_regular_file(
        source,
        "Copy source",
    )

    destination = destination.expanduser().absolute()

    if destination.is_symlink():
        raise MigrationSecurityError(
            "Destination cannot be a symbolic link."
        )

    if not destination.parent.is_dir():
        raise MigrationValidationError(
            "Destination parent directory does not exist."
        )

    temporary_path = None

    try:

        file_descriptor, temporary_name = tempfile.mkstemp(
            prefix=".medorbits-migration-",
            suffix=".tmp",
            dir=destination.parent,
        )

        temporary_path = Path(temporary_name)

        with os.fdopen(file_descriptor, "wb") as target:

            with source.open("rb") as origin:
                shutil.copyfileobj(origin, target)

            target.flush()
            os.fsync(target.fileno())

        if calculate_sha256(source) != calculate_sha256(temporary_path):
            raise MigrationExecutionError(
                "Copied resource integrity verification failed."
            )

        if destination.is_symlink():
            raise MigrationSecurityError(
                "Destination became a symbolic link."
            )

        os.replace(
            temporary_path,
            destination,
        )

    except Exception as error:

        if (
            temporary_path is not None
            and temporary_path.exists()
            and not temporary_path.is_symlink()
        ):
            temporary_path.unlink()

        raise MigrationExecutionError(
            f"Atomic copy failed: {error}"
        ) from error


# =============================================================================
# 11. MIGRATION EXECUTION
# =============================================================================

def execute_migration(
    source: Path,
    destination: Path,
    definition: MigrationDefinition,
    apply: bool = False,
    overwrite: bool = False,
) -> MigrationResult:

    result = MigrationResult(
        migration_name=definition.name,
        migration_version=definition.version,
    )

    result.started_at = utc_timestamp()

    source = source.expanduser().absolute()
    destination = destination.expanduser().absolute()

    if not source.exists() or source.is_symlink():
        raise MigrationSecurityError(
            "Source must exist and cannot be a symbolic link."
        )

    if not source.is_file():
        raise MigrationValidationError(
            "This default migration executor requires a file source."
        )

    validate_regular_file(
        source,
        "Source",
    )

    if not destination.parent.is_dir():
        raise MigrationValidationError(
            "Destination parent directory must exist."
        )

    if destination.is_symlink():
        raise MigrationSecurityError(
            "Destination cannot be a symbolic link."
        )

    validate_resource_separation(
        source,
        destination,
    )

    if destination.exists():

        validate_regular_file(
            destination,
            "Destination",
        )

        if not overwrite:
            raise MigrationSecurityError(
                "Destination exists. Explicit overwrite authorization required."
            )

        if not apply:
            raise MigrationSecurityError(
                "Overwrite cannot be requested during dry-run."
            )

    context = MigrationContext(
        definition=definition,
        source=source,
        destination=destination,
        dry_run=not apply,
        started_at=result.started_at,
    )

    try:

        LOGGER.info(
            "Migration started: %s",
            definition.name,
        )

        if not validate_source(context):
            raise MigrationValidationError(
                "Source validation failed."
            )

        prepare_migration(context)

        result.total_resources = 1
        result.source_checksum = calculate_sha256(source)

        if not apply:

            result.status = "dry_run_completed"

            result.successful_resources = 1

            LOGGER.info(
                "Dry-run completed. No destination changes made."
            )

        else:

            if destination.exists():

                backup_path = create_backup(destination)

                result.backup_path = str(backup_path)

            transform_resource(
                source,
                destination,
                context,
            )

            if not validate_destination(destination, context):
                raise MigrationValidationError(
                    "Destination validation failed."
                )

            result.destination_checksum = calculate_sha256(
                destination
            )

            result.successful_resources = 1
            result.status = "completed"

            finalize_migration(
                context,
                result,
            )

        result.completed_at = utc_timestamp()

        LOGGER.info(
            "Migration status: %s",
            result.status,
        )

        return result

    except Exception as error:

        result.status = "failed"
        result.failed_resources += 1

        result.errors.append(
            f"{type(error).__name__}: {error}"
        )

        result.completed_at = utc_timestamp()

        LOGGER.error(
            "Migration failed: %s",
            error,
        )

        raise


# =============================================================================
# 12. ROLLBACK
# =============================================================================

def rollback_migration(
    backup: Path,
    destination: Path,
    authorize: bool = False,
) -> None:

    if not authorize:
        raise MigrationRollbackError(
            "Explicit rollback authorization is required."
        )

    backup = validate_regular_file(
        backup,
        "Backup",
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

    # Verify backup integrity as a readable resource.
    calculate_sha256(backup)

    # Preserve the current destination before restoration.
    if destination.exists():
        create_backup(destination)

    atomic_copy(
        backup,
        destination,
    )

    LOGGER.info(
        "Rollback completed: %s",
        destination,
    )


# =============================================================================
# 13. MIGRATION REPORT
# =============================================================================

def write_migration_report(
    result: MigrationResult,
    report_path: Path,
    apply: bool = False,
) -> None:

    report_path = report_path.expanduser().absolute()

    if report_path.is_symlink():
        raise MigrationSecurityError(
            "Report path cannot be a symbolic link."
        )

    if report_path.exists():
        raise MigrationSecurityError(
            "Report already exists. Automatic overwrite is prohibited."
        )

    if not report_path.parent.is_dir():
        raise MigrationValidationError(
            "Report directory does not exist."
        )

    report_data = {
        "application": APPLICATION_NAME,
        "version": APPLICATION_VERSION,
        "generated_at": utc_timestamp(),
        "execution_mode": "apply" if apply else "dry_run",
        "result": result.to_dict(),
    }

    file_descriptor, temporary_name = tempfile.mkstemp(
        prefix=".medorbits-report-",
        suffix=".tmp",
        dir=report_path.parent,
    )

    temporary_path = Path(temporary_name)

    try:

        with os.fdopen(
            file_descriptor,
            "w",
            encoding="utf-8",
        ) as stream:

            json.dump(
                report_data,
                stream,
                indent=2,
                ensure_ascii=False,
                allow_nan=False,
            )

            stream.write("\n")
            stream.flush()
            os.fsync(stream.fileno())

        if report_path.exists() or report_path.is_symlink():
            raise MigrationSecurityError(
                "Report destination changed during creation."
            )

        os.replace(
            temporary_path,
            report_path,
        )

    except Exception:

        if temporary_path.exists():
            temporary_path.unlink()

        raise


# =============================================================================
# 14. COMMAND-LINE INTERFACE
# =============================================================================

def build_parser() -> argparse.ArgumentParser:

    parser = argparse.ArgumentParser(
        prog=APPLICATION_NAME,
        description="MedOrbits controlled migration framework.",
    )

    parser.add_argument(
        "--source",
        type=Path,
        help="Source resource.",
    )

    parser.add_argument(
        "--destination",
        type=Path,
        help="Destination resource.",
    )

    parser.add_argument(
        "--name",
        default="custom-migration",
        help="Migration identifier.",
    )

    parser.add_argument(
        "--version",
        default="1.0.0",
        help="Migration version.",
    )

    parser.add_argument(
        "--description",
        default="Custom MedOrbits migration.",
        help="Migration description.",
    )

    parser.add_argument(
        "--type",
        dest="migration_type",
        choices=[
            "file",
            "configuration",
            "metadata",
            "structured-data",
            "repository-resource",
        ],
        default="file",
        help="Migration resource category.",
    )

    parser.add_argument(
        "--apply",
        action="store_true",
        help="Authorize destination modifications.",
    )

    parser.add_argument(
        "--overwrite",
        action="store_true",
        help="Authorize replacement of an existing destination.",
    )

    parser.add_argument(
        "--rollback",
        type=Path,
        help="Backup file used for rollback.",
    )

    parser.add_argument(
        "--authorize-rollback",
        action="store_true",
        help="Explicitly authorize rollback.",
    )

    parser.add_argument(
        "--report",
        type=Path,
        help="Optional migration report destination.",
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable debug logging.",
    )

    return parser


# =============================================================================
# 15. MAIN
# =============================================================================

def main(
    arguments: Sequence[str] | None = None,
) -> int:

    parser = build_parser()

    args = parser.parse_args(arguments)

    configure_logging(args.verbose)

    try:

        if sys.version_info < MINIMUM_PYTHON_VERSION:
            raise MigrationExecutionError(
                "Python 3.10 or newer is required."
            )

        if args.rollback:

            if args.source or args.apply or args.overwrite:
                raise MigrationValidationError(
                    "Rollback cannot be combined with migration execution."
                )

            if not args.destination:
                raise MigrationValidationError(
                    "Rollback requires --destination."
                )

            rollback_migration(
                backup=args.rollback,
                destination=args.destination,
                authorize=args.authorize_rollback,
            )

            return 0

        if args.authorize_rollback:
            raise MigrationValidationError(
                "--authorize-rollback requires --rollback."
            )

        if args.overwrite and not args.apply:
            raise MigrationSecurityError(
                "--overwrite requires --apply."
            )

        if not args.source or not args.destination:
            parser.error(
                "--source and --destination are required."
            )

        definition = MigrationDefinition(
            name=args.name,
            version=args.version,
            description=args.description,
            migration_type=args.migration_type,
        )

        result = execute_migration(
            source=args.source,
            destination=args.destination,
            definition=definition,
            apply=args.apply,
            overwrite=args.overwrite,
        )

        if args.report:

            write_migration_report(
                result=result,
                report_path=args.report,
                apply=args.apply,
            )

        LOGGER.info(
            "Migration result: %s",
            json.dumps(
                result.to_dict(),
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
            "Migration interrupted."
        )

        return 130

    except Exception:

        LOGGER.exception(
            "Unexpected migration failure."
        )

        return 3


# =============================================================================
# 16. ENTRY POINT
# =============================================================================

if __name__ == "__main__":
    raise SystemExit(main())


# =============================================================================
# END OF FILE
# =============================================================================
