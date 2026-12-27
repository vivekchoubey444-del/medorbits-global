#!/usr/bin/env python3
"""
===============================================================================
MEDORBITS LOCAL AGENT
File: local-agent/tools/__init__.py
Version: 1.1.0

Purpose:
    Initialize and expose the Local Agent tools package.

Principles:
    - Explicit tool registration.
    - No automatic tool discovery.
    - No automatic tool execution.
    - No arbitrary command execution.
    - No automatic package installation.
    - Read-only operations by default.
    - Fail-closed registration.
    - Optional dependencies loaded only when required.
    - Thread-safe registry operations.
    - Deterministic tool listing.

Security:
    - Tool names follow a strict ASCII naming policy.
    - Tool metadata is validated before registration.
    - Duplicate registration is rejected by default.
    - Disabled tools cannot be registered.
    - Registration never executes a handler.
    - Registration does not grant filesystem or network permissions.
    - Tool implementations must independently validate all inputs.
    - Approval metadata is descriptive and is not an authorization system.

Runtime:
    Python 3.10+
    Standard library only.

===============================================================================
"""

from __future__ import annotations

from dataclasses import dataclass
from threading import RLock
from typing import Callable, Final


__version__: Final[str] = "1.1.0"

__all__ = [
    "__version__",
    "ToolDefinition",
    "ToolRegistry",
    "get_registry",
    "register_tool",
    "get_tool",
    "list_tools",
]


# =============================================================================
# CONSTANTS AND TYPES
# =============================================================================

ToolHandler = Callable[..., object]

_MAX_TOOL_NAME_LENGTH: Final[int] = 64

_ALLOWED_NAME_CHARACTERS: Final[frozenset[str]] = frozenset(
    "abcdefghijklmnopqrstuvwxyz"
    "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    "0123456789_-"
)


# =============================================================================
# VALIDATION
# =============================================================================

def _validate_tool_name(name: str) -> None:
    """
    Validate a tool name using a strict ASCII naming policy.

    Allowed:
        - ASCII letters
        - ASCII digits
        - Underscores
        - Hyphens

    The first character must be an ASCII letter or digit.
    """

    if not isinstance(name, str):
        raise TypeError("Tool name must be a string.")

    if not name:
        raise ValueError("Tool name cannot be empty.")

    if name != name.strip():
        raise ValueError("Tool name cannot contain surrounding whitespace.")

    if len(name) > _MAX_TOOL_NAME_LENGTH:
        raise ValueError(
            f"Tool name cannot exceed {_MAX_TOOL_NAME_LENGTH} characters."
        )

    if name[0] not in (
        "abcdefghijklmnopqrstuvwxyz"
        "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
        "0123456789"
    ):
        raise ValueError(
            "Tool name must begin with an ASCII letter or digit."
        )

    if any(character not in _ALLOWED_NAME_CHARACTERS for character in name):
        raise ValueError(
            "Tool name contains unsupported characters."
        )


def _validate_boolean(value: object, field_name: str) -> None:
    """Require an actual bool rather than a truthy or falsy value."""

    if not isinstance(value, bool):
        raise TypeError(f"{field_name} must be a boolean.")


# =============================================================================
# TOOL DEFINITION
# =============================================================================

@dataclass(frozen=True, slots=True)
class ToolDefinition:
    """
    Immutable metadata for an approved Local Agent tool.

    The handler is stored but never executed during registration.
    """

    name: str
    handler: ToolHandler
    description: str
    read_only: bool = True
    requires_approval: bool = True
    enabled: bool = True

    def __post_init__(self) -> None:
        _validate_tool_name(self.name)

        if not callable(self.handler):
            raise TypeError("Tool handler must be callable.")

        if not isinstance(self.description, str):
            raise TypeError("Tool description must be a string.")

        _validate_boolean(self.read_only, "read_only")
        _validate_boolean(
            self.requires_approval,
            "requires_approval",
        )
        _validate_boolean(self.enabled, "enabled")


# =============================================================================
# TOOL REGISTRY
# =============================================================================

