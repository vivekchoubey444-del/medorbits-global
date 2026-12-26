#!/usr/bin/env python3
"""
MedOrbits Global -- Accessibility Issue Form Validator
======================================================

File:
    .automation/markdown-html/scripts/validate_markdown.py

Component:
    Markdown-to-HTML Automation / GitHub Issue Form Validation

Project:
    MedOrbits

Policy:
    MO-ACCESSIBILITY-001

Version:
    1.0.0

Purpose:
    Validate the GitHub Accessibility Issue Form YAML using the
    existing MedOrbits Markdown-to-HTML automation architecture.

Target:
    .github/ISSUE_TEMPLATE/accessibility_issue.yml

Responsibilities:
    - Load centralized automation configuration.
    - Validate source paths using shared path utilities.
    - Validate Markdown source documents when applicable.
    - Parse GitHub Issue Form YAML.
    - Validate GitHub Issue Forms structure.
    - Detect unsupported dropdown configurations.
    - Validate field identifiers and duplicate identifiers.
    - Validate required labels and field properties.
    - Verify accessibility form metadata.
    - Produce structured validation results.
    - Preserve source files without modification.

Dependencies:
    Markdown
    PyYAML
    jsonschema

Security:
    - No network access.
    - No GitHub token required.
    - No source modification.
    - No automatic publishing.
    - No confidential information collection.

Exit Codes:
    0 -- Validation successful.
    1 -- Validation failed.
    2 -- Configuration or automation error.
    3 -- Invalid command or execution error.

Implementation status:
    Script implementation provided.
    Repository execution and GitHub acceptance require verification.
"""

from __future__ import annotations

import argparse
import json
import re
import sys

from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import yaml

from markdown_html.config import load_config
from markdown_html.exceptions import (
    MarkdownHTMLError,
    ValidationError,
    ConfigurationError,
)
from markdown_html.paths import validate_source
from markdown_html.validator import validate_markdown


# =============================================================================
# 01. CONSTANTS
# =============================================================================

PROJECT_NAME = "MedOrbits Global"

SCRIPT_VERSION = "1.0.0"

POLICY_ID = "MO-ACCESSIBILITY-001"

EXPECTED_FORM_NAME = "♿ Accessibility Issue"

EXPECTED_LABELS = {
    "accessibility",
    "needs-triage",
}

VALID_FIELD_TYPES = {
    "markdown",
    "input",
    "textarea",
    "dropdown",
    "checkboxes",
}

VALID_RENDER_TYPES = {
    "markdown",
    "text",
}

REQUIRED_ROOT_PROPERTIES = {
    "name",
    "description",
    "title",
    "labels",
    "assignees",
    "body",
}


# =============================================================================
# 02. EXCEPTIONS
# =============================================================================

class AccessibilityFormValidationError(ValidationError):
    """GitHub Accessibility Issue Form validation failure."""


# =============================================================================
# 03. YAML LOADING
# =============================================================================

def load_issue_form(source: Path) -> dict[str, Any]:
    """Read and parse the accessibility issue form."""

    try:
        content = source.read_text(encoding="utf-8")

    except (OSError, UnicodeError) as exc:
        raise AccessibilityFormValidationError(
            f"Unable to read issue form: {exc}"
        ) from exc

    if not content.strip():
        raise AccessibilityFormValidationError(
            "Accessibility issue form is empty."
        )

    try:
        form = yaml.safe_load(content)

    except yaml.YAMLError as exc:
        raise AccessibilityFormValidationError(
            f"Invalid YAML syntax: {exc}"
        ) from exc

    if not isinstance(form, dict):
        raise AccessibilityFormValidationError(
            "Issue form root must be a YAML mapping."
        )

    return form


# =============================================================================
# 04. ROOT VALIDATION
# =============================================================================

def validate_root(form: dict[str, Any]) -> None:
    """Validate GitHub Issue Form root properties."""

    missing = REQUIRED_ROOT_PROPERTIES - form.keys()

    if missing:
        raise AccessibilityFormValidationError(
            f"Missing root properties: {sorted(missing)}"
        )

    if form["name"] != EXPECTED_FORM_NAME:
        raise AccessibilityFormValidationError(
            "Unexpected accessibility issue form name."
        )

    if not isinstance(form["description"], str):
        raise AccessibilityFormValidationError(
            "Form description must be a string."
        )

    if not isinstance(form["title"], str):
        raise AccessibilityFormValidationError(
            "Form title must be a string."
        )

    if not isinstance(form["labels"], list):
        raise AccessibilityFormValidationError(
            "Form labels must be a list."
        )

    if not isinstance(form["assignees"], list):
        raise AccessibilityFormValidationError(
            "Form assignees must be a list."
        )

    missing_labels = EXPECTED_LABELS - set(form["labels"])

    if missing_labels:
        raise AccessibilityFormValidationError(
            f"Required labels missing: {sorted(missing_labels)}"
        )

    if not isinstance(form["body"], list):
        raise AccessibilityFormValidationError(
            "Form body must be a list."
        )


