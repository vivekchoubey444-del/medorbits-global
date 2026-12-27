"""Markdown conversion engine tests for MedOrbits Global."""

from pathlib import Path

import pytest

from markdown_html.converter import MarkdownConverter
from markdown_html.exceptions import OutputExistsError, ValidationError


# =============================================================================
# BASIC CONVERSION
# =============================================================================


def test_markdown_conversion(
    tmp_path: Path,
    test_config: dict,
) -> None:
    """A valid Markdown document must produce an HTML output."""

    source_root = tmp_path / "input"
    output_root = tmp_path / "output"

    source_root.mkdir()
    output_root.mkdir()

    source = source_root / "sample.md"
    source.write_text(
        "# MedOrbits\n\nHello world.",
        encoding="utf-8",
    )

    converter = MarkdownConverter(test_config)

    result = converter.convert(
        source,
        source_root,
        output_root,
    )

    assert result.exists()
    assert result.is_file()

    html = result.read_text(encoding="utf-8")

    assert "<h1" in html
    assert "MedOrbits</h1>" in html
    assert "Hello world." in html
    assert "<!DOCTYPE html>" in html


# =============================================================================
# OUTPUT PROTECTION
# =============================================================================


def test_existing_output_rejected(
    tmp_path: Path,
    test_config: dict,
) -> None:
    """Existing output must not be overwritten by default."""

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
        converter.convert(
            source,
            source_root,
            output_root,
        )

    assert existing.read_text(encoding="utf-8") == "Existing"


def test_source_file_preserved(
    tmp_path: Path,
    test_config: dict,
) -> None:
    """Conversion must never modify the original Markdown source."""

    source_root = tmp_path / "input"
    output_root = tmp_path / "output"

    source_root.mkdir()
    output_root.mkdir()

    source = source_root / "sample.md"
    original = "# MedOrbits\n\nOriginal content."
    source.write_text(original, encoding="utf-8")

    converter = MarkdownConverter(test_config)

    converter.convert(
        source,
        source_root,
        output_root,
    )

    assert source.read_text(encoding="utf-8") == original


# =============================================================================
# DIRECTORY HANDLING
# =============================================================================


def test_nested_markdown_conversion(
    tmp_path: Path,
    test_config: dict,
) -> None:
    """Nested source files must retain their relative output structure."""

    source_root = tmp_path / "input"
    output_root = tmp_path / "output"

    nested = source_root / "guides" / "admissions"
    nested.mkdir(parents=True)
    output_root.mkdir()

    source = nested / "guide.md"
    source.write_text(
        "# Admission Guide\n\nMedOrbits documentation.",
        encoding="utf-8",
    )

    converter = MarkdownConverter(test_config)

    result = converter.convert(
        source,
        source_root,
        output_root,
    )

    assert result.exists()
    assert result == output_root / "guides" / "admissions" / "guide.html"


# =============================================================================
# INPUT VALIDATION
# =============================================================================


def test_unsupported_extension_rejected(
    tmp_path: Path,
    test_config: dict,
) -> None:
    """Unsupported input extensions must not be converted."""

    source_root = tmp_path / "input"
    output_root = tmp_path / "output"

    source_root.mkdir()
    output_root.mkdir()

    source = source_root / "document.txt"
    source.write_text("Not Markdown", encoding="utf-8")

    converter = MarkdownConverter(test_config)

    with pytest.raises(ValidationError):
        converter.convert(
            source,
            source_root,
            output_root,
        )


def test_empty_markdown_rejected(
    tmp_path: Path,
    test_config: dict,
) -> None:
    """Empty Markdown source must fail validation."""

    source_root = tmp_path / "input"
    output_root = tmp_path / "output"

    source_root.mkdir()
    output_root.mkdir()

    source = source_root / "empty.md"
    source.write_text("", encoding="utf-8")

    converter = MarkdownConverter(test_config)

    with pytest.raises(ValidationError):
        converter.convert(
            source,
            source_root,
            output_root,
        )


def test_path_traversal_rejected(
    tmp_path: Path,
    test_config: dict,
) -> None:
    """Source paths outside the approved input root must be rejected."""

    source_root = tmp_path / "input"
    output_root = tmp_path / "output"

    source_root.mkdir()
    output_root.mkdir()

    outside = tmp_path / "outside.md"
    outside.write_text("# Outside", encoding="utf-8")

    converter = MarkdownConverter(test_config)

    with pytest.raises((ValidationError, ValueError)):
        converter.convert(
            outside,
            source_root,
            output_root,
        )


# =============================================================================
# EXECUTION POLICY
# =============================================================================


def test_dry_run_does_not_create_output(
    tmp_path: Path,
    test_config: dict,
) -> None:
    """Dry-run execution must not create generated HTML files."""

    source_root = tmp_path / "input"
    output_root = tmp_path / "output"

    source_root.mkdir()
    output_root.mkdir()

    source = source_root / "sample.md"
    source.write_text("# MedOrbits", encoding="utf-8")

    test_config["processing"]["mode"] = "dry_run"

    converter = MarkdownConverter(test_config)

    result = converter.convert(
        source,
        source_root,
        output_root,
    )

    assert result is None or not Path(result).exists()
    assert not (output_root / "sample.html").exists()


# =============================================================================
# SECURITY
# =============================================================================


def test_raw_html_not_rendered(
    tmp_path: Path,
    test_config: dict,
) -> None:
    """Raw HTML in Markdown must not become executable HTML output."""

    source_root = tmp_path / "input"
    output_root = tmp_path / "output"

    source_root.mkdir()
    output_root.mkdir()

    source = source_root / "unsafe.md"
    source.write_text(
        "# Safe heading\n\n"
        "<script>alert('unsafe')</script>\n",
        encoding="utf-8",
    )

    converter = MarkdownConverter(test_config)

    result = converter.convert(
        source,
        source_root,
        output_root,
    )

    if result is not None and Path(result).exists():
        html = Path(result).read_text(encoding="utf-8").lower()

        assert "<script>" not in html
        assert "onerror=" not in html
        assert "javascript:" not in html


# =============================================================================
# OUTPUT INTEGRITY
# =============================================================================


def test_output_is_valid_utf8(
    tmp_path: Path,
    test_config: dict,
) -> None:
    """Generated HTML must be readable as UTF-8."""

    source_root = tmp_path / "input"
    output_root = tmp_path / "output"

    source_root.mkdir()
    output_root.mkdir()

    source = source_root / "unicode.md"
    source.write_text(
        "# MedOrbits\n\nAdmissions – भारत.",
        encoding="utf-8",
    )

    converter = MarkdownConverter(test_config)

    result = converter.convert(
        source,
        source_root,
        output_root,
    )

    if result is not None:
        html = Path(result).read_text(encoding="utf-8")
        assert "MedOrbits" in html
