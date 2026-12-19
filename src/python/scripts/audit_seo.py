#!/usr/bin/env python3
“””
MedOrbits Global — SEO Audit
===========================

File:
    src/python/scripts/audit_seo.py

Purpose:
    Perform static SEO checks across the MedOrbits website.

Checks:
    - Page titles and meta descriptions.
    - Canonical URLs.
    - Robots meta directives.
    - HTML language attributes.
    - Heading hierarchy.
    - Open Graph metadata.
    - Twitter Card metadata.
    - Structured data and JSON-LD syntax.
    - Image alternative text.
    - Internal and external links.
    - Broken local resource references.
    - Sitemap configuration.
    - robots.txt configuration.
    - Duplicate page titles and descriptions.
    - Missing viewport metadata.
    - URL and metadata quality.

Reports:
    - Console
    - JSON
    - CSV

Requirements:
    Python 3.11+
    beautifulsoup4

Installation:
    python -m pip install beautifulsoup4

Usage:
    python -m src.python.scripts.audit_seo

    python -m src.python.scripts.audit_seo —path apps/web

    python -m src.python.scripts.audit_seo \
        —path . \
        —format json \
        —output reports/seo-audit.json

    python -m src.python.scripts.audit_seo \
        —path . \
        —strict
“””

from __future__ import annotations

import argparse
import csv
import json
import logging
import os
import re

from collections import Counter, defaultdict
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import (
    unquote,
    urljoin,
    urlparse,
)

from bs4 import BeautifulSoup, Tag


# ============================================================
# CONSTANTS
# ============================================================

SCRIPT_VERSION = “1.0.0”

DEFAULT_SITE_URL = “https://medorbits.in”

MAX_HTML_SIZE = 5_000_000

IGNORED_DIRECTORIES = {
    “.git”,
    “.venv”,
    “venv”,
    “node_modules”,
    “__pycache__”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “dist”,
    “build”,
    “coverage”,
    “.next”,
    “.nuxt”,
    “.medorbits-local-agent”,
    “vendor”,
}

HTML_EXTENSIONS = {
    “.html”,
    “.htm”,
}

IMAGE_EXTENSIONS = {
    “.png”,
    “.jpg”,
    “.jpeg”,
    “.webp”,
    “.gif”,
    “.svg”,
    “.ico”,
    “.avif”,
}

RESOURCE_ATTRIBUTES = {
    “a”: “href”,
    “script”: “src”,
    “link”: “href”,
    “img”: “src”,
    “source”: “src”,
}

EXIT_SUCCESS = 0
EXIT_FAILURE = 1
EXIT_ARGUMENT_ERROR = 2
EXIT_AUDIT_FAILURE = 3
EXIT_FILESYSTEM_ERROR = 5

SEVERITY_ORDER = {
    “critical”: 0,
    “high”: 1,
    “warning”: 2,
    “notice”: 3,
    “info”: 4,
}

logger = logging.getLogger(
    “medorbits.seo_audit”
)


# ============================================================
# DATA MODELS
# ============================================================

@dataclass(frozen=True)
class Finding:
    “””One SEO audit finding.”””

    file: str
    rule: str
    severity: str
    message: str
    line: int | None = None
    evidence: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class PageMetadata:
    “””Extracted SEO metadata for one page.”””

    file: str
    title: str | None = None
    description: str | None = None
    canonical: str | None = None
    language: str | None = None
    robots: str | None = None
    h1_count: int = 0
    image_count: int = 0
    missing_alt_count: int = 0


# ============================================================
# LOGGING
# ============================================================

def configure_logging(verbose: bool = False) -> None:
    “””Configure application logging.”””

    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format=“%(asctime)s | %(levelname)s | %(message)s”,
        datefmt=“%Y-%m-%d %H:%M:%S”,
    )


# ============================================================
# FILE DISCOVERY
# ============================================================