# =============================================================================
# 05. FIELD VALIDATION
# =============================================================================

def validate_field(
    field: dict[str, Any],
    index: int,
    identifiers: list[str],
    statistics: Counter,
) -> None:
    """Validate an individual GitHub Issue Form field."""

    if not isinstance(field, dict):
        raise AccessibilityFormValidationError(
            f"Body entry {index} must be a mapping."
        )

    field_type = field.get("type")

    if field_type not in VALID_FIELD_TYPES:
        raise AccessibilityFormValidationError(
            f"Unsupported field type at index {index}: {field_type}"
        )

    statistics[field_type] += 1

    attributes = field.get("attributes")

    if not isinstance(attributes, dict):
        raise AccessibilityFormValidationError(
            f"Field at index {index} requires attributes."
        )

    # -------------------------------------------------------------------------
    # Markdown blocks
    # -------------------------------------------------------------------------

    if field_type == "markdown":
        value = attributes.get("value")

        if not isinstance(value, str) or not value.strip():
            raise AccessibilityFormValidationError(
                f"Markdown block {index} requires a non-empty value."
            )

        return

    # -------------------------------------------------------------------------
    # Field identifiers
    # -------------------------------------------------------------------------

    identifier = field.get("id")

    if not isinstance(identifier, str) or not identifier.strip():
        raise AccessibilityFormValidationError(
            f"Field at index {index} requires an ID."
        )

    if not re.fullmatch(r"[a-z0-9_-]+", identifier):
        raise AccessibilityFormValidationError(
            f"Invalid field identifier: {identifier}"
        )

    identifiers.append(identifier)

    # -------------------------------------------------------------------------
    # Labels and descriptions
    # -------------------------------------------------------------------------

    label = attributes.get("label")

    if not isinstance(label, str) or not label.strip():
        raise AccessibilityFormValidationError(
            f"Field {identifier} requires a label."
        )

    description = attributes.get("description")

    if description is not None and not isinstance(description, str):
        raise AccessibilityFormValidationError(
            f"Invalid description in field {identifier}."
        )

    # -------------------------------------------------------------------------
    # Dropdown validation
    # -------------------------------------------------------------------------

    if field_type == "dropdown":
        options = attributes.get("options")

        if not isinstance(options, list) or not options:
            raise AccessibilityFormValidationError(
                f"Dropdown {identifier} requires options."
            )

        if any(
            not isinstance(option, str) or not option.strip()
            for option in options
        ):
            raise AccessibilityFormValidationError(
                f"Dropdown {identifier} contains invalid options."
            )

        if len(options) != len(set(options)):
            raise AccessibilityFormValidationError(
                f"Dropdown {identifier} contains duplicate options."
            )

        if "multiple" in attributes:
            raise AccessibilityFormValidationError(
                f"Dropdown {identifier} uses unsupported "
                "'multiple' configuration. "
                "Use type: checkboxes for multi-selection."
            )

    # -------------------------------------------------------------------------
    # Checkbox validation
    # -------------------------------------------------------------------------

    if field_type == "checkboxes":
        options = attributes.get("options")

        if not isinstance(options, list) or not options:
            raise AccessibilityFormValidationError(
                f"Checkbox field {identifier} requires options."
            )

        option_labels = []

        for option in options:
            if not isinstance(option, dict):
                raise AccessibilityFormValidationError(
                    f"Invalid checkbox option in {identifier}."
                )

            option_label = option.get("label")

            if not isinstance(option_label, str) or not option_label.strip():
                raise AccessibilityFormValidationError(
                    f"Invalid checkbox label in {identifier}."
                )

            if "required" in option and not isinstance(
                option["required"], bool
            ):
                raise AccessibilityFormValidationError(
                    f"Invalid checkbox required property in {identifier}."
                )

            option_labels.append(option_label)

        if len(option_labels) != len(set(option_labels)):
            raise AccessibilityFormValidationError(
                f"Duplicate checkbox options in {identifier}."
            )

    # -------------------------------------------------------------------------
    # Textarea validation
    # -------------------------------------------------------------------------

    if field_type == "textarea":
        render = attributes.get("render")

        if render is not None and render not in VALID_RENDER_TYPES:
            raise AccessibilityFormValidationError(
                f"Unsupported textarea render mode in {identifier}."
            )

    # -------------------------------------------------------------------------
    # Required validation
    # -------------------------------------------------------------------------

    validations = field.get("validations", {})

    if not isinstance(validations, dict):
        raise AccessibilityFormValidationError(
            f"Invalid validations configuration in {identifier}."
        )

    required = validations.get("required")

    if required is not None and not isinstance(required, bool):
        raise AccessibilityFormValidationError(
            f"Invalid required property in {identifier}."
        )


