# -*- coding: utf-8 -*-
"""
===============================================================================
MEDORBITS GLOBAL
PYTHON SCRIPTS PACKAGE INITIALIZATION
===============================================================================

Organization       : MedOrbits Global
Application        : MedOrbits
Component          : Python Engineering and Operations
Directory          : python/scripts/
Filename           : __init__.py
Package            : medorbits-python-scripts
Version            : 3.0.0
Python Requirement : >=3.12
Classification     : INTERNAL / PROPRIETARY
Policy             : CONTROLLED_PACKAGE_DISCOVERY_AND_IMPORT
Encoding           : UTF-8
Line Endings       : LF

===============================================================================
1. PURPOSE
===============================================================================

Provide a centralized, governed Python package interface for MedOrbits
operational and engineering scripts.

The package organizes:

    - Operational status
    - Automation
    - HTML processing
    - Maintenance
    - Database migrations
    - Reporting
    - Repository management
    - Validation
    - Auditing
    - Diagnostics
    - AI operations
    - Backup management
    - Data processing
    - Deployment support

===============================================================================
2. DIRECTORY AND DISCOVERY POLICY
===============================================================================

- Only registered operational directories are discoverable.
- Directory discovery does not import Python modules.
- Symbolic-link directories are not accepted.
- Non-importable directory names remain discoverable as directories.
- Private and internal implementation directories are not automatically
  exposed as operational modules.
- The .medorbits-local-agent directory is not registered or accessed.

===============================================================================
3. IMPORT GOVERNANCE
===============================================================================

- No automatic module imports.
- No automatic script execution.
- Module imports require an explicit dotted module path.
- Imports are restricted to registered, importable package directories.
- Import targets must resolve inside the package directory.
- Symbolic-link module paths are rejected.
- Importing a trusted module may execute its top-level Python code.
- Import permission does not imply operational authorization.

===============================================================================
4. SECURITY AND EXECUTION POLICY
===============================================================================

This initializer does not:

    - Open database connections.
    - Load environment variables or credentials.
    - Perform network operations.
    - Modify application files.
    - Change filesystem permissions.
    - Start background workers.
    - Schedule jobs.
    - Execute maintenance commands.

Governance metadata describes package-level policy. It does not replace
operational controls implemented by individual modules.

===============================================================================
5. CHANGE HISTORY
===============================================================================

3.0.0 - Enterprise package governance upgrade.
        Added controlled module resolution, importable-directory discovery,
        path containment checks, symbolic-link protection and expanded
        package introspection.

2.0.0 - Original centralized package registry and import interface.

===============================================================================
END OF FILE HEADER
===============================================================================
"""

from __future__ import annotations

import importlib
import sys

from pathlib import Path
from types import ModuleType
from typing import Final


# =============================================================================
# 1. PACKAGE METADATA
# =============================================================================

__title__: Final[str] = "MedOrbits Python Scripts"

__package_name__: Final[str] = "scripts"

__application__: Final[str] = "MedOrbits"

__organization__: Final[str] = "MedOrbits Global"

__version__: Final[str] = "3.0.0"

__description__: Final[str] = (
    "Centralized operational and engineering scripts for MedOrbits."
)

__author__: Final[str] = "MedOrbits Global"

__license__: Final[str] = "Proprietary"

__classification__: Final[str] = "INTERNAL"

__python_requires__: Final[str] = ">=3.12"

__encoding__: Final[str] = "UTF-8"

__line_endings__: Final[str] = "LF"


# =============================================================================
# 2. PYTHON RUNTIME COMPATIBILITY
# =============================================================================

_MINIMUM_PYTHON: Final[tuple[int, int]] = (3, 12)

if sys.version_info < _MINIMUM_PYTHON:
    raise RuntimeError(
        "MedOrbits Python Scripts requires Python 3.12 or newer. "
        f"Detected Python {sys.version_info.major}."
        f"{sys.version_info.minor}."
    )


# =============================================================================
# 3. PACKAGE DIRECTORY
# =============================================================================