def discover_html_files(root: Path) -> list[Path]:
    “””Find HTML files without following symbolic links.”””

    discovered: list[Path] = []

    for current, directories, filenames in os.walk(
        root,
        followlinks=False,
    ):

        current_path = Path(current)

        directories[:] = [
            directory
            for directory in directories
            if (
                directory not in IGNORED_DIRECTORIES
                and not (current_path / directory).is_symlink()
            )
        ]

        for filename in filenames:
            path = current_path / filename

            if path.is_symlink():
                continue

            if path.suffix.lower() in HTML_EXTENSIONS:
                discovered.append(path)

    return sorted(discovered)


def discover_project_files(root: Path) -> list[Path]:
    “””Discover robots.txt and sitemap files.”””

    discovered: list[Path] = []

    for current, directories, filenames in os.walk(
        root,
        followlinks=False,
    ):

        current_path = Path(current)

        directories[:] = [
            directory
            for directory in directories
            if (
                directory not in IGNORED_DIRECTORIES
                and not (current_path / directory).is_symlink()
            )
        ]

        for filename in filenames:
            if (
                filename.lower() == “robots.txt”
                or filename.lower() == “sitemap.xml”
            ):
                path = current_path / filename

                if not path.is_symlink():
                    discovered.append(path)

    return sorted(discovered)


# ============================================================
# COMMON UTILITIES
# ============================================================

def relative_path(
    path: Path,
    root: Path,
) -> str:
    “””Return repository-relative path.”””

    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return path.as_posix()


def add_finding(
    findings: list[Finding],
    file: str,
    rule: str,
    severity: str,
    message: str,
    line: int | None = None,
    evidence: str | None = None,
) -> None:
    “””Append an SEO finding.”””

    findings.append(
        Finding(
            file=file,
            rule=rule,
            severity=severity,
            message=message,
            line=line,
            evidence=evidence,
        )
    )


def read_html(path: Path) -> str | None:
    “””Read an HTML file within the configured size limit.”””

    try:
        if path.stat().st_size > MAX_HTML_SIZE:
            logger.warning(
                “Skipping oversized HTML file: %s”,
                path,
            )

            return None

        return path.read_text(
            encoding=“utf-8”,
            errors=“replace”,
        )

    except OSError as exc:
        logger.warning(
            “Cannot read %s: %s”,
            path,
            exc,
        )

        return None


def get_meta_content(
    soup: BeautifulSoup,
    name: str,
) -> str | None:
    “””Extract meta content by name or property.”””

    element = soup.find(
        “meta”,
        attrs={“name”: name},
    )

    if not element:
        element = soup.find(
            “meta”,
            attrs={“property”: name},
        )

    if not element:
        return None

    value = element.get(“content”)

    if not isinstance(value, str):
        return None

    return value.strip() or None


def element_line(element: Tag) -> int | None:
    “””Return source line if available.”””

    line = getattr(
        element,
        “sourceline”,
        None,
    )

    return int(line) if line is not None else None


# ============================================================
# DOCUMENT METADATA
# ============================================================

