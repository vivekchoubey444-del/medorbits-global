#!/usr/bin/env python3
"""
===============================================================================
MEDORBITS GLOBAL
===============================================================================
Component       : Migration Creation Management
Directory       : python/scripts/migrations/
Filename        : create_migration.py
Version         : 1.0.0
Classification  : INTERNAL
Policy          : Explicit Creation / No Overwrite / Fail-Closed
Encoding        : UTF-8
Line Endings    : LF
Runtime         : Python >= 3.10
Dependencies    : Python Standard Library
===============================================================================

01. PURPOSE
-----------
Create standardized migration modules using approved MedOrbits templates.

02. CAPABILITIES
----------------
- General migration creation.
- Structured-data migration creation.
- Unique migration identifiers.
- Migration metadata generation.
- Template integrity verification.
- Destination collision protection.
- Dry-run-first execution.
- Explicit creation authorization.
- Atomic file creation.
- SHA-256 output verification.

03. SECURITY
------------
- Template files must be regular files.
- Symbolic links are prohibited.
- Existing migration files cannot be overwritten.
- Migration directories must already exist.
- Source templates remain unchanged.
- No automatic migration execution.
- No external network access.

04. SUPPORTED TEMPLATES
-----------------------
migration_template.py
data_migration_template.py

05. IMPLEMENTATION RESPONSIBILITY
---------------------------------
Generated migration files require migration-specific implementation,
review and testing before production execution.

===============================================================================
"""

from __future__ import annotations

import argparse
import hashlib
import logging
import os
import re
import stat
import sys
import tempfile

from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Sequence


# =============================================================================
# 01. APPLICATION METADATA
# =============================================================================

APPLICATION_NAME = "medorbits-migration-creator"
APPLICATION_VERSION = "1.0.0"

MINIMUM_PYTHON_VERSION = (3, 10)

LOGGER_NAME = APPLICATION_NAME

LOG_FORMAT = (
    "%(asctime)s | %(levelname)s | "
    "%(name)s | %(message)s"
)


# =============================================================================
# 02. DIRECTORY CONFIGURATION
# =============================================================================

MODULE_DIRECTORY = Path(__file__).resolve().parent

TEMPLATE_DIRECTORY = (
    MODULE_DIRECTORY / "templates"
)

MIGRATION_DIRECTORY = MODULE_DIRECTORY

TEMPLATE_REGISTRY = {
    "general": "migration_template.py",
    "data": "data_migration_template.py",
}


# =============================================================================
# 03. CREATION POLICY
# =============================================================================

CREATION_POLICY = {
    "dry_run_default": True,
    "explicit_authorization_required": True,
    "overwrite_allowed": False,
    "symbolic_links_allowed": False,
    "automatic_execution_allowed": False,
    "template_modification_allowed": False,
    "fail_closed": True,
}


# =============================================================================
# 04. EXCEPTIONS
# =============================================================================

class MigrationCreationError(Exception):
    """Base migration creation exception."""


class MigrationCreationSecurityError(MigrationCreationError):
    """Creation security-policy violation."""


class MigrationCreationValidationError(MigrationCreationError):
    """Migration creation validation failure."""


class MigrationCreationExecutionError(MigrationCreationError):
    """Migration creation execution failure."""


# =============================================================================
# 05. DATA MODEL
# =============================================================================

@dataclass(frozen=True)
class MigrationSpecification:
    name: str
    version: str
    description: str
    migration_type: str
    created_at: str


@dataclass(frozen=True)
class CreationResult:
    migration_name: str
    migration_type: str
    destination: str
    template: str
    status: str
    sha256: str | None
    created_at: str


# =============================================================================
# 06. LOGGING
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
# 07. TIME UTILITIES
# =============================================================================

def utc_timestamp() -> str:
    return datetime.now(timezone.utc).isoformat()


def migration_timestamp() -> str:
    return datetime.now(
        timezone.utc
    ).strftime("%Y%m%dT%H%M%SZ")


