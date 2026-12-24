“””
MEDORBITS PYTHON SCRIPTS PACKAGE
================================

Application:
    MedOrbits

Directory:
    python/scripts/

Purpose:
    Centralized operational and engineering scripts for automation,
    maintenance, migrations, reporting, validation, diagnostics,
    auditing, AI operations, backup, data processing and deployment.

Runtime:
    Python 3.12+

Package Version:
    2.0.0

Governance:
    - No automatic script execution.
    - No automatic database connections.
    - No automatic credential loading.
    - No implicit filesystem modifications.
    - Explicit module imports only.
    - Controlled operational execution.
“””

from __future__ import annotations

from importlib import import_module
from pathlib import Path
from types import ModuleType
from typing import Final


# ============================================================
# PACKAGE METADATA
# ============================================================

__title__: Final[str] = “MedOrbits Python Scripts”

__package_name__: Final[str] = “scripts”

__application__: Final[str] = “MedOrbits”

__version__: Final[str] = “2.0.0”

__description__: Final[str] = (
    “Centralized operational and engineering scripts for MedOrbits.”
)

__author__: Final[str] = “MedOrbits”

__license__: Final[str] = “Proprietary”

__python_requires__: Final[str] = “>=3.12”


# ============================================================
# PACKAGE DIRECTORY
# ============================================================

_PACKAGE_DIRECTORY: Final[Path] = Path(__file__).resolve().parent


# ============================================================
# OPERATIONAL DIRECTORY REGISTRY
# ============================================================

__directory_groups__: Final[tuple[str, ...]] = (
    “Status”,
    “automation”,
    “html-pages”,
    “maintenance”,
    “migrations”,
    “reporting”,
    “repository”,
    “validators”,
    “auditing”,
    “diagnostics”,
    “ai”,
    “backup”,
    “data”,
    “deployment”,
)


# ============================================================
# PACKAGE CAPABILITIES
# ============================================================

__capabilities__: Final[tuple[str, ...]] = (
    “automation”,
    “html_processing”,
    “maintenance”,
    “database_migrations”,
    “reporting”,
    “repository_management”,
    “validation”,
    “auditing”,
    “diagnostics”,
    “ai_operations”,
    “backup_management”,
    “data_processing”,
    “deployment_support”,
)


# ============================================================
# EXECUTION GOVERNANCE
# ============================================================

__package_governance__: Final[dict[str, bool]] = {
    “automatic_execution”: False,
    “automatic_database_connection”: False,
    “automatic_credential_loading”: False,
    “automatic_filesystem_modification”: False,
    “implicit_network_access”: False,
    “explicit_module_import”: True,
    “controlled_module_discovery”: True,
}


# ============================================================
# DIRECTORY DISCOVERY
# ============================================================

def get_available_modules() -> tuple[str, ...]:
    “””
    Return registered operational directories that exist.

    This function performs filesystem discovery only.
    It does not import modules or execute scripts.

    Returns:
        Tuple containing existing registered directory names.
    “””
    available: list[str] = []

    for directory_name in __directory_groups__:
        directory_path = _PACKAGE_DIRECTORY / directory_name

        if directory_path.is_dir():
            available.append(directory_name)

    return tuple(available)


# ============================================================
# IMPORTABLE MODULE VALIDATION
# ============================================================

def import_script_module(module_path: str) -> ModuleType:
    “””
    Import an explicitly requested module from an approved
    operational directory.

    Args:
        module_path:
            Dotted module path relative to this package.

            Example:
                “automation.example”

    Returns:
        Imported Python module.

    Raises:
        TypeError:
            If module_path is not a string.

        ValueError:
            If the module path is invalid or outside the
            approved operational directories.

        ImportError:
            If the requested module cannot be imported.

    Security:
        Importing a Python module may execute its top-level code.
        Only trusted application modules should be imported.
    “””
    if not isinstance(module_path, str):
        raise TypeError(“module_path must be a string.”)

    normalized_path = module_path.strip()

    if not normalized_path:
        raise ValueError(“module_path cannot be empty.”)

    parts = normalized_path.split(“.”)

    if any(
        not part.isidentifier() or part.startswith(“_”)
        for part in parts
    ):
        raise ValueError(
            “Module path must contain valid Python identifiers.”
        )

    available_directories = set(get_available_modules())

    module_root = parts[0]

    if module_root not in available_directories:
        raise ValueError(
            f”Module directory is not registered or unavailable: “
            f”{module_root}”
        )

    if “-“ in module_root:
        raise ValueError(
            f”Directory ‘{module_root}’ is not directly importable “
            “as a standard Python package name.”
        )

    qualified_name = f”{__name__}.{normalized_path}”

    return import_module(qualified_name)


# ============================================================
# PACKAGE INFORMATION
# ============================================================

def get_package_info() -> dict[str, object]:
    “””
    Return package metadata and operational directory information.

    No operational scripts are imported or executed.
    “””
    return {
        “title”: __title__,
        “package_name”: __package_name__,
        “application”: __application__,
        “version”: __version__,
        “description”: __description__,
        “author”: __author__,
        “license”: __license__,
        “python_requires”: __python_requires__,
        “directory”: str(_PACKAGE_DIRECTORY),
        “registered_directories”: __directory_groups__,
        “available_directories”: get_available_modules(),
        “capabilities”: __capabilities__,
        “governance”: dict(__package_governance__),
    }


# ============================================================
# PUBLIC PACKAGE INTERFACE
# ============================================================

__all__: Final[list[str]] = [
    “__title__”,
    “__package_name__”,
    “__application__”,
    “__version__”,
    “__description__”,
    “__author__”,
    “__license__”,
    “__python_requires__”,
    “__directory_groups__”,
    “__capabilities__”,
    “__package_governance__”,
    “get_available_modules”,
    “import_script_module”,
    “get_package_info”,
]
