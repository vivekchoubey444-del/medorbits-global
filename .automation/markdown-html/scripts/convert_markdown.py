#!/usr/bin/env python3
"""Convert one Markdown document into HTML."""

import argparse
from pathlib import Path

from markdown_html.config import load_config
from markdown_html.converter import MarkdownConverter


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("source")
    parser.add_argument("--config", default="config/markdown-html.json")
    parser.add_argument("--input-root", default="docs")
    parser.add_argument("--output-root", default="generated/html")
    parser.add_argument("--overwrite", action="store_true")

    args = parser.parse_args()

    config = load_config(args.config)
    converter = MarkdownConverter(config)

    result = converter.convert(
        Path(args.source),
        Path(args.input_root),
        Path(args.output_root),
        overwrite=args.overwrite
    )

    print(f"Generated: {result}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
