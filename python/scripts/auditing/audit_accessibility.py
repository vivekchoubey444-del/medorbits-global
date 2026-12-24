#!/usr/bin/env python3
“””
MedOrbits Global - Advanced Accessibility Audit
================================================
Version: 2.0.0
Python: 3.11+

File:
    python/scripts/diagnostics/audit_accessibility.py

Purpose:
    Perform repository-wide accessibility analysis of HTML,
    CSS, JavaScript and web application interfaces.

Capabilities:
    - Recursive HTML, CSS and JavaScript discovery.
    - Semantic HTML structure inspection.
    - Missing document title detection.
    - Missing language attribute detection.
    - Image alternative text validation.
    - Form label and input accessibility checks.
    - Button and link accessible-name checks.
    - Heading hierarchy analysis.
    - ARIA attribute inspection.
    - Keyboard accessibility indicators.
    - Focus visibility checks.
    - Colour contrast declaration inspection.
    - Reduced-motion support inspection.
    - Responsive viewport configuration checks.
    - Accessibility issue severity classification.
    - Structured JSON, CSV and console reports.
    - Deterministic finding ordering.
    - CI-compatible exit codes.
    - Configurable strict failure thresholds.

Security:
    This script performs read-only static analysis.
    It does not modify website files or application configuration.

Limitations:
    Static analysis cannot establish complete WCAG conformance.
    Browser-based testing and manual assistive-technology testing
    remain necessary for comprehensive accessibility verification.
“””

from __future__ import annotations

import argparse
import csv
import json
import logging
import os
import re
import sys

from collections import Counter
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable


# ============================================================
# APPLICATION CONSTANTS
# ============================================================

APP_NAME = “MedOrbits Global”
AUDIT_NAME = “Accessibility Audit”
SCRIPT_VERSION = “2.0.0”
MINIMUM_PYTHON = (3, 11)

LOGGER = logging.getLogger(“medorbits.accessibility_audit”)

EXIT_SUCCESS = 0
EXIT_FAILURE = 1
EXIT_ARGUMENT_ERROR = 2
EXIT_AUDIT_FAILURE = 3
EXIT_FILESYSTEM_ERROR = 5

SEVERITY_ORDER = {
    “critical”: 0,
    “high”: 1,
    “medium”: 2,
    “low”: 3,
    “warning”: 4,
    “notice”: 5,
    “info”: 6,
}

IGNORED_DIRECTORIES = {
    “.git”,
    “.hg”,
    “.svn”,
    “.venv”,
    “venv”,
    “env”,
    “node_modules”,
    “__pycache__”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “.tox”,
    “.nox”,
    “dist”,
    “build”,
    “coverage”,
    “.next”,
    “.nuxt”,
    “.turbo”,
    “.medorbits-local-agent”,
    “vendor”,
}

SUPPORTED_EXTENSIONS = {
    “.html”,
    “.htm”,
    “.css”,
    “.js”,
    “.jsx”,
    “.ts”,
    “.tsx”,
}

HTML_EXTENSIONS = {“.html”, “.htm”}

CSS_EXTENSIONS = {“.css”}

JS_EXTENSIONS = {
    “.js”,
    “.jsx”,
    “.ts”,
    “.tsx”,
}

VOID_ELEMENTS = {
    “area”,
    “base”,
    “br”,
    “col”,
    “embed”,
    “hr”,
    “img”,
    “input”,
    “link”,
    “meta”,
    “param”,
    “source”,
    “track”,
    “wbr”,
}

FORM_ELEMENTS = {
    “input”,
    “select”,
    “textarea”,
}

INTERACTIVE_ELEMENTS = {
    “button”,
    “a”,
    “input”,
    “select”,
    “textarea”,
}

HEADING_ELEMENTS = {
    “h1”,
    “h2”,
    “h3”,
    “h4”,
    “h5”,
    “h6”,
}

ARIA_ATTRIBUTES = {
    “aria-label”,
    “aria-labelledby”,
    “aria-describedby”,
    “aria-hidden”,
    “aria-expanded”,
    “aria-controls”,
    “aria-current”,
    “aria-live”,
    “aria-required”,
    “aria-invalid”,
    “aria-disabled”,
    “aria-pressed”,
    “aria-selected”,
    “aria-haspopup”,
    “aria-describedby”,
    “aria-details”,
}