# =============================================================================
# 06. COMPLETE FORM VALIDATION
# =============================================================================

def validate_form(form: dict[str, Any]) -> dict[str, Any]:
    """Validate the complete accessibility issue form."""

    validate_root(form)

    identifiers: list[str] = []
    statistics = Counter()

    for index, field in enumerate(form["body"]):
        validate_field(
            field=field,
            index=index,
            identifiers=identifiers,
            statistics=statistics,
        )

    duplicates = [
        identifier
        for identifier, count in Counter(identifiers).items()
        if count > 1
    ]

    if duplicates:
        raise AccessibilityFormValidationError(
            f"Duplicate field IDs: {duplicates}"
        )

    return {
        "total_body_entries": len(form["body"]),
        "markdown_fields": statistics["markdown"],
        "input_fields": statistics["input"],
        "textarea_fields": statistics["textarea"],
        "dropdown_fields": statistics["dropdown"],
        "checkbox_fields": statistics["checkboxes"],
        "unique_field_ids": len(identifiers),
        "required_labels": sorted(EXPECTED_LABELS),
    }


# =============================================================================
# 07. SOURCE VALIDATION
# =============================================================================

def validate_source_file(
    source_argument: str,
    input_root: str,
    config: dict[str, Any],
) -> tuple[Path, dict[str, Any]]:
    """Validate source path and YAML issue form."""

    extensions = tuple(config["input"]["extensions"])

    source = validate_source(
        source_argument,
        input_root,
        extensions,
    )

    validate_markdown(
        source,
        config["input"]["maximum_file_size_mb"],
    )

    form = load_issue_form(source)

    statistics = validate_form(form)

    return source, statistics


# =============================================================================
# 08. OUTPUT
# =============================================================================

def print_result(
    source: Path,
    statistics: dict[str, Any],
    json_output: bool,
) -> None:
    """Print validation result."""

    result = {
        "status": "valid",
        "project": PROJECT_NAME,
        "policy": POLICY_ID,
        "version": "3.0.0",
        "validator_version": SCRIPT_VERSION,
        "source": str(source),
        "validated_at": datetime.now(
            timezone.utc
        ).isoformat(),
        "statistics": statistics,
    }

    if json_output:
        print(
            json.dumps(
                result,
                indent=2,
                ensure_ascii=False,
            )
        )
        return

    print("=" * 72)
    print("MEDORBITS ACCESSIBILITY ISSUE FORM VALIDATION")
    print("=" * 72)

    print(f"Status: {result['status'].upper()}")
    print(f"Project: {PROJECT_NAME}")
    print(f"Policy: {POLICY_ID}")
    print(f"Form version: {result['version']}")
    print(f"Validator version: {SCRIPT_VERSION}")
    print(f"Source: {source}")

    print("\nVALIDATION STATISTICS")

    for key, value in statistics.items():
        print(f"{key}: {value}")

    print("=" * 72)


# =============================================================================
# 09. COMMAND-LINE INTERFACE
# =============================================================================

def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "Validate the MedOrbits GitHub Accessibility "
            "Issue Form using shared automation utilities."
        )
    )

    parser.add_argument(
        "source",
        help="Path to the accessibility issue YAML form.",
    )

    parser.add_argument(
        "--config",
        default="config/markdown-html.json",
        help="Automation configuration JSON path.",
    )

    parser.add_argument(
        "--input-root",
        default=".",
        help="Approved source root directory.",
    )

    parser.add_argument(
        "--json",
        action="store_true",
        help="Return structured JSON validation results.",
    )

    return parser


# =============================================================================
# 10. MAIN
# =============================================================================

def main() -> int:
    parser = build_parser()
    args = parser.parse_args()

    try:
        config = load_config(args.config)

        source, statistics = validate_source_file(
            source_argument=args.source,
            input_root=args.input_root,
            config=config,
        )

        print_result(
            source=source,
            statistics=statistics,
            json_output=args.json,
        )

        return 0

    except ConfigurationError as exc:
        print(
            f"CONFIGURATION ERROR: {exc}",
            file=sys.stderr,
        )
        return 2

    except AccessibilityFormValidationError as exc:
        print(
            f"INVALID ISSUE FORM: {exc}",
            file=sys.stderr,
        )
        return 1

    except MarkdownHTMLError as exc:
        print(
            f"VALIDATION ERROR: {exc}",
            file=sys.stderr,
        )
        return 1

    except (OSError, ValueError, KeyError) as exc:
        print(
            f"EXECUTION ERROR: {exc}",
            file=sys.stderr,
        )
        return 3


if __name__ == "__main__":
    raise SystemExit(main())
