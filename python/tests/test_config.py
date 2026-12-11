#!/usr/bin/env python3
“””
MedOrbits Configuration Tests
=============================

Tests configuration files, environment variables, required settings,
path resolution, and JSON configuration parsing.

Python: 3.10+
Test runner: pytest
Runtime helpers: Python standard library

Run from the repository root:
    python -m pytest python/tests/test_config.py -v

Optional environment variables:
    MEDORBITS_PROJECT_ROOT
    MEDORBITS_CONFIG_DIR
    MEDORBITS_DATA_DIRS
“””

from __future__ import annotations

import json
import os
from pathlib import Path
from unittest.mock import patch

import pytest


# —————————————————
# PROJECT PATHS
# —————————————————

def discover_project_root() -> Path:
    “””Locate the project root without importing application modules.”””

    configured_root = os.environ.get(“MEDORBITS_PROJECT_ROOT”)

    if configured_root:
        root = Path(configured_root).expanduser().resolve()

        if not root.is_dir():
            raise NotADirectoryError(
                f”MEDORBITS_PROJECT_ROOT is not a directory: {root}”
            )

        return root

    current = Path(__file__).resolve().parent
    directories = (current, *current.parents)

    # Prefer repository-root markers over nested project files.
    for directory in directories:
        if (
            (directory / “.git”).exists()
            or (directory / “package.json”).is_file()
        ):
            return directory

    for directory in directories:
        if (
            (directory / “python”).is_dir()
            and (directory / “assets”).is_dir()
            and (directory / “pyproject.toml”).is_file()
        ):
            return directory

    # Expected location: <project>/python/tests/test_config.py
    if current.name == “tests” and current.parent.name == “python”:
        return current.parent.parent

    raise RuntimeError(
        “Cannot determine project root. “
        “Set MEDORBITS_PROJECT_ROOT.”
    )


PROJECT_ROOT = discover_project_root()
PYTHON_ROOT = PROJECT_ROOT / “python”


# —————————————————
# CONFIGURATION HELPERS
# —————————————————

def resolve_config_path(
    path: str | Path,
    *,
    project_root: Path = PROJECT_ROOT,
) -> Path:
    “””
    Resolve a configuration path.

    Relative paths are resolved against project_root.
    Absolute paths are preserved after normalization.
    “””

    candidate = Path(path).expanduser()

    if not candidate.is_absolute():
        candidate = project_root / candidate

    return candidate.resolve()


def load_json_config(path: str | Path) -> dict:
    “””
    Load a JSON configuration file.

    The root value must be a JSON object.

    Raises:
        FileNotFoundError: Configuration file does not exist.
        ValueError: Invalid JSON or non-object root.
        OSError: File access failure.
    “””

    config_path = Path(path)

    if not config_path.is_file():
        raise FileNotFoundError(
            f”Configuration file not found: {config_path}”
        )

    try:
        with config_path.open(
            “r”,
            encoding=“utf-8-sig”,
        ) as file:
            data = json.load(file)

    except json.JSONDecodeError as exc:
        raise ValueError(
            f”Invalid JSON configuration at {config_path}: “
            f”line {exc.lineno}, column {exc.colno}: {exc.msg}”
        ) from exc

    if not isinstance(data, dict):
        raise ValueError(
            f”Configuration root must be a JSON object: {config_path}”
        )

    return data


def validate_required_keys(
    config: dict,
    required_keys: tuple[str, ...] | list[str],
) -> list[str]:
    “””Return required configuration keys that are missing or empty.”””

    if not isinstance(config, dict):
        raise TypeError(“Configuration must be a dictionary”)

    missing: list[str] = []

    for key in required_keys:
        if key not in config:
            missing.append(key)
            continue

        value = config[key]

        if value is None:
            missing.append(key)

        elif isinstance(value, str) and not value.strip():
            missing.append(key)

    return missing


