#!/usr/bin/env python3
"""
MedOrbits Global -- Batch Markdown Conversion Runner
====================================================

File:
    .automation/markdown-html/scripts/batch_convert.py

Component:
    Markdown-to-HTML Automation / Batch Processing

Version:
    1.0.0

Purpose:
    Execute the configured batch Markdown-to-HTML conversion
    workflow through the centralized package CLI.

Responsibilities:
    - Delegate execution to markdown_html.cli.main.
    - Preserve centralized command-line argument handling.
    - Propagate the package CLI exit code.
    - Avoid duplicating conversion or validation logic.

Architecture:
    markdown_html.cli.main

Execution:
    python scripts/batch_conversion.py

Policy:
    Batch conversion must follow the centralized automation
    configuration and package-level processing rules.

Security:
    - No direct file manipulation.
    - No independent HTML rendering.
    - No network access.
    - No configuration duplication.
    - No bypass of package-level validation.

Exit Codes:
    Propagates the exit code returned by markdown_html.cli.main.

Implementation status:
    Entry-point wrapper implemented.
    Batch workflow behavior depends on the package CLI.
"""

from __future__ import annotations

import sys

from markdown_html.cli import main


# =============================================================================
# 01. MAIN ENTRY POINT
# =============================================================================

def run() -> int:
    """
    Run the centralized batch Markdown conversion workflow.

    The package CLI owns all operational behavior.
    This wrapper only delegates execution and propagates
    its resulting process status.
    """

    try:
        return int(main())

    except KeyboardInterrupt:
        print(
            "INTERRUPTED: Batch conversion cancelled by user.",
            file=sys.stderr,
        )
        return 130


# =============================================================================
# 02. SCRIPT EXECUTION
# =============================================================================

if __name__ == "__main__":
    raise SystemExit(run())

# END OF FILE
