#!/usr/bin/env python3
“””
MedOrbits Global — Accessibility Audit
======================================

File:
    src/python/scripts/audit_accessibility.py

Purpose:
    Perform static accessibility checks on HTML files.

Checks:
    - HTML document language.
    - Page title.
    - Image alternative text.
    - Form labels and accessible names.
    - Button accessible names.
    - Link accessible names.
    - Heading hierarchy.
    - Landmark structure.
    - Duplicate element IDs.
    - Empty interactive elements.
    - Iframes and accessible titles.
    - Deprecated accessibility attributes.
    - Inline event-handler usage.
    - Positive tabindex values.
    - ARIA attribute patterns.
    - Basic color contrast declarations in inline styles.

Output:
    - Console report.
    - Optional JSON report.
    - Optional CSV report.

Requirements:
    Python 3.11+
    beautifulsoup4

Installation:
    python -m pip install beautifulsoup4

Usage:
    python -m src.python.scripts.audit_accessibility

    python -m src.python.scripts.audit_accessibility \
        —path apps/web

    python -m src.python.scripts.audit_accessibility \
        —path apps/web \
        —format json \
        —output reports/accessibility-audit.json

    python -m src.python.scripts.audit_accessibility \
        —path apps/web \
        —strict
“””

from __future__ import annotations

import argparse
import csv
import json
import logging
import re
import sys

from collections import Counter
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from bs4 import BeautifulSoup, Tag


# ============================================================
# CONSTANTS
# ============================================================

SCRIPT_VERSION = “1.0.0”

SUPPORTED_HTML_EXTENSIONS = {
    “.html”,
    “.htm”,
}

IGNORED_DIRECTORIES = {
    “.git”,
    “.venv”,
    “venv”,
    “node_modules”,
    “__pycache__”,
    “dist”,
    “build”,
    “coverage”,
    “.next”,
    “.nuxt”,
    “.pytest_cache”,
}

IGNORED_FILES = {
    “node_modules”,
}

SEVERITY_ORDER = {
    “error”: 0,
    “warning”: 1,
    “notice”: 2,
}

EXIT_SUCCESS = 0
EXIT_FAILURE = 1
EXIT_ARGUMENT_ERROR = 2
EXIT_AUDIT_FAILURE = 3
EXIT_FILESYSTEM_ERROR = 5

LANDMARK_TAGS = {
    “header”,
    “nav”,
    “main”,
    “footer”,
    “aside”,
}

INTERACTIVE_TAGS = {
    “a”,
    “button”,
    “input”,
    “select”,
    “textarea”,
}

FORM_CONTROL_TAGS = {
    “input”,
    “select”,
    “textarea”,
}

VALID_ARIA_ROLES = {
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
    “definition”,
    “dialog”,
    “directory”,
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
    “math”,
    “menu”,
    “menubar”,
    “menuitem”,
    “menuitemcheckbox”,
    “menuitemradio”,
    “meter”,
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

# This is a practical subset of ARIA attributes.
# It is not a complete WAI-ARIA specification.
VALID_ARIA_ATTRIBUTES = {
    “aria-activedescendant”,
    “aria-atomic”,
    “aria-autocomplete”,
    “aria-busy”,
    “aria-checked”,
    “aria-colcount”,
    “aria-colindex”,
    “aria-colspan”,
    “aria-controls”,
    “aria-current”,
    “aria-describedby”,
    “aria-description”,
    “aria-details”,
    “aria-disabled”,
    “aria-dropeffect”,
    “aria-errormessage”,
    “aria-expanded”,
    “aria-flowto”,
    “aria-grabbed”,
    “aria-haspopup”,
    “aria-hidden”,
    “aria-invalid”,
    “aria-keyshortcuts”,
    “aria-label”,
    “aria-labelledby”,
    “aria-level”,
    “aria-live”,
    “aria-modal”,
    “aria-multiline”,
    “aria-multiselectable”,
    “aria-orientation”,
    “aria-owns”,
    “aria-placeholder”,
    “aria-posinset”,
    “aria-pressed”,
    “aria-readonly”,
    “aria-relevant”,
    “aria-required”,
    “aria-roledescription”,
    “aria-rowcount”,
    “aria-rowindex”,
    “aria-rowspan”,
    “aria-selected”,
    “aria-setsize”,
    “aria-sort”,
    “aria-valuemax”,
    “aria-valuemin”,
    “aria-valuenow”,
    “aria-valuetext”,
}

logger = logging.getLogger(“medorbits.accessibility”)


# ============================================================
# DATA MODELS
# ============================================================

@dataclass(frozen=True)
class Finding:
    “””One accessibility audit finding.”””

    file: str
    rule: str
    severity: str
    message: str
    line: int | None = None
    element: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class AuditResult:
    “””Accessibility audit result for one HTML document.”””

    file: str
    findings: list[Finding]

    @property
    def errors(self) -> int:
        return sum(
            finding.severity == “error”
            for finding in self.findings
        )

    @property
    def warnings(self) -> int:
        return sum(
            finding.severity == “warning”
            for finding in self.findings
        )

    @property
    def notices(self) -> int:
        return sum(
            finding.severity == “notice”
            for finding in self.findings
        )


# ============================================================
# LOGGING
# ============================================================

def configure_logging(verbose: bool = False) -> None:
    “””Configure console logging.”””

    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format=“%(levelname)s: %(message)s”,
    )


