"""Basic Markdown document metadata extraction."""

import re


def extract_metadata(content: str) -> dict:
    metadata = {
        "title": "Untitled Document",
        "description": "",
        "author": "MedOrbits",
    }

    title_match = re.search(
        r"(?m)^#\s+(.+?)\s*$",
        content
    )

    if title_match:
        metadata["title"] = title_match.group(1).strip()

    description_match = re.search(
        r"(?m)^<!--\s*description:\s*(.*?)\s*-->$",
        content,
        re.IGNORECASE
    )

    if description_match:
        metadata["description"] = description_match.group(1)

    return metadata