def parse_path_list(
    value: str | None,
    *,
    base_dir: Path = PROJECT_ROOT,
) -> list[Path]:
    “””
    Parse a path list separated by os.pathsep.

    Windows: semicolon.
    Linux/macOS: colon.

    Relative paths are resolved against base_dir.
    Duplicate resolved paths are removed while preserving order.
    “””

    if not value or not value.strip():
        return []

    paths: list[Path] = []
    seen: set[Path] = set()

    for item in value.split(os.pathsep):
        item = item.strip()

        if not item:
            continue

        path = Path(item).expanduser()

        if not path.is_absolute():
            path = base_dir / path

        resolved = path.resolve()

        if resolved not in seen:
            seen.add(resolved)
            paths.append(resolved)

    return paths


def read_env_value(
    name: str,
    *,
    default: str | None = None,
    required: bool = False,
) -> str | None:
    “””Read a non-empty environment variable.”””

    value = os.environ.get(name)

    if value is not None:
        value = value.strip()

    if not value:
        value = default

    if required and not value:
        raise ValueError(
            f”Required environment variable is missing: {name}”
        )

    return value


# —————————————————
# PYTEST FIXTURES
# —————————————————

@pytest.fixture
def project_root() -> Path:
    “””Return the detected repository root.”””

    return PROJECT_ROOT


@pytest.fixture
def config_dir(tmp_path: Path) -> Path:
    “””Create an isolated configuration directory.”””

    directory = tmp_path / “config”
    directory.mkdir(parents=True)
    return directory


@pytest.fixture
def valid_config(config_dir: Path) -> tuple[Path, dict]:
    “””Create a valid JSON configuration file.”””

    expected = {
        “application”: “MedOrbits”,
        “debug”: False,
        “features”: [
            “admissions”,
            “careers”,
        ],
    }

    path = config_dir / “settings.json”
    path.write_text(
        json.dumps(expected, indent=2),
        encoding=“utf-8”,
    )

    return path, expected


# —————————————————
# PROJECT STRUCTURE TESTS
# —————————————————

def test_project_root_exists(project_root: Path) -> None:
    assert project_root.is_dir()


def test_python_directory_exists(project_root: Path) -> None:
    python_root = project_root / “python”

    assert python_root.is_dir(), (
        f”Missing Python source directory: {python_root}”
    )


def test_project_root_is_resolved(project_root: Path) -> None:
    assert project_root == project_root.resolve()


# —————————————————
# PATH RESOLUTION TESTS
# —————————————————

def test_relative_config_path(tmp_path: Path) -> None:
    result = resolve_config_path(
        “config/settings.json”,
        project_root=tmp_path,
    )

    assert result == (
        tmp_path / “config” / “settings.json”
    ).resolve()


def test_absolute_config_path(tmp_path: Path) -> None:
    absolute_path = tmp_path / “settings.json”

    result = resolve_config_path(
        absolute_path,
        project_root=tmp_path,
    )

    assert result == absolute_path.resolve()


def test_config_path_expands_home_directory() -> None:
    result = resolve_config_path(“~/medorbits-settings.json”)

    assert result.is_absolute()
    assert “~” not in str(result)


def test_config_path_normalizes_dot_segments(
    tmp_path: Path,
) -> None:
    result = resolve_config_path(
        “config/../settings.json”,
        project_root=tmp_path,
    )

    assert result == (tmp_path / “settings.json”).resolve()


# —————————————————
# JSON CONFIGURATION TESTS
# —————————————————

def test_load_valid_json_config(
    valid_config: tuple[Path, dict],
) -> None:
    path, expected = valid_config

    assert load_json_config(path) == expected


def test_load_json_with_utf8_bom(
    config_dir: Path,
) -> None:
    path = config_dir / “bom.json”

    path.write_bytes(
        b’\xef\xbb\xbf{“enabled”: true}’
    )

    assert load_json_config(path) == {
        “enabled”: True,
    }


def test_missing_config_raises_error(
    config_dir: Path,
) -> None:
    path = config_dir / “missing.json”

    with pytest.raises(FileNotFoundError):
        load_json_config(path)


def test_invalid_json_raises_value_error(
    config_dir: Path,
) -> None:
    path = config_dir / “invalid.json”

    path.write_text(
        ‘{“enabled”: true,,}’,
        encoding=“utf-8”,
    )

    with pytest.raises(ValueError, match=“Invalid JSON”):
        load_json_config(path)


