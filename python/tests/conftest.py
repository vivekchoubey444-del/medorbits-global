#!/usr/bin/env python3
"""
===============================================================================
MedOrbits Global -- Central Pytest Fixture Manager
===============================================================================

Organization : MedOrbits Global
Component    : Python Testing Infrastructure
Directory    : /python/tests/
Filename     : conftest.py
Version      : 1.0.0
Policy       : MO-PYTEST-CONFIG-008
Classification: Internal Testing Infrastructure
Encoding     : UTF-8
Line Endings : LF

PURPOSE
-------
Centralized pytest fixtures and environment isolation for the complete
MedOrbits Python testing infrastructure.

DESIGN PRINCIPLES
-----------------
1. No production data modification.
2. No real external API calls by default.
3. No external AI API key requirement.
4. Isolated environment variables.
5. Temporary filesystem resources.
6. In-memory database testing.
7. Reusable fixtures across all test categories.

SUPPORTED TEST CATEGORIES
-------------------------
unit, integration, security, e2e, regression, contract, performance,
compatibility, reliability, data_integrity.

PYTHON REQUIREMENT
------------------
Python >= 3.10
===============================================================================
"""

from __future__ import annotations

import json
import os
import socket
import sqlite3
import sys

from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Any

import pytest


# =============================================================================
# 1. REPOSITORY PATH DISCOVERY
# =============================================================================

TESTS_ROOT = Path(__file__).resolve().parent

PYTHON_ROOT = TESTS_ROOT.parent

PROJECT_ROOT = PYTHON_ROOT.parent

FIXTURES_ROOT = TESTS_ROOT / "fixtures"

# Ensure repository Python modules can be imported.
if str(PYTHON_ROOT) not in sys.path:
    sys.path.insert(0, str(PYTHON_ROOT))


# =============================================================================
# 2. SHARED PATH FIXTURES
# =============================================================================

@pytest.fixture(scope="session")
def project_root() -> Path:
    """Return the MedOrbits repository root."""
    return PROJECT_ROOT


@pytest.fixture(scope="session")
def python_root() -> Path:
    """Return the repository Python directory."""
    return PYTHON_ROOT


@pytest.fixture(scope="session")
def tests_root() -> Path:
    """Return the central Python tests directory."""
    return TESTS_ROOT


@pytest.fixture(scope="session")
def fixtures_root() -> Path:
    """Return the shared test fixtures directory."""
    FIXTURES_ROOT.mkdir(parents=True, exist_ok=True)
    return FIXTURES_ROOT


# =============================================================================
# 3. TEMPORARY FILESYSTEM FIXTURES
# =============================================================================

@pytest.fixture
def temp_dir(tmp_path: Path) -> Path:
    """Provide an isolated temporary directory."""
    return tmp_path


@pytest.fixture
def temp_file(tmp_path: Path) -> Callable[..., Path]:
    """Create temporary files without touching repository files."""

    def create_file(
        filename: str = "test_file.txt",
        content: str = "",
        encoding: str = "utf-8",
    ) -> Path:
        target = tmp_path / filename

        target.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        target.write_text(
            content,
            encoding=encoding,
        )

        return target

    return create_file


@pytest.fixture
def json_file(temp_file: Callable[..., Path]) -> Callable[..., Path]:
    """Create valid JSON files for testing."""

    def create_json(
        data: Any,
        filename: str = "test_data.json",
    ) -> Path:
        return temp_file(
            filename=filename,
            content=json.dumps(
                data,
                indent=2,
                ensure_ascii=False,
            ),
        )

    return create_json


# =============================================================================
# 4. CONFIGURATION FIXTURES
# =============================================================================

@pytest.fixture
def mock_config() -> dict[str, Any]:
    """Provide a standard isolated application configuration."""

    return {
        "environment": "testing",
        "debug": False,
        "testing": True,
        "database": {
            "engine": "sqlite",
            "database": ":memory:",
        },
        "external_services": {
            "enabled": False,
            "ai_enabled": False,
            "email_enabled": False,
            "payment_enabled": False,
        },
        "security": {
            "secure_cookies": True,
            "debug_errors": False,
        },
    }


@pytest.fixture
def mock_config_factory() -> Callable[..., dict[str, Any]]:
    """Generate independent configuration dictionaries."""

    def factory(
        **overrides: Any,
    ) -> dict[str, Any]:
        config: dict[str, Any] = {
            "environment": "testing",
            "debug": False,
            "testing": True,
            "database": {
                "engine": "sqlite",
                "database": ":memory:",
            },
            "external_services": {
                "enabled": False,
                "ai_enabled": False,
            },
        }

        config.update(overrides)

        return config

    return factory


@pytest.fixture
def disabled_external_services_config(
    mock_config: dict[str, Any],
) -> dict[str, Any]:
    """Ensure external integrations are disabled."""

    mock_config["external_services"] = {
        "enabled": False,
        "ai_enabled": False,
        "email_enabled": False,
        "payment_enabled": False,
        "webhook_enabled": False,
    }

    return mock_config