# =============================================================================
# 08. MIGRATION NAME VALIDATION
# =============================================================================

def validate_migration_name(name: str) -> str:

    if not isinstance(name, str):
        raise MigrationCreationValidationError(
            "Migration name must be a string."
        )

    normalized = name.strip().lower()

    if not normalized:
        raise MigrationCreationValidationError(
            "Migration name cannot be empty."
        )

    if len(normalized) > 64:
        raise MigrationCreationValidationError(
            "Migration name cannot exceed 64 characters."
        )

    if not re.fullmatch(
        r"[a-z][a-z0-9_]*",
        normalized,
    ):
        raise MigrationCreationValidationError(
            "Migration name must start with a letter and "
            "contain only lowercase letters, numbers and underscores."
        )

    if normalized.startswith("_"):
        raise MigrationCreationValidationError(
            "Private migration names are prohibited."
        )

    reserved_names = {
        "init",
        "main",
        "test",
        "template",
        "migration",
        "backup",
        "create_migration",
    }

    if normalized in reserved_names:
        raise MigrationCreationValidationError(
            "Migration name is reserved."
        )

    return normalized


def validate_version(version: str) -> str:

    if not re.fullmatch(
        r"(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)",
        version,
    ):
        raise MigrationCreationValidationError(
            "Version must follow MAJOR.MINOR.PATCH format."
        )

    return version


# =============================================================================
# 09. TEMPLATE VALIDATION
# =============================================================================

def validate_template_directory() -> Path:

    if TEMPLATE_DIRECTORY.is_symlink():
        raise MigrationCreationSecurityError(
            "Template directory cannot be a symbolic link."
        )

    if not TEMPLATE_DIRECTORY.is_dir():
        raise MigrationCreationValidationError(
            "Migration template directory does not exist."
        )

    return TEMPLATE_DIRECTORY


def load_template(
    migration_type: str,
) -> tuple[Path, bytes]:

    if migration_type not in TEMPLATE_REGISTRY:
        raise MigrationCreationValidationError(
            f"Unsupported migration type: {migration_type}"
        )

    template_directory = validate_template_directory()

    template_name = TEMPLATE_REGISTRY[migration_type]

    template_path = template_directory / template_name

    if template_path.is_symlink():
        raise MigrationCreationSecurityError(
            "Template cannot be a symbolic link."
        )

    try:

        metadata = template_path.lstat()

    except OSError as error:

        raise MigrationCreationValidationError(
            f"Template is unavailable: {template_name}"
        ) from error

    if not stat.S_ISREG(metadata.st_mode):
        raise MigrationCreationSecurityError(
            "Template must be a regular file."
        )

    if metadata.st_size > 1024 * 1024:
        raise MigrationCreationValidationError(
            "Template exceeds maximum permitted size."
        )

    try:

        content = template_path.read_bytes()

    except OSError as error:

        raise MigrationCreationExecutionError(
            "Unable to read migration template."
        ) from error

    if not content:
        raise MigrationCreationValidationError(
            "Migration template is empty."
        )

    try:
        content.decode("utf-8")
    except UnicodeDecodeError as error:
        raise MigrationCreationValidationError(
            "Migration template must use UTF-8 encoding."
        ) from error

    return template_path, content


# =============================================================================
# 10. MIGRATION SPECIFICATION
# =============================================================================

def create_specification(
    name: str,
    version: str,
    description: str,
    migration_type: str,
) -> MigrationSpecification:

    validated_name = validate_migration_name(name)

    validated_version = validate_version(version)

    if not description or not description.strip():
        raise MigrationCreationValidationError(
            "Migration description cannot be empty."
        )

    if len(description) > 500:
        raise MigrationCreationValidationError(
            "Migration description cannot exceed 500 characters."
        )

    if any(ord(character) < 32 for character in description):
        raise MigrationCreationValidationError(
            "Migration description contains control characters."
        )

    if migration_type not in TEMPLATE_REGISTRY:
        raise MigrationCreationValidationError(
            "Unsupported migration type."
        )

    return MigrationSpecification(
        name=validated_name,
        version=validated_version,
        description=description.strip(),
        migration_type=migration_type,
        created_at=utc_timestamp(),
    )