def audit_document_metadata(
    soup: BeautifulSoup,
    file: str,
    findings: list[Finding],
    site_url: str,
) -> PageMetadata:
    “””Audit page-level SEO metadata.”””

    metadata = PageMetadata(
        file=file,
    )

    html = soup.find(“html”)

    if not html:
        add_finding(
            findings,
            file,
            “DOC001”,
            “high”,
            “Missing html root element.”,
        )

        return metadata

    metadata.language = html.get(“lang”)

    if not metadata.language:
        add_finding(
            findings,
            file,
            “DOC002”,
            “warning”,
            “HTML document is missing its language attribute.”,
        )

    elif not re.fullmatch(
        r”[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*”,
        str(metadata.language),
    ):
        add_finding(
            findings,
            file,
            “DOC003”,
            “warning”,
            “HTML language attribute does not resemble a valid BCP 47 language tag.”,
        )

    title = soup.title

    if not title or not title.get_text(strip=True):
        add_finding(
            findings,
            file,
            “META001”,
            “high”,
            “Page title is missing or empty.”,
        )

    else:
        metadata.title = title.get_text(
            “ “,
            strip=True,
        )

        title_length = len(metadata.title)

        if title_length < 20:
            add_finding(
                findings,
                file,
                “META002”,
                “notice”,
                f”Title is short ({title_length} characters). Review its descriptive value.”,
            )

        elif title_length > 70:
            add_finding(
                findings,
                file,
                “META003”,
                “warning”,
                f”Title is long ({title_length} characters). Review its search-result presentation.”,
            )

    metadata.description = get_meta_content(
        soup,
        “description”,
    )

    if not metadata.description:
        add_finding(
            findings,
            file,
            “META004”,
            “high”,
            “Meta description is missing or empty.”,
        )

    else:
        length = len(metadata.description)

        if length < 70:
            add_finding(
                findings,
                file,
                “META005”,
                “notice”,
                f”Meta description is short ({length} characters).”,
            )

        elif length > 170:
            add_finding(
                findings,
                file,
                “META006”,
                “warning”,
                f”Meta description is long ({length} characters).”,
            )

    canonical_tags = soup.find_all(
        “link”,
        rel=lambda value: (
            value is not None
            and “canonical” in (
                value if isinstance(value, list)
                else str(value).split()
            )
        ),
    )

    if not canonical_tags:
        add_finding(
            findings,
            file,
            “META007”,
            “warning”,
            “Canonical URL is missing.”,
        )

    elif len(canonical_tags) > 1:
        add_finding(
            findings,
            file,
            “META008”,
            “high”,
            “Multiple canonical URL declarations detected.”,
        )

    else:
        canonical = canonical_tags[0].get(“href”)

        if not canonical:
            add_finding(
                findings,
                file,
                “META009”,
                “high”,
                “Canonical link has no href attribute.”,
            )

        else:
            metadata.canonical = str(canonical).strip()

            parsed = urlparse(metadata.canonical)

            if parsed.scheme not in {“http”, “https”}:
                add_finding(
                    findings,
                    file,
                    “META010”,
                    “high”,
                    “Canonical URL must use HTTP or HTTPS.”,
                )

            elif parsed.netloc.lower() != urlparse(site_url).netloc.lower():
                add_finding(
                    findings,
                    file,
                    “META011”,
                    “warning”,
                    “Canonical URL points to a different host than the configured site.”,
                    evidence=metadata.canonical,
                )

    robots = get_meta_content(
        soup,
        “robots”,
    )

    metadata.robots = robots

    if robots:
        directives = {
            item.strip().lower()
            for item in robots.split(“,”)
        }

        if “noindex” in directives:
            add_finding(
                findings,
                file,
                “INDEX001”,
                “notice”,
                “Page explicitly contains a noindex directive. Confirm that this is intentional.”,
            )

        if “nofollow” in directives:
            add_finding(
                findings,
                file,
                “INDEX002”,
                “notice”,
                “Page explicitly contains a nofollow directive.”,
            )

    viewport = soup.find(
        “meta”,
        attrs={“name”: “viewport”},
    )

    if not viewport:
        add_finding(
            findings,
            file,
            “META012”,
            “warning”,
            “Responsive viewport metadata is missing.”,
        )

    return metadata


# ============================================================
# SOCIAL METADATA
# ============================================================

def audit_social_metadata(
    soup: BeautifulSoup,
    file: str,
    findings: list[Finding],
) -> None:
    “””Check Open Graph and Twitter Card metadata.”””

    open_graph_required = (
        “og:title”,
        “og:description”,
        “og:type”,
        “og:url”,
        “og:image”,
    )

    for property_name in open_graph_required:
        if not get_meta_content(
            soup,
            property_name,
        ):
            add_finding(
                findings,
                file,
                “SOC001”,
                “warning”,
                f”Missing Open Graph metadata: {property_name}.”,
            )

    twitter_required = (
        “twitter:card”,
        “twitter:title”,
        “twitter:description”,
        “twitter:image”,
    )

    for property_name in twitter_required:
        if not get_meta_content(
            soup,
            property_name,
        ):
            add_finding(
                findings,
                file,
                “SOC002”,
                “notice”,
                f”Missing Twitter Card metadata: {property_name}.”,
            )


# ============================================================
# HEADING AUDIT
# ============================================================

def audit_headings(
    soup: BeautifulSoup,
    file: str,
    findings: list[Finding],
    metadata: PageMetadata,
) -> None:
    “””Check heading presence and hierarchy.”””

    headings = soup.find_all(
        re.compile(r”^h[1-6]$”)
    )

    h1_elements = soup.find_all(“h1”)

    metadata.h1_count = len(h1_elements)

    if not h1_elements:
        add_finding(
            findings,
            file,
            “HEAD001”,
            “warning”,
            “Page does not contain an h1 heading.”,
        )

    elif len(h1_elements) > 1:
        add_finding(
            findings,
            file,
            “HEAD002”,
            “notice”,
            “Multiple h1 headings detected. Review document structure.”,
        )

    previous_level = 0

    for heading in headings:
        level = int(heading.name[1])

        if not heading.get_text(strip=True):
            add_finding(
                findings,
                file,
                “HEAD003”,
                “warning”,
                “Heading element is empty.”,
                element_line(heading),
            )

        if previous_level and level > previous_level + 1:
            add_finding(
                findings,
                file,
                “HEAD004”,
                “warning”,
                f”Heading hierarchy skips from h{previous_level} to h{level}.”,
                element_line(heading),
            )

        previous_level = level


# ============================================================
# IMAGE AUDIT
# ============================================================

def audit_images(
    soup: BeautifulSoup,
    file: str,
    findings: list[Finding],
    metadata: PageMetadata,
) -> None:
    “””Check image alternatives and lazy-loading indicators.”””

    images = soup.find_all(“img”)

    metadata.image_count = len(images)

    for image in images:

        alt = image.get(“alt”)

        if alt is None:
            metadata.missing_alt_count += 1

            add_finding(
                findings,
                file,
                “IMG001”,
                “high”,
                “Image is missing its alt attribute.”,
                element_line(image),
            )

        elif not str(alt).strip():
            add_finding(
                findings,
                file,
                “IMG002”,
                “notice”,
                “Image has empty alt text. Confirm that it is decorative.”,
                element_line(image),
            )

        if not image.get(“src”) and not image.get(“srcset”):
            add_finding(
                findings,
                file,
                “IMG003”,
                “warning”,
                “Image has no detectable source.”,
                element_line(image),
            )

        if image.get(“loading”) == “lazy”:
            if image.get(“fetchpriority”) == “high”:
                add_finding(
                    findings,
                    file,
                    “IMG004”,
                    “notice”,
                    “Image combines lazy loading with high fetch priority. Review loading strategy.”,
                    element_line(image),
                )


# ============================================================
# STRUCTURED DATA AUDIT
# ============================================================

def audit_structured_data(
    soup: BeautifulSoup,
    file: str,
    findings: list[Finding],
) -> None:
    “””Validate JSON-LD blocks.”””

    scripts = soup.find_all(
        “script”,
        attrs={“type”: “application/ld+json”},
    )

    if not scripts:
        add_finding(
            findings,
            file,
            “SCHEMA001”,
            “notice”,
            “No JSON-LD structured data detected.”,
        )

        return

    for script in scripts:
        content = script.string or script.get_text()

        if not content.strip():
            add_finding(
                findings,
                file,
                “SCHEMA002”,
                “high”,
                “JSON-LD script is empty.”,
                element_line(script),
            )

            continue

        try:
            data = json.loads(content)

        except json.JSONDecodeError as exc:
            add_finding(
                findings,
                file,
                “SCHEMA003”,
                “high”,
                f”Invalid JSON-LD: {exc.msg}.”,
                element_line(script),
            )

            continue

        if not isinstance(data, (dict, list)):
            add_finding(
                findings,
                file,
                “SCHEMA004”,
                “warning”,
                “JSON-LD root should normally be an object or array.”,
                element_line(script),
            )

            continue

        if isinstance(data, dict):
            if “@context” not in data:
                add_finding(
                    findings,
                    file,
                    “SCHEMA005”,
                    “warning”,
                    “JSON-LD object is missing @context.”,
                    element_line(script),
                )

            if “@type” not in data and “@graph” not in data:
                add_finding(
                    findings,
                    file,
                    “SCHEMA006”,
                    “notice”,
                    “JSON-LD object has no detectable @type or @graph.”,
                    element_line(script),
                )


# ============================================================
# LINK AUDIT
# ============================================================

def audit_links(
    soup: BeautifulSoup,
    path: Path,
    root: Path,
    site_url: str,
    findings: list[Finding],
    check_local_files: bool,
) -> None:
    “””Check local links and resource references.”””

    current_relative = path.relative_to(root)

    for element in soup.find_all(
        [“a”, “script”, “link”, “img”, “source”]
    ):

        attribute = RESOURCE_ATTRIBUTES.get(
            element.name
        )

        if not attribute:
            continue

        value = element.get(attribute)

        if not isinstance(value, str) or not value.strip():
            continue

        value = value.strip()

        if value.startswith(
            (“#”, “mailto:”, “tel:”, “javascript:”, “data:”)
        ):
            continue

        if value.startswith(“//“):
            continue

        parsed = urlparse(value)

        if parsed.scheme in {“http”, “https”}:
            continue

        if parsed.scheme:
            add_finding(
                findings,
                current_relative.as_posix(),
                “LINK001”,
                “notice”,
                f”Non-standard resource URL scheme: {parsed.scheme}.”,
                element_line(element),
            )

            continue

        if not check_local_files:
            continue

        decoded_path = unquote(
            parsed.path
        )

        if not decoded_path:
            continue

        if decoded_path.startswith(“/“):
            target = root / decoded_path.lstrip(“/“)
        else:
            target = path.parent / decoded_path

        target = target.resolve()

        try:
            target.relative_to(root.resolve())
        except ValueError:
            add_finding(
                findings,
                current_relative.as_posix(),
                “LINK002”,
                “high”,
                “Local resource path escapes the project root.”,
                element_line(element),
            )

            continue

        if target.exists():
            continue

        if element.name == “a”:
            severity = “warning”
            message = f”Local link target does not exist: {decoded_path}”
        else:
            severity = “high”
            message = f”Local resource file does not exist: {decoded_path}”

        add_finding(
            findings,
            current_relative.as_posix(),
            “LINK003”,
            severity,
            message,
            element_line(element),
        )


# ============================================================
# ROBOTS.TXT AUDIT
# ============================================================

def audit_robots_txt(
    root: Path,
    site_url: str,
    findings: list[Finding],
) -> None:
    “””Check robots.txt presence and basic syntax.”””

    robots = root / “robots.txt”

    if not robots.is_file():
        add_finding(
            findings,
            “robots.txt”,
            “ROBOTS001”,
            “warning”,
            “robots.txt was not found at the project root.”,
        )

        return

    try:
        content = robots.read_text(
            encoding=“utf-8”,
            errors=“replace”,
        )

    except OSError as exc:
        add_finding(
            findings,
            “robots.txt”,
            “ROBOTS002”,
            “high”,
            f”Unable to read robots.txt: {exc}”,
        )

        return

    user_agent_seen = False
    sitemap_seen = False

    for line_number, raw_line in enumerate(
        content.splitlines(),
        start=1,
    ):

        line = raw_line.split(“#”, 1)[0].strip()

        if not line:
            continue

        if “:” not in line:
            add_finding(
                findings,
                “robots.txt”,
                “ROBOTS003”,
                “warning”,
                f”Malformed robots.txt directive at line {line_number}.”,
            )

            continue

        directive, value = line.split(“:”, 1)

        directive = directive.strip().lower()
        value = value.strip()

        if directive == “user-agent”:
            user_agent_seen = True

        elif directive == “sitemap”:
            sitemap_seen = True

            if not value.startswith(“https://“):
                add_finding(
                    findings,
                    “robots.txt”,
                    “ROBOTS004”,
                    “warning”,
                    “Sitemap URL should use HTTPS where available.”,
                )

        elif directive in {“allow”, “disallow”}:
            if not user_agent_seen:
                add_finding(
                    findings,
                    “robots.txt”,
                    “ROBOTS005”,
                    “warning”,
                    f”{directive} directive appears before a user-agent declaration.”,
                )

    if not user_agent_seen:
        add_finding(
            findings,
            “robots.txt”,
            “ROBOTS006”,
            “warning”,
            “robots.txt has no user-agent declaration.”,
        )

    if not sitemap_seen:
        add_finding(
            findings,
            “robots.txt”,
            “ROBOTS007”,
            “notice”,
            “No sitemap declaration was found in robots.txt.”,
        )


# ============================================================
# SITEMAP AUDIT
# ============================================================

def audit_sitemap(
    root: Path,
    site_url: str,
    findings: list[Finding],
) -> None:
    “””Validate the root sitemap XML.”””

    sitemap = root / “sitemap.xml”

    if not sitemap.is_file():
        add_finding(
            findings,
            “sitemap.xml”,
            “SITE001”,
            “warning”,
            “Root sitemap.xml was not found.”,
        )

        return

    try:
        import xml.etree.ElementTree as ET

        tree = ET.parse(sitemap)
        document = tree.getroot()

    except (
        OSError,
        ET.ParseError,
    ) as exc:
        add_finding(
            findings,
            “sitemap.xml”,
            “SITE002”,
            “high”,
            f”Invalid sitemap XML: {exc}”,
        )

        return

    namespace = {
        “sm”: “http://www.sitemaps.org/schemas/sitemap/0.9”
    }

    urls = document.findall(
        “.//sm:url/sm:loc”,
        namespace,
    )

    sitemap_indexes = document.findall(
        “.//sm:sitemap/sm:loc”,
        namespace,
    )

    if document.tag.endswith(“urlset”):
        if not urls:
            add_finding(
                findings,
                “sitemap.xml”,
                “SITE003”,
                “warning”,
                “Sitemap contains no URL entries.”,
            )

    elif document.tag.endswith(“sitemapindex”):
        if not sitemap_indexes:
            add_finding(
                findings,
                “sitemap.xml”,
                “SITE004”,
                “warning”,
                “Sitemap index contains no child sitemap entries.”,
            )

    else:
        add_finding(
            findings,
            “sitemap.xml”,
            “SITE005”,
            “high”,
            “Unexpected sitemap root element.”,
        )

    for loc in urls:
        url = (loc.text or “”).strip()

        if not url.startswith(
            (“https://“, “http://“)
        ):
            add_finding(
                findings,
                “sitemap.xml”,
                “SITE006”,
                “warning”,
                “Sitemap URL is not an absolute HTTP or HTTPS URL.”,
            )

        elif urlparse(url).netloc.lower() != urlparse(site_url).netloc.lower():
            add_finding(
                findings,
                “sitemap.xml”,
                “SITE007”,
                “warning”,
                f”Sitemap URL belongs to a different host: {url}”,
            )


# ============================================================
# DUPLICATE METADATA AUDIT
# ============================================================

def audit_duplicate_metadata(
    metadata_records: list[PageMetadata],
    findings: list[Finding],
) -> None:
    “””Detect duplicate titles and descriptions.”””

    title_map: dict[str, list[str]] = defaultdict(list)
    description_map: dict[str, list[str]] = defaultdict(list)
    canonical_map: dict[str, list[str]] = defaultdict(list)

    for record in metadata_records:

        if record.title:
            title_map[
                record.title.strip().lower()
            ].append(record.file)

        if record.description:
            description_map[
                record.description.strip().lower()
            ].append(record.file)

        if record.canonical:
            canonical_map[
                record.canonical.strip().rstrip(“/“)
            ].append(record.file)

    for title, pages in title_map.items():
        if len(pages) > 1:
            for page in pages:
                add_finding(
                    findings,
                    page,
                    “DUP001”,
                    “warning”,
                    f”Duplicate page title detected across {len(pages)} pages.”,
                    evidence=title[:120],
                )

    for description, pages in description_map.items():
        if len(pages) > 1:
            for page in pages:
                add_finding(
                    findings,
                    page,
                    “DUP002”,
                    “warning”,
                    f”Duplicate meta description detected across {len(pages)} pages.”,
                    evidence=description[:120],
                )

    for canonical, pages in canonical_map.items():
        if len(pages) > 1:
            for page in pages:
                add_finding(
                    findings,
                    page,
                    “DUP003”,
                    “notice”,
                    f”Canonical URL is shared by {len(pages)} pages. Review whether this is intentional.”,
                    evidence=canonical,
                )


# ============================================================
# REPORTING
# ============================================================

def build_report(
    root: Path,
    html_files: int,
    metadata: list[PageMetadata],
    findings: list[Finding],
) -> dict[str, Any]:

    counts = Counter(
        item.severity
        for item in findings
    )

    return {
        “project”: “MedOrbits Global”,
        “audit”: “SEO Audit”,
        “version”: SCRIPT_VERSION,
        “generated_at”: datetime.now(
            timezone.utc
        ).isoformat(),
        “repository”: str(root),
        “summary”: {
            “pages_scanned”: html_files,
            “total_findings”: len(findings),
            “critical”: counts[“critical”],
            “high”: counts[“high”],
            “warnings”: counts[“warning”],
            “notices”: counts[“notice”],
        },
        “pages”: [
            asdict(item)
            for item in metadata
        ],
        “findings”: [
            item.to_dict()
            for item in sorted(
                findings,
                key=lambda item: (
                    SEVERITY_ORDER.get(
                        item.severity,
                        99,
                    ),
                    item.file,
                    item.rule,
                    item.line or 0,
                ),
            )
        ],
    }


def print_report(
    report: dict[str, Any],
) -> None:
    “””Print SEO audit report.”””

    summary = report[“summary”]

    print(“\n” + “=“ * 76)
    print(“MEDORBITS GLOBAL — SEO AUDIT”)
    print(“=“ * 76)

    print(
        f”Pages scanned : {summary[‘pages_scanned’]}”
    )

    print(
        f”Total findings: {summary[‘total_findings’]}”
    )

    print(
        f”Critical      : {summary[‘critical’]}”
    )

    print(
        f”High          : {summary[‘high’]}”
    )

    print(
        f”Warnings      : {summary[‘warnings’]}”
    )

    print(
        f”Notices       : {summary[‘notices’]}”
    )

    print(“-“ * 76)

    for finding in report[“findings”]:

        location = finding[“file”]

        if finding[“line”] is not None:
            location += f”:{finding[‘line’]}”

        print(
            f”[{finding[‘severity’].upper()}] “
            f”{finding[‘rule’]} {location}”
        )

        print(
            f”  {finding[‘message’]}”
        )

        if finding[“evidence”]:
            print(
                f”  Evidence: {finding[‘evidence’]}”
            )

    print(“=“ * 76)


def write_json_report(
    report: dict[str, Any],
    output: Path,
) -> None:
    “””Write JSON report.”””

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
        “evidence”,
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
    “””Parse command-line arguments.”””

    parser = argparse.ArgumentParser(
        prog=“medorbits-seo-audit”,
        description=(
            “Audit MedOrbits Global HTML and SEO configuration.”
        ),
    )

    parser.add_argument(
        “—path”,
        default=“.”,
        help=“Website or repository directory.”,
    )

    parser.add_argument(
        “—site-url”,
        default=DEFAULT_SITE_URL,
        help=“Canonical website origin.”,
    )

    parser.add_argument(
        “—format”,
        choices=(“console”, “json”, “csv”),
        default=“console”,
        help=“Report output format.”,
    )

    parser.add_argument(
        “—output”,
        help=“Report output file.”,
    )

    parser.add_argument(
        “—no-local-link-check”,
        action=“store_true”,
        help=“Skip checking local resource existence.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Fail when high or critical findings exist.”,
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
# MAIN
# ============================================================

def main() -> int:
    “””Execute the SEO audit.”””

    args = parse_arguments()

    configure_logging(
        args.verbose
    )

    root = Path(
        args.path
    ).expanduser().resolve()

    if not root.exists() or not root.is_dir():
        logger.error(
            “Invalid project directory: %s”,
            root,
        )

        return EXIT_FILESYSTEM_ERROR

    if root.is_symlink():
        logger.error(
            “Symbolic-link project roots are not permitted.”
        )

        return EXIT_FILESYSTEM_ERROR

    if args.format in {“json”, “csv”} and not args.output:
        logger.error(
            “—output is required for JSON and CSV formats.”
        )

        return EXIT_ARGUMENT_ERROR

    site_url = args.site_url.rstrip(“/“)

    parsed_site_url = urlparse(site_url)

    if (
        parsed_site_url.scheme not in {“http”, “https”}
        or not parsed_site_url.netloc
    ):
        logger.error(
            “Invalid site URL: %s”,
            args.site_url,
        )

        return EXIT_ARGUMENT_ERROR

    html_files = discover_html_files(root)

    if not html_files:
        logger.warning(
            “No HTML files found.”
        )

    findings: list[Finding] = []
    metadata_records: list[PageMetadata] = []

    logger.info(
        “Discovered %d HTML files.”,
        len(html_files),
    )

    for path in html_files:

        content = read_html(path)

        if content is None:
            continue

        relative = relative_path(
            path,
            root,
        )

        soup = BeautifulSoup(
            content,
            “html.parser”,
        )

        metadata = audit_document_metadata(
            soup,
            relative,
            findings,
            site_url,
        )

        audit_social_metadata(
            soup,
            relative,
            findings,
        )

        audit_headings(
            soup,
            relative,
            findings,
            metadata,
        )

        audit_images(
            soup,
            relative,
            findings,
            metadata,
        )

        audit_structured_data(
            soup,
            relative,
            findings,
        )

        audit_links(
            soup,
            path,
            root,
            site_url,
            findings,
            check_local_files=not args.no_local_link_check,
        )

        metadata_records.append(
            metadata
        )

    audit_duplicate_metadata(
        metadata_records,
        findings,
    )

    audit_robots_txt(
        root,
        site_url,
        findings,
    )

    audit_sitemap(
        root,
        site_url,
        findings,
    )

    report = build_report(
        root,
        len(html_files),
        metadata_records,
        findings,
    )

    if args.format == “console”:
        print_report(report)

    elif args.format == “json”:
        output = Path(
            args.output
        ).expanduser()

        write_json_report(
            report,
            output,
        )

        logger.info(
            “JSON report saved: %s”,
            output,
        )

    elif args.format == “csv”:
        output = Path(
            args.output
        ).expanduser()

        write_csv_report(
            report,
            output,
        )

        logger.info(
            “CSV report saved: %s”,
            output,
        )

    summary = report[“summary”]

    logger.info(
        “SEO audit completed: %d finding(s).”,
        summary[“total_findings”],
    )

    if args.strict:
        if (
            summary[“critical”] > 0
            or summary[“high”] > 0
        ):
            return EXIT_AUDIT_FAILURE

    if args.fail_on_warning:
        if summary[“warnings”] > 0:
            return EXIT_AUDIT_FAILURE

    if (
        summary[“critical”] > 0
        or summary[“high”] > 0
    ):
        return EXIT_AUDIT_FAILURE

    return EXIT_SUCCESS


if __name__ == “__main__”:
    raise SystemExit(main())
