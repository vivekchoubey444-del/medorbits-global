"""Input and HTML validation tests for MedOrbits Markdown-to-HTML."""

from pathlib import Path

import pytest

from markdown_html.exceptions import ValidationError
from markdown_html.validator import validate_html, validate_markdown


# =============================================================================
# MARKDOWN SOURCE VALIDATION
# =============================================================================


def test_empty_markdown_rejected(tmp_path: Path) -> None:
    """Empty Markdown documents must be rejected."""

    source = tmp_path / "empty.md"
    source.write_text("", encoding="utf-8")

    with pytest.raises(ValidationError):
        validate_markdown(source)


def test_whitespace_only_markdown_rejected(tmp_path: Path) -> None:
    """Markdown containing only whitespace must be rejected."""

    source = tmp_path / "whitespace.md"
    source.write_text("   \n\t\n   ", encoding="utf-8")

    with pytest.raises(ValidationError):
        validate_markdown(source)


def test_valid_markdown_accepted(tmp_path: Path) -> None:
    """A non-empty UTF-8 Markdown document must pass source validation."""

    source = tmp_path / "valid.md"
    source.write_text(
        "# MedOrbits\n\nA valid Markdown document.\n",
        encoding="utf-8",
    )

    validate_markdown(source)


def test_markdown_with_supported_extension(tmp_path: Path) -> None:
    """The validator must accept the configured Markdown extensions."""

    for extension in (".md", ".markdown"):
        source = tmp_path / f"document{extension}"
        source.write_text("# Valid document\n", encoding="utf-8")

        validate_markdown(source)


# =============================================================================
# HTML DOCUMENT VALIDATION
# =============================================================================


def test_html_missing_doctype_rejected() -> None:
    """HTML documents without an HTML5 doctype must be rejected."""

    document = "<html><head></head><body><p>Missing doctype</p></body></html>"

    with pytest.raises(ValidationError):
        validate_html(document)


def test_malformed_html_rejected() -> None:
    """Malformed HTML must be rejected by the HTML validator."""

    document = "<!DOCTYPE html><html><head></head><body><p>Unclosed"

    with pytest.raises(ValidationError):
        validate_html(document)


def test_valid_html_accepted() -> None:
    """A valid HTML5 document must pass validation."""

    document = """<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>MedOrbits</title>
</head>
<body>
    <main>
        <h1>MedOrbits</h1>
        <p>Safe HTML document.</p>
    </main>
</body>
</html>
"""

    validate_html(document)


def test_empty_html_rejected() -> None:
    """An empty HTML document must be rejected."""

    with pytest.raises(ValidationError):
        validate_html("")


def test_whitespace_only_html_rejected() -> None:
    """Whitespace-only HTML must be rejected."""

    with pytest.raises(ValidationError):
        validate_html("   \n\t   ")


# =============================================================================
# HTML SECURITY VALIDATION
# =============================================================================


@pytest.mark.parametrize(
    "document",
    [
        '<!DOCTYPE html><html><body><script>alert(1)</script></body></html>',
        '<!DOCTYPE html><html><body><img src="x" onerror="alert(1)"></body></html>',
        '<!DOCTYPE html><html><body><a href="javascript:alert(1)">Click</a></body></html>',
    ],
)
def test_unsafe_html_rejected(document: str) -> None:
    """Unsafe executable HTML must not pass the security validator."""

    with pytest.raises(ValidationError):
        validate_html(document)


# =============================================================================
# VALIDATION ERROR CONTRACT
# =============================================================================


def test_validation_error_is_exception() -> None:
    """ValidationError must remain an exception type."""

    assert issubclass(ValidationError, Exception)