ARIA_ROLES = {
    “alert”,
    “alertdialog”,
    “application”,
    “article”,
    “banner”,
    “button”,
    “cell”,
    “checkbox”,
    “columnheader”,
    “combobox”,
    “complementary”,
    “contentinfo”,
    “dialog”,
    “document”,
    “feed”,
    “figure”,
    “form”,
    “grid”,
    “gridcell”,
    “group”,
    “heading”,
    “img”,
    “link”,
    “list”,
    “listbox”,
    “listitem”,
    “log”,
    “main”,
    “marquee”,
    “menu”,
    “menubar”,
    “menuitem”,
    “navigation”,
    “none”,
    “note”,
    “option”,
    “presentation”,
    “progressbar”,
    “radio”,
    “radiogroup”,
    “region”,
    “row”,
    “rowgroup”,
    “rowheader”,
    “scrollbar”,
    “search”,
    “searchbox”,
    “separator”,
    “slider”,
    “spinbutton”,
    “status”,
    “switch”,
    “tab”,
    “table”,
    “tablist”,
    “tabpanel”,
    “term”,
    “textbox”,
    “timer”,
    “toolbar”,
    “tooltip”,
    “tree”,
    “treegrid”,
    “treeitem”,
}

ATTRIBUTE_PATTERN = re.compile(
    r’([:\w-]+)\s*=\s*(?:”([^”]*)”|\’([^\’]*)\’|([^\s>]+))’,
    re.IGNORECASE,
)

TAG_PATTERN = re.compile(
    r”<\s*(/?)\s*([a-zA-Z][a-zA-Z0-9:-]*)\b([^>]*)>”,
    re.DOTALL,
)

COMMENT_PATTERN = re.compile(
    r”<!—.*?—>”,
    re.DOTALL,
)

SCRIPT_PATTERN = re.compile(
    r”<script\b[^>]*>.*?</script\s*>”,
    re.IGNORECASE | re.DOTALL,
)

STYLE_PATTERN = re.compile(
    r”<style\b[^>]*>.*?</style\s*>”,
    re.IGNORECASE | re.DOTALL,
)

CSS_COLOUR_PATTERN = re.compile(
    r”(?:color|background-color)\s*:\s*([^;{}]+)”,
    re.IGNORECASE,
)


# ============================================================
# DATA MODELS
# ============================================================

@dataclass(frozen=True)
class Finding:
    “””A normalized accessibility audit finding.”””

    file: str
    rule: str
    severity: str
    message: str
    line: int | None = None
    element: str | None = None
    category: str = “accessibility”

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class AuditSummary:
    “””Aggregate accessibility audit statistics.”””

    files_discovered: int = 0
    files_scanned: int = 0
    html_files: int = 0
    css_files: int = 0
    javascript_files: int = 0
    findings: int = 0
    critical: int = 0
    high: int = 0
    medium: int = 0
    low: int = 0
    warning: int = 0
    notice: int = 0
    info: int = 0


@dataclass
class AuditContext:
    “””Shared repository audit state.”””

    root: Path
    findings: list[Finding] = field(default_factory=list)
    files: list[Path] = field(default_factory=list)
    html_files: int = 0
    css_files: int = 0
    javascript_files: int = 0

    def add(
        self,
        file: Path | str,
        rule: str,
        severity: str,
        message: str,
        line: int | None = None,
        element: str | None = None,
        category: str = “accessibility”,
    ) -> None:
        “””Add a normalized accessibility finding.”””

        normalized = severity.lower()

        if normalized not in SEVERITY_ORDER:
            normalized = “warning”

        filename = (
            relative_path(file, self.root)
            if isinstance(file, Path)
            else file
        )

        self.findings.append(
            Finding(
                file=filename,
                rule=rule,
                severity=normalized,
                message=message,
                line=line,
                element=element,
                category=category,
            )
        )


# ============================================================
# LOGGING
# ============================================================

def configure_logging(verbose: bool = False) -> None:
    “””Initialize logging.”””

    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format=“%(asctime)s | %(levelname)s | %(message)s”,
        datefmt=“%Y-%m-%d %H:%M:%S”,
    )


# ============================================================
# PATH UTILITIES
# ============================================================

def relative_path(path: Path, root: Path) -> str:
    “””Return repository-relative path.”””

    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return path.as_posix()


def is_within_root(path: Path, root: Path) -> bool:
    “””Ensure a resolved path belongs to the audit root.”””

    try:
        path.resolve().relative_to(root.resolve())
        return True
    except ValueError:
        return False


def discover_files(root: Path) -> list[Path]:
    “””Discover supported source files without following symlinks.”””

    discovered: list[Path] = []

    for current, directories, filenames in os.walk(
        root,
        followlinks=False,
    ):
        current_path = Path(current)

        directories[:] = sorted(
            directory
            for directory in directories
            if directory not in IGNORED_DIRECTORIES
            and not (current_path / directory).is_symlink()
        )

        for filename in filenames:
            path = current_path / filename

            if path.suffix.lower() not in SUPPORTED_EXTENSIONS:
                continue

            if path.is_symlink():
                continue

            if not is_within_root(path, root):
                continue

            discovered.append(path)

    return sorted(discovered)