def test_json_array_is_not_a_config_object(
    config_dir: Path,
) -> None:
    path = config_dir / “array.json”

    path.write_text(
        ‘[“one”, “two”]’,
        encoding=“utf-8”,
    )

    with pytest.raises(
        ValueError,
        match=“root must be a JSON object”,
    ):
        load_json_config(path)


def test_json_string_is_not_a_config_object(
    config_dir: Path,
) -> None:
    path = config_dir / “string.json”

    path.write_text(
        ‘”MedOrbits”’,
        encoding=“utf-8”,
    )

    with pytest.raises(ValueError):
        load_json_config(path)


def test_json_null_is_not_a_config_object(
    config_dir: Path,
) -> None:
    path = config_dir / “null.json”

    path.write_text(
        “null”,
        encoding=“utf-8”,
    )

    with pytest.raises(ValueError):
        load_json_config(path)


def test_json_boolean_is_not_a_config_object(
    config_dir: Path,
) -> None:
    path = config_dir / “boolean.json”

    path.write_text(
        “true”,
        encoding=“utf-8”,
    )

    with pytest.raises(ValueError):
        load_json_config(path)


def test_json_file_is_read_only_operation(
    valid_config: tuple[Path, dict],
) -> None:
    path, expected = valid_config
    original = path.read_bytes()

    load_json_config(path)

    assert path.read_bytes() == original
    assert load_json_config(path) == expected


# —————————————————
# REQUIRED CONFIGURATION KEY TESTS
# —————————————————

def test_required_keys() -> None:
    config = {
        “app_name”: “MedOrbits”,
        “api_url”: “”,
        “api_key”: None,
        “debug”: False,
    }

    missing = validate_required_keys(
        config,
        [
            “app_name”,
            “api_url”,
            “api_key”,
            “debug”,
            “database”,
        ],
    )

    assert missing == [
        “api_url”,
        “api_key”,
        “database”,
    ]


def test_required_keys_reject_non_dictionary() -> None:
    with pytest.raises(TypeError):
        validate_required_keys(
            [],
            [“app_name”],
        )


def test_empty_required_keys_are_valid() -> None:
    assert validate_required_keys(
        {
            “debug”: False,
            “port”: 0,
        },
        [
            “debug”,
            “port”,
        ],
    ) == []


def test_whitespace_required_value_is_missing() -> None:
    missing = validate_required_keys(
        {
            “application”: “MedOrbits”,
            “api_key”: “   “,
        },
        [
            “application”,
            “api_key”,
        ],
    )

    assert missing == [“api_key”]


def test_zero_and_false_are_valid_values() -> None:
    missing = validate_required_keys(
        {
            “port”: 0,
            “debug”: False,
            “retry_count”: 0,
        },
        [
            “port”,
            “debug”,
            “retry_count”,
        ],
    )

    assert missing == []


def test_required_key_order_is_preserved() -> None:
    missing = validate_required_keys(
        {},
        [
            “database”,
            “api_key”,
            “application”,
        ],
    )

    assert missing == [
        “database”,
        “api_key”,
        “application”,
    ]


# —————————————————
# ENVIRONMENT VARIABLE TESTS
# —————————————————

def test_environment_variable() -> None:
    with patch.dict(
        os.environ,
        {
            “MEDORBITS_TEST_SETTING”: “enabled”,
        },
    ):
        assert read_env_value(
            “MEDORBITS_TEST_SETTING”
        ) == “enabled”


def test_environment_default() -> None:
    with patch.dict(os.environ, {}, clear=True):
        assert read_env_value(
            “MEDORBITS_TEST_MISSING”,
            default=“fallback”,
        ) == “fallback”


def test_required_environment_variable() -> None:
    with patch.dict(os.environ, {}, clear=True):
        with pytest.raises(
            ValueError,
            match=“Required environment variable”,
        ):
            read_env_value(
                “MEDORBITS_TEST_REQUIRED”,
                required=True,
            )


def test_environment_variable_is_trimmed() -> None:
    with patch.dict(
        os.environ,
        {
            “MEDORBITS_TEST_SETTING”: “  enabled  “,
        },
    ):
        assert read_env_value(
            “MEDORBITS_TEST_SETTING”
        ) == “enabled”


