#!/usr/bin/env python3
# =============================================================================
# MEDORBITS GLOBAL
# Component : Python Migration Infrastructure
# Directory : /python/scripts/migrations/
# Filename  : rollback.py
# Version   : 2.0.0
# Policy    : Explicit Authorization / Backup Verification / Fail Closed
# Class     : Internal Operational Tool
# Encoding  : UTF-8
# Line Ends : LF
# =============================================================================
#
# 01. PURPOSE
#     Restore a migration destination from a previously created backup.
#
# 02. RESPONSIBILITIES
#     - Validate backup and destination paths.
#     - Reject symbolic links and special files.
#     - Verify backup integrity using SHA-256.
#     - Require explicit rollback authorization.
#     - Require interactive confirmation before replacement.
#     - Restore using an atomic filesystem operation.
#     - Verify the restored destination checksum.
#     - Produce a rollback execution report.
#
# 03. SECURITY POLICY
#     - No automatic rollback.
#     - No network access.
#     - No migration script execution.
#     - No source backup modification.
#     - No implicit destination overwrite.
#     - No symbolic-link traversal.
#     - Fail closed on validation errors.
#
# 04. IMPLEMENTATION RESPONSIBILITY
#     This module owns the rollback operation. It does not determine whether
#     a migration should be rolled back or whether the backup contains the
#     correct business data.
#
# =============================================================================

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

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


# =============================================================================
# 05. APPLICATION METADATA
# =============================================================================

APPLICATION_NAME = "medorbits-migration-rollback"
APPLICATION_VERSION = "2.0.0"

MINIMUM_PYTHON_VERSION = (3, 10)

MAX_BACKUP_SIZE = 1024 * 1024 * 1024

TEMP_PREFIX = ".medorbits-rollback-"

LOGGER = logging.getLogger(APPLICATION_NAME)


# =============================================================================
# 06. EXCEPTIONS
# =============================================================================

class RollbackError(Exception):
    """Base rollback exception."""


class RollbackSecurityError(RollbackError):
    """Raised when rollback security validation fails."""


class BackupIntegrityError(RollbackError):
    """Raised when backup integrity cannot be verified."""


class RollbackAuthorizationError(RollbackError):
    """Raised when explicit authorization is missing."""


class RollbackExecutionError(RollbackError):
    """Raised when restoration fails."""


# =============================================================================
# 07. DATA STRUCTURES
# =============================================================================

@dataclass(frozen=True)
class RollbackOptions:
    backup: Path
    destination: Path
    authorized: bool
    confirmation_required: bool = True
    expected_checksum: str | None = None
    force_non_interactive: bool = False


@dataclass(frozen=True)
class RollbackResult:
    application: str
    version: str
    status: str
    backup_path: str
    destination_path: str
    backup_checksum: str
    restored_checksum: str
    backup_size_bytes: int
    executed_at: str
    backup_preserved: bool
    destination_restored: bool


# =============================================================================
# 08. LOGGING
# =============================================================================

def configure_logging(verbose: bool = False) -> None:
    """Configure console logging."""

    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)s | %(levelname)s | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )


# =============================================================================
# 09. PATH VALIDATION
# =============================================================================

