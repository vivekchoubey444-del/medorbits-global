#!/usr/bin/env python3
“””
MedOrbits Global — Central Configuration Manager
=================================================

Features:
- Centralized application configuration.
- JSON configuration file support.
- Environment variable overrides.
- Optional .env file loading.
- Nested configuration access.
- Type-safe configuration helpers.
- Required setting validation.
- Project-relative path resolution.
- Default MedOrbits configuration.
- Secret redaction for diagnostics.
- Configuration export without exposing secrets.

Python: 3.9+
Dependencies: Python standard library only.

Configuration precedence:
    1. Explicit runtime overrides
    2. Process environment variables
    3. Optional .env file
    4. JSON configuration file
    5. Built-in defaults

Environment variable format:
    MEDORBITS_ENV=development
    MEDORBITS_DEBUG=false
    MEDORBITS_LOG_LEVEL=INFO
    MEDORBITS_DATABASE_URL=...
    MEDORBITS_AI_API_KEY=...

Usage:
    from src.python.scripts.config import settings

    environment = settings.get(“environment”)
    debug = settings.get_bool(“debug”)
    database_url = settings.get(“database.url”)

    reports_dir = settings.get_path(“paths.reports”)

    settings.require(“database.url”)

    safe_config = settings.to_dict(redact=True)

Optional files:
    config/settings.json
    .env
    .env.local

The module does not print configuration values or automatically
load secrets from files unless explicitly configured.
“””

from __future__ import annotations

import json
import logging
import os
import re

from collections.abc import Mapping
from copy import deepcopy
from pathlib import Path
from typing import Any, Optional, Sequence


APP_NAME = “MedOrbits Global”
VERSION = “1.0.0”

DEFAULT_ENCODING = “utf-8”
DEFAULT_ENV_PREFIX = “MEDORBITS_”

LOGGER = logging.getLogger(“medorbits.config”)


class ConfigError(Exception):
    “””Base configuration exception.”””


class ConfigFileError(ConfigError):
    “””Raised when configuration files cannot be loaded.”””


class ConfigValidationError(ConfigError):
    “””Raised when configuration validation fails.”””


class MissingConfigError(ConfigError):
    “””Raised when a required configuration value is missing.”””


DEFAULT_CONFIG = {
    “application”: {
        “name”: APP_NAME,
        “version”: VERSION,
    },
    “environment”: “development”,
    “debug”: False,
    “log_level”: “INFO”,
    “timezone”: “UTC”,
    “paths”: {
        “root”: “.”,
        “data”: “data”,
        “logs”: “logs”,
        “reports”: “reports”,
        “backups”: “backups”,
        “temporary”: “tmp”,
        “config”: “config”,
    },
    “database”: {
        “engine”: “sqlite”,
        “url”: None,
        “host”: None,
        “port”: None,
        “name”: None,
        “user”: None,
        “password”: None,
        “connect_timeout”: 10,
    },
    “api”: {
        “base_url”: None,
        “timeout”: 15,
        “max_retries”: 3,
        “verify_ssl”: True,
    },
    “ai”: {
        “provider”: “ollama”,
        “api_url”: “http://127.0.0.1:11434”,
        “api_key”: None,
        “model”: “qwen2.5-coder:7b”,
        “timeout”: 120,
    },
    “security”: {
        “secret_key”: None,
        “allowed_origins”: [],
        “verify_ssl”: True,
    },
    “runtime”: {
        “minimum_python”: “3.9”,
        “minimum_node”: “20”,
    },
    “backup”: {
        “enabled”: True,
        “compression_level”: 6,
        “keep_last”: 10,
    },
    “logging”: {
        “level”: “INFO”,
        “format”: (
            “%(asctime)s | %(levelname)s | “
            “%(name)s | %(message)s”
        ),
        “date_format”: “%Y-%m-%d %H:%M:%S”,
    },
}


SENSITIVE_KEYS = {
    “password”,
    “secret”,
    “secret_key”,
    “api_key”,
    “token”,
    “access_token”,
    “refresh_token”,
    “private_key”,
    “client_secret”,
    “credentials”,
}


VALID_ENVIRONMENTS = {
    “development”,
    “testing”,
    “staging”,
    “production”,
}

VALID_LOG_LEVELS = {
    “DEBUG”,
    “INFO”,
    “WARNING”,
    “ERROR”,
    “CRITICAL”,
}


