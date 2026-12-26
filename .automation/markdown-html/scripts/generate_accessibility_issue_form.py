#!/usr/bin/env python3
"""
MedOrbits Global -- GitHub Accessibility Issue Form Generator
============================================================

File:
    .automation/markdown-html/scripts/generate_accessibility_issue_form.py

Target:
    .github/ISSUE_TEMPLATE/accessibility_issue.yml

Project:
    MedOrbits

Component:
    GitHub Issue Forms

Policy:
    MO-ACCESSIBILITY-001

Version:
    1.0.0

Purpose:
    Generate and validate the enterprise accessibility issue form
    used by MedOrbits contributors and accessibility reviewers.

Features:
    - Generate the complete GitHub accessibility issue form.
    - Preserve the 27-section/field reporting architecture.
    - Validate YAML syntax.
    - Validate GitHub Issue Forms field types.
    - Validate field identifiers and required properties.
    - Validate dropdown and checkbox options.
    - Validate issue labels and form metadata.
    - Prevent accidental overwriting.
    - Support explicit overwrite.
    - Write output atomically.
    - Generate SHA-256 output checksum.
    - Provide structured execution results.

Security:
    - No credentials or tokens are required.
    - No network access is performed.
    - Output paths are restricted to the repository root.
    - Existing files are protected unless overwrite is enabled.

Implementation status:
    Generator implementation is provided.
    Repository execution and GitHub acceptance require verification.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import tempfile

from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import yaml


# =============================================================================
# 01. CONSTANTS
# =============================================================================

PROJECT_NAME = "MedOrbits Global"

SCRIPT_VERSION = "1.0.0"

FORM_VERSION = "3.0.0"

POLICY_ID = "MO-ACCESSIBILITY-001"

FORM_FILENAME = "accessibility_issue.yml"

DEFAULT_OUTPUT = (
    ".github/ISSUE_TEMPLATE/accessibility_issue.yml"
)

VALID_FIELD_TYPES = {
    "markdown",
    "input",
    "textarea",
    "dropdown",
    "checkboxes",
}

REQUIRED_FORM_LABELS = {
    "accessibility",
    "needs-triage",
}

SHA256_CHUNK_SIZE = 1024 * 1024


# =============================================================================
# 02. EXCEPTIONS
# =============================================================================

class GeneratorError(Exception):
    """Base generator exception."""


class RepositoryError(GeneratorError):
    """Repository path or structure error."""


class FormValidationError(GeneratorError):
    """Invalid GitHub Issue Form definition."""


class OutputExistsError(GeneratorError):
    """Output already exists and overwrite is disabled."""


# =============================================================================
# 03. ACCESSIBILITY ISSUE FORM SOURCE
# =============================================================================

FORM_YAML = r'''# =============================================================================
# MEDORBITS GLOBAL
# GitHub Issue Form: Enterprise Accessibility Issue Report
# File: .github/ISSUE_TEMPLATE/accessibility_issue.yml
# Project: MedOrbits
# Platform: GitHub Issue Forms
# Policy: MO-ACCESSIBILITY-001
# Version: 3.0.0
# Status: Maintained - implementation verification required
#
# PURPOSE
#   - Identify and document accessibility barriers.
#   - Support WCAG 2.2 Level AA-oriented assessment.
#   - Capture reproducible assistive technology test results.
#   - Support impact-based triage and remediation.
#   - Establish measurable accessibility acceptance criteria.
#
# STANDARD
#   Target: WCAG 2.2 Level AA
#   Reference: https://www.w3.org/TR/WCAG22/
#
# AUTOMATION
#   Workflow: .github/workflows/accessibility-triage.yml
#   Initial labels: accessibility, needs-triage
#
# SECURITY AND PRIVACY
#   - Do not submit confidential personal or medical information.
#   - Do not upload private student or applicant records.
#   - Do not disclose security vulnerabilities through this form.
#
# =============================================================================

name: "♿ Accessibility Issue"
description: >
  Report accessibility barriers, WCAG concerns, assistive technology
  incompatibilities, accessibility regressions or inclusive design
  improvements throughout MedOrbits.
title: "[ACCESSIBILITY]: "
labels:
  - accessibility
  - needs-triage
assignees: []

body:
  # ---------------------------------------------------------------------------
  # 01. INTRODUCTION
  # ---------------------------------------------------------------------------

  - type: markdown
    attributes:
      value: |
        # MedOrbits -- Enterprise Accessibility Report

        Help make MedOrbits accessible, inclusive and usable for everyone.

        Use this form to report accessibility barriers affecting users
        across different abilities, devices, browsers and assistive
        technologies.

        **Accessibility target: WCAG 2.2 Level AA.**

        ### Before submitting

        - Search existing accessibility issues.
        - Identify the affected page, component or user journey.
        - Provide reproducible testing instructions.
        - Identify the applicable WCAG success criterion when possible.
        - Include assistive technology and browser details when relevant.
        - Describe expected and actual behaviour.
        - Remove personal, confidential and sensitive information.
        - Do not upload private student, applicant or patient records.

        ### Accessibility principles

        - Perceivable
        - Operable
        - Understandable
        - Robust

        ### Official references

        - WCAG 2.2: https://www.w3.org/TR/WCAG22/
        - WAI: https://www.w3.org/WAI/
        - ARIA Authoring Practices: https://www.w3.org/WAI/ARIA/apg/
        - WCAG Understanding: https://www.w3.org/WAI/WCAG22/Understanding/

        Automated testing can identify some accessibility problems but
        does not independently establish full WCAG conformance.

  # ---------------------------------------------------------------------------
  # 02. ACCESSIBILITY CLASSIFICATION
  # ---------------------------------------------------------------------------

  - type: dropdown
    id: issue_category
    attributes:
      label: "1. Accessibility Issue Category"
      description: "Select the primary accessibility barrier."
      options:
        - Keyboard Navigation
        - Screen Reader Compatibility
        - Color Contrast
        - Visual Accessibility
        - Semantic HTML
        - ARIA Implementation
        - Focus Management
        - Focus Visibility
        - Form Accessibility
        - Error Identification and Validation
        - Accessible Authentication
        - Navigation and Landmarks
        - Heading Structure
        - Images and Alternative Text
        - Audio / Video Captions
        - Transcripts and Media Alternatives
        - Motion and Animation
        - Reduced Motion
        - Responsive Accessibility
        - Mobile Accessibility
        - Touch Target Accessibility
        - Tables and Data Presentation
        - Dialogs / Modals
        - Notifications and Live Regions
        - Language and Localization
        - Cognitive Accessibility
        - Reading Order
        - Accessible Documents
        - Session Timeout and Recovery
        - Dragging and Pointer Gestures
        - Authentication and Security
        - Accessibility Regression
        - Other
    validations:
      required: true

  - type: dropdown
    id: accessibility_severity
    attributes:
      label: "2. Accessibility Impact"
      description: "Select the highest observed impact on affected users."
      options:
        - Critical -- Essential functionality is completely inaccessible
        - High -- Major user journey is significantly obstructed
        - Medium -- Important functionality has accessibility barriers
        - Low -- Minor accessibility inconvenience
        - Informational -- Improvement recommendation
    validations:
      required: true

  - type: dropdown
    id: wcag_level
    attributes:
      label: "3. Relevant WCAG Conformance Level"
      description: "Select the suspected requirement, if known."
      options:
        - WCAG 2.2 Level A
        - WCAG 2.2 Level AA
        - WCAG 2.2 Level AAA
        - WCAG 2.1 Requirement
        - General Accessibility Concern
        - Not Sure
    validations:
      required: true

  # ---------------------------------------------------------------------------
  # 03. AFFECTED COMPONENT
  # ---------------------------------------------------------------------------

  - type: dropdown
    id: affected_module
    attributes:
      label: "4. Affected MedOrbits Module"
      description: "Select the main affected platform area."
      options:
        - Homepage
        - Navigation / Header
        - Footer
        - Search and Filtering
        - Authentication / Login
        - Registration
        - Password Recovery
        - Student Dashboard
        - Admin Dashboard
        - MBBS Admissions
        - BDS Admissions
        - BAMS / BHMS / BUMS Admissions
        - Paramedical Admissions
        - NEET / Counselling
        - College Directory
        - University Directory
        - Course Information
        - Fee Structure
        - Scholarship Information
        - Document Management
        - Forms and Applications
        - Career and Job Assistance
        - Notifications
        - Modal / Dialog Components
        - Data Tables
        - Charts and Statistics
        - User Profile
        - Payment Interface
        - Help Centre
        - Other
    validations:
      required: true

  - type: input
    id: affected_page
    attributes:
      label: "5. Affected Page or URL"
      description: "Provide the public URL or application route."
      placeholder: "Example: https://medorbits.in/admissions/mbbs"
    validations:
      required: true

  - type: input
    id: affected_element
    attributes:
      label: "6. Affected UI Element"
      description: "Identify the affected component or interaction."
      placeholder: "Example: Search button, navigation menu, admission form"
    validations:
      required: false

  - type: input
    id: affected_file
    attributes:
      label: "7. Relevant Source File"
      description: "Provide the repository-relative path if known."
      placeholder: "Example: apps/web/src/components/navigation/Header.tsx"
    validations:
      required: false

  # ---------------------------------------------------------------------------
  # 04. USER IMPACT
  # ---------------------------------------------------------------------------

  - type: dropdown
    id: affected_user_group
    attributes:
      label: "8. Potentially Affected Users"
      description: "Select all potentially affected user groups."
      multiple: true
      options:
        - Keyboard-Only Users
        - Screen Reader Users
        - Users with Low Vision
        - Users with Color Vision Deficiencies
        - Users with Blindness
        - Users with Hearing Disabilities
        - Users with Motor Disabilities
        - Users with Cognitive Disabilities
        - Users with Reading Difficulties
        - Users with Photosensitivity
        - Users Using Mobile Devices
        - Users with Temporary Disabilities
        - Users with Situational Limitations
        - General Users
        - Not Yet Determined
    validations:
      required: true

  - type: textarea
    id: user_impact
    attributes:
      label: "9. Accessibility Impact Description"
      description: "Explain how the barrier affects users and their tasks."
      placeholder: |
        Describe:

        - What the user cannot do.
        - Which interaction or journey is affected.
        - Whether the problem blocks essential functionality.
        - Whether an accessible workaround exists.
        - Whether multiple pages or components are affected.
        - Whether the barrier is persistent or intermittent.
      render: markdown
    validations:
      required: true

  # ---------------------------------------------------------------------------
  # 05. ACCESSIBILITY STANDARDS
  # ---------------------------------------------------------------------------

  - type: dropdown
    id: wcag_principle
    attributes:
      label: "10. Relevant WCAG Principle"
      description: "Select the applicable POUR principle."
      options:
        - Perceivable
        - Operable
        - Understandable
        - Robust
        - Multiple Principles
        - Not Sure
    validations:
      required: true

  - type: input
    id: wcag_success_criterion
    attributes:
      label: "11. WCAG Success Criterion"
      description: "Provide the criterion number and name if known."
      placeholder: "Example: 2.4.7 Focus Visible"
    validations:
      required: false

  - type: textarea
    id: standards_reference
    attributes:
      label: "12. Standards or Reference Documentation"
      description: "Provide relevant standards and supporting references."
      placeholder: |
        WCAG reference:
        Success criterion:
        WAI-ARIA reference:
        HTML specification:
        Other accessibility guidance:
      render: markdown
    validations:
      required: false

  # ---------------------------------------------------------------------------
  # 06. ASSISTIVE TECHNOLOGY
  # ---------------------------------------------------------------------------

  - type: dropdown
    id: assistive_technology
    attributes:
      label: "13. Assistive Technology Used"
      description: "Select all technologies used during testing."
      multiple: true
      options:
        - NVDA
        - JAWS
        - VoiceOver
        - TalkBack
        - Narrator
        - Dragon NaturallySpeaking
        - Keyboard Only
        - Screen Magnifier
        - High Contrast Mode
        - Switch Control
        - Voice Control
        - Other
        - Not Applicable
        - Not Tested
    validations:
      required: false

  - type: input
    id: assistive_technology_version
    attributes:
      label: "14. Assistive Technology Version"
      description: "Provide the version where available."
      placeholder: "Example: NVDA version or VoiceOver OS version"
    validations:
      required: false

  - type: input
    id: browser
    attributes:
      label: "15. Browser and Version"
      description: "Identify the browser used for reproduction."
      placeholder: "Example: Chrome 130, Firefox, Safari or Edge"
    validations:
      required: false

  - type: input
    id: operating_system
    attributes:
      label: "16. Operating System / Device"
      description: "Identify the device and operating system."
      placeholder: "Example: Windows 11, macOS, Android or iOS"
    validations:
      required: false

  # ---------------------------------------------------------------------------
  # 07. REPRODUCTION DETAILS
  # ---------------------------------------------------------------------------

  - type: textarea
    id: reproduction_steps
    attributes:
      label: "17. Steps to Reproduce"
      description: "Provide precise and repeatable instructions."
      placeholder: |
        1. Open the affected page.
        2. Navigate to the affected component.
        3. Use the relevant keyboard or assistive technology.
        4. Perform the affected interaction.
        5. Observe the accessibility barrier.

        Include any required initial conditions.
      render: text
    validations:
      required: true

  - type: textarea
    id: expected_accessibility
    attributes:
      label: "18. Expected Accessible Behaviour"
      description: "Describe the expected behaviour."
      placeholder: |
        Explain how the component should behave.

        Consider:
        - Keyboard operation
        - Accessible name and role
        - Focus order and visibility
        - Screen reader announcement
        - Error identification
        - Alternative interaction methods
      render: markdown
    validations:
      required: true

  - type: textarea
    id: actual_accessibility
    attributes:
      label: "19. Actual Behaviour"
      description: "Describe the observed accessibility failure."
      placeholder: |
        Explain:

        - What currently happens.
        - What the user experiences.
        - Which accessibility expectation is not met.
        - Whether the failure is reproducible.
        - Whether a workaround is available.
      render: markdown
    validations:
      required: true

  # ---------------------------------------------------------------------------
  # 08. TECHNICAL AND VISUAL EVIDENCE
  # ---------------------------------------------------------------------------

  - type: textarea
    id: technical_details
    attributes:
      label: "20. Technical Observations"
      description: "Include relevant non-sensitive implementation details."
      placeholder: |
        HTML semantics:
        Accessible name:
        ARIA role:
        ARIA attributes:
        Keyboard behaviour:
        Focus behaviour:
        DOM or accessibility tree observations:
        Contrast measurements:
        Console errors:
        Accessibility testing results:
      render: text
    validations:
      required: false

  - type: textarea
    id: screenshots
    attributes:
      label: "21. Screenshots / Visual Evidence"
      description: >
        Describe the evidence to be attached after creating the issue.
        Remove personal, confidential and sensitive information.
      placeholder: |
        Evidence description:
        Affected screen or component:
        Screenshot or recording filename:
        Expected versus actual visual behaviour:

        Attach files after submitting the issue.
      render: markdown
    validations:
      required: false

  - type: textarea
    id: testing_tools
    attributes:
      label: "22. Accessibility Testing Tools"
      description: "List the tools and testing methods used."
      placeholder: |
        Automated tools:
        - axe DevTools
        - Lighthouse
        - WAVE
        - Accessibility Insights

        Manual methods:
        - Keyboard-only testing
        - Screen reader testing
        - Zoom and magnification testing
        - Contrast measurement
        - Responsive viewport testing

        Include relevant results when available.
      render: markdown
    validations:
      required: false

  # ---------------------------------------------------------------------------
  # 09. REMEDIATION AND ACCEPTANCE
  # ---------------------------------------------------------------------------

  - type: textarea
    id: proposed_solution
    attributes:
      label: "23. Proposed Accessibility Improvement"
      description: "Describe a potential remediation."
      placeholder: |
        Suggested improvements:

        - Correct semantic HTML.
        - Provide accessible names and labels.
        - Implement complete keyboard support.
        - Improve visible focus indicators.
        - Correct color contrast.
        - Use appropriate ARIA attributes.
        - Improve screen reader announcements.
        - Provide captions and alternative text.
        - Respect reduced-motion preferences.
        - Improve form instructions and error messages.

        Include technical implementation details if known.
      render: markdown
    validations:
      required: false

  - type: textarea
    id: acceptance_criteria
    attributes:
      label: "24. Accessibility Acceptance Criteria"
      description: "Define measurable conditions for accepting the fix."
      placeholder: |
        - [ ] The affected component is keyboard accessible.
        - [ ] Focus order is logical and predictable.
        - [ ] Focus is visible and not obscured.
        - [ ] Accessible names, roles and states are available.
        - [ ] Screen reader output is meaningful.
        - [ ] Applicable contrast requirements are satisfied.
        - [ ] Forms provide accessible instructions and errors.
        - [ ] Responsive layouts remain accessible.
        - [ ] Motion preferences are respected where applicable.
        - [ ] Applicable WCAG criteria have been verified.
        - [ ] Automated accessibility checks pass.
        - [ ] Relevant manual assistive technology tests pass.
        - [ ] No accessibility regressions are introduced.
      render: markdown
    validations:
      required: false

  # ---------------------------------------------------------------------------
  # 10. CONTRIBUTION
  # ---------------------------------------------------------------------------

  - type: dropdown
    id: contribution_interest
    attributes:
      label: "25. Contribution Availability"
      description: "Indicate how you can help resolve this issue."
      options:
        - I can implement the correction.
        - I can help with accessibility testing.
        - I can provide design recommendations.
        - I can help with documentation.
        - I can review a proposed solution.
        - I can provide additional evidence.
        - I can provide feedback only.
        - I am not available to contribute.
    validations:
      required: false

  # ---------------------------------------------------------------------------
  # 11. ADDITIONAL CONTEXT
  # ---------------------------------------------------------------------------

  - type: textarea
    id: additional_context
    attributes:
      label: "26. Additional Information"
      description: "Provide additional information relevant to investigation."
      placeholder: |
        Additional observations:
        Related accessibility issues:
        Related pull requests:
        Affected releases:
        Regression history:
        Other relevant context:
      render: markdown
    validations:
      required: false

  # ---------------------------------------------------------------------------
  # 12. SUBMISSION VERIFICATION
  # ---------------------------------------------------------------------------

  - type: checkboxes
    id: confirmation
    attributes:
      label: "27. Submission Checklist"
      description: "Confirm each requirement before submitting."
      options:
        - label: I have searched existing accessibility issues.
          required: true
        - label: I have identified the affected page or component.
          required: true
        - label: I have provided reproducible testing instructions.
          required: true
        - label: I have described the expected accessible behaviour.
          required: true
        - label: I have described the actual accessibility barrier.
          required: true
        - label: I have included relevant WCAG information where known.
          required: true
        - label: I have removed personal and confidential information.
          required: true
        - label: I understand that accessibility issues require technical verification.
          required: true
        - label: I understand that automated tools do not replace manual testing.
          required: true

  # ---------------------------------------------------------------------------
  # 13. REVIEW AND REMEDIATION PROCESS
  # ---------------------------------------------------------------------------

  - type: markdown
    attributes:
      value: |
        ---

        ## MedOrbits Accessibility Review Process

        1. **Report received:** The issue is recorded in the repository.
        2. **Initial triage:** Reported impact and affected component are classified.
        3. **Reproduction:** The accessibility barrier is tested using the
           supplied steps and environment.
        4. **Standards assessment:** Applicable WCAG criteria are evaluated.
        5. **Technical investigation:** Relevant components, semantics,
           keyboard behaviour and assistive technology output are reviewed.
        6. **Remediation:** A suitable correction is developed and reviewed.
        7. **Validation:** Relevant automated and manual tests are performed.
        8. **Regression review:** Related components and user journeys are checked.
        9. **Resolution:** The accepted correction and verification evidence
           are recorded.

        ### Important

        - The submitted impact level is a reporter assessment.
        - Maintainers may revise severity after investigation.
        - A suspected WCAG issue is not automatically a confirmed violation.
        - Automated scan results must be interpreted and manually verified.
        - WCAG conformance requires evaluation of applicable criteria and
          the relevant page or process scope.
        - Issue closure does not independently establish complete platform
          accessibility conformance.

        Thank you for helping make MedOrbits more accessible and inclusive.

# =============================================================================
# END OF MEDORBITS ACCESSIBILITY ISSUE FORM
# POLICY: MO-ACCESSIBILITY-001
# VERSION: 3.0.0
# =============================================================================
'''


# =============================================================================
# 04. REPOSITORY DISCOVERY
# =============================================================================

def discover_repository(start: Path) -> Path:
    """Locate repository root using Git metadata."""

    current = start.resolve()

    for candidate in (current, *current.parents):
        if (candidate / ".git").exists():
            return candidate

    raise RepositoryError(
        "Git repository root could not be identified. "
        "Run this script from inside the MedOrbits repository."
    )


# =============================================================================
# 05. YAML VALIDATION
# =============================================================================

def load_form() -> dict[str, Any]:
    """Parse the embedded YAML form."""

    try:
        form = yaml.safe_load(FORM_YAML)
    except yaml.YAMLError as exc:
        raise FormValidationError(
            f"Invalid YAML source: {exc}"
        ) from exc

    if not isinstance(form, dict):
        raise FormValidationError("Form root must be a mapping.")

    return form


def validate_form(form: dict[str, Any]) -> dict[str, Any]:
    """Validate GitHub Issue Form structure."""

    required_root = {
        "name",
        "description",
        "title",
        "labels",
        "assignees",
        "body",
    }

    missing = required_root - form.keys()

    if missing:
        raise FormValidationError(
            f"Missing root properties: {sorted(missing)}"
        )

    if not isinstance(form["body"], list):
        raise FormValidationError("Form body must be a list.")

    if not isinstance(form["labels"], list):
        raise FormValidationError("Labels must be a list.")

    missing_labels = REQUIRED_FORM_LABELS - set(form["labels"])

    if missing_labels:
        raise FormValidationError(
            f"Required labels missing: {sorted(missing_labels)}"
        )

    identifiers = []
    field_counts = Counter()

    for index, field in enumerate(form["body"]):
        if not isinstance(field, dict):
            raise FormValidationError(
                f"Body entry {index} must be a mapping."
            )

        field_type = field.get("type")

        if field_type not in VALID_FIELD_TYPES:
            raise FormValidationError(
                f"Unsupported field type at index {index}: {field_type}"
            )

        field_counts[field_type] += 1

        if field_type == "markdown":
            if not isinstance(field.get("attributes", {}).get("value"), str):
                raise FormValidationError(
                    f"Markdown field {index} requires a value."
                )
            continue

        identifier = field.get("id")

        if not isinstance(identifier, str) or not identifier.strip():
            raise FormValidationError(
                f"Field {index} requires a non-empty ID."
            )

        if not re.fullmatch(r"[a-z0-9_-]+", identifier):
            raise FormValidationError(
                f"Invalid field ID: {identifier}"
            )

        identifiers.append(identifier)

        attributes = field.get("attributes")

        if not isinstance(attributes, dict):
            raise FormValidationError(
                f"Field {identifier} requires attributes."
            )

        if not attributes.get("label"):
            raise FormValidationError(
                f"Field {identifier} requires a label."
            )

        if field_type in {"dropdown"}:
            options = attributes.get("options")

            if not isinstance(options, list) or not options:
                raise FormValidationError(
                    f"Dropdown {identifier} requires options."
                )

            if len(options) != len(set(options)):
                raise FormValidationError(
                    f"Dropdown {identifier} contains duplicate options."
                )

            if attributes.get("multiple") is True:
                raise FormValidationError(
                    "GitHub Issue Form dropdowns do not support "
                    "'multiple: true'. Use checkboxes for multi-selection. "
                    f"Affected field: {identifier}"
                )

        if field_type == "checkboxes":
            options = attributes.get("options")

            if not isinstance(options, list) or not options:
                raise FormValidationError(
                    f"Checkbox field {identifier} requires options."
                )

            for option in options:
                if not isinstance(option, dict):
                    raise FormValidationError(
                        f"Invalid checkbox option in {identifier}."
                    )

                if "label" not in option:
                    raise FormValidationError(
                        f"Checkbox option in {identifier} needs a label."
                    )

        validations = field.get("validations", {})

        if not isinstance(validations, dict):
            raise FormValidationError(
                f"Invalid validations in {identifier}."
            )

    duplicates = [
        identifier
        for identifier, count in Counter(identifiers).items()
        if count > 1
    ]

    if duplicates:
        raise FormValidationError(
            f"Duplicate field IDs: {duplicates}"
        )

    return {
        "total_body_entries": len(form["body"]),
        "markdown_fields": field_counts["markdown"],
        "input_fields": field_counts["input"],
        "textarea_fields": field_counts["textarea"],
        "dropdown_fields": field_counts["dropdown"],
        "checkbox_fields": field_counts["checkboxes"],
        "unique_field_ids": len(identifiers),
        "labels": form["labels"],
    }


# =============================================================================
# 06. OUTPUT VALIDATION
# =============================================================================

def validate_output_path(
    repository_root: Path,
    relative_path: str
) -> Path:
    """Ensure output remains within the repository."""

    candidate = Path(relative_path)

    if candidate.is_absolute():
        raise RepositoryError(
            "Absolute output paths are not permitted."
        )

    if ".." in candidate.parts:
        raise RepositoryError(
            "Path traversal is not permitted."
        )

    root = repository_root.resolve()
    destination = (root / candidate).resolve()

    try:
        destination.relative_to(root)
    except ValueError as exc:
        raise RepositoryError(
            "Output path escapes repository root."
        ) from exc

    current = root

    for part in candidate.parts:
        current = current / part

        if current.is_symlink():
            raise RepositoryError(
                f"Symbolic link detected in output path: {current}"
            )

    if destination.suffix.lower() not in {".yml", ".yaml"}:
        raise RepositoryError(
            "Output must have a YAML extension."
        )

    return destination


# =============================================================================
# 07. ATOMIC FILE WRITING
# =============================================================================

def write_atomic(
    destination: Path,
    content: str,
    overwrite: bool
) -> None:
    """Write the form using an atomic replacement."""

    destination.parent.mkdir(parents=True, exist_ok=True)

    if destination.exists() and not overwrite:
        raise OutputExistsError(
            f"Output already exists: {destination}"
        )

    temporary_path = None

    try:
        fd, temporary_name = tempfile.mkstemp(
            prefix=".medorbits-accessibility-",
            suffix=".tmp",
            dir=destination.parent,
        )

        temporary_path = Path(temporary_name)

        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        if destination.exists() and not overwrite:
            raise OutputExistsError(
                f"Output appeared during generation: {destination}"
            )

        if overwrite:
            os.replace(temporary_path, destination)
        else:
            # Exclusive creation prevents overwriting a file created
            # concurrently by another process.
            try:
                os.link(temporary_path, destination)
            except FileExistsError as exc:
                raise OutputExistsError(
                    f"Output already exists: {destination}"
                ) from exc

            temporary_path.unlink()

    finally:
        if temporary_path and temporary_path.exists():
            temporary_path.unlink()


# =============================================================================
# 08. CHECKSUM
# =============================================================================

def calculate_sha256(path: Path) -> str:
    """Calculate the SHA-256 checksum of the generated form."""

    digest = hashlib.sha256()

    with path.open("rb") as handle:
        while chunk := handle.read(SHA256_CHUNK_SIZE):
            digest.update(chunk)

    return digest.hexdigest()


# =============================================================================
# 09. EXECUTION
# =============================================================================

def generate(
    repository_root: Path,
    output_relative: str = DEFAULT_OUTPUT,
    overwrite: bool = False,
) -> dict[str, Any]:

    destination = validate_output_path(
        repository_root,
        output_relative
    )

    form = load_form()

    statistics = validate_form(form)

    serialized = FORM_YAML.rstrip() + "\n"

    # Validate the exact serialized output before writing.
    parsed_output = yaml.safe_load(serialized)
    validate_form(parsed_output)

    write_atomic(
        destination,
        serialized,
        overwrite=overwrite
    )

    checksum = calculate_sha256(destination)

    return {
        "status": "success",
        "project": PROJECT_NAME,
        "policy": POLICY_ID,
        "generator_version": SCRIPT_VERSION,
        "form_version": FORM_VERSION,
        "output": str(destination.relative_to(repository_root)),
        "size_bytes": destination.stat().st_size,
        "sha256": checksum,
        "generated_at": datetime.now(
            timezone.utc
        ).isoformat(),
        "validation": statistics,
    }


# =============================================================================
# 10. COMMAND-LINE INTERFACE
# =============================================================================

def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="generate_accessibility_issue_form",
        description=(
            "Generate and validate the MedOrbits "
            "enterprise GitHub accessibility issue form."
        ),
    )

    parser.add_argument(
        "--output",
        default=DEFAULT_OUTPUT,
        help="Repository-relative YAML output path.",
    )

    parser.add_argument(
        "--overwrite",
        action="store_true",
        help="Allow replacing an existing output file.",
    )

    parser.add_argument(
        "--validate-only",
        action="store_true",
        help="Validate the embedded form without writing a file.",
    )

    parser.add_argument(
        "--json",
        action="store_true",
        help="Print execution results as JSON.",
    )

    return parser


# =============================================================================
# 11. MAIN
# =============================================================================

def main() -> int:
    parser = build_parser()
    args = parser.parse_args()

    try:
        repository_root = discover_repository(Path.cwd())

        if args.validate_only:
            form = load_form()
            statistics = validate_form(form)

            result = {
                "status": "valid",
                "policy": POLICY_ID,
                "form_version": FORM_VERSION,
                "validation": statistics,
            }
        else:
            result = generate(
                repository_root=repository_root,
                output_relative=args.output,
                overwrite=args.overwrite,
            )

        if args.json:
            print(json.dumps(result, indent=2, ensure_ascii=False))
        else:
            print("=" * 72)
            print("MEDORBITS ACCESSIBILITY ISSUE FORM GENERATOR")
            print("=" * 72)
            print(f"Status:       {result['status']}")
            print(f"Policy:       {POLICY_ID}")
            print(f"Version:      {FORM_VERSION}")

            if "output" in result:
                print(f"Output:       {result['output']}")
                print(f"Size:         {result['size_bytes']} bytes")
                print(f"SHA-256:      {result['sha256']}")

            print()
            print("VALIDATION SUMMARY")

            for key, value in result["validation"].items():
                print(f"{key}: {value}")

            print("=" * 72)

        return 0

    except GeneratorError as exc:
        print(
            f"GENERATOR ERROR: {exc}",
            file=sys.stderr
        )
        return 2

    except (OSError, yaml.YAMLError) as exc:
        print(
            f"EXECUTION ERROR: {exc}",
            file=sys.stderr
        )
        return 3


if __name__ == "__main__":
    raise SystemExit(main())
