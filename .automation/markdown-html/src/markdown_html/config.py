"""Configuration loading and validation."""

import json
from pathlib import Path

from jsonschema import Draft202012Validator

from markdown_html.exceptions import ConfigurationError


def load_config(config_path: str | Path) -> dict:
    path = Path(config_path).resolve()

    if not path.is_file():
        raise ConfigurationError(f"Configuration not found: {path}")

    try:
        config = json.loads(path.read_text(encoding="utf-8"))
        schema_path = path.with_name("markdown-html.schema.json")
        schema = json.loads(schema_path.read_text(encoding="utf-8"))

        validator = Draft202012Validator(schema)
        errors = sorted(
            validator.iter_errors(config),
            key=lambda error: list(error.absolute_path)
        )

        if errors:
            details = "; ".join(
                f"{'/'.join(map(str, e.absolute_path))}: {e.message}"
                for e in errors
            )
            raise ConfigurationError(details)

        return config

    except ConfigurationError:
        raise
    except (OSError, json.JSONDecodeError, ValueError) as exc:
        raise ConfigurationError(str(exc)) from exc
