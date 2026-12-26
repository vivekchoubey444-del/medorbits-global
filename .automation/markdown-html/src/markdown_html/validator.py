"""Markdown input and generated HTML validation."""

import re
from pathlib import Path

from markdown_html.exceptions import ValidationError


def validate_markdown(
    source: Path,
    maximum_size_mb: float = 10
) -> str:
    if source.suffix.lower() not in (".md", ".markdown"):
        raise ValidationError("Unsupported Markdown file.")

    if not source.is_file():
        raise ValidationError("Markdown source does not exist.")

    maximum_bytes = int(maximum_size_mb * 1024 * 1024)

    if source.stat().st_size > maximum_bytes:
        raise ValidationError("Markdown file exceeds configured size.")

    try:
        content = source.read_text(encoding="utf-8")
    except (OSError, UnicodeError) as exc:
        raise ValidationError(
            f"Unable to read Markdown: {exc}"
        ) from exc

    if not content.strip():
        raise ValidationError("Markdown source is empty.")

    return content


def validate_html(content: str) -> None:
    if not content.strip():
        raise ValidationError("Generated HTML is empty.")

    if "<!doctype html>" not in content.lower():
        raise ValidationError("HTML5 doctype is missing.")

    if "<html" not in content.lower():
        raise ValidationError("HTML root element is missing.")

    if "</html>" not in content.lower():
        raise ValidationError("HTML closing element is missing.")

    if re.search(r"<script\b", content, re.IGNORECASE):
        raise ValidationError("Unexpected executable script element.")

    if re.search(r"\son[a-z]+\s*=", content, re.IGNORECASE):
        raise ValidationError("Inline event handler detected.")