# =============================================================================
# 11. MIGRATION DESTINATION
# =============================================================================

def build_destination(
    specification: MigrationSpecification,
    directory: Path,
) -> Path:

    directory = directory.expanduser().absolute()

    if directory.is_symlink():
        raise MigrationCreationSecurityError(
            "Migration directory cannot be a symbolic link."
        )

    if not directory.is_dir():
        raise MigrationCreationValidationError(
            "Migration directory must already exist."
        )

    filename = (
        f"{migration_timestamp()}_"
        f"{specification.name}.py"
    )

    destination = directory / filename

    if destination.parent != directory:
        raise MigrationCreationSecurityError(
            "Migration destination escaped its directory."
        )

    if destination.exists() or destination.is_symlink():
        raise MigrationCreationSecurityError(
            "Migration destination already exists."
        )

    return destination


# =============================================================================
# 12. MIGRATION METADATA
# =============================================================================

def build_migration_header(
    specification: MigrationSpecification,
) -> str:

    return f'''"""
===============================================================================
MEDORBITS GLOBAL
===============================================================================
Component       : Migration Execution
Filename        : {specification.name}.py
Version         : {specification.version}
Classification  : INTERNAL
Migration Type  : {specification.migration_type}
Created At      : {specification.created_at}
Encoding        : UTF-8
Line Endings    : LF
Runtime         : Python >= 3.10
===============================================================================

DESCRIPTION
-----------
{specification.description}

MIGRATION POLICY
----------------
- Dry-run before production execution.
- Explicit authorization required.
- Backup before destructive or replacement operations.
- Source integrity must be preserved.
- Validate destination after migration.
- Record migration results.
- Never silently ignore migration failures.

IMPLEMENTATION
--------------
Customize the generated migration logic before execution.

Generated migration modules are not automatically executed.

===============================================================================
"""
'''


# =============================================================================
# 13. SOURCE GENERATION
# =============================================================================

def generate_migration_source(
    specification: MigrationSpecification,
    template_content: bytes,
) -> bytes:

    template_text = template_content.decode("utf-8")

    header = build_migration_header(
        specification
    )

    generated = (
        header
        + "\n"
        + template_text
    )

    return generated.encode("utf-8")


# =============================================================================
# 14. ATOMIC MIGRATION CREATION
# =============================================================================

def create_migration_file(
    destination: Path,
    content: bytes,
) -> str:

    if destination.exists() or destination.is_symlink():
        raise MigrationCreationSecurityError(
            "Migration destination already exists."
        )

    if destination.parent.is_symlink():
        raise MigrationCreationSecurityError(
            "Migration parent cannot be a symbolic link."
        )

    temporary_path: Path | None = None

    try:

        file_descriptor, temporary_name = tempfile.mkstemp(
            prefix=".medorbits-migration-",
            suffix=".tmp",
            dir=destination.parent,
        )

        temporary_path = Path(temporary_name)

        with os.fdopen(
            file_descriptor,
            "wb",
        ) as stream:

            stream.write(content)
            stream.flush()
            os.fsync(stream.fileno())

        temporary_checksum = hashlib.sha256(
            temporary_path.read_bytes()
        ).hexdigest()

        expected_checksum = hashlib.sha256(
            content
        ).hexdigest()

        if temporary_checksum != expected_checksum:
            raise MigrationCreationExecutionError(
                "Generated migration integrity verification failed."
            )

        if destination.exists() or destination.is_symlink():
            raise MigrationCreationSecurityError(
                "Migration destination changed during creation."
            )

        # Atomic creation without replacing an existing file.
        # Hard-link creation fails if the destination already exists.
        os.link(
            temporary_path,
            destination,
            follow_symlinks=False,
        )

        temporary_path.unlink()

        return expected_checksum

    except Exception as error:

        if (
            temporary_path is not None
            and temporary_path.exists()
            and not temporary_path.is_symlink()
        ):
            temporary_path.unlink()

        if isinstance(
            error,
            MigrationCreationError,
        ):
            raise

        raise MigrationCreationExecutionError(
            f"Migration creation failed: {error}"
        ) from error