def deep_merge(
    base: dict[str, Any],
    override: Mapping[str, Any],
) -> dict[str, Any]:
    “””Recursively merge configuration mappings.”””

    result = deepcopy(base)

    for key, value in override.items():
        if (
            key in result
            and isinstance(result[key], dict)
            and isinstance(value, Mapping)
        ):
            result[key] = deep_merge(result[key], value)
        else:
            result[key] = deepcopy(value)

    return result


def parse_env_value(value: str) -> Any:
    “””
    Convert environment variable text to a useful Python value.

    JSON-compatible values are decoded automatically.
    Other values remain strings.
    “””

    value = value.strip()

    if not value:
        return “”

    lowered = value.lower()

    if lowered in {“true”, “yes”, “on”}:
        return True

    if lowered in {“false”, “no”, “off”}:
        return False

    if lowered in {“null”, “none”}:
        return None

    if value.startswith((“{“, “[“)):
        try:
            return json.loads(value)
        except json.JSONDecodeError:
            return value

    if re.fullmatch(r”-?(0|[1-9]\d*)”, value):
        try:
            return int(value)
        except ValueError:
            return value

    if re.fullmatch(r”-?(?:\d+\.\d*|\d*\.\d+)”, value):
        try:
            return float(value)
        except ValueError:
            return value

    return value


def parse_dotenv(
    path: Path,
) -> dict[str, str]:
    “””
    Parse a simple .env file.

    Supports:
    - KEY=value
    - export KEY=value
    - Single-quoted values
    - Double-quoted values
    - Full-line comments

    Does not execute shell expressions or variable expansion.
    “””

    if path.is_symlink():
        raise ConfigFileError(
            f”Environment file cannot be a symbolic link: {path}”
        )

    if not path.is_file():
        raise ConfigFileError(
            f”Environment file does not exist: {path}”
        )

    result: dict[str, str] = {}

    try:
        with path.open(
            “r”,
            encoding=DEFAULT_ENCODING,
        ) as handle:
            for line_number, raw_line in enumerate(handle, start=1):
                line = raw_line.strip()

                if not line or line.startswith(“#”):
                    continue

                if line.startswith(“export “):
                    line = line[7:].strip()

                if “=“ not in line:
                    raise ConfigFileError(
                        f”Invalid environment entry at “
                        f”{path}:{line_number}”
                    )

                key, value = line.split(“=“, 1)

                key = key.strip()
                value = value.strip()

                if not re.fullmatch(
                    r”[A-Za-z_][A-Za-z0-9_]*”,
                    key,
                ):
                    raise ConfigFileError(
                        f”Invalid environment variable name “
                        f”at {path}:{line_number}”
                    )

                if (
                    len(value) >= 2
                    and value[0] == value[-1]
                    and value[0] in {“’”, ‘”’}
                ):
                    value = value[1:-1]

                elif “ #” in value:
                    value = value.split(“ #”, 1)[0].rstrip()

                result[key] = value

    except OSError as exc:
        raise ConfigFileError(
            f”Cannot read environment file: {path}: {exc}”
        ) from exc

    return result


def set_nested_value(
    config: dict[str, Any],
    dotted_key: str,
    value: Any,
) -> None:
    “””Set a nested configuration value using dot notation.”””

    parts = dotted_key.split(“.”)

    if not all(parts):
        raise ConfigValidationError(
            f”Invalid configuration key: {dotted_key}”
        )

    current = config

    for part in parts[:-1]:
        existing = current.get(part)

        if not isinstance(existing, dict):
            current[part] = {}

        current = current[part]

    current[parts[-1]] = value


def get_nested_value(
    config: Mapping[str, Any],
    dotted_key: str,
    default: Any = None,
) -> Any:
    “””Read a nested configuration value.”””

    current: Any = config

    for part in dotted_key.split(“.”):
        if not isinstance(current, Mapping):
            return default

        if part not in current:
            return default

        current = current[part]

    return current


def flatten_mapping(
    mapping: Mapping[str, Any],
    prefix: str = “”,
) -> dict[str, Any]:
    “””Flatten nested mappings into dot-separated keys.”””

    result: dict[str, Any] = {}

    for key, value in mapping.items():
        dotted = f”{prefix}.{key}” if prefix else str(key)

        if isinstance(value, Mapping):
            result.update(
                flatten_mapping(value, dotted)
            )
        else:
            result[dotted] = value

    return result


def redact_mapping(
    value: Any,
    parent_key: str = “”,
) -> Any:
    “””Redact sensitive configuration values recursively.”””

    if isinstance(value, Mapping):
        result = {}

        for key, item in value.items():
            normalized = str(key).lower()

            if (
                normalized in SENSITIVE_KEYS
                or any(
                    normalized.endswith(“_” + secret)
                    for secret in SENSITIVE_KEYS
                )
            ):
                result[key] = (
                    “[REDACTED]”
                    if item is not None
                    else None
                )
            else:
                result[key] = redact_mapping(
                    item,
                    str(key),
                )

        return result

    if isinstance(value, list):
        return [
            redact_mapping(item, parent_key)
            for item in value
        ]

    return deepcopy(value)


class Settings:
    “””
    Centralized configuration object.

    Configuration is loaded once and can be updated through explicit
    methods. It does not automatically reload files on every access.
    “””

    def __init__(
        self,
        config: Optional[Mapping[str, Any]] = None,
        root: Optional[Path] = None,
        env_prefix: str = DEFAULT_ENV_PREFIX,
    ) -> None:
        self.root = (
            Path(root).expanduser().resolve()
            if root
            else Path.cwd().resolve()
        )

        self.env_prefix = env_prefix

        if not re.fullmatch(
            r”[A-Za-z_][A-Za-z0-9_]*”,
            env_prefix.rstrip(“_”),
        ):
            raise ConfigValidationError(
                “Invalid environment variable prefix.”
            )

        if not isinstance(config or {}, Mapping):
            raise ConfigValidationError(
                “Configuration must be a mapping.”
            )

        self._data = deep_merge(
            DEFAULT_CONFIG,
            config or {},
        )

    @classmethod
    def load(
        cls,
        config_file: Optional[Path] = None,
        env_file: Optional[Path] = None,
        root: Optional[Path] = None,
        env_prefix: str = DEFAULT_ENV_PREFIX,
        overrides: Optional[Mapping[str, Any]] = None,
        load_env_file: bool = False,
    ) -> “Settings”:
        “””
        Load configuration using the defined precedence.

        Process environment variables override .env values.
        Explicit overrides take highest priority.
        “””

        project_root = (
            Path(root).expanduser().resolve()
            if root
            else Path.cwd().resolve()
        )

        data = deepcopy(DEFAULT_CONFIG)

        if config_file is not None:
            config_path = Path(config_file).expanduser()

            if not config_path.is_absolute():
                config_path = project_root / config_path

            if config_path.is_symlink():
                raise ConfigFileError(
                    “Configuration file cannot be a symbolic link.”
                )

            if not config_path.is_file():
                raise ConfigFileError(
                    f”Configuration file not found: {config_path}”
                )

            try:
                with config_path.open(
                    “r”,
                    encoding=DEFAULT_ENCODING,
                ) as handle:
                    file_data = json.load(handle)

            except (OSError, json.JSONDecodeError) as exc:
                raise ConfigFileError(
                    f”Unable to load configuration: {exc}”
                ) from exc

            if not isinstance(file_data, dict):
                raise ConfigFileError(
                    “Configuration root must be a JSON object.”
                )

            data = deep_merge(data, file_data)

        dotenv_values: dict[str, str] = {}

        if load_env_file:
            selected_env_file = (
                Path(env_file).expanduser()
                if env_file
                else project_root / “.env”
            )

            if not selected_env_file.is_absolute():
                selected_env_file = (
                    project_root / selected_env_file
                )

            if selected_env_file.exists():
                dotenv_values = parse_dotenv(
                    selected_env_file
                )

        # .env values are used only when process environment
        # has not already defined the same variable.
        for name, value in dotenv_values.items():
            if name not in os.environ:
                os.environ.setdefault(name, value)

        settings = cls(
            config=data,
            root=project_root,
            env_prefix=env_prefix,
        )

        settings.load_environment()

        if overrides:
            settings.apply_overrides(overrides)

        settings.validate()

        return settings

    def load_environment(self) -> None:
        “””Apply prefixed process environment variables.”””

        prefix = self.env_prefix

        for name, value in os.environ.items():
            if not name.startswith(prefix):
                continue

            suffix = name[len(prefix):]

            if not suffix:
                continue

            dotted_key = suffix.lower().replace(“__”, “.”)

            set_nested_value(
                self._data,
                dotted_key,
                parse_env_value(value),
            )

    def apply_overrides(
        self,
        overrides: Mapping[str, Any],
    ) -> None:
        “””Apply explicit nested or dotted-key overrides.”””

        if not isinstance(overrides, Mapping):
            raise ConfigValidationError(
                “Overrides must be a mapping.”
            )

        for key, value in overrides.items():
            if not isinstance(key, str):
                raise ConfigValidationError(
                    “Override keys must be strings.”
                )

            if “.” in key:
                set_nested_value(
                    self._data,
                    key,
                    value,
                )
            elif isinstance(value, Mapping):
                current = self._data.get(key, {})

                if isinstance(current, dict):
                    self._data[key] = deep_merge(
                        current,
                        value,
                    )
                else:
                    self._data[key] = deepcopy(value)
            else:
                self._data[key] = deepcopy(value)

    def get(
        self,
        key: str,
        default: Any = None,
    ) -> Any:
        “””Get a configuration value using dot notation.”””

        return get_nested_value(
            self._data,
            key,
            default,
        )

    def require(self, key: str) -> Any:
        “””Get a required non-empty configuration value.”””

        value = self.get(key)

        if value is None or value == “”:
            raise MissingConfigError(
                f”Required configuration is missing: {key}”
            )

        return value

    def get_string(
        self,
        key: str,
        default: Optional[str] = None,
    ) -> Optional[str]:
        “””Get a string configuration value.”””

        value = self.get(key, default)

        if value is None:
            return None

        if not isinstance(value, str):
            raise ConfigValidationError(
                f”Configuration ‘{key}’ must be a string.”
            )

        return value

    def get_int(
        self,
        key: str,
        default: Optional[int] = None,
        minimum: Optional[int] = None,
        maximum: Optional[int] = None,
    ) -> Optional[int]:
        “””Get an integer configuration value.”””

        value = self.get(key, default)

        if value is None:
            return None

        if isinstance(value, bool) or not isinstance(value, int):
            raise ConfigValidationError(
                f”Configuration ‘{key}’ must be an integer.”
            )

        if minimum is not None and value < minimum:
            raise ConfigValidationError(
                f”Configuration ‘{key}’ must be at least {minimum}.”
            )

        if maximum is not None and value > maximum:
            raise ConfigValidationError(
                f”Configuration ‘{key}’ must not exceed {maximum}.”
            )

        return value

    def get_bool(
        self,
        key: str,
        default: bool = False,
    ) -> bool:
        “””Get a boolean configuration value.”””

        value = self.get(key, default)

        if isinstance(value, bool):
            return value

        if isinstance(value, str):
            normalized = value.strip().lower()

            if normalized in {“true”, “yes”, “on”, “1”}:
                return True

            if normalized in {“false”, “no”, “off”, “0”}:
                return False

        raise ConfigValidationError(
            f”Configuration ‘{key}’ must be boolean.”
        )

    def get_list(
        self,
        key: str,
        default: Optional[list] = None,
    ) -> list:
        “””Get a list configuration value.”””

        value = self.get(
            key,
            default if default is not None else [],
        )

        if not isinstance(value, list):
            raise ConfigValidationError(
                f”Configuration ‘{key}’ must be a list.”
            )

        return deepcopy(value)

    def get_path(
        self,
        key: str,
        default: Optional[str] = None,
        must_exist: bool = False,
        create: bool = False,
    ) -> Path:
        “””
        Resolve a configured path relative to project root.

        Directory creation is explicit.
        “””

        value = self.get(key, default)

        if not isinstance(value, str) or not value:
            raise MissingConfigError(
                f”Path configuration is missing: {key}”
            )

        path = Path(value).expanduser()

        if not path.is_absolute():
            path = self.root / path

        resolved = path.resolve(strict=must_exist)

        if create:
            resolved.mkdir(
                parents=True,
                exist_ok=True,
            )

        return resolved

    def set(
        self,
        key: str,
        value: Any,
    ) -> None:
        “””Set a configuration value using dot notation.”””

        set_nested_value(
            self._data,
            key,
            value,
        )

    def has(self, key: str) -> bool:
        “””Check whether a configuration key exists.”””

        marker = object()

        return self.get(key, marker) is not marker

    def validate(self) -> None:
        “””Validate core configuration values.”””

        environment = self.get(“environment”)

        if environment not in VALID_ENVIRONMENTS:
            raise ConfigValidationError(
                f”Invalid environment: {environment}”
            )

        log_level = self.get(“log_level”)

        if not isinstance(log_level, str):
            raise ConfigValidationError(
                “log_level must be a string.”
            )

        normalized_level = log_level.upper()

        if normalized_level not in VALID_LOG_LEVELS:
            raise ConfigValidationError(
                f”Invalid log level: {log_level}”
            )

        self.set(“log_level”, normalized_level)

        logging_level = self.get(“logging.level”)

        if not isinstance(logging_level, str):
            raise ConfigValidationError(
                “logging.level must be a string.”
            )

        logging_level = logging_level.upper()

        if logging_level not in VALID_LOG_LEVELS:
            raise ConfigValidationError(
                f”Invalid logging.level: {logging_level}”
            )

        self.set(“logging.level”, logging_level)

        self.get_int(
            “api.timeout”,
            minimum=1,
            maximum=600,
        )

        self.get_int(
            “api.max_retries”,
            minimum=0,
            maximum=20,
        )

        self.get_int(
            “database.connect_timeout”,
            minimum=1,
            maximum=300,
        )

        self.get_int(
            “ai.timeout”,
            minimum=1,
            maximum=3600,
        )

        self.get_int(
            “backup.compression_level”,
            minimum=0,
            maximum=9,
        )

        self.get_int(
            “backup.keep_last”,
            minimum=1,
            maximum=1000,
        )

        self.get_bool(“debug”)
        self.get_bool(“api.verify_ssl”)
        self.get_bool(“security.verify_ssl”)
        self.get_bool(“backup.enabled”)

        origins = self.get(“security.allowed_origins”)

        if not isinstance(origins, list):
            raise ConfigValidationError(
                “security.allowed_origins must be a list.”
            )

        if not all(
            isinstance(origin, str)
            for origin in origins
        ):
            raise ConfigValidationError(
                “Allowed origins must contain only strings.”
            )

        if (
            self.get(“environment”) == “production”
            and self.get_bool(“debug”)
        ):
            raise ConfigValidationError(
                “Debug mode must not be enabled in production.”
            )

    def to_dict(
        self,
        redact: bool = True,
    ) -> dict[str, Any]:
        “””Return a copy of the configuration.”””

        data = deepcopy(self._data)

        if redact:
            return redact_mapping(data)

        return data

    def to_flat_dict(
        self,
        redact: bool = True,
    ) -> dict[str, Any]:
        “””Return flattened configuration.”””

        return flatten_mapping(
            self.to_dict(redact=redact)
        )

    def save(
        self,
        path: Path,
        redact: bool = False,
    ) -> Path:
        “””
        Export configuration as JSON.

        Redaction is disabled by default because a saved configuration
        may need to preserve actual values. Enable it for diagnostic
        exports or shared reports.
        “””

        destination = Path(path).expanduser()

        if destination.is_symlink():
            raise ConfigFileError(
                “Configuration output cannot be a symbolic link.”
            )

        destination.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        data = self.to_dict(redact=redact)
        temporary = destination.with_name(
            destination.name + “.tmp”
        )

        try:
            with temporary.open(
                “x”,
                encoding=DEFAULT_ENCODING,
            ) as handle:
                json.dump(
                    data,
                    handle,
                    indent=2,
                    ensure_ascii=False,
                )
                handle.write(“\n”)

            os_replace(temporary, destination)

        finally:
            temporary.unlink(missing_ok=True)

        return destination


def os_replace(
    source: Path,
    destination: Path,
) -> None:
    “””Atomically replace a destination file.”””

    import os

    if destination.is_symlink():
        raise ConfigFileError(
            f”Refusing to overwrite symbolic link: {destination}”
        )

    os.replace(source, destination)


def load_settings(
    config_file: Optional[Path] = None,
    env_file: Optional[Path] = None,
    root: Optional[Path] = None,
    overrides: Optional[Mapping[str, Any]] = None,
    load_env_file: bool = False,
) -> Settings:
    “””Convenience function for creating Settings.”””

    return Settings.load(
        config_file=config_file,
        env_file=env_file,
        root=root,
        overrides=overrides,
        load_env_file=load_env_file,
    )


def get_default_settings() -> Settings:
    “””Create settings using built-in defaults and process environment.”””

    settings = Settings()
    settings.load_environment()
    settings.validate()

    return settings


# Module-level default configuration.
# It reads process environment variables but does not load .env files.
settings = get_default_settings()


__all__ = [
    “APP_NAME”,
    “VERSION”,
    “DEFAULT_CONFIG”,
    “ConfigError”,
    “ConfigFileError”,
    “ConfigValidationError”,
    “MissingConfigError”,
    “Settings”,
    “deep_merge”,
    “parse_env_value”,
    “parse_dotenv”,
    “set_nested_value”,
    “get_nested_value”,
    “flatten_mapping”,
    “redact_mapping”,
    “load_settings”,
    “get_default_settings”,
    “settings”,
]