_PACKAGE_DIRECTORY: Final[Path] = Path(__file__).resolve().parent

__package_directory__: Final[str] = str(_PACKAGE_DIRECTORY)


# =============================================================================
# 4. OPERATIONAL DIRECTORY REGISTRY
# =============================================================================

__directory_groups__: Final[tuple[str, ...]] = (
    "Status",
    "automation",
    "html-pages",
    "maintenance",
    "migrations",
    "reporting",
    "repository",
    "validators",
    "auditing",
    "diagnostics",
    "ai",
    "backup",
    "data",
    "deployment",
)


# =============================================================================
# 5. IMPORTABLE DIRECTORY REGISTRY
# =============================================================================

# Only directories with valid Python identifier names can be imported
# using standard dotted Python module notation.
#
# html-pages is intentionally excluded because its hyphen makes it
# unsuitable as a standard dotted module component.

__importable_directory_groups__: Final[tuple[str, ...]] = tuple(
    directory
    for directory in __directory_groups__
    if directory.isidentifier()
    and not directory.startswith("_")
)


# =============================================================================
# 6. PACKAGE CAPABILITIES
# =============================================================================

__capabilities__: Final[tuple[str, ...]] = (
    "automation",
    "html_processing",
    "maintenance",
    "database_migrations",
    "reporting",
    "repository_management",
    "validation",
    "auditing",
    "diagnostics",
    "ai_operations",
    "backup_management",
    "data_processing",
    "deployment_support",
)


# =============================================================================
# 7. EXECUTION GOVERNANCE
# =============================================================================

__package_governance__: Final[dict[str, bool]] = {
    "automatic_execution": False,
    "automatic_module_import": False,
    "automatic_database_connection": False,
    "automatic_credential_loading": False,
    "automatic_filesystem_modification": False,
    "implicit_network_access": False,
    "implicit_background_execution": False,
    "implicit_job_scheduling": False,
    "explicit_module_import": True,
    "registered_directory_discovery": True,
    "module_path_validation": True,
    "package_path_containment": True,
    "symbolic_link_rejection": True,
    "controlled_module_discovery": True,
}


# =============================================================================
# 8. DIRECTORY REGISTRY VALIDATION
# =============================================================================

def _is_registered_directory(directory_name: str) -> bool:
    """
    Check whether a directory belongs to the approved registry.

    This function performs no imports and makes no filesystem changes.
    """

    return directory_name in __directory_groups__


def _is_importable_directory(directory_name: str) -> bool:
    """
    Check whether a registered directory is a valid dotted module root.
    """

    return directory_name in __importable_directory_groups__


def _resolve_registered_directory(directory_name: str) -> Path:
    """
    Resolve an approved operational directory.

    Raises:
        ValueError:
            If the directory is not registered or is unsafe.
    """

    if not isinstance(directory_name, str):
        raise TypeError("directory_name must be a string.")

    if not _is_registered_directory(directory_name):
        raise ValueError(
            f"Unregistered operational directory: {directory_name}"
        )

    directory_path = _PACKAGE_DIRECTORY / directory_name

    if directory_path.is_symlink():
        raise ValueError(
            f"Symbolic-link directories are not permitted: {directory_name}"
        )

    resolved_path = directory_path.resolve()

    try:
        resolved_path.relative_to(_PACKAGE_DIRECTORY)
    except ValueError as error:
        raise ValueError(
            "Operational directory resolves outside the package."
        ) from error

    return resolved_path


# =============================================================================
# 9. DIRECTORY DISCOVERY
# =============================================================================

def get_available_modules() -> tuple[str, ...]:
    """
    Return registered operational directories that currently exist.

    Despite the legacy function name, this returns directory names,
    not imported Python module objects.

    No module imports or script execution occur.

    Returns:
        Tuple of existing registered directory names.
    """

    available: list[str] = []

    for directory_name in __directory_groups__:
        try:
            directory_path = _resolve_registered_directory(
                directory_name
            )
        except (TypeError, ValueError, OSError):
            continue

        if directory_path.is_dir():
            available.append(directory_name)

    return tuple(available)


