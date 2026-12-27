"""HTML rendering tests for MedOrbits Markdown-to-HTML automation."""

import pytest

from markdown_html.renderer import HTMLRenderer


@pytest.fixture
def renderer(test_config):
    """Create an HTML renderer using the shared test configuration."""
    return HTMLRenderer(test_config)


def render_metadata(**overrides):
    """Return standard page metadata with optional overrides."""
    metadata = {
        "title": "MedOrbits",
        "description": "MedOrbits documentation.",
        "author": "MedOrbits",
    }
    metadata.update(overrides)
    return metadata


# =============================================================================
# HTML5 DOCUMENT STRUCTURE
# =============================================================================


def test_renderer_generates_html5(renderer):
    """Renderer must generate a complete HTML5 document."""

    result = renderer.render(
        "# MedOrbits",
        render_metadata(),
    )

    assert "<!DOCTYPE html>" in result
    assert "<html" in result
    assert 'lang="en"' in result
    assert "<head>" in result
    assert "<body>" in result
    assert "</html>" in result
    assert "<h1>MedOrbits</h1>" in result


def test_renderer_includes_utf8_charset(renderer):
    """Generated HTML must declare UTF-8 encoding."""

    result = renderer.render(
        "# MedOrbits",
        render_metadata(),
    )

    assert 'charset="UTF-8"' in result or "charset=utf-8" in result.lower()


def test_renderer_includes_viewport_metadata(renderer):
    """Generated HTML must include responsive viewport metadata."""

    result = renderer.render(
        "# MedOrbits",
        render_metadata(),
    )

    assert 'name="viewport"' in result
    assert "width=device-width" in result


# =============================================================================
# METADATA RENDERING
# =============================================================================


def test_renderer_includes_page_title(renderer):
    """Page title must be included in the HTML document."""

    result = renderer.render(
        "# MedOrbits",
        render_metadata(title="Admission Guide"),
    )

    assert "<title>Admission Guide</title>" in result


def test_renderer_includes_description(renderer):
    """Non-empty description must be rendered as metadata."""

    result = renderer.render(
        "# MedOrbits",
        render_metadata(description="MBBS admission information."),
    )

    assert 'name="description"' in result
    assert "MBBS admission information." in result


def test_renderer_includes_author(renderer):
    """Author metadata must be rendered when configured."""

    result = renderer.render(
        "# MedOrbits",
        render_metadata(author="MedOrbits Team"),
    )

    assert 'name="author"' in result
    assert "MedOrbits Team" in result


def test_renderer_handles_empty_metadata(renderer):
    """Empty metadata values must not break rendering."""

    result = renderer.render(
        "# MedOrbits",
        {
            "title": "",
            "description": "",
            "author": "",
        },
    )

    assert "<!DOCTYPE html>" in result
    assert "<h1>MedOrbits</h1>" in result


# =============================================================================
# METADATA ESCAPING
# =============================================================================


@pytest.mark.parametrize(
    "metadata_value",
    [
        '<script>alert("x")</script>',
        '<img src=x onerror="alert(1)">',
        '" onmouseover="alert(1)',
        "'><script>alert(1)</script>",
        "<iframe src='https://example.com'></iframe>",
    ],
)
def test_metadata_is_escaped(renderer, metadata_value):
    """Untrusted metadata must not inject executable HTML."""

    result = renderer.render(
        "# Safe",
        render_metadata(title=metadata_value),
    )

    assert "<script>" not in result.lower()
    assert "<iframe" not in result.lower()
    assert "onerror=" not in result.lower()
    assert "onmouseover=" not in result.lower()


def test_metadata_text_is_preserved_after_escaping(renderer):
    """Escaping must preserve readable metadata text."""

    result = renderer.render(
        "# Safe",
        render_metadata(title="<MedOrbits>"),
    )

    assert "&lt;MedOrbits&gt;" in result
    assert "<MedOrbits>" not in result


# =============================================================================
# MARKDOWN CONTENT
# =============================================================================


def test_renderer_supports_multiple_markdown_elements(renderer):
    """Configured Markdown extensions must render supported elements."""

    markdown = (
        "# Admission Guide\n\n"
        "This is **important** information.\n\n"
        "- MBBS\n"
        "- BDS\n"
        "- BAMS\n"
    )

    result = renderer.render(markdown, render_metadata())

    assert "<h1>Admission Guide</h1>" in result
    assert "<strong>important</strong>" in result
    assert "<li>MBBS</li>" in result
    assert "<li>BDS</li>" in result
    assert "<li>BAMS</li>" in result


def test_renderer_handles_unicode_content(renderer):
    """Unicode and multilingual content must remain readable."""

    result = renderer.render(
        "# MedOrbits\n\nभारत -- Admissions",
        render_metadata(),
    )

    assert "भारत" in result
    assert "Admissions" in result


def test_renderer_handles_empty_markdown(renderer):
    """Empty Markdown must still produce a valid HTML document."""

    result = renderer.render(
        "",
        render_metadata(),
    )

    assert "<!DOCTYPE html>" in result
    assert "</html>" in result


# =============================================================================
# RAW HTML SECURITY
# =============================================================================


def test_renderer_does_not_allow_raw_script_execution(renderer):
    """Raw Markdown HTML must not introduce executable script elements."""

    result = renderer.render(
        "# Safe\n\n<script>alert('unsafe')</script>",
        render_metadata(),
    )

    assert "<script>" not in result.lower()


def test_renderer_blocks_javascript_urls(renderer):
    """JavaScript URLs must not survive HTML sanitization."""

    result = renderer.render(
        "[Unsafe link](javascript:alert%281%29)",
        render_metadata(),
    )

    assert "javascript:" not in result.lower()


def test_renderer_removes_event_handlers(renderer):
    """HTML event-handler attributes must not survive sanitization."""

    result = renderer.render(
        '<img src="invalid" onerror="alert(1)">',
        render_metadata(),
    )

    assert "onerror=" not in result.lower()


# =============================================================================
# OUTPUT CONTRACT
# =============================================================================


def test_renderer_returns_string(renderer):
    """Renderer must return HTML as a string."""

    result = renderer.render(
        "# MedOrbits",
        render_metadata(),
    )

    assert isinstance(result, str)


def test_renderer_produces_closed_html_document(renderer):
    """Generated HTML must contain the closing document elements."""

    result = renderer.render(
        "# MedOrbits",
        render_metadata(),
    )

    assert "</head>" in result
    assert "</body>" in result
    assert result.rstrip().endswith("</html>")