class ToolRegistry:
    """
    Explicit, thread-safe registry for approved Local Agent tools.

    Registration and lookup operations are protected by an RLock.

    Importing this package never executes registered handlers.
    """

    def __init__(self) -> None:
        self._tools: dict[str, ToolDefinition] = {}
        self._lock = RLock()

    def register(
        self,
        definition: ToolDefinition,
        *,
        replace: bool = False,
    ) -> None:
        """
        Register a validated tool definition.

        Duplicate names are rejected unless replace=True is explicitly used.
        """

        if not isinstance(definition, ToolDefinition):
            raise TypeError(
                "Expected a ToolDefinition instance."
            )

        _validate_boolean(replace, "replace")

        if not definition.enabled:
            raise ValueError(
                f"Disabled tools cannot be registered: {definition.name}"
            )

        with self._lock:
            if definition.name in self._tools and not replace:
                raise ValueError(
                    f"Tool is already registered: {definition.name}"
                )

            self._tools[definition.name] = definition

    def get(self, name: str) -> ToolDefinition:
        """Retrieve a registered tool by its exact name."""

        _validate_tool_name(name)

        with self._lock:
            try:
                return self._tools[name]
            except KeyError as exc:
                raise KeyError(
                    f"Unknown or unregistered tool: {name}"
                ) from exc

    def list(self) -> tuple[ToolDefinition, ...]:
        """Return an immutable snapshot in deterministic name order."""

        with self._lock:
            return tuple(
                self._tools[name]
                for name in sorted(self._tools)
            )

    def contains(self, name: str) -> bool:
        """Return whether a valid tool name is registered."""

        _validate_tool_name(name)

        with self._lock:
            return name in self._tools

    def unregister(self, name: str) -> bool:
        """
        Remove a registered tool.

        This changes only the in-memory registry.
        It does not modify source files or external resources.
        """

        _validate_tool_name(name)

        with self._lock:
            if name not in self._tools:
                return False

            del self._tools[name]
            return True

    def clear(self) -> None:
        """Clear all registered tools from this registry."""

        with self._lock:
            self._tools.clear()

    @property
    def size(self) -> int:
        """Return the current number of registered tools."""

        with self._lock:
            return len(self._tools)


# =============================================================================
# DEFAULT REGISTRY
# =============================================================================

_REGISTRY: Final[ToolRegistry] = ToolRegistry()


def get_registry() -> ToolRegistry:
    """
    Return the package-level registry.

    The returned registry supports explicit registration and management.
    It does not expose the internal dictionary.
    """

    return _REGISTRY


# =============================================================================
# PUBLIC REGISTRATION API
# =============================================================================

def register_tool(
    name: str,
    handler: ToolHandler,
    *,
    description: str = "",
    read_only: bool = True,
    requires_approval: bool = True,
    enabled: bool = True,
    replace: bool = False,
) -> ToolDefinition:
    """
    Register an explicitly supplied tool handler.

    Registration does not:
        - Execute the handler.
        - Import additional tool modules.
        - Grant operating-system permissions.
        - Approve a future tool invocation.
    """

    _validate_boolean(replace, "replace")

    definition = ToolDefinition(
        name=name,
        handler=handler,
        description=description,
        read_only=read_only,
        requires_approval=requires_approval,
        enabled=enabled,
    )

    _REGISTRY.register(
        definition,
        replace=replace,
    )

    return definition


def get_tool(name: str) -> ToolDefinition:
    """Retrieve a registered tool definition."""

    return _REGISTRY.get(name)


def list_tools() -> tuple[ToolDefinition, ...]:
    """Return registered tools in deterministic name order."""

    return _REGISTRY.list()


# =============================================================================
# PACKAGE INITIALIZATION
# =============================================================================

# Intentionally no automatic:
#   - Tool discovery.
#   - Tool module imports.
#   - Tool registration.
#   - Handler execution.
#   - Command execution.
#   - Filesystem operations.
#   - Network operations.
#
# Application code must explicitly register approved tool definitions.
#
# END OF FILE
