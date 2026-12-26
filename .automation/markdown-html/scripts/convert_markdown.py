#!/usr/bin/env python3
"""
MedOrbits Global -- Markdown-to-HTML Converter
=============================================

File:
    .automation/markdown-html/scripts/convert_markdown.py

Component:
    Markdown-to-HTML Automation

Version:
    1.0.0

Purpose:
    Convert one approved Markdown source document into HTML
    using the centralized MarkdownConverter implementation.

Responsibilities:
    - Load centralized automation configuration.
    - Validate command-line arguments.
    - Resolve approved input and output directories.
    - Delegate conversion to MarkdownConverter.
    - Respect overwrite protection.
    - Report generated output.
    - Return predictable process exit codes.

Architecture:
    markdown_html.config
    markdown_html.converter
    markdown_html.exceptions

Security:
    - Conversion behavior remains inside the package.
    - No direct HTML rendering logic in this script.
    - No network access.
    - No automatic deployment or publishing.
    - Existing output is protected unless --overwrite is supplied.

Exit Codes:
    0 -- Conversion successful.
    1 -- Conversion or input validation failed.
    2 -- Configuration error.
    3 -- Unexpected execution error.

Implementation status:
    Script implementation provided.
    Repository execution requires verification.
"""

from __future__ import annotations

import argparse
import sys

from pathlib import Path

from markdown_html.config import load_config
from markdown_html.converter import MarkdownConverter
from markdown_html.exceptions import (
    MarkdownHTMLError,
    ConfigurationError,
)


# =============================================================================
# 01. CONSTANTS
# =============================================================================

PROJECT_NAME = "MedOrbits Global"

SCRIPT_VERSION = "1.0.0"

DEFAULT_CONFIG = "config/markdown-html.json"

DEFAULT_INPUT_ROOT = "docs"

DEFAULT_OUTPUT_ROOT = "generated/html"


# =============================================================================
# 02. COMMAND-LINE INTERFACE
# =============================================================================

def build_parser() -> argparse.ArgumentParser:
    """Build the command-line argument parser."""

    parser = argparse.ArgumentParser(
        description=(
            "Convert one approved Markdown document into HTML "
            "using the MedOrbits Markdown-to-HTML automation package."
        )
    )

    parser.add_argument(
        "source",
        help="Markdown source document to convert.",
    )

    parser.add_argument(
        "--config",
        default=DEFAULT_CONFIG,
        help="Path to the automation configuration JSON file.",
    )

    parser.add_argument(
        "--input-root",
        default=DEFAULT_INPUT_ROOT,
        help="Approved Markdown input directory.",
    )

    parser.add_argument(
        "--output-root",
        default=DEFAULT_OUTPUT_ROOT,
        help="HTML output directory.",
    )

    parser.add_argument(
        "--overwrite",
        action="store_true",
        help="Allow replacement of an existing output file.",
    )

    return parser


# =============================================================================
# 03. CONVERSION
# =============================================================================

def convert_document(args: argparse.Namespace) -> Path:
    """
    Convert a single Markdown document.

    Conversion, source validation, output path handling,
    and overwrite behavior are delegated to MarkdownConverter.
    """

    config = load_config(args.config)

    converter = MarkdownConverter(config)

    result = converter.convert(
        source=Path(args.source),
        input_root=Path(args.input_root),
        output_root=Path(args.output_root),
        overwrite=args.overwrite,
    )

    return Path(result)


# =============================================================================
# 04. RESULT REPORTING
# =============================================================================

def report_success(result: Path) -> None:
    """Print a successful conversion result."""

    print(f"Project: {PROJECT_NAME}")
    print(f"Version: {SCRIPT_VERSION}")
    print(f"Generated: {result}")


def report_failure(message: str, exit_code: int) -> int:
    """Print a standardized error message."""

    print(
        f"ERROR: {message}",
        file=sys.stderr,
    )

    return exit_code


# =============================================================================
# 05. MAIN
# =============================================================================

def main() -> int:
    """Execute the Markdown-to-HTML conversion workflow."""

    parser = build_parser()
    args = parser.parse_args()

    try:
        result = convert_document(args)

        report_success(result)

        return 0

    except ConfigurationError as exc:
        return report_failure(
            f"Configuration failure: {exc}",
            2,
        )

    except MarkdownHTMLError as exc:
        return report_failure(
            f"Conversion failed: {exc}",
            1,
        )

    except OSError as exc:
        return report_failure(
            f"File-system operation failed: {exc}",
            1,
        )

    except (ValueError, KeyError, TypeError) as exc:
        return report_failure(
            f"Invalid configuration or argument: {exc}",
            3,
        )

    except Exception as exc:
        return report_failure(
            f"Unexpected execution failure: {exc}",
            3,
        )


# =============================================================================
# 06. ENTRY POINT
# =============================================================================

if __name__ == "__main__":
    raise SystemExit(main())
