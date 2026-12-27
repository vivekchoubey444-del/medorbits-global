"""Shared pytest fixtures for MedOrbits Markdown-to-HTML automation."""

from copy import deepcopy
from typing import Any

import pytest


@pytest.fixture
def test_config() -> dict[str, Any]:
    """Provide a complete valid Markdown-to-HTML runtime configuration."""

    return {
        "config_version": "1.1.0",
        "application": {
            "name": "MedOrbits Markdown-to-HTML",
            "id": "markdown-html",
            "version": "1.1.0",
            "project_version": "3.2.3",
            "environment": "testing",
            "encoding": "UTF-8",
            "timezone": "UTC",
        },
        "input": {
            "directory": "docs",
            "extensions": [
                ".md",
                ".markdown",
            ],
            "recursive": True,
            "maximum_file_size_mb": 1,
            "follow_symlinks": False,
            "include_hidden_files": False,
            "ignore_patterns": [
                ".git",
                ".github",
                ".venv",
                "__pycache__",
                "node_modules",
                "generated",
                "dist",
                "build",
            ],
            "reject_empty_files": False,
            "validate_encoding": True,
            "required_encoding": "UTF-8",
        },
        "output": {
            "directory": "generated/html",
            "extension": ".html",
            "overwrite": False,
            "atomic_write": True,
            "create_directories": True,
            "preserve_relative_structure": True,
            "preserve_source_files": True,
            "reject_output_path_collisions": True,
        },
        "markdown": {
            "extensions": [
                "extra",
                "toc",
                "codehilite",
                "sane_lists",
            ],
            "extension_configs": {
                "toc": {
                    "permalink": True,
                    "title": "Table of Contents",
                },
                "codehilite": {
                    "guess_lang": False,
                    "noclasses": False,
                    "use_pygments": True,
                },
            },
            "allow_raw_html": False,
            "tab_length": 4,
            "output_format": "html5",
        },
        "html": {
            "language": "en",
            "theme": "medorbits",
            "responsive": True,
            "include_metadata": True,
            "include_stylesheet": True,
            "include_javascript": False,
            "default_charset": "UTF-8",
            "viewport": True,
            "sanitize_output": True,
            "allow_inline_scripts": False,
            "allow_event_handlers": False,
            "allow_unsafe_url_schemes": False,
            "allow_embedded_objects": False,
        },
        "security": {
            "enabled": True,
            "path_validation": "shared_core",
            "html_sanitization": "shared_core",
            "reject_path_traversal": True,
            "restrict_input_to_configured_root": True,
            "restrict_output_to_configured_root": True,
            "reject_symbolic_link_escape": True,
            "prevent_overwrite_without_authorization": True,
            "sanitize_before_writing": True,
            "fail_on_sanitization_error": True,
            "network_access": False,
            "store_credentials": False,
        },
        "reporting": {
            "enabled": True,
            "format": "json",
            "directory": "reports",
            "filename": "conversion-report.json",
            "include_summary": True,
            "include_file_status": True,
            "include_processing_duration": True,
            "include_validation_errors": True,
            "include_output_paths": True,
            "include_file_hashes": True,
            "include_sensitive_content": False,
            "overwrite": True,
            "atomic_write": True,
        },
        "logging": {
            "enabled": True,
            "directory": "logs",
            "filename": "markdown-html.log",
            "level": "INFO",
            "format": "structured",
            "encoding": "UTF-8",
            "include_timestamp": True,
            "include_execution_id": True,
            "include_stack_trace": True,
            "redact_secrets": True,
            "maximum_file_size_mb": 1,
            "backup_count": 2,
            "console_output": False,
        },
        "processing": {
            "mode": "dry_run",
            "continue_on_error": True,
            "parallel_processing": False,
            "maximum_workers": 1,
            "deterministic_output": True,
            "validate_before_conversion": True,
            "sanitize_before_output": True,
            "generate_report_after_completion": True,
        },
        "validation": {
            "validate_configuration": True,
            "validate_input_paths": True,
            "validate_file_extensions": True,
            "validate_file_size": True,
            "validate_markdown": True,
            "validate_output_paths": True,
            "validate_html": True,
            "fail_on_configuration_error": True,
            "fail_on_security_error": True,
        },
    }


@pytest.fixture
def isolated_test_config(
    test_config: dict[str, Any],
    tmp_path,
) -> dict[str, Any]:
    """Provide an isolated configuration using temporary test directories."""

    config = deepcopy(test_config)

    config["input"]["directory"] = "input"
    config["output"]["directory"] = "generated/html"
    config["reporting"]["directory"] = "reports"
    config["logging"]["directory"] = "logs"

    (tmp_path / "input").mkdir()
    (tmp_path / "generated" / "html").mkdir(parents=True)
    (tmp_path / "reports").mkdir()
    (tmp_path / "logs").mkdir()

    return config


@pytest.fixture
def sample_markdown(tmp_path):
    """Create a valid Markdown document for conversion tests."""

    source = tmp_path / "sample.md"

    source.write_text(
        "# MedOrbits\n\n"
        "A sample Markdown document for automated testing.\n",
        encoding="utf-8",
    )

    return source


@pytest.fixture
def sample_markdown_content() -> str:
    """Provide reusable Markdown source content."""

    return (
        "# MedOrbits\n\n"
        "## Automation\n\n"
        "This is a test document.\n"
    )


@pytest.fixture
def valid_html_document() -> str:
    """Provide a valid HTML5 document for validation tests."""

    return """<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>MedOrbits</title>
</head>
<body>
    <main>
        <h1>MedOrbits</h1>
        <p>Valid HTML5 test document.</p>
    </main>
</body>
</html>
"""


@pytest.fixture
def unsafe_html_document() -> str:
    """Provide intentionally unsafe HTML for sanitization tests."""

    return """<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
</head>
<body>
    <script>alert('unsafe')</script>
    <img src="invalid" onerror="alert('unsafe')">
    <a href="javascript:alert('unsafe')">Unsafe link</a>
</body>
</html>
"""
