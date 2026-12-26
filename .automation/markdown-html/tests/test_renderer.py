"""HTML rendering tests."""

from markdown_html.renderer import HTMLRenderer


def test_renderer_generates_html5(test_config):
    renderer = HTMLRenderer(test_config)

    result = renderer.render(
        "# MedOrbits",
        {
            "title": "MedOrbits",
            "description": "",
            "author": "MedOrbits"
        }
    )

    assert "<!DOCTYPE html>" in result
    assert 'lang="en"' in result
    assert "<h1>MedOrbits</h1>" in result


def test_metadata_is_escaped(test_config):
    renderer = HTMLRenderer(test_config)

    result = renderer.render(
        "# Safe",
        {
            "title": '<script>alert("x")</script>',
            "description": "",
            "author": "MedOrbits"
        }
    )

    assert "<script>" not in result
