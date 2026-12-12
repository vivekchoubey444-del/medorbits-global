“””MedOrbits tools package.

Reusable utilities for repository validation, reporting, data processing,
and safe automation.

Package policy:
    - Keep package imports lightweight.
    - Avoid filesystem, network, or subprocess side effects on import.
    - Do not expose secrets through logs or exception messages.
    - Keep optional dependencies optional.
    - Preserve backwards compatibility for documented public functions.
    - Expose approved public symbols through lazy imports.

Example:
    from medorbits_tools import __version__
    print(__version__)

    from medorbits_tools import validate_json_file
    result = validate_json_file(“data/colleges.json”)

Public API:
    Public functions are registered in ``_PUBLIC_API`` and imported only
    when accessed. Add entries after their corresponding implementations
    have been created and reviewed.
“””

from __future__ import annotations

from importlib import import_module
from typing import Any


__version__ = “1.0.0”
__author__ = “MedOrbits”
__license__ = “BSD-3-Clause”


# —————————————————————————
# Public API registry
# —————————————————————————
#
# Format:
#     “public_name”: (“relative_module_name”, “attribute_name”)
#
# Example:
#     “validate_json_file”: (“validation”, “validate_json_file”)
#
# Only register implemented and reviewed public functions.
# Do not register optional integrations unless their dependencies remain
# optional and their import behavior is safe.
# —————————————————————————

_PUBLIC_API: dict[str, tuple[str, str]] = {
    # Validation
    # “validate_json_file”: (“validation”, “validate_json_file”),

    # Reporting
    # “generate_report”: (“reporting”, “generate_report”),

    # Data processing
    # “load_json_data”: (“data_processing”, “load_json_data”),

    # Repository utilities
    # “check_repository”: (“repository”, “check_repository”),
}


# —————————————————————————
# Public package exports
# —————————————————————————

__all__ = [
    “__author__”,
    “__license__”,
    “__version__”,
    *_PUBLIC_API.keys(),
]


# —————————————————————————
# Lazy public API resolution
# —————————————————————————

def __getattr__(name: str) -> Any:
    “””Resolve registered public API symbols lazily.

    Modules are imported only when a registered public symbol is accessed.
    Successfully resolved symbols are cached in the package namespace.

    Args:
        name: Public symbol requested from the package.

    Returns:
        The resolved public object.

    Raises:
        AttributeError:
            If the requested symbol is not registered.

        ImportError:
            If the registered module does not expose the requested symbol.

        ModuleNotFoundError:
            If the registered module or one of its dependencies is missing.
    “””
    target = _PUBLIC_API.get(name)

    if target is None:
        raise AttributeError(
            f”module {__name__!r} has no attribute {name!r}”
        )

    module_name, attribute_name = target

    module = import_module(
        f”.{module_name}”,
        package=__name__,
    )

    try:
        value = getattr(module, attribute_name)
    except AttributeError as exc:
        raise ImportError(
            f”Registered public API symbol {name!r} “
            f”is not available in module {module_name!r}.”
        ) from exc

    # Cache successfully resolved public symbols.
    globals()[name] = value

    return value


# —————————————————————————
# Package introspection
# —————————————————————————

def __dir__() -> list[str]:
    “””Return package attributes, including lazy public exports.”””
    return sorted(set(globals()).union(__all__))