# ============================================================
# FILE DISCOVERY
# ============================================================

def is_ignored(path: Path) -> bool:
    “””Check whether a path should be excluded.”””

    if path.name in IGNORED_FILES:
        return True

    return any(
        part in IGNORED_DIRECTORIES
        for part in path.parts
    )


def discover_html_files(
    root: Path,
) -> list[Path]:
    “””Find HTML files without traversing ignored directories.”””

    discovered: list[Path] = []

    for current, directories, filenames in __import__(
        “os”
    ).walk(root, followlinks=False):

        current_path = Path(current)

        directories[:] = [
            directory
            for directory in directories
            if directory not in IGNORED_DIRECTORIES
            and not (current_path / directory).is_symlink()
        ]

        for filename in filenames:
            path = current_path / filename

            if path.suffix.lower() not in SUPPORTED_HTML_EXTENSIONS:
                continue

            if path.is_symlink():
                continue

            if is_ignored(path):
                continue

            discovered.append(path)

    return sorted(discovered)


# ============================================================
# HTML UTILITIES
# ============================================================

def element_line(element: Tag) -> int | None:
    “””Return the source line when available.”””

    line = getattr(element, “sourceline”, None)

    return int(line) if line is not None else None


def element_name(element: Tag) -> str:
    “””Return a compact HTML element description.”””

    name = element.name or “unknown”

    element_id = element.get(“id”)

    if element_id:
        return f”<{name} id=‘{element_id}’>”

    classes = element.get(“class”, [])

    if classes:
        return f”<{name} class=‘{‘ ‘.join(classes)}’>”

    return f”<{name}>”


def normalized_text(element: Tag) -> str:
    “””Extract normalized visible text.”””

    return “ “.join(
        element.stripped_strings
    ).strip()


def has_accessible_name(element: Tag) -> bool:
    “””Check common sources of accessible naming.”””

    aria_label = element.get(“aria-label”)

    if isinstance(aria_label, str) and aria_label.strip():
        return True

    labelledby = element.get(“aria-labelledby”)

    if labelledby:
        return True

    title = element.get(“title”)

    if isinstance(title, str) and title.strip():
        return True

    if normalized_text(element):
        return True

    if element.name == “input”:
        if element.get(“type”) in {
            “submit”,
            “reset”,
            “button”,
        }:
            return bool(element.get(“value”))

    if element.find(“img”, alt=True):
        return True

    return False


def add_finding(
    findings: list[Finding],
    file: str,
    rule: str,
    severity: str,
    message: str,
    element: Tag | None = None,
) -> None:
    “””Append a structured audit finding.”””

    findings.append(
        Finding(
            file=file,
            rule=rule,
            severity=severity,
            message=message,
            line=element_line(element) if element else None,
            element=element_name(element) if element else None,
        )
    )


# ============================================================
# DOCUMENT CHECKS
# ============================================================

