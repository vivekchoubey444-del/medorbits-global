"""
===============================================================================
MEDORBITS GLOBAL
===============================================================================
Component       : Python Migration Framework
Directory       : python/scripts/migrations/
Filename        : __init__.py
Version         : 1.0.0
Classification  : INTERNAL
Policy          : Explicit Import / No Automatic Execution
Encoding        : UTF-8
Line Endings    : LF
Runtime         : Python >= 3.10
===============================================================================

01. PURPOSE
-----------
Initializes the MedOrbits migration package.

02. RESPONSIBILITIES
-------------------
- Establish the migration package namespace.
- Define migration framework metadata.
- Expose shared migration interfaces.
- Maintain migration policy constants.
- Support migration module discovery.
- Prevent implicit migration execution.

03. SECURITY POLICY
-------------------
- Importing this package must never execute a migration.
- Production migration authorization remains explicit.
- Python migration tooling remains independently managed.
- No filesystem modifications during package initialization.
- No external network operations.
- No implicit database connections.

04. PACKAGE STRUCTURE
---------------------
migrations/
    __init__.py
    templates/
        __init__.py
        migration_template.py
        data_migration_template.py

05. IMPLEMENTATION STATUS
-------------------------
Package initialization and metadata definitions are provided.
Individual migration implementations remain independently managed.

===============================================================================
"""

from __future__ import annotations

from typing import Final


# =============================================================================
# 01. PACKAGE METADATA
# =============================================================================

__package_name__: Final[str] = "medorbits-migrations"

__version__: Final[str] = "1.0.0"

__application__: Final[str] = "MedOrbits Global"

__component__: Final[str] = "Python Migration Framework"

__classification__: Final[str] = "INTERNAL"

__python_minimum__: Final[tuple[int, int]] = (3, 10)


# =============================================================================
# 02. PACKAGE POLICY
# =============================================================================

MIGRATION_POLICY: Final[dict[str, object]] = {
    "dry_run_default": True,
    "explicit_authorization_required": True,
    "backup_before_overwrite": True,
    "source_modification_allowed": False,
    "symbolic_links_allowed": False,
    "automatic_deletion_allowed": False,
    "automatic_execution_allowed": False,
    "rollback_authorization_required": True,
    "fail_closed": True,
}


# =============================================================================
# 03. SUPPORTED MIGRATION CATEGORIES
# =============================================================================

SUPPORTED_MIGRATION_TYPES: Final[tuple[str, ...]] = (
    "file",
    "directory",
    "configuration",
    "metadata",
    "structured-data",
    "repository-resource",
)


# =============================================================================
# 04. PACKAGE DIRECTORY METADATA
# =============================================================================

PACKAGE_STRUCTURE: Final[dict[str, str]] = {
    "root": "python/scripts/migrations",
    "templates": "python/scripts/migrations/templates",
    "general_template": (
        "python/scripts/migrations/templates/migration_template.py"
    ),
    "data_template": (
        "python/scripts/migrations/templates/data_migration_template.py"
    ),
}


# =============================================================================
# 05. FRAMEWORK VALIDATION
# =============================================================================

def is_python_version_supported() -> bool:
    """
    Check whether the running interpreter satisfies the minimum version.
    """

    import sys

    return sys.version_info >= _python_minimum__


def get_migration_policy() -> dict[str, object]:
    """
    Return a copy of the package migration policy.
    """

    return dict(MIGRATION_POLICY)


def get_supported_migration_types() -> tuple[str, ...]:
    """
    Return supported migration categories.
    """

    return SUPPORTED_MIGRATION_TYPES


def get_package_metadata() -> dict[str, object]:
    """
    Return migration package metadata.
    """

    return {
        "name": __package_name__,
        "version": __version__,
        "application": __application__,
        "component": __component__,
        "classification": __classification__,
        "python_minimum": __python_minimum__,
        "python_supported": is_python_version_supported(),
        "migration_types": SUPPORTED_MIGRATION_TYPES,
        "automatic_execution": False,
    }


# =============================================================================
# 06. PUBLIC INTERFACE
# =============================================================================

__all__ = (
    "__package_name__",
    "__version__",
    "__application__",
    "__component__",
    "__classification__",
    "__python_minimum__",
    "MIGRATION_POLICY",
    "SUPPORTED_MIGRATION_TYPES",
    "PACKAGE_STRUCTURE",
    "is_python_version_supported",
    "get_migration_policy",
    "get_supported_migration_types",
    "get_package_metadata",
)


# =============================================================================
# END OF FILE
# =============================================================================
