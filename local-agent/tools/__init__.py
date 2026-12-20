#!/usr/bin/env python3

# =============================================================================
# MEDORBITS LOCAL AGENT
# File: local-agent/tools/__init__.py
# Version: 1.0.0
#
# Purpose:
#     Initialize the Local Agent tools package.
#
# Principles:
#     - Explicit tool registration.
#     - No automatic tool execution.
#     - No arbitrary command execution.
#     - No automatic package installation.
#     - Read-only operations by default.
#     - Fail-closed tool registration.
#     - Optional dependencies loaded only when required.
#
# Security:
#     Tool implementations must validate all inputs independently.
#     Registration does not grant filesystem or network permissions.
# =============================================================================

from __future__ import annotations

from dataclasses import dataclass
from typing import Callable, Final, Mapping


__version__: Final[str] = “1.0.0”

__all__ = [
    “__version__”,
    “ToolDefinition”,
    “ToolRegistry”,
    “get_registry”,
    “register_tool”,
    “get_tool”,
    “list_tools”,
]


# =============================================================================
# TOOL DEFINITION
# =============================================================================

ToolHandler = Callable[..., object]


@dataclass(frozen=True, slots=True)
class ToolDefinition:
    “””Immutable metadata for an approved Local Agent tool.”””

    name: str
    handler: ToolHandler
    description: str
    read_only: bool = True
    requires_approval: bool = True
    enabled: bool = True

    def __post_init__(self) -> None:
        if not self.name or not self.name.strip():
            raise ValueError(“Tool name cannot be empty.”)

        if not self.name.replace(“_”, “”).replace(“-“, “”).isalnum():
            raise ValueError(“Tool name contains unsupported characters.”)

        if not callable(self.handler):
            raise TypeError(“Tool handler must be callable.”)

        if not isinstance(self.description, str):
            raise TypeError(“Tool description must be a string.”)


# =============================================================================
# TOOL REGISTRY
# =============================================================================

class ToolRegistry:
    “””
    Explicit registry for approved Local Agent tools.

    Tools are registered by application code.
    Importing this package never executes registered handlers.
    “””

    def __init__(self) -> None:
        self._tools: dict[str, ToolDefinition] = {}

    def register(
        self,
        definition: ToolDefinition,
        *,
        replace: bool = False,
    ) -> None:
        if not isinstance(definition, ToolDefinition):
            raise TypeError(“Expected a ToolDefinition instance.”)

        if not definition.enabled:
            raise ValueError(
                f”Disabled tools cannot be registered: {definition.name}”
            )

        if definition.name in self._tools and not replace:
            raise ValueError(
                f”Tool is already registered: {definition.name}”
            )

        self._tools[definition.name] = definition

    def get(self, name: str) -> ToolDefinition:
        if not isinstance(name, str) or not name.strip():
            raise ValueError(“A valid tool name is required.”)

        try:
            return self._tools[name]
        except KeyError as exc:
            raise KeyError(
                f”Unknown or unregistered tool: {name}”
            ) from exc

    def list(self) -> tuple[ToolDefinition, ...]:
        return tuple(
            self._tools[name]
            for name in sorted(self._tools)
        )

    def contains(self, name: str) -> bool:
        return name in self._tools

    def unregister(self, name: str) -> bool:
        “””
        Remove a registered tool.

        This changes only the in-memory registry. It does not modify
        source files or external resources.
        “””

        if name not in self._tools:
            return False

        del self._tools[name]
        return True

    def clear(self) -> None:
        “””Clear all registered tools from this registry.”””

        self._tools.clear()

    @property
    def size(self) -> int:
        return len(self._tools)


# =============================================================================
# DEFAULT REGISTRY
# =============================================================================

_REGISTRY: Final[ToolRegistry] = ToolRegistry()


def get_registry() -> ToolRegistry:
    “””Return the package-level tool registry.”””

    return _REGISTRY


# =============================================================================
# PUBLIC REGISTRATION API
# =============================================================================

def register_tool(
    name: str,
    handler: ToolHandler,
    *,
    description: str = “”,
    read_only: bool = True,
    requires_approval: bool = True,
    enabled: bool = True,
    replace: bool = False,
) -> ToolDefinition:
    “””
    Register an explicitly supplied tool handler.

    Registration does not execute the handler.
    “””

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
    “””Retrieve a registered tool definition.”””

    return _REGISTRY.get(name)


def list_tools() -> tuple[ToolDefinition, ...]:
    “””Return registered tools in deterministic name order.”””

    return _REGISTRY.list()


# =============================================================================
# PACKAGE INITIALIZATION
# =============================================================================

# Intentionally no automatic discovery, imports, registration or execution.
# Tool implementations must be registered explicitly by the application.
