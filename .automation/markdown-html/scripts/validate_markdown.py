#!/usr/bin/env python3
"""Validate Markdown source documents without generating HTML."""

import argparse
from pathlib import Path

from markdown_html.config import load_config
from markdown_html.exceptions import MarkdownHTMLError
from markdown_html.paths import validate_source
from markdown_html.validator import validate_markdown


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("source")
    parser.add_argument("--config", default="config/markdown-html.json")
    parser.add_argument("--input-root", default="docs")

    args = parser.parse_args()

    try:
        config = load_config(args.config)
        source = validate_source(
            args.source,
            args.input_root,
            tuple(config["input"]["extensions"])
        )

        validate_markdown(
            source,
            config["input"]["maximum_file_size_mb"]
        )

        print(f"VALID: {source}")
        return 0

    except (MarkdownHTMLError, OSError) as exc:
        print(f"INVALID: {exc}")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