@pytest.fixture
def secure_test_config(
    mock_config: dict[str, Any],
) -> dict[str, Any]:
    """Provide security-conscious testing configuration."""

    mock_config["security"] = {
        "debug": False,
        "secure_cookies": True,
        "http_only": True,
        "strict_transport_security": True,
    }

    return mock_config


# =============================================================================
# 5. ENVIRONMENT ISOLATION
# =============================================================================

@pytest.fixture
def testing_environment(
    monkeypatch: pytest.MonkeyPatch,
) -> dict[str, str]:
    """Configure a predictable test environment."""

    values = {
        "APP_ENV": "testing",
        "ENVIRONMENT": "testing",
        "TESTING": "true",
        "DEBUG": "false",
        "AI_ENABLED": "false",
        "EXTERNAL_SERVICES_ENABLED": "false",
    }

    for key, value in values.items():
        monkeypatch.setenv(key, value)

    return values


@pytest.fixture
def isolated_environment(
    monkeypatch: pytest.MonkeyPatch,
) -> pytest.MonkeyPatch:
    """Provide pytest-managed environment isolation."""
    return monkeypatch


@pytest.fixture
def clean_environment(
    monkeypatch: pytest.MonkeyPatch,
) -> pytest.MonkeyPatch:
    """Remove inherited environment variables for selected tests."""

    for key in (
        "APP_ENV",
        "ENVIRONMENT",
        "TESTING",
        "DEBUG",
        "DATABASE_URL",
        "AI_API_KEY",
        "ANTHROPIC_API_KEY",
        "OPENAI_API_KEY",
        "OLLAMA_API_KEY",
    ):
        monkeypatch.delenv(key, raising=False)

    return monkeypatch


# =============================================================================
# 6. WORKING DIRECTORY ISOLATION
# =============================================================================

@pytest.fixture
def isolated_working_directory(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> Path:
    """Execute filesystem operations inside a temporary directory."""

    monkeypatch.chdir(tmp_path)

    return tmp_path


# =============================================================================
# 7. SQLITE IN-MEMORY DATABASE
# =============================================================================

@pytest.fixture
def sqlite_connection() -> Iterator[sqlite3.Connection]:
    """
    Provide an isolated SQLite in-memory database.

    Each test receives a fresh database connection.
    """

    connection = sqlite3.connect(":memory:")

    connection.row_factory = sqlite3.Row

    try:
        yield connection
    finally:
        connection.close()


@pytest.fixture
def sqlite_database(
    sqlite_connection: sqlite3.Connection,
) -> sqlite3.Connection:
    """Provide a reusable SQLite database fixture."""

    sqlite_connection.execute(
        """
        CREATE TABLE IF NOT EXISTS test_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'testing'
        )
        """
    )

    sqlite_connection.commit()

    return sqlite_connection


# =============================================================================
# 8. OPTIONAL EXTERNAL NETWORK BLOCKING
# =============================================================================

@pytest.fixture
def block_external_network(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """
    Explicitly block network connections during selected tests.

    Use only when testing code that must not make network requests.
    """

    def blocked_connection(*args: Any, **kwargs: Any) -> Any:
        raise RuntimeError(
            "External network access is disabled for this test."
        )

    monkeypatch.setattr(
        socket,
        "create_connection",
        blocked_connection,
    )

    monkeypatch.setattr(
        socket.socket,
        "connect",
        blocked_connection,
    )

    monkeypatch.setattr(
        socket.socket,
        "connect_ex",
        blocked_connection,
    )


# =============================================================================
# 9. JSON VALIDATION HELPERS
# =============================================================================

@pytest.fixture
def load_json() -> Callable[[Path], Any]:
    """Load JSON files with UTF-8 encoding."""

    def loader(path: Path) -> Any:
        with path.open("r", encoding="utf-8") as file:
            return json.load(file)

    return loader


@pytest.fixture
def save_json() -> Callable[[Path, Any], Path]:
    """Write JSON data to a specified test file."""

    def saver(path: Path, data: Any) -> Path:
        path.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        with path.open("w", encoding="utf-8") as file:
            json.dump(
                data,
                file,
                indent=2,
                ensure_ascii=False,
            )

        return path

    return saver


# =============================================================================
# 10. TEST SESSION INFORMATION
# =============================================================================

@pytest.fixture(scope="session")
def pytest_session_info() -> dict[str, str]:
    """Expose repository and runtime information."""

    return {
        "project": "MedOrbits Global",
        "project_root": str(PROJECT_ROOT),
        "python_root": str(PYTHON_ROOT),
        "tests_root": str(TESTS_ROOT),
        "python_version": sys.version,
        "platform": sys.platform,
    }


# =============================================================================
# END OF CENTRAL PYTEST FIXTURE MANAGER
# =============================================================================