# =============================================================================
# 15. CREATION WORKFLOW
# =============================================================================

def execute_creation(
    name: str,
    version: str,
    description: str,
    migration_type: str,
    directory: Path,
    apply: bool = False,
) -> CreationResult:

    specification = create_specification(
        name=name,
        version=version,
        description=description,
        migration_type=migration_type,
    )

    template_path, template_content = load_template(
        migration_type
    )

    destination = build_destination(
        specification=specification,
        directory=directory,
    )

    generated_content = generate_migration_source(
        specification=specification,
        template_content=template_content,
    )

    if not apply:

        LOGGER.info(
            "DRY-RUN: Migration creation validated."
        )

        return CreationResult(
            migration_name=specification.name,
            migration_type=specification.migration_type,
            destination=str(destination),
            template=str(template_path),
            status="dry_run_completed",
            sha256=hashlib.sha256(
                generated_content
            ).hexdigest(),
            created_at=specification.created_at,
        )

    checksum = create_migration_file(
        destination=destination,
        content=generated_content,
    )

    LOGGER.info(
        "Migration created: %s",
        destination,
    )

    return CreationResult(
        migration_name=specification.name,
        migration_type=specification.migration_type,
        destination=str(destination),
        template=str(template_path),
        status="created",
        sha256=checksum,
        created_at=specification.created_at,
    )


# =============================================================================
# 16. COMMAND-LINE INTERFACE
# =============================================================================

def build_parser() -> argparse.ArgumentParser:

    parser = argparse.ArgumentParser(
        prog=APPLICATION_NAME,
        description=(
            "Create standardized MedOrbits migration modules."
        ),
    )

    parser.add_argument(
        "--name",
        required=True,
        help="Migration name.",
    )

    parser.add_argument(
        "--version",
        default="1.0.0",
        help="Migration version.",
    )

    parser.add_argument(
        "--description",
        required=True,
        help="Migration description.",
    )

    parser.add_argument(
        "--type",
        dest="migration_type",
        choices=("general", "data"),
        default="general",
        help="Migration template type.",
    )

    parser.add_argument(
        "--directory",
        type=Path,
        default=MIGRATION_DIRECTORY,
        help="Existing migration destination directory.",
    )

    parser.add_argument(
        "--apply",
        action="store_true",
        help="Authorize actual migration file creation.",
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable debug logging.",
    )

    return parser


# =============================================================================
# 17. APPLICATION ENTRY POINT
# =============================================================================

def main(
    arguments: Sequence[str] | None = None,
) -> int:

    parser = build_parser()

    args = parser.parse_args(arguments)

    configure_logging(args.verbose)

    try:

        if sys.version_info < (3, 10):
            raise MigrationCreationExecutionError(
                "Python 3.10 or newer is required."
            )

        result = execute_creation(
            name=args.name,
            version=args.version,
            description=args.description,
            migration_type=args.migration_type,
            directory=args.directory,
            apply=args.apply,
        )

        LOGGER.info(
            "Creation result: %s",
            result,
        )

        return 0

    except MigrationCreationError as error:

        LOGGER.error(
            "Migration creation aborted: %s",
            error,
        )

        return 2

    except KeyboardInterrupt:

        LOGGER.error(
            "Migration creation interrupted."
        )

        return 130

    except Exception:

        LOGGER.exception(
            "Unexpected migration creation failure."
        )

        return 3


# =============================================================================
# 18. SCRIPT EXECUTION
# =============================================================================

if __name__ == "__main__":
    raise SystemExit(main())


# =============================================================================
# END OF FILE
# =============================================================================