def test_empty_environment_variable_uses_default() -> None:
    with patch.dict(
        os.environ,
        {
            “MEDORBITS_TEST_SETTING”: “   “,
        },
    ):
        assert read_env_value(
            “MEDORBITS_TEST_SETTING”,
            default=“fallback”,
        ) == “fallback”


def test_environment_value_takes_precedence_over_default() -> None:
    with patch.dict(
        os.environ,
        {
            “MEDORBITS_TEST_SETTING”: “production”,
        },
    ):
        assert read_env_value(
            “MEDORBITS_TEST_SETTING”,
            default=“development”,
        ) == “production”


def test_optional_missing_environment_variable_returns_none() -> None:
    with patch.dict(os.environ, {}, clear=True):
        assert read_env_value(
            “MEDORBITS_TEST_MISSING”
        ) is None


# —————————————————
# PATH LIST TESTS
# —————————————————

def test_path_list_empty_value(tmp_path: Path) -> None:
    assert parse_path_list(
        None,
        base_dir=tmp_path,
    ) == []

    assert parse_path_list(
        “”,
        base_dir=tmp_path,
    ) == []

    assert parse_path_list(
        “   “,
        base_dir=tmp_path,
    ) == []


def test_path_list_resolves_relative_paths(
    tmp_path: Path,
) -> None:
    paths = parse_path_list(
        os.pathsep.join(
            [
                “assets/data”,
                “python/data”,
            ]
        ),
        base_dir=tmp_path,
    )

    assert paths == [
        (tmp_path / “assets” / “data”).resolve(),
        (tmp_path / “python” / “data”).resolve(),
    ]


def test_path_list_removes_duplicate_paths(
    tmp_path: Path,
) -> None:
    paths = parse_path_list(
        os.pathsep.join(
            [
                “assets/data”,
                “./assets/data”,
            ]
        ),
        base_dir=tmp_path,
    )

    assert len(paths) == 1
    assert paths[0] == (
        tmp_path / “assets” / “data”
    ).resolve()


def test_path_list_preserves_order(
    tmp_path: Path,
) -> None:
    paths = parse_path_list(
        os.pathsep.join(
            [
                “first”,
                “second”,
                “third”,
            ]
        ),
        base_dir=tmp_path,
    )

    assert paths == [
        (tmp_path / “first”).resolve(),
        (tmp_path / “second”).resolve(),
        (tmp_path / “third”).resolve(),
    ]


def test_path_list_ignores_empty_entries(
    tmp_path: Path,
) -> None:
    paths = parse_path_list(
        os.pathsep.join(
            [
                “assets”,
                “”,
                “python”,
                “   “,
                “config”,
            ]
        ),
        base_dir=tmp_path,
    )

    assert paths == [
        (tmp_path / “assets”).resolve(),
        (tmp_path / “python”).resolve(),
        (tmp_path / “config”).resolve(),
    ]


def test_path_list_supports_absolute_paths(
    tmp_path: Path,
) -> None:
    absolute = tmp_path / “external-data”

    paths = parse_path_list(
        str(absolute),
        base_dir=tmp_path / “different-base”,
    )

    assert paths == [absolute.resolve()]


def test_path_list_deduplicates_absolute_and_relative_paths(
    tmp_path: Path,
) -> None:
    relative = “assets/data”
    absolute = str((tmp_path / relative).resolve())

    paths = parse_path_list(
        os.pathsep.join(
            [
                relative,
                absolute,
            ]
        ),
        base_dir=tmp_path,
    )

    assert len(paths) == 1


# —————————————————
# CONFIG DIRECTORY ISOLATION TESTS
# —————————————————

def test_config_fixture_is_inside_tmp_path(
    tmp_path: Path,
    config_dir: Path,
) -> None:
    assert config_dir.is_dir()
    assert config_dir.resolve().is_relative_to(
        tmp_path.resolve()
    )


def test_config_files_are_isolated_between_tests(
    config_dir: Path,
) -> None:
    first = config_dir / “first.json”

    first.write_text(
        ‘{“environment”: “test”}’,
        encoding=“utf-8”,
    )

    assert load_json_config(first) == {
        “environment”: “test”,
    }


# —————————————————
# TEST ENTRY POINT
# —————————————————

if __name__ == “__main__”:
    raise SystemExit(
        pytest.main(
            [
                __file__,
                “-v”,
            ]
        )
    )
