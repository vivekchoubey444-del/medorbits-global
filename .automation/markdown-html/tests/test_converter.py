"""Conversion engine tests."""

from pathlib import Path

import pytest

from markdown_html.converter import MarkdownConverter
from markdown_html.exceptions import OutputExistsError


def test_markdown_conversion(tmp_path, test_config):
    source_root = tmp_path / "input"
    output_root = tmp_path / "output"

    source_root.mkdir()
    source = source_root / "sample.md"
    source.write_text("# MedOrbits\n\nHello world.", encoding="utf-8")

    converter = MarkdownConverter(test_config)

    result = converter.convert(
        source,
        source_root,
        output_root
    )

    assert result.exists()
    assert "<h1>MedOrbits</h1>" in result.read_text(encoding="utf-8")


def test_existing_output_rejected(tmp_path, test_config):
    source_root = tmp_path / "input"
    output_root = tmp_path / "output"

    source_root.mkdir()
    output_root.mkdir()

    source = source_root / "sample.md"
    source.write_text("# Test", encoding="utf-8")

    existing = output_root / "sample.html"
    existing.write_text("Existing", encoding="utf-8")

    converter = MarkdownConverter(test_config)

    with pytest.raises(OutputExistsError):
        converter.convert(source, source_root, output_root)
