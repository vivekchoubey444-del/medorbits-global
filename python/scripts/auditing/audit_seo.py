#!/usr/bin/env python3
"""
MedOrbits Global - Advanced SEO Audit
================================================
Version: 2.0.0
Python: 3.11+

File:
    python/scripts/diagnostics/audit_seo.py

Purpose:
    Perform repository-wide static SEO analysis of website pages,
    metadata, structured data, links, images and technical SEO settings.

Capabilities:
    - Recursive HTML page discovery.
    - Document title validation.
    - Meta description inspection.
    - Meta robots directive inspection.
    - Canonical URL detection.
    - Open Graph metadata inspection.
    - Twitter Card metadata inspection.
    - Heading hierarchy analysis.
    - Image alternative text inspection.
    - Image dimension and loading attribute inspection.
    - Internal and external link analysis.
    - Broken local link reference detection.
    - Sitemap discovery and inspection.
    - Robots.txt discovery and inspection.
    - Structured data presence detection.
    - JSON-LD syntax validation.
    - Duplicate title and description detection.
    - Viewport configuration inspection.
    - Language attribute inspection.
    - URL and slug quality inspection.
    - HTTPS reference inspection.
    - Structured findings and severity normalization.
    - JSON, CSV and console reports.
    - Deterministic report structure.
    - CI-compatible exit codes.
    - Configurable strict failure thresholds.

Security:
    This script performs read-only static analysis.
    It does not crawl external websites, submit forms, modify pages,
    or change search-engine indexing settings.

Limitations:
    Static analysis cannot establish search ranking or complete SEO quality.
    Search engine rendering, Core Web Vitals, backlink quality,
    content relevance and indexing status require additional tools.
"""

from __future__ import annotations

import argparse
import csv
import json
import logging
import os
import re
import sys

from collections import Counter, defaultdict
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlparse


# ============================================================
# APPLICATION CONSTANTS
# ============================================================

APP_NAME = "MedOrbits Global"
AUDIT_NAME = "SEO Audit"
SCRIPT_VERSION = "2.0.0"
MINIMUM_PYTHON = (3, 11)

LOGGER = logging.getLogger("medorbits.seo_audit")

EXIT_SUCCESS = 0
EXIT_FAILURE = 1
EXIT_ARGUMENT_ERROR = 2
EXIT_AUDIT_FAILURE = 3
EXIT_FILESYSTEM_ERROR = 5

SEVERITY_ORDER = {
    "critical": 0,
    "high": 1,
    "medium": 2,
    "low": 3,
    "warning": 4,
    "notice": 5,
    "info": 6,
}

IGNORED_DIRECTORIES = {
    ".git",
    ".hg",
    ".svn",
    ".venv",
    "venv",
    "env",
    "node_modules",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".tox",
    ".nox",
    "dist",
    "build",
    "coverage",
    ".next",
    ".nuxt",
    ".turbo",
    ".medorbits-local-agent",
    "vendor",
}

HTML_EXTENSIONS = {
    ".html",
    ".htm",
}

SITEMAP_FILENAMES = {
    "sitemap.xml",
    "sitemap_index.xml",
    "sitemap-index.xml",
}

ROBOTS_FILENAMES = {
    "robots.txt",
}

DEFAULT_TITLE_MIN_LENGTH = 30
DEFAULT_TITLE_MAX_LENGTH = 60
DEFAULT_DESCRIPTION_MIN_LENGTH = 70
DEFAULT_DESCRIPTION_MAX_LENGTH = 160

HEADING_TAGS = {
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
}

SOCIAL_META_TAGS = {
    "og:title",
    "og:description",
    "og:type",
    "og:url",
    "og:image",
    "twitter:card",
    "twitter:title",
    "twitter:description",
    "twitter:image",
}

REQUIRED_OPEN_GRAPH = {
    "og:title",
    "og:description",
    "og:type",
    "og:url",
    "og:image",
}

REQUIRED_TWITTER = {
    "twitter:card",
    "twitter:title",
    "twitter:description",
}

URL_PATTERN = re.compile(
    r"https?://[^\s\"’<>]+",
    re.IGNORECASE,
)

PLACEHOLDER_PATTERN = re.compile(
    r"(?i)\b(?:"
    r"lorem ipsum|"
    r"your title here|"
    r"replace me|"
    r"example\.com|"
    r"todo|"
    r"coming soon"
    r")\b"
)

MULTIPLE_SLASH_PATTERN = re.compile(
    r"(?<!:)//+"
)