def get_importable_modules() -> tuple[str, ...]:
    """
    Return available directories suitable for standard dotted imports.

    A directory is included only if:

        1. It is registered.
        2. It exists.
        3. It is a real directory.
        4. Its name is a valid Python identifier.
        5. It is not a symbolic link.

    This function does not import any module.
    """

    available = set(get_available_modules())

    return tuple(
        directory
        for directory in __importable_directory_groups__
        if directory in available
    )


# =============================================================================
# 10. MODULE PATH VALIDATION
# =============================================================================

def _validate_module_path(module_path: str) -> tuple[str, ...]:
    """
    Validate an explicitly supplied dotted module path.

    Examples:
        maintenance.example
        automation.example
        validators.schema_verification

    Rejected:
        ../maintenance.example
        maintenance/../example
        maintenance..example
        maintenance._internal
        html-pages.example
        maintenance.__init__

    Returns:
        Validated module path components.
    """

    if not isinstance(module_path, str):
        raise TypeError("module_path must be a string.")

    normalized_path = module_path.strip()

    if not normalized_path:
        raise ValueError("module_path cannot be empty.")

    if "/" in normalized_path or "\\" in normalized_path:
        raise ValueError(
            "Filesystem separators are not allowed in module paths."
        )

    parts = tuple(normalized_path.split("."))

    if not parts:
        raise ValueError("Module path contains no components.")

    for part in parts:
        if not part:
            raise ValueError(
                "Module path contains an empty component."
            )

        if not part.isidentifier():
            raise ValueError(
                f"Invalid Python module identifier: {part}"
            )

        if part.startswith("_"):
            raise ValueError(
                "Private module components are not permitted."
            )

    if not _is_importable_directory(parts[0]):
        raise ValueError(
            "Module root is not an approved importable directory: "
            f"{parts[0]}"
        )

    return parts


# =============================================================================
# 11. MODULE FILE RESOLUTION
# =============================================================================

def _resolve_module_file(
    parts: tuple[str, ...],
) -> Path:
    """
    Resolve an explicitly requested module to its expected source file.

    Both ordinary modules and package __init__.py files are supported.

    Symbolic-link components are rejected.
    """

    current = _resolve_registered_directory(parts[0])

    if not current.is_dir():
        raise ValueError(
            f"Registered module directory is unavailable: {parts[0]}"
        )

    for component in parts[1:]:
        current = current / component

        if current.is_symlink():
            raise ValueError(
                f"Symbolic-link module path rejected: {current}"
            )

    module_file = current.with_suffix(".py")

    package_file = current / "__init__.py"

    if module_file.is_file() and not module_file.is_symlink():
        target = module_file
    elif package_file.is_file() and not package_file.is_symlink():
        target = package_file
    else:
        raise ImportError(
            "Requested module does not resolve to a Python module "
            f"or package: {'.'.join(parts)}"
        )

    resolved_target = target.resolve()

    try:
        resolved_target.relative_to(_PACKAGE_DIRECTORY)
    except ValueError as error:
        raise ValueError(
            "Module target resolves outside the approved package."
        ) from error

    return resolved_target


# =============================================================================
# 12. CONTROLLED MODULE IMPORT
# =============================================================================

def import_script_module(module_path: str) -> ModuleType:
    """
    Import an explicitly requested module from an approved directory.

    Args:
        module_path:
            Dotted module path relative to this package.

            Examples:
                automation.example
                maintenance.example
                validators.schema_verification

    Returns:
        Imported Python module.

    Raises:
        TypeError:
            If module_path is not a string.

        ValueError:
            If the path is invalid, private, unregistered or unsafe.

        ImportError:
            If the module cannot be imported.

    Security:
        Importing a Python module can execute its top-level code.
        Only trusted application modules should be imported.

        This function does not execute a script's main() function
        automatically.
    """

    parts = _validate_module_path(module_path)

    _resolve_module_file(parts)

    qualified_name = (
        f"{__name__}.{'.'.join(parts)}"
    )

    return importlib.import_module(qualified_name)