def reject_symlink_components(path: Path) -> None:
    """
    Reject symbolic links in existing path components.

    This reduces accidental traversal but cannot prevent all filesystem
    races. Run rollback operations in a trusted, access-controlled directory.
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
            raise RollbackSecurityError(
                f"Symbolic link detected: {current}"
            )


def require_regular_file(
    path: Path,
    label: str,
    *,
    must_exist: bool = True,
) -> None:
    """Validate that a path identifies a regular file."""

    reject_symlink_components(path)

    try:
        metadata = path.lstat()

    except FileNotFoundError:
        if must_exist:
            raise RollbackSecurityError(
                f"{label} does not exist: {path}"
            )
        return

    except OSError as exc:
        raise RollbackSecurityError(
            f"Unable to inspect {label}: {exc}"
        ) from exc

    if not stat.S_ISREG(metadata.st_mode):
        raise RollbackSecurityError(
            f"{label} must be a regular file: {path}"
        )


def validate_path_separation(
    backup: Path,
    destination: Path,
) -> None:
    """Ensure backup and destination are different filesystem objects."""

    backup = backup.absolute()
    destination = destination.absolute()

    if backup == destination:
        raise RollbackSecurityError(
            "Backup and destination cannot be the same path."
        )

    if backup.exists() and destination.exists():
        try:
            if os.path.samefile(backup, destination):
                raise RollbackSecurityError(
                    "Backup and destination refer to the same file."
                )
        except OSError as exc:
            raise RollbackSecurityError(
                f"Unable to compare backup and destination: {exc}"
            ) from exc

    if not destination.parent.is_dir():
        raise RollbackSecurityError(
            "Destination parent directory does not exist: "
            f"{destination.parent}"
        )

    reject_symlink_components(backup)
    reject_symlink_components(destination)


# =============================================================================
# 10. CHECKSUM UTILITIES
# =============================================================================

def calculate_sha256(path: Path) -> str:
    """Calculate SHA-256 for a file."""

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


def validate_checksum_format(checksum: str) -> None:
    """Validate a SHA-256 hexadecimal checksum."""

    if len(checksum) != 64:
        raise BackupIntegrityError(
            "Expected checksum must contain 64 hexadecimal characters."
        )

    if any(character not in "0123456789abcdefABCDEF" for character in checksum):
        raise BackupIntegrityError(
            "Expected checksum contains invalid characters."
        )


# =============================================================================
# 11. BACKUP INSPECTION
# =============================================================================

def inspect_backup(
    backup: Path,
    expected_checksum: str | None = None,
) -> tuple[str, int]:

    require_regular_file(
        backup,
        "Backup",
    )

    metadata = backup.stat()

    if metadata.st_size > MAX_BACKUP_SIZE:
        raise BackupIntegrityError(
            "Backup exceeds the maximum permitted size."
        )

    if not os.access(backup, os.R_OK):
        raise BackupIntegrityError(
            "Backup is not readable."
        )

    checksum_before = calculate_sha256(backup)

    if expected_checksum is not None:
        validate_checksum_format(expected_checksum)

        if checksum_before.lower() != expected_checksum.lower():
            raise BackupIntegrityError(
                "Backup checksum does not match the supplied expected checksum."
            )

    checksum_after = calculate_sha256(backup)

    if checksum_before != checksum_after:
        raise BackupIntegrityError(
            "Backup changed during integrity verification."
        )

    LOGGER.info(
        "Backup integrity verified: %s",
        backup,
    )

    return checksum_before, metadata.st_size


# =============================================================================
# 12. BACKUP CONTENT VALIDATION
# =============================================================================

def validate_backup_content(
    backup: Path,
    expected_checksum: str,
) -> bytes:
    """
    Read and verify the backup content before restoration.

    The backup is read into memory so the restored bytes can be checked
    against the same checksum after the atomic write.
    """

    try:
        with backup.open("rb") as stream:
            content = stream.read(MAX_BACKUP_SIZE + 1)

    except OSError as exc:
        raise BackupIntegrityError(
            f"Unable to read backup: {exc}"
        ) from exc

    if len(content) > MAX_BACKUP_SIZE:
        raise BackupIntegrityError(
            "Backup exceeds the maximum permitted size."
        )

    actual_checksum = calculate_bytes_sha256(content)

    if actual_checksum != expected_checksum:
        raise BackupIntegrityError(
            "Backup content checksum verification failed."
        )

    return content


# =============================================================================
# 13. USER AUTHORIZATION
# =============================================================================

def require_authorization(authorized: bool) -> None:
    """Require explicit command-line authorization."""

    if not authorized:
        raise RollbackAuthorizationError(
            "Rollback is not authorized. Supply --authorize-rollback."
        )


def confirm_rollback(
    backup: Path,
    destination: Path,
    *,
    required: bool,
    force_non_interactive: bool,
) -> None:
    """Require explicit interactive confirmation."""

    if not required:
        return

    if force_non_interactive:
        raise RollbackAuthorizationError(
            "Interactive confirmation cannot be bypassed by this utility."
        )

    if not sys.stdin.isatty():
        raise RollbackAuthorizationError(
            "Interactive terminal required for rollback confirmation."
        )

    print()
    print("MEDORBITS GLOBAL - ROLLBACK CONFIRMATION")
    print("-" * 60)
    print(f"Backup      : {backup}")
    print(f"Destination : {destination}")
    print("-" * 60)
    print("The destination will be replaced by the backup contents.")
    print("The backup file itself will not be modified.")
    print()

    confirmation = input(
        "Type RESTORE to authorize this operation: "
    )

    if confirmation != "RESTORE":
        raise RollbackAuthorizationError(
            "Rollback confirmation was not accepted."
        )


# =============================================================================
# 14. ATOMIC RESTORATION
# =============================================================================

def atomic_restore(
    destination: Path,
    content: bytes,
    *,
    expected_checksum: str,
) -> None:
    """
    Atomically restore destination from verified backup bytes.

    Existing destination replacement is performed only after the caller
    has completed authorization and confirmation.
    """

    reject_symlink_components(destination)

    if not destination.parent.is_dir():
        raise RollbackSecurityError(
            "Destination parent directory is unavailable."
        )

    if destination.exists():
        require_regular_file(
            destination,
            "Existing destination",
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

        temporary_checksum = calculate_sha256(
            temporary_path
        )

        if temporary_checksum != expected_checksum:
            raise RollbackExecutionError(
                "Temporary restoration checksum verification failed."
            )

        reject_symlink_components(destination)

        if destination.exists():
            require_regular_file(
                destination,
                "Destination",
            )

        os.replace(
            temporary_path,
            destination,
        )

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

        restored_checksum = calculate_sha256(
            destination
        )

        if restored_checksum != expected_checksum:
            raise RollbackExecutionError(
                "Restored destination checksum does not match the backup."
            )

    except OSError as exc:
        raise RollbackExecutionError(
            f"Atomic restoration failed: {exc}"
        ) from exc

    finally:
        if temporary_path is not None:
            try:
                temporary_path.unlink(missing_ok=True)
            except OSError:
                LOGGER.warning(
                    "Unable to remove temporary restoration file: %s",
                    temporary_path,
                )


# =============================================================================
# 15. ROLLBACK EXECUTION
# =============================================================================

def execute_rollback(
    options: RollbackOptions,
) -> RollbackResult:
    """Perform an authorized and verified rollback."""

    backup = options.backup.absolute()
    destination = options.destination.absolute()

    require_authorization(
        options.authorized
    )

    validate_path_separation(
        backup,
        destination,
    )

    backup_checksum, backup_size = inspect_backup(
        backup,
        expected_checksum=options.expected_checksum,
    )

    backup_content = validate_backup_content(
        backup,
        backup_checksum,
    )

    confirm_rollback(
        backup,
        destination,
        required=options.confirmation_required,
        force_non_interactive=options.force_non_interactive,
    )

    # Re-check the backup immediately before writing.
    current_backup_checksum = calculate_sha256(
        backup
    )

    if current_backup_checksum != backup_checksum:
        raise BackupIntegrityError(
            "Backup changed after authorization confirmation."
        )

    LOGGER.info(
        "Starting rollback restoration."
    )

    atomic_restore(
        destination,
        backup_content,
        expected_checksum=backup_checksum,
    )

    restored_checksum = calculate_sha256(
        destination
    )

    if restored_checksum != backup_checksum:
        raise RollbackExecutionError(
            "Final destination verification failed."
        )

    LOGGER.info(
        "Rollback completed successfully."
    )

    return RollbackResult(
        application=APPLICATION_NAME,
        version=APPLICATION_VERSION,
        status="SUCCESS",
        backup_path=str(backup),
        destination_path=str(destination),
        backup_checksum=backup_checksum,
        restored_checksum=restored_checksum,
        backup_size_bytes=backup_size,
        executed_at=datetime.now(
            timezone.utc
        ).isoformat(),
        backup_preserved=True,
        destination_restored=True,
    )


# =============================================================================
# 16. REPORTING
# =============================================================================

def print_rollback_report(
    result: RollbackResult,
    *,
    output_format: str,
) -> None:
    """Display rollback execution results."""

    if output_format == "json":
        print(
            json.dumps(
                asdict(result),
                indent=2,
                ensure_ascii=False,
            )
        )
        return

    print()
    print("=" * 72)
    print("MEDORBITS GLOBAL | ROLLBACK EXECUTION REPORT")
    print("=" * 72)

    print(f"Application          : {result.application}")
    print(f"Version              : {result.version}")
    print(f"Status               : {result.status}")
    print(f"Executed at          : {result.executed_at}")
    print(f"Backup               : {result.backup_path}")
    print(f"Destination          : {result.destination_path}")
    print(f"Backup size          : {result.backup_size_bytes} bytes")
    print(f"Backup SHA-256       : {result.backup_checksum}")
    print(f"Restored SHA-256     : {result.restored_checksum}")
    print(f"Backup preserved     : {result.backup_preserved}")
    print(f"Destination restored : {result.destination_restored}")

    print("=" * 72)


# =============================================================================
# 17. COMMAND-LINE INTERFACE
# =============================================================================

def build_argument_parser() -> argparse.ArgumentParser:
    """Build rollback command-line arguments."""

    parser = argparse.ArgumentParser(
        prog="rollback.py",
        description=(
            "Authorized and checksum-verified MedOrbits migration rollback."
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        "--backup",
        type=Path,
        required=True,
        help="Verified backup file to restore.",
    )

    parser.add_argument(
        "--destination",
        type=Path,
        required=True,
        help="Destination file to restore.",
    )

    parser.add_argument(
        "--authorize-rollback",
        action="store_true",
        help="Explicitly authorize rollback execution.",
    )

    parser.add_argument(
        "--expected-checksum",
        type=str,
        help="Optional expected SHA-256 checksum for the backup.",
    )

    parser.add_argument(
        "--format",
        choices=("text", "json"),
        default="text",
        help="Execution report format.",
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
# 18. MAIN ENTRY POINT
# =============================================================================

def main(argv: list[str] | None = None) -> int:
    """Run the rollback utility."""

    parser = build_argument_parser()

    arguments = parser.parse_args(argv)

    configure_logging(
        arguments.verbose
    )

    if sys.version_info < MINIMUM_PYTHON_VERSION:
        LOGGER.error(
            "Python 3.10 or newer is required."
        )
        return 2

    try:
        options = RollbackOptions(
            backup=arguments.backup,
            destination=arguments.destination,
            authorized=arguments.authorize_rollback,
            confirmation_required=True,
            expected_checksum=arguments.expected_checksum,
        )

        result = execute_rollback(
            options
        )

        print_rollback_report(
            result,
            output_format=arguments.format,
        )

        return 0

    except KeyboardInterrupt:
        LOGGER.error(
            "Rollback interrupted by user."
        )
        return 130

    except RollbackAuthorizationError as exc:
        LOGGER.error(
            "Authorization rejected: %s",
            exc,
        )
        return 2

    except BackupIntegrityError as exc:
        LOGGER.error(
            "Backup integrity failure: %s",
            exc,
        )
        return 3

    except RollbackSecurityError as exc:
        LOGGER.error(
            "Security validation failure: %s",
            exc,
        )
        return 3

    except RollbackExecutionError as exc:
        LOGGER.error(
            "Rollback execution failure: %s",
            exc,
        )
        return 3

    except RollbackError as exc:
        LOGGER.error(
            "Rollback failed: %s",
            exc,
        )
        return 3

    except OSError as exc:
        LOGGER.error(
            "Filesystem error: %s",
            exc,
        )
        return 3

    except Exception:
        LOGGER.exception(
            "Unexpected rollback failure."
        )
        return 3


# =============================================================================
# 19. SCRIPT EXECUTION
# =============================================================================

if __name__ == "__main__":
    raise SystemExit(main())


# =============================================================================
# END OF FILE
# =============================================================================