def read_source(path: Path) -> str:
    “””Read source text without modifying the original file.”””

    return path.read_text(
        encoding=“utf-8”,
        errors=“replace”,
    )


def calculate_line(text: str, position: int) -> int:
    “””Calculate one-based source line number.”””

    return text.count(“\n”, 0, position) + 1


# ============================================================
# HTML PARSING UTILITIES
# ============================================================

def parse_attributes(source: str) -> dict[str, str]:
    “””Extract HTML attributes.”””

    attributes: dict[str, str] = {}

    for match in ATTRIBUTE_PATTERN.finditer(source):
        name = match.group(1).lower()

        value = (
            match.group(2)
            if match.group(2) is not None
            else match.group(3)
            if match.group(3) is not None
            else match.group(4)
            if match.group(4) is not None
            else “”
        )

        attributes[name] = value

    return attributes


def clean_html(source: str) -> str:
    “””Remove comments and script/style blocks for text analysis.”””

    source = COMMENT_PATTERN.sub(“”, source)
    source = SCRIPT_PATTERN.sub(“”, source)
    source = STYLE_PATTERN.sub(“”, source)

    return source


def extract_text(source: str) -> str:
    “””Extract approximate visible text from HTML.”””

    source = clean_html(source)
    source = re.sub(r”<[^>]+>”, “ “, source)

    return re.sub(r”\s+”, “ “, source).strip()


def find_elements(
    source: str,
) -> list[tuple[str, dict[str, str], str, int]]:
    “””Extract HTML tags and their attributes.”””

    elements = []

    for match in TAG_PATTERN.finditer(source):
        closing = match.group(1)

        if closing:
            continue

        tag = match.group(2).lower()
        raw_attributes = match.group(3)

        if tag.startswith(“!”):
            continue

        attributes = parse_attributes(raw_attributes)

        elements.append(
            (
                tag,
                attributes,
                raw_attributes,
                calculate_line(source, match.start()),
            )
        )

    return elements


def find_element_text(
    source: str,
    tag: str,
    position: int,
) -> str:
    “””Extract approximate inner text for an element.”””

    remaining = source[position:]

    pattern = re.compile(
        rf”<{re.escape(tag)}\b[^>]*>(.*?)</{re.escape(tag)}\s*>”,
        re.IGNORECASE | re.DOTALL,
    )

    match = pattern.search(remaining)

    if not match:
        return “”

    return extract_text(match.group(1))


# ============================================================
# DOCUMENT STRUCTURE AUDIT
# ============================================================