# =============================================================================
# 13. PACKAGE INFORMATION
# =============================================================================

def get_package_info() -> dict[str, object]:
    """
    Return structured package metadata and directory information.

    Directory discovery is performed without importing operational
    modules or executing scripts.

    Returns:
        Dictionary containing package identity, version, directory
        registry, available directories, capabilities and governance.
    """

    available_directories = get_available_modules()

    importable_directories = get_importable_modules()

    return {
        "title": __title__,
        "package_name": __package_name__,
        "application": __application__,
        "organization": __organization__,
        "version": __version__,
        "description": __description__,
        "author": __author__,
        "license": __license__,
        "classification": __classification__,
        "python_requires": __python_requires__,
        "encoding": __encoding__,
        "line_endings": __line_endings__,
        "directory": __package_directory__,
        "registered_directories": __directory_groups__,
        "importable_directories": __importable_directory_groups__,
        "available_directories": available_directories,
        "available_importable_directories": importable_directories,
        "capabilities": __capabilities__,
        "governance": dict(__package_governance__),
    }


# =============================================================================
# 14. PACKAGE HEALTH AND REGISTRY VALIDATION
# =============================================================================

def validate_package_registry() -> dict[str, object]:
    """
    Validate the registered operational directory structure.

    This is a read-only check.

    It does not:
        - Import modules.
        - Execute scripts.
        - Create missing directories.
        - Modify existing directories.
        - Change permissions.

    Returns:
        Structured validation results.
    """

    results: list[dict[str, object]] = []

    for directory_name in __directory_groups__:
        item: dict[str, object] = {
            "name": directory_name,
            "registered": True,
            "importable_name": _is_importable_directory(
                directory_name
            ),
            "exists": False,
            "is_directory": False,
            "is_symlink": False,
            "status": "unavailable",
        }

        directory_path = _PACKAGE_DIRECTORY / directory_name

        item["is_symlink"] = directory_path.is_symlink()

        if directory_path.is_symlink():
            item["status"] = "rejected_symlink"
            results.append(item)
            continue

        if directory_path.exists():
            item["exists"] = True
            item["is_directory"] = directory_path.is_dir()

            if directory_path.is_dir():
                item["status"] = "available"
            else:
                item["status"] = "not_a_directory"

        results.append(item)

    available_count = sum(
        1
        for item in results
        if item["status"] == "available"
    )

    rejected_count = sum(
        1
        for item in results
        if item["status"] == "rejected_symlink"
    )

    return {
        "package": __package_name__,
        "version": __version__,
        "timestamp_utc": __import__("datetime").datetime.now(
            __import__("datetime").timezone.utc
        ).isoformat(),
        "registered_count": len(__directory_groups__),
        "available_count": available_count,
        "rejected_count": rejected_count,
        "valid": rejected_count == 0,
        "directories": results,
    }


# =============================================================================
# 15. PUBLIC PACKAGE INTERFACE
# =============================================================================

__all__: Final[list[str]] = [
    # Package metadata
    "__title__",
    "__package_name__",
    "__application__",
    "__organization__",
    "__version__",
    "__description__",
    "__author__",
    "__license__",
    "__classification__",
    "__python_requires__",
    "__encoding__",
    "__line_endings__",
    "__package_directory__",

    # Directory registry
    "__directory_groups__",
    "__importable_directory_groups__",

    # Capabilities and governance
    "__capabilities__",
    "__package_governance__",

    # Public package functions
    "get_available_modules",
    "get_importable_modules",
    "import_script_module",
    "get_package_info",
    "validate_package_registry",
]


# =============================================================================
# 16. INITIALIZATION POLICY
# =============================================================================

# Intentionally no operational initialization.
#
# Importing this package:
#   - Does not discover modules automatically.
#   - Does not import operational scripts.
#   - Does not connect to databases.
#   - Does not load credentials.
#   - Does not access the network.
#   - Does not modify the filesystem.
#
# Consumers must explicitly call the public functions above.


# =============================================================================
# END OF FILE
# =============================================================================