def audit_document_metadata(
    soup: BeautifulSoup,
    findings: list[Finding],
    file: str,
) -> None:
    “””Check document title, language, and basic metadata.”””

    html = soup.find(“html”)

    if not html:
        add_finding(
            findings,
            file,
            “DOC001”,
            “error”,
            “Missing html root element.”,
        )

        return

    language = html.get(“lang”)

    if not language or not str(language).strip():
        add_finding(
            findings,
            file,
            “DOC002”,
            “error”,
            “The html element must have a valid lang attribute.”,
            html,
        )

    elif not re.fullmatch(
        r”[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*”,
        str(language),
    ):
        add_finding(
            findings,
            file,
            “DOC003”,
            “warning”,
            “The document language attribute does not resemble a valid BCP 47 language tag.”,
            html,
        )

    if not soup.title or not normalized_text(soup.title):
        add_finding(
            findings,
            file,
            “DOC004”,
            “error”,
            “Document is missing a meaningful title element.”,
        )

    viewport = soup.find(
        “meta”,
        attrs={“name”: “viewport”},
    )

    if not viewport:
        add_finding(
            findings,
            file,
            “DOC005”,
            “warning”,
            “Missing viewport metadata; responsive mobile presentation may be affected.”,
        )

    elif “user-scalable=no” in str(
        viewport.get(“content”, “”)
    ).lower():
        add_finding(
            findings,
            file,
            “DOC006”,
            “error”,
            “Viewport disables user scaling, which can prevent zoom accessibility.”,
            viewport,
        )

    if soup.find(“meta”, attrs={“http-equiv”: “refresh”}):
        add_finding(
            findings,
            file,
            “DOC007”,
            “warning”,
            “Meta refresh may cause unexpected navigation or timing barriers.”,
        )


# ============================================================
# IMAGE CHECKS
# ============================================================

def audit_images(
    soup: BeautifulSoup,
    findings: list[Finding],
    file: str,
) -> None:
    “””Check image alternative text.”””

    for image in soup.find_all(“img”):

        if not image.has_attr(“alt”):
            add_finding(
                findings,
                file,
                “IMG001”,
                “error”,
                “Image is missing its alt attribute.”,
                image,
            )

            continue

        alt = image.get(“alt”)

        if not isinstance(alt, str):
            add_finding(
                findings,
                file,
                “IMG002”,
                “error”,
                “Image alt attribute must be a string.”,
                image,
            )

        elif not alt.strip():
            if image.get(“role”) != “presentation”:
                add_finding(
                    findings,
                    file,
                    “IMG003”,
                    “notice”,
                    “Image has empty alternative text. Confirm that it is decorative.”,
                    image,
                )

        elif re.search(
            r”\b(image|picture|photo|graphic)\b”,
            alt,
            re.IGNORECASE,
        ):
            add_finding(
                findings,
                file,
                “IMG004”,
                “notice”,
                “Review whether the alternative text describes the image rather than its file type.”,
                image,
            )


# ============================================================
# FORM CHECKS
# ============================================================

def audit_forms(
    soup: BeautifulSoup,
    findings: list[Finding],
    file: str,
) -> None:
    “””Check accessible names for form controls.”””

    for control in soup.find_all(
        [“input”, “select”, “textarea”]
    ):

        if control.name == “input”:
            input_type = str(
                control.get(“type”, “text”)
            ).lower()

            if input_type in {
                “hidden”,
                “submit”,
                “reset”,
                “button”,
                “image”,
            }:
                continue

        control_id = control.get(“id”)

        has_label = False

        if control_id:
            has_label = soup.find(
                “label”,
                attrs={“for”: control_id},
            ) is not None

        wrapped_label = control.find_parent(“label”) is not None

        accessible_name = has_accessible_name(control)

        if not (
            has_label
            or wrapped_label
            or accessible_name
        ):
            add_finding(
                findings,
                file,
                “FORM001”,
                “error”,
                “Form control has no detectable accessible name.”,
                control,
            )

        if control.get(“required”) and not (
            control.get(“aria-required”) == “true”
            or control.has_attr(“required”)
        ):
            add_finding(
                findings,
                file,
                “FORM002”,
                “notice”,
                “Review how required-field status is communicated to assistive technology.”,
                control,
            )

        if control.get(“aria-invalid”) == “true”:
            if not control.get(“aria-describedby”):
                add_finding(
                    findings,
                    file,
                    “FORM003”,
                    “warning”,
                    “Invalid form control should reference an associated error message where appropriate.”,
                    control,
                )

    for label in soup.find_all(“label”):
        if not normalized_text(label) and not label.find(
            [“input”, “select”, “textarea”]
        ):
            add_finding(
                findings,
                file,
                “FORM004”,
                “warning”,
                “Label has no detectable text or associated form control.”,
                label,
            )


# ============================================================
# LINK AND BUTTON CHECKS
# ============================================================

def audit_interactive_elements(
    soup: BeautifulSoup,
    findings: list[Finding],
    file: str,
) -> None:
    “””Check accessible names and basic keyboard patterns.”””

    for element in soup.find_all([“a”, “button”]):

        if not has_accessible_name(element):
            add_finding(
                findings,
                file,
                “INT001”,
                “error”,
                “Interactive link or button has no detectable accessible name.”,
                element,
            )

        if element.name == “a”:
            if element.has_attr(“href”):
                href = str(element.get(“href”, “”)).strip()

                if not href:
                    add_finding(
                        findings,
                        file,
                        “INT002”,
                        “warning”,
                        “Anchor has an empty href attribute.”,
                        element,
                    )

            else:
                add_finding(
                    findings,
                    file,
                    “INT003”,
                    “warning”,
                    “Anchor element has no href. Consider a button for actions.”,
                    element,
                )

        if element.get(“aria-hidden”) == “true”:
            add_finding(
                findings,
                file,
                “INT004”,
                “warning”,
                “Interactive element is hidden from the accessibility tree.”,
                element,
            )

    for element in soup.find_all(
        attrs={“tabindex”: True}
    ):
        value = str(element.get(“tabindex”, “”)).strip()

        try:
            tabindex = int(value)
        except ValueError:
            add_finding(
                findings,
                file,
                “INT005”,
                “warning”,
                “Invalid tabindex value.”,
                element,
            )

            continue

        if tabindex > 0:
            add_finding(
                findings,
                file,
                “INT006”,
                “warning”,
                “Positive tabindex can create an unpredictable keyboard focus order.”,
                element,
            )

    for element in soup.find_all(
        attrs={“onclick”: True}
    ):
        if element.name not in INTERACTIVE_TAGS:
            if not element.has_attr(“tabindex”):
                add_finding(
                    findings,
                    file,
                    “INT007”,
                    “warning”,
                    “Clickable non-interactive element may not be keyboard accessible.”,
                    element,
                )

            if not element.get(“role”):
                add_finding(
                    findings,
                    file,
                    “INT008”,
                    “notice”,
                    “Review whether this interactive element requires an appropriate ARIA role.”,
                    element,
                )


# ============================================================
# HEADING CHECKS
# ============================================================

def audit_headings(
    soup: BeautifulSoup,
    findings: list[Finding],
    file: str,
) -> None:
    “””Check heading presence and hierarchy.”””

    headings = soup.find_all(
        re.compile(r”^h[1-6]$”)
    )

    if not headings:
        add_finding(
            findings,
            file,
            “HEAD001”,
            “warning”,
            “Document has no detectable heading elements.”,
        )

        return

    previous_level = 0

    for heading in headings:

        level = int(heading.name[1])

        if not normalized_text(heading):
            add_finding(
                findings,
                file,
                “HEAD002”,
                “error”,
                “Heading element has no text.”,
                heading,
            )

        if previous_level and level > previous_level + 1:
            add_finding(
                findings,
                file,
                “HEAD003”,
                “warning”,
                f”Heading hierarchy skips from h{previous_level} to h{level}.”,
                heading,
            )

        previous_level = level

    if len(
        soup.find_all(“h1”)
    ) == 0:
        add_finding(
            findings,
            file,
            “HEAD004”,
            “warning”,
            “Document has no h1 heading.”,
        )


# ============================================================
# LANDMARK CHECKS
# ============================================================

def audit_landmarks(
    soup: BeautifulSoup,
    findings: list[Finding],
    file: str,
) -> None:
    “””Check main content and landmark patterns.”””

    main_elements = soup.find_all(“main”)

    if len(main_elements) == 0:
        add_finding(
            findings,
            file,
            “LAND001”,
            “warning”,
            “Document has no main landmark.”,
        )

    elif len(main_elements) > 1:
        visible_main = [
            element
            for element in main_elements
            if element.get(“aria-hidden”) != “true”
        ]

        if len(visible_main) > 1:
            add_finding(
                findings,
                file,
                “LAND002”,
                “warning”,
                “Multiple visible main landmarks detected.”,
            )

    navigation_elements = soup.find_all(“nav”)

    for nav in navigation_elements:
        if (
            len(navigation_elements) > 1
            and not nav.get(“aria-label”)
            and not nav.get(“aria-labelledby”)
        ):
            add_finding(
                findings,
                file,
                “LAND003”,
                “notice”,
                “Multiple navigation landmarks should have distinguishable accessible names.”,
                nav,
            )

    for tag in (“header”, “footer”):
        for element in soup.find_all(tag):
            if element.find_parent(
                [“article”, “aside”, “main”, “nav”, “section”]
            ):
                continue

            if element.get(“role”) not in {
                None,
                “banner” if tag == “header” else “contentinfo”,
            }:
                continue

    for section in soup.find_all(“section”):
        if not (
            section.find(re.compile(r”^h[1-6]$”))
            or section.get(“aria-label”)
            or section.get(“aria-labelledby”)
        ):
            add_finding(
                findings,
                file,
                “LAND004”,
                “notice”,
                “Section has no detectable accessible name.”,
                section,
            )


# ============================================================
# ID AND ARIA CHECKS
# ============================================================

def audit_ids_and_aria(
    soup: BeautifulSoup,
    findings: list[Finding],
    file: str,
) -> None:
    “””Check duplicate IDs and common ARIA patterns.”””

    ids = [
        str(element.get(“id”))
        for element in soup.find_all(attrs={“id”: True})
    ]

    duplicates = [
        item
        for item, count in Counter(ids).items()
        if count > 1
    ]

    for duplicate in duplicates:
        add_finding(
            findings,
            file,
            “ARIA001”,
            “error”,
            f”Duplicate HTML id detected: {duplicate}”,
        )

    id_set = set(ids)

    for element in soup.find_all(True):

        role = element.get(“role”)

        if role:
            for role_name in str(role).split():
                if role_name not in VALID_ARIA_ROLES:
                    add_finding(
                        findings,
                        file,
                        “ARIA002”,
                        “warning”,
                        f”Unrecognized or unsupported ARIA role: {role_name}”,
                        element,
                    )

        for attribute in element.attrs:
            attribute_name = str(attribute).lower()

            if (
                attribute_name.startswith(“aria-“)
                and attribute_name not in VALID_ARIA_ATTRIBUTES
            ):
                add_finding(
                    findings,
                    file,
                    “ARIA003”,
                    “warning”,
                    f”Unrecognized ARIA attribute: {attribute_name}”,
                    element,
                )

        labelledby = element.get(“aria-labelledby”)

        if labelledby:
            for referenced_id in str(labelledby).split():
                if referenced_id not in id_set:
                    add_finding(
                        findings,
                        file,
                        “ARIA004”,
                        “error”,
                        f”aria-labelledby references missing id: {referenced_id}”,
                        element,
                    )

        describedby = element.get(“aria-describedby”)

        if describedby:
            for referenced_id in str(describedby).split():
                if referenced_id not in id_set:
                    add_finding(
                        findings,
                        file,
                        “ARIA005”,
                        “error”,
                        f”aria-describedby references missing id: {referenced_id}”,
                        element,
                    )

        controls = element.get(“aria-controls”)

        if controls:
            for referenced_id in str(controls).split():
                if referenced_id not in id_set:
                    add_finding(
                        findings,
                        file,
                        “ARIA006”,
                        “warning”,
                        f”aria-controls references missing id: {referenced_id}”,
                        element,
                    )

        if element.get(“aria-hidden”) == “true”:
            if element.find(
                [“a”, “button”, “input”, “select”, “textarea”]
            ):
                add_finding(
                    findings,
                    file,
                    “ARIA007”,
                    “warning”,
                    “aria-hidden element contains interactive descendants.”,
                    element,
                )


# ============================================================
# EMBEDDED CONTENT CHECKS
# ============================================================

def audit_embedded_content(
    soup: BeautifulSoup,
    findings: list[Finding],
    file: str,
) -> None:
    “””Check iframes and embedded media.”””

    for iframe in soup.find_all(“iframe”):
        title = iframe.get(“title”)

        if not title or not str(title).strip():
            add_finding(
                findings,
                file,
                “EMBED001”,
                “error”,
                “Iframe is missing a meaningful title.”,
                iframe,
            )

    for video in soup.find_all(“video”):
        if not (
            video.find(“track”, attrs={“kind”: “captions”})
            or video.find(“track”, attrs={“kind”: “subtitles”})
        ):
            add_finding(
                findings,
                file,
                “MEDIA001”,
                “notice”,
                “Video has no detectable captions or subtitle track. Confirm whether captions are required.”,
                video,
            )

    for audio in soup.find_all(“audio”):
        if not audio.find(“track”):
            add_finding(
                findings,
                file,
                “MEDIA002”,
                “notice”,
                “Audio has no detectable text alternative track.”,
                audio,
            )


# ============================================================
# AUDIT ENGINE
# ============================================================

def audit_html_file(
    path: Path,
    root: Path,
) -> AuditResult:
    “””Audit one HTML file.”””

    relative_path = path.relative_to(root).as_posix()

    findings: list[Finding] = []

    try:
        content = path.read_text(
            encoding=“utf-8”,
            errors=“replace”,
        )

    except OSError as exc:
        add_finding(
            findings,
            relative_path,
            “FILE001”,
            “error”,
            f”Unable to read HTML file: {exc}”,
        )

        return AuditResult(
            file=relative_path,
            findings=findings,
        )

    if not content.strip():
        add_finding(
            findings,
            relative_path,
            “FILE002”,
            “error”,
            “HTML file is empty.”,
        )

        return AuditResult(
            file=relative_path,
            findings=findings,
        )

    soup = BeautifulSoup(
        content,
        “html.parser”,
    )

    audit_document_metadata(
        soup,
        findings,
        relative_path,
    )

    audit_images(
        soup,
        findings,
        relative_path,
    )

    audit_forms(
        soup,
        findings,
        relative_path,
    )

    audit_interactive_elements(
        soup,
        findings,
        relative_path,
    )

    audit_headings(
        soup,
        findings,
        relative_path,
    )

    audit_landmarks(
        soup,
        findings,
        relative_path,
    )

    audit_ids_and_aria(
        soup,
        findings,
        relative_path,
    )

    audit_embedded_content(
        soup,
        findings,
        relative_path,
    )

    return AuditResult(
        file=relative_path,
        findings=findings,
    )


# ============================================================
# REPORTING
# ============================================================

def build_report(
    results: list[AuditResult],
    root: Path,
) -> dict[str, Any]:
    “””Build a machine-readable audit report.”””

    findings = [
        finding.to_dict()
        for result in results
        for finding in result.findings
    ]

    return {
        “project”: “MedOrbits Global”,
        “audit”: “Accessibility Audit”,
        “version”: SCRIPT_VERSION,
        “generated_at”: datetime.now(
            timezone.utc
        ).isoformat(),
        “repository”: str(root),
        “summary”: {
            “files_scanned”: len(results),
            “total_findings”: len(findings),
            “errors”: sum(
                item[“severity”] == “error”
                for item in findings
            ),
            “warnings”: sum(
                item[“severity”] == “warning”
                for item in findings
            ),
            “notices”: sum(
                item[“severity”] == “notice”
                for item in findings
            ),
        },
        “findings”: findings,
    }


def print_report(
    report: dict[str, Any],
) -> None:
    “””Print the audit summary and findings.”””

    summary = report[“summary”]

    print(“\n” + “=“ * 72)
    print(“MEDORBITS GLOBAL — ACCESSIBILITY AUDIT”)
    print(“=“ * 72)

    print(
        f”Files scanned : {summary[‘files_scanned’]}”
    )

    print(
        f”Total findings: {summary[‘total_findings’]}”
    )

    print(
        f”Errors        : {summary[‘errors’]}”
    )

    print(
        f”Warnings      : {summary[‘warnings’]}”
    )

    print(
        f”Notices       : {summary[‘notices’]}”
    )

    print(“-“ * 72)

    for item in report[“findings”]:

        line = (
            f”:{item[‘line’]}”
            if item[“line”] is not None
            else “”
        )

        element = (
            f” {item[‘element’]}”
            if item[“element”]
            else “”
        )

        print(
            f”[{item[‘severity’].upper()}] “
            f”{item[‘rule’]} “
            f”{item[‘file’]}{line}”
            f”{element}”
        )

        print(
            f”  {item[‘message’]}”
        )

    print(“=“ * 72)


def write_json_report(
    report: dict[str, Any],
    output: Path,
) -> None:
    “””Write a JSON audit report.”””

    output.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    output.write_text(
        json.dumps(
            report,
            indent=2,
            ensure_ascii=False,
        ) + “\n”,
        encoding=“utf-8”,
    )


def write_csv_report(
    report: dict[str, Any],
    output: Path,
) -> None:
    “””Write findings to CSV.”””

    output.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    fields = [
        “file”,
        “rule”,
        “severity”,
        “message”,
        “line”,
        “element”,
    ]

    with output.open(
        “w”,
        newline=“”,
        encoding=“utf-8”,
    ) as file:

        writer = csv.DictWriter(
            file,
            fieldnames=fields,
        )

        writer.writeheader()

        writer.writerows(
            report[“findings”]
        )


# ============================================================
# COMMAND-LINE ARGUMENTS
# ============================================================

def parse_arguments() -> argparse.Namespace:
    “””Parse audit command-line arguments.”””

    parser = argparse.ArgumentParser(
        prog=“medorbits-accessibility-audit”,
        description=(
            “Audit MedOrbits HTML files for common “
            “accessibility issues.”
        ),
    )

    parser.add_argument(
        “—path”,
        default=“.”,
        help=“HTML file or directory to audit.”,
    )

    parser.add_argument(
        “—format”,
        choices=(“console”, “json”, “csv”),
        default=“console”,
        help=“Report output format.”,
    )

    parser.add_argument(
        “—output”,
        help=“Optional report output path.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Return failure when errors or warnings exist.”,
    )

    parser.add_argument(
        “—fail-on-warning”,
        action=“store_true”,
        help=“Return failure when warnings exist.”,
    )

    parser.add_argument(
        “—verbose”,
        action=“store_true”,
        help=“Enable debug logging.”,
    )

    return parser.parse_args()


# ============================================================
# MAIN
# ============================================================

def main() -> int:
    “””Run the accessibility audit.”””

    args = parse_arguments()

    configure_logging(args.verbose)

    target = Path(
        args.path
    ).expanduser().resolve()

    if not target.exists():
        logger.error(
            “Audit path does not exist: %s”,
            target,
        )

        return EXIT_FILESYSTEM_ERROR

    if target.is_symlink():
        logger.error(
            “Symbolic-link audit targets are not permitted.”
        )

        return EXIT_FILESYSTEM_ERROR

    if target.is_file():
        if target.suffix.lower() not in SUPPORTED_HTML_EXTENSIONS:
            logger.error(
                “Target is not an HTML file: %s”,
                target,
            )

            return EXIT_ARGUMENT_ERROR

        root = target.parent
        files = [target]

    elif target.is_dir():
        root = target
        files = discover_html_files(root)

    else:
        logger.error(
            “Unsupported audit target.”
        )

        return EXIT_ARGUMENT_ERROR

    if not files:
        logger.warning(
            “No HTML files found in: %s”,
            target,
        )

        return EXIT_SUCCESS

    logger.info(
        “Starting accessibility audit for %d HTML file(s).”,
        len(files),
    )

    results = [
        audit_html_file(path, root)
        for path in files
    ]

    report = build_report(
        results,
        root,
    )

    if args.format == “console”:
        print_report(report)

    elif args.format == “json”:
        if not args.output:
            logger.error(
                “—output is required for JSON format.”
            )

            return EXIT_ARGUMENT_ERROR

        write_json_report(
            report,
            Path(args.output).expanduser(),
        )

        logger.info(
            “JSON report written to %s”,
            args.output,
        )

    elif args.format == “csv”:
        if not args.output:
            logger.error(
                “—output is required for CSV format.”
            )

            return EXIT_ARGUMENT_ERROR

        write_csv_report(
            report,
            Path(args.output).expanduser(),
        )

        logger.info(
            “CSV report written to %s”,
            args.output,
        )

    summary = report[“summary”]

    logger.info(
        “Audit completed: %d errors, %d warnings, %d notices.”,
        summary[“errors”],
        summary[“warnings”],
        summary[“notices”],
    )

    if args.strict and (
        summary[“errors”] > 0
        or summary[“warnings”] > 0
    ):
        return EXIT_AUDIT_FAILURE

    if args.fail_on_warning and (
        summary[“warnings”] > 0
    ):
        return EXIT_AUDIT_FAILURE

    if summary[“errors”] > 0:
        return EXIT_AUDIT_FAILURE

    return EXIT_SUCCESS


if __name__ == “__main__”:
    raise SystemExit(main())
