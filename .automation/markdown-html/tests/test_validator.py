"""Input and HTML validation tests."""

import pytest

from markdown_html.exceptions import ValidationError
from markdown_html.validator import validate_html, validate_markdown


def test_empty_markdown_rejected(tmp_path):
    source = tmp_path / "empty.md"
    source.write_text("", encoding="utf-8")

    with pytest.raises(ValidationError):
        validate_markdown(source)


def test_invalid_html_rejected():
    with pytest.raises(ValidationError):
        validate_html("<html><body>Missing doctype</body></html>")


def test_valid_html():
    document = """<!DOCTYPE html>
<html><head></head><body><p>Safe</p></body></html>"""

    validate_html(document)
