"""Shared fixtures."""

import pytest


@pytest.fixture
def test_config():
    return {
        "input": {
            "extensions": [".md", ".markdown"],
            "maximum_file_size_mb": 1
        },
        "output": {
            "extension": ".html",
            "overwrite": False,
            "atomic_write": True
        },
        "markdown": {
            "extensions": ["extra", "toc", "fenced_code"],
            "allow_raw_html": False
        },
        "html": {
            "language": "en",
            "theme": "medorbits",
            "responsive": True,
            "include_metadata": True
        }
    }