IMAGE_FILE_EXTENSIONS = {
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".gif",
    ".svg",
    ".avif",
}


# ============================================================
# DATA MODELS
# ============================================================

@dataclass(frozen=True)
class Finding:
    """A normalized SEO audit finding."""

    file: str
    rule: str
    severity: str
    message: str
    line: int | None = None
    category: str = "seo"

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class AuditSummary:
    """Aggregate SEO audit statistics."""

    files_discovered: int = 0
    files_scanned: int = 0
    sitemap_files: int = 0
    robots_files: int = 0
    pages_with_title: int = 0
    pages_with_description: int = 0
    pages_with_canonical: int = 0
    pages_with_structured_data: int = 0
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
    """Shared repository SEO audit state."""

    root: Path
    findings: list[Finding] = field(default_factory=list)
    files: list[Path] = field(default_factory=list)
    html_files: list[Path] = field(default_factory=list)
    sitemap_files: list[Path] = field(default_factory=list)
    robots_files: list[Path] = field(default_factory=list)
    pages_with_title: int = 0
    pages_with_description: int = 0
    pages_with_canonical: int = 0
    pages_with_structured_data: int = 0
    titles: dict[str, list[str]] = field(default_factory=dict)
    descriptions: dict[str, list[str]] = field(default_factory=dict)

    def add(
        self,
        file: Path | str,
        rule: str,
        severity: str,
        message: str,
        line: int | None = None,
        category: str = "seo",
    ) -> None:
        """Add a normalized SEO finding."""

        normalized = severity.lower()

        if normalized not in SEVERITY_ORDER:
            normalized = "warning"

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
                category=category,
            )
        )


# ============================================================
# HTML DOCUMENT MODEL
# ============================================================

@dataclass
class HTMLDocument:
    """Extracted HTML document metadata."""

    title: str = ""
    description: str = ""
    canonical: str = ""
    language: str = ""
    robots: str = ""
    viewport: str = ""
    headings: list[tuple[str, str, int]] = field(default_factory=list)
    images: list[dict[str, str]] = field(default_factory=list)
    links: list[dict[str, str]] = field(default_factory=list)
    meta: dict[str, str] = field(default_factory=dict)
    structured_data: list[str] = field(default_factory=list)
    scripts: list[str] = field(default_factory=list)
    base_url: str = ""
    h1_count: int = 0


# ============================================================
# HTML PARSER
# ============================================================