def audit_document_structure(
    path: Path,
    source: str,
    context: AuditContext,
) -> None:
    “””Inspect document-level HTML accessibility requirements.”””

    html_open = re.search(
        r”<html\b([^>]*)>”,
        source,
        re.IGNORECASE,
    )

    if not html_open:
        context.add(
            path,
            “HTML001”,
            “high”,
            “HTML document does not contain an html root element.”,
        )
        return

    html_attributes = parse_attributes(html_open.group(1))

    if not html_attributes.get(“lang”):
        context.add(
            path,
            “HTML002”,
            “high”,
            “HTML root element is missing its language attribute.”,
            element=“html”,
        )

    elif not re.fullmatch(
        r”[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*”,
        html_attributes[“lang”],
    ):
        context.add(
            path,
            “HTML003”,
            “medium”,
            “HTML language attribute has an invalid language-tag format.”,
            element=“html”,
        )

    titles = re.findall(
        r”<title\b[^>]*>(.*?)</title\s*>”,
        source,
        re.IGNORECASE | re.DOTALL,
    )

    if not titles:
        context.add(
            path,
            “HTML004”,
            “high”,
            “Document title is missing.”,
            element=“title”,
        )

    elif not extract_text(titles[0]):
        context.add(
            path,
            “HTML005”,
            “high”,
            “Document title is empty.”,
            element=“title”,
        )

    viewport = re.search(
        r”<meta\b(?=[^>]*name\s*=\s*[‘\”]viewport[‘\”])[^>]*>”,
        source,
        re.IGNORECASE,
    )

    if not viewport:
        context.add(
            path,
            “HTML006”,
            “medium”,
            “Viewport meta configuration is missing.”,
            element=“meta”,
        )

    if not re.search(
        r”<main\b”,
        source,
        re.IGNORECASE,
    ):
        context.add(
            path,
            “HTML007”,
            “notice”,
            “No semantic main landmark was detected.”,
            element=“main”,
        )

    if not re.search(
        r”<body\b”,
        source,
        re.IGNORECASE,
    ):
        context.add(
            path,
            “HTML008”,
            “medium”,
            “Document body element is missing.”,
            element=“body”,
        )


# ============================================================
# IMAGE ACCESSIBILITY AUDIT
# ============================================================

def audit_images(
    path: Path,
    elements: list[tuple[str, dict[str, str], str, int]],
    context: AuditContext,
) -> None:
    “””Inspect image alternative text.”””

    for tag, attributes, _, line in elements:
        if tag != “img”:
            continue

        if “alt” not in attributes:
            context.add(
                path,
                “IMG001”,
                “high”,
                “Image is missing an alt attribute.”,
                line,
                “img”,
            )
            continue

        alt = attributes[“alt”].strip()

        if not alt and not (
            attributes.get(“role”) == “presentation”
            or attributes.get(“aria-hidden”) == “true”
        ):
            context.add(
                path,
                “IMG002”,
                “notice”,
                “Image has empty alternative text; verify it is decorative.”,
                line,
                “img”,
            )

        if alt.lower() in {
            “image”,
            “picture”,
            “photo”,
            “img”,
            “image1”,
        }:
            context.add(
                path,
                “IMG003”,
                “medium”,
                “Image alternative text may not describe the image meaningfully.”,
                line,
                “img”,
            )


# ============================================================
# FORM ACCESSIBILITY AUDIT
# ============================================================

def audit_forms(
    path: Path,
    source: str,
    elements: list[tuple[str, dict[str, str], str, int]],
    context: AuditContext,
) -> None:
    “””Inspect form labels and accessible names.”””

    label_targets = set(
        re.findall(
            r”<label\b[^>]*for\s*=\s*[‘\”]([^’\”]+)[‘\”]”,
            source,
            re.IGNORECASE,
        )
    )

    ids = set(
        re.findall(
            r”\bid\s*=\s*[‘\”]([^’\”]+)[‘\”]”,
            source,
            re.IGNORECASE,
        )
    )

    for target in label_targets:
        if target not in ids:
            context.add(
                path,
                “FORM001”,
                “medium”,
                f”Label references missing element id: {target}”,
                element=“label”,
            )

    for tag, attributes, _, line in elements:
        if tag not in FORM_ELEMENTS:
            continue

        if attributes.get(“type”, “”).lower() in {
            “hidden”,
            “submit”,
            “reset”,
            “button”,
            “image”,
        }:
            continue

        element_id = attributes.get(“id”, “”)
        has_label = bool(
            element_id and element_id in label_targets
        )

        has_aria_label = bool(
            attributes.get(“aria-label”, “”).strip()
        )

        has_labelledby = bool(
            attributes.get(“aria-labelledby”, “”).strip()
        )

        if not (
            has_label
            or has_aria_label
            or has_labelledby
        ):
            context.add(
                path,
                “FORM002”,
                “high”,
                “Form control has no detectable accessible label.”,
                line,
                tag,
            )

        if attributes.get(“required”) is not None:
            if attributes.get(“aria-required”) == “false”:
                context.add(
                    path,
                    “FORM003”,
                    “medium”,
                    “Native required attribute conflicts with aria-required=false.”,
                    line,
                    tag,
                )

    for tag, attributes, _, line in elements:
        if tag != “form”:
            continue

        if not attributes.get(“aria-label”) and not attributes.get(
            “aria-labelledby”
        ):
            context.add(
                path,
                “FORM004”,
                “notice”,
                “Form has no explicit accessible name.”,
                line,
                “form”,
            )


# ============================================================
# LINKS AND BUTTONS AUDIT
# ============================================================

def audit_interactive_elements(
    path: Path,
    source: str,
    elements: list[tuple[str, dict[str, str], str, int]],
    context: AuditContext,
) -> None:
    “””Inspect link and button accessible names.”””

    for tag, attributes, _, line in elements:
        if tag not in {“a”, “button”}:
            continue

        accessible_name = (
            attributes.get(“aria-label”, “”).strip()
            or attributes.get(“aria-labelledby”, “”).strip()
            or attributes.get(“title”, “”).strip()
        )

        if tag == “a”:
            if not attributes.get(“href”):
                context.add(
                    path,
                    “LINK001”,
                    “medium”,
                    “Anchor element has no href attribute.”,
                    line,
                    “a”,
                )

        if tag == “a” and attributes.get(“href”) == “#”:
            context.add(
                path,
                “LINK002”,
                “notice”,
                “Placeholder anchor link detected.”,
                line,
                “a”,
            )

        inner_text = find_element_text(
            source,
            tag,
            0,
        )

        if not accessible_name and not inner_text:
            context.add(
                path,
                “INTER001”,
                “high”,
                “Interactive element has no detectable accessible name.”,
                line,
                tag,
            )


# ============================================================
# HEADING STRUCTURE AUDIT
# ============================================================

def audit_headings(
    path: Path,
    source: str,
    elements: list[tuple[str, dict[str, str], str, int]],
    context: AuditContext,
) -> None:
    “””Inspect heading hierarchy.”””

    headings = [
        (
            tag,
            line,
            attributes,
        )
        for tag, attributes, _, line in elements
        if tag in HEADING_ELEMENTS
    ]

    if not headings:
        context.add(
            path,
            “HEAD001”,
            “notice”,
            “No semantic heading elements detected.”,
        )
        return

    h1_count = sum(
        1
        for tag, _, _ in headings
        if tag == “h1”
    )

    if h1_count == 0:
        context.add(
            path,
            “HEAD002”,
            “medium”,
            “No h1 heading was detected.”,
        )

    if h1_count > 1:
        context.add(
            path,
            “HEAD003”,
            “notice”,
            “Multiple h1 elements detected; review document structure.”,
        )

    previous_level = None

    for tag, line, _ in headings:
        level = int(tag[1])

        if previous_level is not None and level > previous_level + 1:
            context.add(
                path,
                “HEAD004”,
                “medium”,
                f”Heading level skips from h{previous_level} to h{level}.”,
                line,
                tag,
            )

        previous_level = level


# ============================================================
# ARIA ACCESSIBILITY AUDIT
# ============================================================

def audit_aria(
    path: Path,
    elements: list[tuple[str, dict[str, str], str, int]],
    context: AuditContext,
) -> None:
    “””Inspect ARIA attribute usage.”””

    for tag, attributes, _, line in elements:
        role = attributes.get(“role”)

        if role and role not in ARIA_ROLES:
            context.add(
                path,
                “ARIA001”,
                “medium”,
                f”Unknown or unsupported ARIA role: {role}”,
                line,
                tag,
            )

        for attribute in attributes:
            if attribute.startswith(“aria-“):
                if attribute not in ARIA_ATTRIBUTES:
                    context.add(
                        path,
                        “ARIA002”,
                        “medium”,
                        f”Unrecognized ARIA attribute: {attribute}”,
                        line,
                        tag,
                    )

        if attributes.get(“aria-hidden”) == “true”:
            if tag in INTERACTIVE_ELEMENTS:
                context.add(
                    path,
                    “ARIA003”,
                    “high”,
                    “Interactive element is hidden from the accessibility tree.”,
                    line,
                    tag,
                )

        labelledby = attributes.get(“aria-labelledby”)

        if labelledby:
            for reference in labelledby.split():
                if not any(
                    other_attributes.get(“id”) == reference
                    for _, other_attributes, _, _ in elements
                ):
                    context.add(
                        path,
                        “ARIA004”,
                        “medium”,
                        f”aria-labelledby references missing id: {reference}”,
                        line,
                        tag,
                    )

        describedby = attributes.get(“aria-describedby”)

        if describedby:
            for reference in describedby.split():
                if not any(
                    other_attributes.get(“id”) == reference
                    for _, other_attributes, _, _ in elements
                ):
                    context.add(
                        path,
                        “ARIA005”,
                        “medium”,
                        f”aria-describedby references missing id: {reference}”,
                        line,
                        tag,
                    )


# ============================================================
# KEYBOARD ACCESSIBILITY AUDIT
# ============================================================

def audit_keyboard_accessibility(
    path: Path,
    elements: list[tuple[str, dict[str, str], str, int]],
    context: AuditContext,
) -> None:
    “””Inspect common keyboard accessibility risks.”””

    for tag, attributes, _, line in elements:
        if attributes.get(“tabindex”) == “-1”:
            if tag in {“button”, “a”, “input”, “select”, “textarea”}:
                context.add(
                    path,
                    “KEY001”,
                    “notice”,
                    “Interactive element has tabindex=-1; verify intended focus behaviour.”,
                    line,
                    tag,
                )

        if tag in INTERACTIVE_ELEMENTS:
            if attributes.get(“disabled”) is not None:
                if attributes.get(“aria-disabled”) == “false”:
                    context.add(
                        path,
                        “KEY002”,
                        “medium”,
                        “Disabled native control conflicts with aria-disabled=false.”,
                        line,
                        tag,
                    )

        if tag == “div” and (
            attributes.get(“onclick”) is not None
        ):
            if (
                “tabindex” not in attributes
                or “role” not in attributes
            ):
                context.add(
                    path,
                    “KEY003”,
                    “high”,
                    “Clickable div lacks detectable keyboard semantics.”,
                    line,
                    tag,
                )


# ============================================================
# CSS ACCESSIBILITY AUDIT
# ============================================================

def audit_css(
    path: Path,
    source: str,
    context: AuditContext,
) -> None:
    “””Inspect CSS for common accessibility concerns.”””

    if re.search(
        r”outline\s*:\s*none”,
        source,
        re.IGNORECASE,
    ):
        if not re.search(
            r”:focus(?:-visible)?[\s\S]{0,500}outline\s*:”,
            source,
            re.IGNORECASE,
        ):
            context.add(
                path,
                “CSS001”,
                “high”,
                “Outline removal detected without a nearby focus outline replacement.”,
                category=“presentation”,
            )

    if re.search(
        r”prefers-reduced-motion”,
        source,
        re.IGNORECASE,
    ):
        reduced_motion = True
    else:
        reduced_motion = False

    if re.search(
        r”animation\s*:”,
        source,
        re.IGNORECASE,
    ) and not reduced_motion:
        context.add(
            path,
            “CSS002”,
            “medium”,
            “CSS animations detected without reduced-motion support in this stylesheet.”,
            category=“presentation”,
        )

    if re.search(
        r”transition\s*:”,
        source,
        re.IGNORECASE,
    ) and not reduced_motion:
        context.add(
            path,
            “CSS003”,
            “notice”,
            “CSS transitions detected without reduced-motion support in this stylesheet.”,
            category=“presentation”,
        )

    if re.search(
        r”font-size\s*:\s*(?:10|11|12)px”,
        source,
        re.IGNORECASE,
    ):
        context.add(
            path,
            “CSS004”,
            “notice”,
            “Small fixed font-size declarations detected; review readability and resizing.”,
            category=“presentation”,
        )

    if re.search(
        r”user-select\s*:\s*none”,
        source,
        re.IGNORECASE,
    ):
        context.add(
            path,
            “CSS005”,
            “notice”,
            “Text selection is disabled in CSS; review usability implications.”,
            category=“presentation”,
        )

    if re.search(
        r”overflow\s*:\s*hidden”,
        source,
        re.IGNORECASE,
    ):
        context.add(
            path,
            “CSS006”,
            “info”,
            “Overflow hidden detected; verify zoom and content reflow manually.”,
            category=“presentation”,
        )

    colour_declarations = list(
        CSS_COLOUR_PATTERN.finditer(source)
    )

    for match in colour_declarations:
        value = match.group(1).strip().lower()

        if value in {“transparent”, “inherit”, “initial”, “unset”}:
            continue

        if value in {“white”, “#fff”, “#ffffff”}:
            context.add(
                path,
                “CSS007”,
                “info”,
                “White colour declaration detected; contrast requires contextual verification.”,
                calculate_line(source, match.start()),
                category=“presentation”,
            )


# ============================================================
# JAVASCRIPT ACCESSIBILITY AUDIT
# ============================================================

def audit_javascript(
    path: Path,
    source: str,
    context: AuditContext,
) -> None:
    “””Inspect JavaScript for common accessibility risks.”””

    if re.search(
        r”addEventListener\s*\(\s*[‘\”]click[‘\”]”,
        source,
    ):
        if not re.search(
            r”addEventListener\s*\(\s*[‘\”](?:keydown|keyup)[‘\”]”,
            source,
        ):
            context.add(
                path,
                “JS001”,
                “notice”,
                “Click event handlers detected without a keyboard event handler in this file.”,
                category=“interaction”,
            )

    if re.search(
        r”innerHTML\s*=“,
        source,
    ):
        context.add(
            path,
            “JS002”,
            “info”,
            “Dynamic innerHTML updates detected; verify accessible announcements and semantics.”,
            category=“dynamic-content”,
        )

    if re.search(
        r”createElement\s*\(\s*[‘\”]div[‘\”]”,
        source,
    ):
        context.add(
            path,
            “JS003”,
            “info”,
            “Dynamic div creation detected; verify semantic roles and keyboard behaviour.”,
            category=“dynamic-content”,
        )

    if re.search(
        r”alert\s*\(“,
        source,
    ):
        context.add(
            path,
            “JS004”,
            “notice”,
            “JavaScript alert usage detected; review accessible notification behaviour.”,
            category=“interaction”,
        )


# ============================================================
# HTML FILE AUDIT
# ============================================================

def audit_html_file(
    path: Path,
    context: AuditContext,
) -> None:
    “””Perform all static checks on one HTML document.”””

    try:
        source = read_source(path)

    except OSError as exc:
        context.add(
            path,
            “FILE001”,
            “high”,
            f”Unable to read HTML file: {exc}”,
        )
        return

    context.html_files += 1

    elements = find_elements(source)

    audit_document_structure(
        path,
        source,
        context,
    )

    audit_images(
        path,
        elements,
        context,
    )

    audit_forms(
        path,
        source,
        elements,
        context,
    )

    audit_interactive_elements(
        path,
        source,
        elements,
        context,
    )

    audit_headings(
        path,
        source,
        elements,
        context,
    )

    audit_aria(
        path,
        elements,
        context,
    )

    audit_keyboard_accessibility(
        path,
        elements,
        context,
    )


# ============================================================
# REPOSITORY AUDIT ORCHESTRATION
# ============================================================

def run_static_audit(root: Path) -> AuditContext:
    “””Execute repository-wide static accessibility analysis.”””

    context = AuditContext(root=root)

    context.files = discover_files(root)

    LOGGER.info(
        “Discovered %d source files.”,
        len(context.files),
    )

    for path in context.files:
        suffix = path.suffix.lower()

        if suffix in HTML_EXTENSIONS:
            audit_html_file(
                path,
                context,
            )

        elif suffix in CSS_EXTENSIONS:
            context.css_files += 1

            try:
                audit_css(
                    path,
                    read_source(path),
                    context,
                )

            except OSError as exc:
                context.add(
                    path,
                    “FILE002”,
                    “high”,
                    f”Unable to read CSS file: {exc}”,
                )

        elif suffix in JS_EXTENSIONS:
            context.javascript_files += 1

            try:
                audit_javascript(
                    path,
                    read_source(path),
                    context,
                )

            except OSError as exc:
                context.add(
                    path,
                    “FILE003”,
                    “high”,
                    f”Unable to read JavaScript file: {exc}”,
                )

    return context


# ============================================================
# REPORT BUILDING
# ============================================================

def build_report(
    context: AuditContext,
) -> dict[str, Any]:
    “””Build deterministic accessibility report.”””

    counts = Counter(
        finding.severity
        for finding in context.findings
    )

    summary = AuditSummary(
        files_discovered=len(context.files),
        files_scanned=(
            context.html_files
            + context.css_files
            + context.javascript_files
        ),
        html_files=context.html_files,
        css_files=context.css_files,
        javascript_files=context.javascript_files,
        findings=len(context.findings),
        critical=counts[“critical”],
        high=counts[“high”],
        medium=counts[“medium”],
        low=counts[“low”],
        warning=counts[“warning”],
        notice=counts[“notice”],
        info=counts[“info”],
    )

    findings = sorted(
        context.findings,
        key=lambda finding: (
            SEVERITY_ORDER.get(finding.severity, 99),
            finding.file,
            finding.rule,
            finding.line or 0,
        ),
    )

    return {
        “schema_version”: “1.0.0”,
        “project”: APP_NAME,
        “audit”: AUDIT_NAME,
        “script_version”: SCRIPT_VERSION,
        “generated_at”: datetime.now(
            timezone.utc
        ).isoformat(),
        “repository”: str(context.root),
        “summary”: asdict(summary),
        “findings”: [
            finding.to_dict()
            for finding in findings
        ],
    }


# ============================================================
# REPORT OUTPUT
# ============================================================

def print_report(report: dict[str, Any]) -> None:
    “””Print accessibility audit results.”””

    summary = report[“summary”]

    print()
    print(“=“ * 76)
    print(“MEDORBITS GLOBAL - ACCESSIBILITY AUDIT”)
    print(“=“ * 76)

    print(f”Version              : {report[‘script_version’]}”)
    print(f”Repository           : {report[‘repository’]}”)
    print(f”Files discovered     : {summary[‘files_discovered’]}”)
    print(f”Files scanned        : {summary[‘files_scanned’]}”)
    print(f”HTML files           : {summary[‘html_files’]}”)
    print(f”CSS files            : {summary[‘css_files’]}”)
    print(f”JavaScript files     : {summary[‘javascript_files’]}”)
    print(f”Total findings       : {summary[‘findings’]}”)

    print(“-“ * 76)

    for finding in report[“findings”]:
        line = (
            f”:{finding[‘line’]}”
            if finding[“line”] is not None
            else “”
        )

        element = (
            f” [{finding[‘element’]}]”
            if finding[“element”]
            else “”
        )

        print(
            f”[{finding[‘severity’].upper()}] “
            f”{finding[‘rule’]} “
            f”{finding[‘file’]}{line}{element}”
        )

        print(f”  {finding[‘message’]}”)

    print(“=“ * 76)


def write_json_report(
    report: dict[str, Any],
    output: Path,
) -> None:
    “””Write JSON report atomically.”””

    output.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    temporary = output.with_name(
        output.name + “.tmp”
    )

    temporary.write_text(
        json.dumps(
            report,
            indent=2,
            ensure_ascii=False,
        ) + “\n”,
        encoding=“utf-8”,
    )

    temporary.replace(output)


def write_csv_report(
    report: dict[str, Any],
    output: Path,
) -> None:
    “””Write CSV findings report.”””

    output.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    fields = [
        “file”,
        “rule”,
        “severity”,
        “category”,
        “element”,
        “line”,
        “message”,
    ]

    temporary = output.with_name(
        output.name + “.tmp”
    )

    with temporary.open(
        “w”,
        newline=“”,
        encoding=“utf-8”,
    ) as stream:
        writer = csv.DictWriter(
            stream,
            fieldnames=fields,
        )

        writer.writeheader()

        for finding in report[“findings”]:
            writer.writerow(finding)

    temporary.replace(output)


# ============================================================
# COMMAND-LINE INTERFACE
# ============================================================

def parse_arguments() -> argparse.Namespace:
    “””Parse command-line arguments.”””

    parser = argparse.ArgumentParser(
        prog=“medorbits-accessibility-audit”,
        description=(
            “Repository-wide accessibility audit “
            “for MedOrbits Global.”
        ),
    )

    parser.add_argument(
        “—path”,
        default=“.”,
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—format”,
        choices=(“console”, “json”, “csv”),
        default=“console”,
        help=“Report output format.”,
    )

    parser.add_argument(
        “—output”,
        help=“Output report file.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Fail on medium or greater severity findings.”,
    )

    parser.add_argument(
        “—fail-on-warning”,
        action=“store_true”,
        help=“Fail when warning-level findings exist.”,
    )

    parser.add_argument(
        “—verbose”,
        action=“store_true”,
        help=“Enable debug logging.”,
    )

    return parser.parse_args()


# ============================================================
# EXIT CODE EVALUATION
# ============================================================

def evaluate_exit_code(
    report: dict[str, Any],
    args: argparse.Namespace,
) -> int:
    “””Evaluate findings against CI policy.”””

    summary = report[“summary”]

    if (
        summary[“critical”]
        or summary[“high”]
    ):
        return EXIT_AUDIT_FAILURE

    if args.strict:
        if (
            summary[“medium”]
            or summary[“low”]
        ):
            return EXIT_AUDIT_FAILURE

    if args.fail_on_warning and summary[“warning”]:
        return EXIT_AUDIT_FAILURE

    return EXIT_SUCCESS


# ============================================================
# MAIN ENTRY POINT
# ============================================================

def main() -> int:
    “””Execute accessibility audit.”””

    args = parse_arguments()

    configure_logging(args.verbose)

    if sys.version_info < MINIMUM_PYTHON:
        LOGGER.error(
            “Python %s or newer is required.”,
            “.”.join(map(str, MINIMUM_PYTHON)),
        )
        return EXIT_FAILURE

    if args.format in {“json”, “csv”} and not args.output:
        LOGGER.error(
            “—output is required for JSON and CSV reports.”
        )
        return EXIT_ARGUMENT_ERROR

    try:
        root = Path(
            args.path
        ).expanduser().resolve(strict=True)

    except (OSError, RuntimeError) as exc:
        LOGGER.error(
            “Unable to resolve repository path: %s”,
            exc,
        )
        return EXIT_FILESYSTEM_ERROR

    if not root.is_dir():
        LOGGER.error(
            “Repository path is not a directory: %s”,
            root,
        )
        return EXIT_FILESYSTEM_ERROR

    LOGGER.info(
        “Starting accessibility audit: %s”,
        root,
    )

    context = run_static_audit(root)

    report = build_report(context)

    try:
        if args.format == “console”:
            print_report(report)

        elif args.format == “json”:
            write_json_report(
                report,
                Path(args.output).expanduser(),
            )

        elif args.format == “csv”:
            write_csv_report(
                report,
                Path(args.output).expanduser(),
            )

    except OSError as exc:
        LOGGER.error(
            “Unable to write audit report: %s”,
            exc,
        )
        return EXIT_FILESYSTEM_ERROR

    LOGGER.info(
        “Accessibility audit completed with %d findings.”,
        report[“summary”][“findings”],
    )

    return evaluate_exit_code(
        report,
        args,
    )


if __name__ == “__main__”:
    raise SystemExit(main())
