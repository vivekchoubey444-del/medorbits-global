"""Secure HTML5 document renderer."""

import html
from pathlib import Path

import bleach
import markdown


ALLOWED_TAGS = set(bleach.sanitizer.ALLOWED_TAGS) | {
    "p", "h1", "h2", "h3", "h4", "h5", "h6",
    "pre", "code", "hr", "br", "div", "span",
    "table", "thead", "tbody", "tr", "th", "td",
    "img", "figure", "figcaption", "dl", "dt", "dd",
    "input", "del", "sup", "sub", "details", "summary"
}

ALLOWED_ATTRIBUTES = {
    "*": ["id", "class", "title"],
    "a": ["href", "title"],
    "img": ["src", "alt", "title", "width", "height"],
    "input": ["type", "checked", "disabled"],
    "th": ["align"],
    "td": ["align"],
}

ALLOWED_PROTOCOLS = {"http", "https", "mailto"}


class HTMLRenderer:
    def __init__(self, config: dict, template_path: Path | None = None):
        self.config = config
        self.template_path = template_path

    def render(self, markdown_content: str, metadata: dict) -> str:
        settings = self.config["markdown"]

        extensions = settings["extensions"]

        if not settings["allow_raw_html"]:
            extensions = [
                extension for extension in extensions
                if extension != "md_in_html"
            ]

        body = markdown.markdown(
            markdown_content,
            extensions=extensions,
            output_format="html5"
        )

        body = bleach.clean(
            body,
            tags=ALLOWED_TAGS,
            attributes=ALLOWED_ATTRIBUTES,
            protocols=ALLOWED_PROTOCOLS,
            strip=True,
            strip_comments=True
        )

        title = html.escape(str(metadata["title"]))
        description = html.escape(
            str(metadata.get("description", ""))
        )
        language = html.escape(
            str(self.config["html"]["language"])
        )

        if self.template_path:
            template = self.template_path.read_text(
                encoding="utf-8"
            )

            return template.format(
                title=title,
                description=description,
                language=language,
                body=body
            )

        return f"""<!DOCTYPE html>
<html lang="{language}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="{description}">
<meta name="generator" content="MedOrbits Markdown-to-HTML">
</head>
<body>
<main>
{body}
</main>
</body>
</html>
"""