class SEOHTMLParser(HTMLParser):
    """Extract SEO-relevant HTML metadata."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)

        self.document = HTMLDocument()

        self._title_active = False
        self._title_parts: list[str] = []

        self._heading_active: str | None = None
        self._heading_parts: list[str] = []
        self._heading_line = 0

        self._script_active = False
        self._script_type = ""
        self._script_parts: list[str] = []

    def handle_starttag(
        self,
        tag: str,
        attrs: list[tuple[str, str | None]],
    ) -> None:
        tag = tag.lower()

        attributes = {
            name.lower(): value or ""
            for name, value in attrs
            if name
        }

        line = self.getpos()[0]

        if tag == "html":
            self.document.language = attributes.get("lang", "")

        elif tag == "base":
            self.document.base_url = attributes.get("href", "")

        elif tag == "title":
            self._title_active = True
            self._title_parts = []

        elif tag == "meta":
            name = (
                attributes.get("name")
                or attributes.get("property")
                or attributes.get("http-equiv")
                or ""
            ).lower()

            content = attributes.get("content", "")

            if name:
                self.document.meta[name] = content

            if name == "description":
                self.document.description = content

            elif name == "robots":
                self.document.robots = content

            elif name == "viewport":
                self.document.viewport = content

        elif tag == "link":
            rel = attributes.get("rel", "").lower().split()

            if "canonical" in rel:
                self.document.canonical = attributes.get(
                    "href",
                    "",
                )

        elif tag in HEADING_TAGS:
            self._heading_active = tag
            self._heading_parts = []
            self._heading_line = line

            if tag == "h1":
                self.document.h1_count += 1

        elif tag == "img":
            self.document.images.append(
                {
                    "src": attributes.get("src", ""),
                    "alt": attributes.get("alt", ""),
                    "loading": attributes.get("loading", ""),
                    "width": attributes.get("width", ""),
                    "height": attributes.get("height", ""),
                    "line": str(line),
                }
            )

        elif tag == "a":
            self.document.links.append(
                {
                    "href": attributes.get("href", ""),
                    "rel": attributes.get("rel", ""),
                    "target": attributes.get("target", ""),
                    "line": str(line),
                }
            )

        elif tag == "script":
            script_type = attributes.get("type", "").lower()

            if script_type == "application/ld+json":
                self._script_active = True
                self._script_type = script_type
                self._script_parts = []

    def handle_endtag(self, tag: str) -> None:
        tag = tag.lower()

        if tag == "title" and self._title_active:
            self.document.title = " ".join(
                self._title_parts
            ).strip()

            self._title_active = False

        elif (
            tag in HEADING_TAGS
            and self._heading_active == tag
        ):
            text = " ".join(
                self._heading_parts
            ).strip()

            self.document.headings.append(
                (
                    tag,
                    text,
                    self._heading_line,
                )
            )

            self._heading_active = None
            self._heading_parts = []

        elif tag == "script" and self._script_active:
            self.document.structured_data.append(
                "".join(self._script_parts)
            )

            self._script_active = False
            self._script_type = ""
            self._script_parts = []

    def handle_data(self, data: str) -> None:
        if self._title_active:
            self._title_parts.append(data)

        if self._heading_active:
            self._heading_parts.append(data)

        if self._script_active:
            self._script_parts.append(data)


# ============================================================
# LOGGING
# ============================================================

def configure_logging(verbose: bool = False) -> None:
    """Initialize application logging."""

    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)s | %(levelname)s | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )


# ============================================================
# PATH UTILITIES
# ============================================================

def relative_path(path: Path, root: Path) -> str:
    """Convert path into repository-relative format."""

    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return path.as_posix()


def is_within_root(path: Path, root: Path) -> bool:
    """Check whether a path resolves inside the repository."""

    try:
        path.resolve().relative_to(root.resolve())
        return True
    except ValueError:
        return False


def discover_files(root: Path) -> list[Path]:
    """Discover HTML and technical SEO files."""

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

            if path.is_symlink():
                continue

            if not is_within_root(path, root):
                continue

            if (
                path.suffix.lower() in HTML_EXTENSIONS
                or filename.lower() in SITEMAP_FILENAMES
                or filename.lower() in ROBOTS_FILENAMES
            ):
                discovered.append(path)

    return sorted(discovered)


# ============================================================
# FILE READING UTILITIES
# ============================================================

def read_text(path: Path) -> str:
    """Read text file safely."""

    return path.read_text(
        encoding="utf-8",
        errors="replace",
    )


def parse_html(path: Path) -> HTMLDocument:
    """Parse an HTML file."""

    parser = SEOHTMLParser()

    parser.feed(
        read_text(path)
    )

    parser.close()

    return parser.document


def normalize_text(value: str) -> str:
    """Normalize metadata text."""

    return re.sub(
        r"\s+",
        " ",
        value,
    ).strip()


# ============================================================
# DOCUMENT TITLE AUDIT
# ============================================================

def audit_title(
    path: Path,
    document: HTMLDocument,
    context: AuditContext,
) -> None:
    """Inspect page title quality."""

    title = normalize_text(document.title)

    if not title:
        context.add(
            path,
            "TITLE001",
            "high",
            "Page title is missing or empty.",
        )
        return

    context.pages_with_title += 1

    context.titles.setdefault(
        title.lower(),
        [],
    ).append(
        relative_path(path, context.root)
    )

    if len(title) < DEFAULT_TITLE_MIN_LENGTH:
        context.add(
            path,
            "TITLE002",
            "notice",
            "Page title may be too short.",
        )

    if len(title) > DEFAULT_TITLE_MAX_LENGTH:
        context.add(
            path,
            "TITLE003",
            "notice",
            "Page title may be too long.",
        )

    if PLACEHOLDER_PATTERN.search(title):
        context.add(
            path,
            "TITLE004",
            "high",
            "Placeholder or incomplete text detected in page title.",
        )


# ============================================================
# META DESCRIPTION AUDIT
# ============================================================

def audit_description(
    path: Path,
    document: HTMLDocument,
    context: AuditContext,
) -> None:
    """Inspect meta description."""

    description = normalize_text(
        document.description
    )

    if not description:
        context.add(
            path,
            "META001",
            "high",
            "Meta description is missing or empty.",
        )
        return

    context.pages_with_description += 1

    context.descriptions.setdefault(
        description.lower(),
        [],
    ).append(
        relative_path(path, context.root)
    )

    if len(description) < DEFAULT_DESCRIPTION_MIN_LENGTH:
        context.add(
            path,
            "META002",
            "notice",
            "Meta description may be too short.",
        )

    if len(description) > DEFAULT_DESCRIPTION_MAX_LENGTH:
        context.add(
            path,
            "META003",
            "notice",
            "Meta description may be too long.",
        )

    if PLACEHOLDER_PATTERN.search(description):
        context.add(
            path,
            "META004",
            "high",
            "Placeholder content detected in meta description.",
        )


# ============================================================
# CANONICAL URL AUDIT
# ============================================================

def audit_canonical(
    path: Path,
    document: HTMLDocument,
    context: AuditContext,
) -> None:
    """Inspect canonical URL declaration."""

    canonical = document.canonical.strip()

    if not canonical:
        context.add(
            path,
            "CAN001",
            "medium",
            "Canonical URL is missing.",
        )
        return

    context.pages_with_canonical += 1

    parsed = urlparse(canonical)

    if not parsed.scheme or not parsed.netloc:
        context.add(
            path,
            "CAN002",
            "medium",
            "Canonical URL is not an absolute URL.",
        )

    if parsed.scheme and parsed.scheme.lower() != "https":
        context.add(
            path,
            "CAN003",
            "medium",
            "Canonical URL does not use HTTPS.",
        )

    if parsed.fragment:
        context.add(
            path,
            "CAN004",
            "low",
            "Canonical URL contains a fragment identifier.",
        )


# ============================================================
# SOCIAL METADATA AUDIT
# ============================================================

def audit_social_metadata(
    path: Path,
    document: HTMLDocument,
    context: AuditContext,
) -> None:
    """Inspect Open Graph and Twitter metadata."""

    for key in REQUIRED_OPEN_GRAPH:
        if not document.meta.get(key):
            context.add(
                path,
                "SOC001",
                "notice",
                f"Open Graph property is missing: {key}",
                category="social-metadata",
            )

    for key in REQUIRED_TWITTER:
        if not document.meta.get(key):
            context.add(
                path,
                "SOC002",
                "notice",
                f"Twitter Card property is missing: {key}",
                category="social-metadata",
            )


# ============================================================
# HEADING AUDIT
# ============================================================

def audit_headings(
    path: Path,
    document: HTMLDocument,
    context: AuditContext,
) -> None:
    """Inspect heading hierarchy and content."""

    if document.h1_count == 0:
        context.add(
            path,
            "HEAD001",
            "medium",
            "Page does not contain an h1 heading.",
        )

    if document.h1_count > 1:
        context.add(
            path,
            "HEAD002",
            "notice",
            "Multiple h1 headings detected.",
        )

    previous_level = None

    for tag, text, line in document.headings:
        level = int(tag[1])

        if not text:
            context.add(
                path,
                "HEAD003",
                "medium",
                "Empty heading detected.",
                line,
            )

        if previous_level is not None:
            if level > previous_level + 1:
                context.add(
                    path,
                    "HEAD004",
                    "notice",
                    f"Heading hierarchy skips from h{previous_level} to h{level}.",
                    line,
                )

        previous_level = level


# ============================================================
# IMAGE SEO AUDIT
# ============================================================

def audit_images(
    path: Path,
    document: HTMLDocument,
    context: AuditContext,
) -> None:
    """Inspect image attributes and SEO metadata."""

    for image in document.images:
        line = int(image["line"])

        if not image["src"]:
            context.add(
                path,
                "IMG001",
                "medium",
                "Image source attribute is missing.",
                line,
            )

        if "alt" not in image:
            context.add(
                path,
                "IMG002",
                "high",
                "Image alternative text is missing.",
                line,
            )

        elif not image["alt"].strip():
            context.add(
                path,
                "IMG003",
                "notice",
                "Image has empty alternative text; verify it is decorative.",
                line,
            )

        if not image["width"] or not image["height"]:
            context.add(
                path,
                "IMG004",
                "notice",
                "Image dimensions are not explicitly declared.",
                line,
            )

        if image["src"] and image["loading"] != "lazy":
            if not image["src"].startswith("data:"):
                context.add(
                    path,
                    "IMG005",
                    "info",
                    "Image does not declare lazy loading; review above-the-fold placement.",
                    line,
                )


# ============================================================
# LINK AUDIT
# ============================================================

def audit_links(
    path: Path,
    document: HTMLDocument,
    context: AuditContext,
) -> None:
    """Inspect links and external link attributes."""

    for link in document.links:
        href = link["href"].strip()
        line = int(link["line"])

        if not href:
            context.add(
                path,
                "LINK001",
                "medium",
                "Anchor element has an empty href.",
                line,
            )
            continue

        if href.startswith(("javascript:", "data:")):
            context.add(
                path,
                "LINK002",
                "high",
                "Unsafe or non-navigational URL scheme detected in anchor.",
                line,
            )

        if link["target"] == "_blank":
            rel_values = set(
                link["rel"].lower().split()
            )

            if "noopener" not in rel_values:
                context.add(
                    path,
                    "LINK003",
                    "medium",
                    "External target=_blank link should include rel=noopener.",
                    line,
                )

        if href.startswith("http://"):
            context.add(
                path,
                "LINK004",
                "notice",
                "HTTP link detected; verify HTTPS availability.",
                line,
            )


# ============================================================
# VIEWPORT AND LANGUAGE AUDIT
# ============================================================

def audit_technical_metadata(
    path: Path,
    document: HTMLDocument,
    context: AuditContext,
) -> None:
    """Inspect technical SEO metadata."""

    if not document.language:
        context.add(
            path,
            "TECH001",
            "medium",
            "HTML language attribute is missing.",
        )

    if not document.viewport:
        context.add(
            path,
            "TECH002",
            "medium",
            "Viewport meta configuration is missing.",
        )

    elif re.search(
        r"user-scalable\s*=\s*no",
        document.viewport,
        re.IGNORECASE,
    ):
        context.add(
            path,
            "TECH003",
            "high",
            "Viewport disables user scaling.",
        )

    robots = document.robots.lower()

    if "noindex" in robots:
        context.add(
            path,
            "TECH004",
            "notice",
            "Page contains a noindex directive. Verify indexing is intentional.",
        )

    if "nofollow" in robots:
        context.add(
            path,
            "TECH005",
            "notice",
            "Page contains a nofollow directive. Verify link crawling policy.",
        )


# ============================================================
# STRUCTURED DATA AUDIT
# ============================================================

def audit_structured_data(
    path: Path,
    document: HTMLDocument,
    context: AuditContext,
) -> None:
    """Validate JSON-LD syntax and presence."""

    if not document.structured_data:
        context.add(
            path,
            "SCHEMA001",
            "notice",
            "No JSON-LD structured data detected.",
            category="structured-data",
        )
        return

    context.pages_with_structured_data += 1

    for index, raw_json in enumerate(
        document.structured_data,
        start=1,
    ):
        try:
            data = json.loads(raw_json)

        except json.JSONDecodeError as exc:
            context.add(
                path,
                "SCHEMA002",
                "high",
                f"Invalid JSON-LD block {index}: {exc.msg}.",
                exc.lineno,
                "structured-data",
            )
            continue

        if not isinstance(data, (dict, list)):
            context.add(
                path,
                "SCHEMA003",
                "medium",
                f"JSON-LD block {index} has an unexpected root type.",
                category="structured-data",
            )
            continue

        if isinstance(data, dict) and not data.get("@context"):
            context.add(
                path,
                "SCHEMA004",
                "medium",
                f"JSON-LD block {index} is missing @context.",
                category="structured-data",
            )

        if isinstance(data, dict) and not data.get("@type"):
            context.add(
                path,
                "SCHEMA005",
                "notice",
                f"JSON-LD block {index} is missing @type.",
                category="structured-data",
            )


# ============================================================
# LOCAL LINK VALIDATION
# ============================================================

def resolve_local_target(
    source_file: Path,
    href: str,
    root: Path,
) -> Path | None:
    """Resolve local link target without escaping repository root."""

    parsed = urlparse(href)

    if parsed.scheme or parsed.netloc:
        return None

    if not parsed.path:
        return None

    decoded = unquote(parsed.path)

    if decoded.startswith("/"):
        candidate = root / decoded.lstrip("/")
    else:
        candidate = source_file.parent / decoded

    try:
        resolved = candidate.resolve()

    except (OSError, RuntimeError):
        return None

    if not is_within_root(resolved, root):
        return None

    return resolved


def audit_local_links(
    path: Path,
    document: HTMLDocument,
    context: AuditContext,
) -> None:
    """Inspect local references for missing targets."""

    for link in document.links:
        href = link["href"].strip()

        if not href:
            continue

        if href.startswith(
            (
                "#",
                "mailto:",
                "tel:",
                "javascript:",
                "data:",
            )
        ):
            continue

        target = resolve_local_target(
            path,
            href,
            context.root,
        )

        if target is None:
            continue

        if target.exists():
            continue

        if not target.suffix:
            html_target = target.with_suffix(".html")
            index_target = target / "index.html"

            if html_target.exists() or index_target.exists():
                continue

        context.add(
            path,
            "LINK005",
            "medium",
            f"Local link target does not exist: {href}",
            int(link["line"]),
            category="local-links",
        )


# ============================================================
# SITEMAP AUDIT
# ============================================================

def audit_sitemap(
    path: Path,
    context: AuditContext,
) -> None:
    """Inspect XML sitemap structure."""

    try:
        source = read_text(path)

    except OSError as exc:
        context.add(
            path,
            "MAP001",
            "high",
            f"Unable to read sitemap: {exc}",
            category="sitemap",
        )
        return

    if not re.search(
        r"<(?:[a-zA-Z0-9_-]+:)?urlset\b|"
        r"<(?:[a-zA-Z0-9_-]+:)?sitemapindex\b",
        source,
        re.IGNORECASE,
    ):
        context.add(
            path,
            "MAP002",
            "high",
            "Sitemap root element is missing or invalid.",
            category="sitemap",
        )

    if not re.search(
        r"<(?:[a-zA-Z0-9_-]+:)?loc>",
        source,
        re.IGNORECASE,
    ):
        context.add(
            path,
            "MAP003",
            "high",
            "Sitemap contains no location entries.",
            category="sitemap",
        )

    locations = re.findall(
        r"<(?:[a-zA-Z0-9_-]+:)?loc>\s*(.*?)\s*</",
        source,
        re.IGNORECASE | re.DOTALL,
    )

    for location in locations:
        parsed = urlparse(location.strip())

        if not parsed.scheme or not parsed.netloc:
            context.add(
                path,
                "MAP004",
                "medium",
                f"Sitemap contains a non-absolute URL: {location.strip()[:150]}",
                category="sitemap",
            )

        elif parsed.scheme.lower() != "https":
            context.add(
                path,
                "MAP005",
                "notice",
                "Sitemap URL does not use HTTPS.",
                category="sitemap",
            )


# ============================================================
# ROBOTS.TXT AUDIT
# ============================================================

def audit_robots(
    path: Path,
    context: AuditContext,
) -> None:
    """Inspect robots.txt directives."""

    try:
        source = read_text(path)

    except OSError as exc:
        context.add(
            path,
            "ROB001",
            "high",
            f"Unable to read robots.txt: {exc}",
            category="robots",
        )
        return

    directives = [
        line.strip()
        for line in source.splitlines()
        if line.strip() and not line.lstrip().startswith("#")
    ]

    user_agents = [
        line
        for line in directives
        if line.lower().startswith("user-agent:")
    ]

    if not user_agents:
        context.add(
            path,
            "ROB002",
            "medium",
            "robots.txt does not contain a User-agent directive.",
            category="robots",
        )

    if not any(
        line.lower().startswith("sitemap:")
        for line in directives
    ):
        context.add(
            path,
            "ROB003",
            "notice",
            "robots.txt does not declare a sitemap URL.",
            category="robots",
        )

    if any(
        line.lower() == "disallow: /"
        for line in directives
    ):
        context.add(
            path,
            "ROB004",
            "high",
            "robots.txt contains a site-wide disallow directive.",
            category="robots",
        )


# ============================================================
# DUPLICATE METADATA AUDIT
# ============================================================

def audit_duplicate_metadata(
    context: AuditContext,
) -> None:
    """Identify duplicate page titles and descriptions."""

    for title, files in context.titles.items():
        if len(files) < 2:
            continue

        for filename in files:
            context.add(
                filename,
                "DUP001",
                "medium",
                f"Duplicate page title detected across {len(files)} pages: {title[:100]}",
                category="duplicate-metadata",
            )

    for description, files in context.descriptions.items():
        if len(files) < 2:
            continue

        for filename in files:
            context.add(
                filename,
                "DUP002",
                "medium",
                f"Duplicate meta description detected across {len(files)} pages.",
                category="duplicate-metadata",
            )


# ============================================================
# HTML PAGE AUDIT
# ============================================================

def audit_html_file(
    path: Path,
    context: AuditContext,
) -> None:
    """Perform complete static SEO inspection of an HTML page."""

    try:
        document = parse_html(path)

    except (OSError, ValueError) as exc:
        context.add(
            path,
            "PAGE001",
            "high",
            f"Unable to parse HTML page: {exc}",
        )
        return

    audit_title(
        path,
        document,
        context,
    )

    audit_description(
        path,
        document,
        context,
    )

    audit_canonical(
        path,
        document,
        context,
    )

    audit_social_metadata(
        path,
        document,
        context,
    )

    audit_headings(
        path,
        document,
        context,
    )

    audit_images(
        path,
        document,
        context,
    )

    audit_links(
        path,
        document,
        context,
    )

    audit_technical_metadata(
        path,
        document,
        context,
    )

    audit_structured_data(
        path,
        document,
        context,
    )

    audit_local_links(
        path,
        document,
        context,
    )


# ============================================================
# REPOSITORY AUDIT ORCHESTRATION
# ============================================================

def run_static_audit(root: Path) -> AuditContext:
    """Execute repository-wide SEO analysis."""

    context = AuditContext(root=root)

    context.files = discover_files(root)

    context.html_files = [
        path
        for path in context.files
        if path.suffix.lower() in HTML_EXTENSIONS
    ]

    context.sitemap_files = [
        path
        for path in context.files
        if path.name.lower() in SITEMAP_FILENAMES
    ]

    context.robots_files = [
        path
        for path in context.files
        if path.name.lower() in ROBOTS_FILENAMES
    ]

    LOGGER.info(
        "Discovered %d HTML pages.",
        len(context.html_files),
    )

    for path in context.html_files:
        audit_html_file(
            path,
            context,
        )

    for path in context.sitemap_files:
        audit_sitemap(
            path,
            context,
        )

    for path in context.robots_files:
        audit_robots(
            path,
            context,
        )

    audit_duplicate_metadata(context)

    if not context.sitemap_files:
        context.add(
            ".",
            "MAP006",
            "medium",
            "No sitemap XML file discovered.",
            category="sitemap",
        )

    if not context.robots_files:
        context.add(
            ".",
            "ROB005",
            "notice",
            "No robots.txt file discovered.",
            category="robots",
        )

    return context


# ============================================================
# REPORT BUILDING
# ============================================================

def build_report(
    context: AuditContext,
) -> dict[str, Any]:
    """Build deterministic SEO report."""

    counts = Counter(
        finding.severity
        for finding in context.findings
    )

    summary = AuditSummary(
        files_discovered=len(context.files),
        files_scanned=(
            len(context.html_files)
            + len(context.sitemap_files)
            + len(context.robots_files)
        ),
        sitemap_files=len(context.sitemap_files),
        robots_files=len(context.robots_files),
        pages_with_title=context.pages_with_title,
        pages_with_description=context.pages_with_description,
        pages_with_canonical=context.pages_with_canonical,
        pages_with_structured_data=context.pages_with_structured_data,
        findings=len(context.findings),
        critical=counts["critical"],
        high=counts["high"],
        medium=counts["medium"],
        low=counts["low"],
        warning=counts["warning"],
        notice=counts["notice"],
        info=counts["info"],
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
        "schema_version": "1.0.0",
        "project": APP_NAME,
        "audit": AUDIT_NAME,
        "script_version": SCRIPT_VERSION,
        "generated_at": datetime.now(
            timezone.utc
        ).isoformat(),
        "repository": str(context.root),
        "summary": asdict(summary),
        "findings": [
            finding.to_dict()
            for finding in findings
        ],
    }


# ============================================================
# REPORT OUTPUT
# ============================================================

def print_report(report: dict[str, Any]) -> None:
    """Print SEO audit results."""

    summary = report["summary"]

    print()
    print("=" * 76)
    print("MEDORBITS GLOBAL - ADVANCED SEO AUDIT")
    print("=" * 76)

    print(f"Version               : {report[‘script_version’]}")
    print(f"Repository            : {report[‘repository’]}")
    print(f"Files discovered      : {summary[‘files_discovered’]}")
    print(f"Files scanned         : {summary[‘files_scanned’]}")
    print(f"Sitemap files         : {summary[‘sitemap_files’]}")
    print(f"Robots files          : {summary[‘robots_files’]}")
    print(f"Pages with title      : {summary[‘pages_with_title’]}")
    print(f"Pages with description: {summary[‘pages_with_description’]}")
    print(f"Pages with canonical  : {summary[‘pages_with_canonical’]}")
    print(f"Pages with schema     : {summary[‘pages_with_structured_data’]}")
    print(f"Total findings        : {summary[‘findings’]}")

    print("-" * 76)

    for finding in report["findings"]:
        line = (
            f":{finding[‘line’]}"
            if finding["line"] is not None
            else ""
        )

        print(
            f"[{finding[‘severity’].upper()}] "
            f"{finding[‘rule’]} "
            f"{finding[‘file’]}{line}"
        )

        print(f"  {finding[‘message’]}")

    print("=" * 76)


def write_json_report(
    report: dict[str, Any],
    output: Path,
) -> None:
    """Write JSON report atomically."""

    output.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    temporary = output.with_name(
        output.name + ".tmp"
    )

    temporary.write_text(
        json.dumps(
            report,
            indent=2,
            ensure_ascii=False,
        ) + "\n",
        encoding="utf-8",
    )

    temporary.replace(output)


def write_csv_report(
    report: dict[str, Any],
    output: Path,
) -> None:
    """Write CSV findings report."""

    output.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    fields = [
        "file",
        "rule",
        "severity",
        "category",
        "line",
        "message",
    ]

    temporary = output.with_name(
        output.name + ".tmp"
    )

    with temporary.open(
        "w",
        newline="",
        encoding="utf-8",
    ) as stream:
        writer = csv.DictWriter(
            stream,
            fieldnames=fields,
        )

        writer.writeheader()

        for finding in report["findings"]:
            writer.writerow(finding)

    temporary.replace(output)


# ============================================================
# COMMAND-LINE INTERFACE
# ============================================================

def parse_arguments() -> argparse.Namespace:
    """Parse command-line arguments."""

    parser = argparse.ArgumentParser(
        prog="medorbits-seo-audit",
        description=(
            "Advanced repository SEO audit "
            "for MedOrbits Global."
        ),
    )

    parser.add_argument(
        "--path",
        default=".",
        help="Repository root directory.",
    )

    parser.add_argument(
        "--format",
        choices=("console", "json", "csv"),
        default="console",
        help="Report output format.",
    )

    parser.add_argument(
        "--output",
        help="Output report file.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Fail on medium or greater severity findings.",
    )

    parser.add_argument(
        "--fail-on-warning",
        action="store_true",
        help="Fail when warning-level findings exist.",
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable debug logging.",
    )

    return parser.parse_args()


# ============================================================
# EXIT CODE EVALUATION
# ============================================================

def evaluate_exit_code(
    report: dict[str, Any],
    args: argparse.Namespace,
) -> int:
    """Evaluate findings against CI policy."""

    summary = report["summary"]

    if (
        summary["critical"]
        or summary["high"]
    ):
        return EXIT_AUDIT_FAILURE

    if args.strict:
        if (
            summary["medium"]
            or summary["low"]
        ):
            return EXIT_AUDIT_FAILURE

    if args.fail_on_warning and summary["warning"]:
        return EXIT_AUDIT_FAILURE

    return EXIT_SUCCESS


# ============================================================
# MAIN ENTRY POINT
# ============================================================

def main() -> int:
    """Execute SEO audit."""

    args = parse_arguments()

    configure_logging(args.verbose)

    if sys.version_info < MINIMUM_PYTHON:
        LOGGER.error(
            "Python %s or newer is required.",
            ".".join(map(str, MINIMUM_PYTHON)),
        )
        return EXIT_FAILURE

    if args.format in {"json", "csv"} and not args.output:
        LOGGER.error(
            "--output is required for JSON and CSV reports."
        )
        return EXIT_ARGUMENT_ERROR

    try:
        root = Path(
            args.path
        ).expanduser().resolve(strict=True)

    except (OSError, RuntimeError) as exc:
        LOGGER.error(
            "Unable to resolve repository path: %s",
            exc,
        )
        return EXIT_FILESYSTEM_ERROR

    if not root.is_dir():
        LOGGER.error(
            "Repository path is not a directory: %s",
            root,
        )
        return EXIT_FILESYSTEM_ERROR

    LOGGER.info(
        "Starting SEO audit: %s",
        root,
    )

    context = run_static_audit(root)

    report = build_report(context)

    try:
        if args.format == "console":
            print_report(report)

        elif args.format == "json":
            write_json_report(
                report,
                Path(args.output).expanduser(),
            )

        elif args.format == "csv":
            write_csv_report(
                report,
                Path(args.output).expanduser(),
            )

    except OSError as exc:
        LOGGER.error(
            "Unable to write SEO report: %s",
            exc,
        )
        return EXIT_FILESYSTEM_ERROR

    LOGGER.info(
        "SEO audit completed with %d findings.",
        report["summary"]["findings"],
    )

    return evaluate_exit_code(
        report,
        args,
    )


if __name__ == "__main__":
    raise SystemExit(main())
