#!/usr/bin/env python3
# MEDORBITS - ADAPTIVE REPOSITORY COMPLETER AND WEBSITE EXPANDER
# ==============================================================
#
# File: tools/complete_repository.py
# Version: 4.0.0
# Policy: MO-TOOLS-REPOSITORY-COMPLETER-004
# Python: >= 3.10
#
# Purpose:
#     Audit local HTML links.
#     Discover related educational topic pages.
#     Identify missing local HTML resources.
#     Identify small and thin files.
#     Generate separate editorial upgrade proposals.
#     Create a related-resources hub.
#     Produce bounded JSON reports.
#
# Safety:
#     - Dry-run is the default.
#     - File creation requires —apply.
#     - Existing files are never overwritten.
#     - Files are created exclusively.
#     - Partial files are removed after write failures.
#     - Symbolic links are rejected.
#     - Paths outside the repository are rejected.
#     - Repository code is never executed.
#     - No files are deleted.
#     - No dependencies are installed.
#     - No Git operations are performed.
#     - No deployment is performed.
#     - Generated educational content requires editorial review.
# IMPORTANT:
#     Generated admissions content is generic editorial scaffolding.
#     It is not verified admissions information or official guidance.
#     Review and verify all content before publication.

from __future__ import annotations

import argparse
from collections import defaultdict
from datetime import datetime, timezone
from html import escape
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import stat
import sys
from typing import Any
from urllib.parse import unquote, urlsplit


# ============================================================================
# 01. APPLICATION METADATA
# ============================================================================

VERSION = “4.0.0”

TOOL_NAME = (
    “MedOrbits Adaptive Repository Completer “
    “& Website Expander”
)

POLICY = “MO-TOOLS-REPOSITORY-COMPLETER-004”


# ============================================================================
# 02. RESOURCE LIMITS
# ============================================================================

MAX_FILES_DEFAULT = 20_000

MAX_FILE_BYTES_DEFAULT = 10 * 1024 * 1024

MAX_TOTAL_BYTES_DEFAULT = 500 * 1024 * 1024

MAX_HTML_LINKS_PER_PAGE = 10_000

MAX_CATALOG_MATCHES_DEFAULT = 12

MAX_OUTPUT_BYTES = 5 * 1024 * 1024

MAX_REPORT_BYTES = 20 * 1024 * 1024

MAX_PROPOSALS_DEFAULT = 200

MAX_HTML_CONTEXT_BYTES = 20_000


# ============================================================================
# 03. REPOSITORY EXCLUSIONS
# ============================================================================

IGNORED_DIRS = {
    “.git”,
    “.next”,
    “.nuxt”,
    “.venv”,
    “venv”,
    “node_modules”,
    “dist”,
    “build”,
    “coverage”,
    “__pycache__”,
    “.pytest_cache”,
    “.ruff_cache”,
    “.mypy_cache”,
    “.cache”,
    “.turbo”,
    “.tox”,
    “vendor”,
    “.repository-autofill-backups”,
    “.medorbits-runner”,
    “.repair-backups”,
}

TEXT_EXTENSIONS = {
    “.html”,
    “.htm”,
    “.css”,
    “.js”,
    “.mjs”,
    “.cjs”,
    “.json”,
    “.md”,
    “.txt”,
    “.xml”,
    “.yaml”,
    “.yml”,
    “.py”,
    “.sh”,
    “.toml”,
}

HTML_EXTENSIONS = {
    “.html”,
    “.htm”,
}


# ============================================================================
# 04. RELATED PAGE CATALOG
# ============================================================================

RELATED_PAGE_CATALOG: list[dict[str, Any]] = [
    {
        “path”: “pages/medical-admissions.html”,
        “title”: “Medical Admissions Guide”,
        “description”: (
            “Explore medical admissions pathways, eligibility, “
            “counselling and documentation.”
        ),
        “keywords”: [
            “medical”,
            “mbbs”,
            “neet”,
            “admission”,
            “healthcare”,
        ],
    },
    {
        “path”: “pages/mbbs-admission-guide.html”,
        “title”: “MBBS Admission Guide”,
        “description”: (
            “Understand MBBS admission processes, eligibility “
            “and counselling stages.”
        ),
        “keywords”: [
            “mbbs”,
            “medical”,
            “neet”,
            “medicine”,
        ],
    },
    {
        “path”: “pages/bds-admissions.html”,
        “title”: “BDS Admissions”,
        “description”: (
            “Explore dental education pathways, eligibility “
            “and admission preparation.”
        ),
        “keywords”: [
            “bds”,
            “dental”,
            “dentistry”,
            “neet”,
        ],
    },
    {
        “path”: “pages/bams-admissions.html”,
        “title”: “BAMS Admissions”,
        “description”: (
            “Explore Ayurveda education pathways “
            “and admission preparation.”
        ),
        “keywords”: [
            “bams”,
            “ayurveda”,
            “medical”,
            “neet”,
        ],
    },
    {
        “path”: “pages/paramedical-courses.html”,
        “title”: “Paramedical Courses”,
        “description”: (
            “Explore paramedical study pathways “
            “and healthcare career options.”
        ),
        “keywords”: [
            “paramedical”,
            “healthcare”,
            “courses”,
            “career”,
        ],
    },
    {
        “path”: “pages/college-finder.html”,
        “title”: “College Finder”,
        “description”: (
            “Organize college searches by course, “
            “location and admission requirements.”
        ),
        “keywords”: [
            “college”,
            “university”,
            “courses”,
            “admission”,
        ],
    },
    {
        “path”: “pages/college-comparison.html”,
        “title”: “College Comparison Guide”,
        “description”: (
            “Compare colleges using verified fees, “
            “recognition and course information.”
        ),
        “keywords”: [
            “college”,
            “university”,
            “comparison”,
            “fees”,
        ],
    },
    {
        “path”: “pages/fee-structure-guide.html”,
        “title”: “Fee Structure Guide”,
        “description”: (
            “Review tuition, hostel, counselling “
            “and other education-related costs.”
        ),
        “keywords”: [
            “fees”,
            “fee”,
            “cost”,
            “college”,
            “admission”,
        ],
    },
    {
        “path”: “pages/scholarships.html”,
        “title”: “Scholarships and Financial Aid”,
        “description”: (
            “Explore scholarship research “
            “and financial-aid planning.”
        ),
        “keywords”: [
            “scholarship”,
            “financial”,
            “funding”,
            “student”,
        ],
    },
    {
        “path”: “pages/admission-documents.html”,
        “title”: “Admission Documents Checklist”,
        “description”: (
            “Prepare and verify common documents “
            “used during education admissions.”
        ),
        “keywords”: [
            “documents”,
            “certificate”,
            “admission”,
            “application”,
        ],
    },
    {
        “path”: “pages/counselling-guide.html”,
        “title”: “Counselling Guide”,
        “description”: (
            “Understand counselling workflows, “
            “choice filling and allotment stages.”
        ),
        “keywords”: [
            “counselling”,
            “counseling”,
            “neet”,
            “admission”,
        ],
    },
    {
        “path”: “pages/study-abroad.html”,
        “title”: “Study Abroad Guide”,
        “description”: (
            “Plan international education research, “
            “applications and documentation.”
        ),
        “keywords”: [
            “abroad”,
            “international”,
            “overseas”,
            “study”,
        ],
    },
    {
        “path”: “pages/study-in-germany.html”,
        “title”: “Study in Germany”,
        “description”: (
            “Research German education pathways “
            “and application requirements.”
        ),
        “keywords”: [
            “germany”,
            “german”,
            “abroad”,
            “international”,
        ],
    },
    {
        “path”: “pages/study-in-poland.html”,
        “title”: “Study in Poland”,
        “description”: (
            “Research Polish universities, courses “
            “and international applications.”
        ),
        “keywords”: [
            “poland”,
            “abroad”,
            “international”,
            “university”,
        ],
    },
    {
        “path”: “pages/career-guidance.html”,
        “title”: “Career Guidance”,
        “description”: (
            “Explore career planning, skills development “
            “and employment pathways.”
        ),
        “keywords”: [
            “career”,
            “jobs”,
            “employment”,
            “guidance”,
        ],
    },
    {
        “path”: “pages/jobs-and-apprenticeships.html”,
        “title”: “Jobs and Apprenticeships”,
        “description”: (
            “Explore employment preparation, apprenticeships “
            “and career development.”
        ),
        “keywords”: [
            “jobs”,
            “job”,
            “apprenticeship”,
            “career”,
            “recruitment”,
        ],
    },
    {
        “path”: “pages/entrance-exams.html”,
        “title”: “Entrance Exam Guide”,
        “description”: (
            “Organize exam eligibility, preparation resources “
            “and official notices.”
        ),
        “keywords”: [
            “entrance”,
            “exam”,
            “neet”,
            “test”,
            “admission”,
        ],
    },
    {
        “path”: “pages/online-consultation.html”,
        “title”: “Online Consultation”,
        “description”: (
            “Prepare questions and documents “
            “for an education consultation.”
        ),
        “keywords”: [
            “consultation”,
            “consultancy”,
            “guidance”,
            “support”,
        ],
    },
    {
        “path”: “pages/faqs.html”,
        “title”: “Frequently Asked Questions”,
        “description”: (
            “Find answers to common education planning “
            “and application questions.”
        ),
        “keywords”: [
            “faq”,
            “faqs”,
            “help”,
            “support”,
            “questions”,
        ],
    },
    {
        “path”: “pages/contact.html”,
        “title”: “Contact MedOrbits”,
        “description”: (
            “Find contact and support information “
            “for MedOrbits services.”
        ),
        “keywords”: [
            “contact”,
            “support”,
            “help”,
            “consultation”,
        ],
    },
]


# ============================================================================
# 05. EXCEPTIONS
# ============================================================================

class CompleterError(RuntimeError):
    “””Raised when an operation cannot be completed safely.”””


# ============================================================================
# 06. HTML INSPECTION
# ============================================================================

class HTMLInspector(HTMLParser):
    “””Extract local links and basic HTML document metadata.”””

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)

        self.links: list[str] = []
        self.title_parts: list[str] = []
        self.headings: list[str] = []

        self.description = “”

        self.in_title = False
        self.heading_tag: str | None = None
        self.heading_buffer: list[str] = []

    def handle_starttag(
        self,
        tag: str,
        attrs: list[tuple[str, str | None]],
    ) -> None:
        tag = tag.lower()
        attributes = dict(attrs)

        if tag in {“a”, “area”}:
            href = attributes.get(“href”)
            if href:
                self.links.append(href)

        if tag == “title”:
            self.in_title = True

        if tag == “meta”:
            name = (attributes.get(“name”) or “”).lower()

            if name == “description”:
                self.description = attributes.get(“content”) or “”

        if tag in {“h1”, “h2”, “h3”} and self.heading_tag is None:
            self.heading_tag = tag
            self.heading_buffer = []

    def handle_endtag(self, tag: str) -> None:
        tag = tag.lower()

        if tag == “title”:
            self.in_title = False

        if self.heading_tag == tag:
            heading = “ “.join(
                “ “.join(self.heading_buffer).split()
            )

            if heading:
                self.headings.append(heading)

            self.heading_tag = None
            self.heading_buffer = []

    def handle_data(self, data: str) -> None:
        if self.in_title:
            self.title_parts.append(data)

        if self.heading_tag:
            self.heading_buffer.append(data)


# ============================================================================
# 07. GENERAL UTILITIES
# ============================================================================

def utc_now() -> str:
    “””Return a timezone-aware UTC timestamp.”””

    return datetime.now(timezone.utc).isoformat(timespec=“seconds”)


def is_inside(path: Path, root: Path) -> bool:
    “””Return True when path is contained within root.”””

    try:
        path.relative_to(root)
        return True
    except ValueError:
        return False


def relative_path(path: Path, root: Path) -> str:
    “””Return a normalized repository-relative path.”””

    return path.relative_to(root).as_posix()


def validate_root(value: str) -> Path:
    “””Validate and resolve the repository root.”””

    supplied = Path(value).expanduser().absolute()

    if supplied.is_symlink():
        raise CompleterError(
            “Repository root must not be a symbolic link.”
        )

    if not supplied.exists() or not supplied.is_dir():
        raise CompleterError(
            f”Repository root is not a directory: {supplied}”
        )

    return supplied.resolve(strict=True)


def safe_path(root: Path, candidate: Path) -> Path | None:
    “””
    Reject paths outside the repository and existing symlink components.

    This is a path validation layer, not a complete defence against
    concurrent filesystem changes by another process.
    “””

    root = Path(os.path.abspath(root))
    candidate = Path(os.path.abspath(candidate))

    if not is_inside(candidate, root):
        return None

    current = root

    try:
        for part in candidate.relative_to(root).parts:
            current = current / part

            try:
                info = current.lstat()
            except FileNotFoundError:
                continue
            except OSError:
                return None

            if stat.S_ISLNK(info.st_mode):
                return None

    except (OSError, ValueError):
        return None

    return candidate


def is_ignored(path: Path, root: Path) -> bool:
    “””Check whether a path belongs to an excluded directory.”””

    try:
        parts = path.relative_to(root).parts
    except ValueError:
        return True

    return any(part in IGNORED_DIRS for part in parts)


# ============================================================================
# 08. SAFE FILE READING
# ============================================================================

def read_bytes_limited(path: Path, max_bytes: int) -> bytes:
    “””Read a regular file with a strict byte limit.”””

    flags = os.O_RDONLY

    if hasattr(os, “O_NOFOLLOW”):
        flags |= os.O_NOFOLLOW

    descriptor = os.open(path, flags)

    try:
        info = os.fstat(descriptor)

        if not stat.S_ISREG(info.st_mode):
            raise CompleterError(
                f”Not a regular file: {path}”
            )

        if info.st_size > max_bytes:
            raise CompleterError(
                f”File exceeds size limit: {path}”
            )

        chunks: list[bytes] = []
        total = 0

        while True:
            remaining = max_bytes + 1 - total

            if remaining <= 0:
                raise CompleterError(
                    f”File exceeded size limit: {path}”
                )

            chunk = os.read(
                descriptor,
                min(1024 * 1024, remaining),
            )

            if not chunk:
                break

            total += len(chunk)

            if total > max_bytes:
                raise CompleterError(
                    f”File exceeded size limit while reading: {path}”
                )

            chunks.append(chunk)

        return b””.join(chunks)

    finally:
        os.close(descriptor)


def read_text(
    path: Path,
    max_bytes: int = MAX_FILE_BYTES_DEFAULT,
) -> str:
    “””Read UTF-8 text without propagating ordinary read failures.”””

    try:
        return read_bytes_limited(
            path,
            max_bytes,
        ).decode(
            “utf-8-sig”,
            errors=“replace”,
        )

    except (OSError, CompleterError):
        return “”


# ============================================================================
# 09. HTML DOCUMENT UTILITIES
# ============================================================================

def inspect_html(path: Path) -> HTMLInspector:
    “””Parse an HTML file without executing scripts.”””

    result = HTMLInspector()

    try:
        result.feed(read_text(path))
        result.close()
    except Exception:
        pass

    return result


def page_title(path: Path, root: Path) -> str:
    “””Extract a page title or create a readable fallback.”””

    parsed = inspect_html(path)

    title = “ “.join(
        “ “.join(parsed.title_parts).split()
    )

    if title:
        title = re.sub(
            r”\s*\|\s*MedOrbits\s*$”,
            “”,
            title,
            flags=re.I,
        )

        return title.strip()

    name = (
        path.stem
        .replace(“-“, “ “)
        .replace(“_”, “ “)
        .strip()
    )

    if name.lower() == “index”:
        name = (
            path.parent.name
            .replace(“-“, “ “)
            .replace(“_”, “ “)
        )

    return name.title() or “MedOrbits Resource”


def nearest_index(
    target: Path,
    root: Path,
    indexes: list[Path],
) -> Path | None:
    “””Find the nearest index page, with root index as fallback.”””

    index_by_parent = {
        index.parent: index
        for index in indexes
    }

    for ancestor in (
        target.parent,
        *target.parent.parents,
    ):
        if not is_inside(ancestor, root):
            continue

        if ancestor in index_by_parent:
            return index_by_parent[ancestor]

        if ancestor == root:
            break

    root_index = root / “index.html”

    if root_index in indexes:
        return root_index

    if not indexes:
        return None

    return min(
        indexes,
        key=lambda item: len(
            Path(
                os.path.relpath(
                    target.parent,
                    item.parent,
                )
            ).parts
        ),
    )


# ============================================================================
# 10. LOCAL LINK RESOLUTION
# ============================================================================

def local_html_target(
    source: Path,
    href: str,
    root: Path,
) -> tuple[Path | None, str]:
    “””
    Resolve a local HTML link.

    Returns:
        (target, reason)

    reason is one of:
        resolved
        ignored
        external
        malformed
        unsafe
        unsupported
    “””

    href = href.strip()

    if not href or href.startswith(“#”):
        return None, “ignored”

    try:
        parsed = urlsplit(href)
    except ValueError:
        return None, “malformed”

    if parsed.scheme or parsed.netloc:
        return None, “external”

    try:
        raw_path = unquote(
            parsed.path,
            errors=“strict”,
        )
    except (UnicodeDecodeError, ValueError):
        return None, “malformed”

    if not raw_path:
        return None, “ignored”

    if “\x00” in raw_path or “\\” in raw_path:
        return None, “unsafe”

    if raw_path.startswith(“/“):
        candidate = root / raw_path.lstrip(“/“)
    else:
        candidate = source.parent / raw_path

    if raw_path.endswith(“/“):
        candidate = candidate / “index.html”

    elif not candidate.suffix:
        return None, “unsupported”

    if candidate.suffix.lower() not in HTML_EXTENSIONS:
        return None, “unsupported”

    checked = safe_path(root, candidate)

    if checked is None:
        return None, “unsafe”

    if is_ignored(checked, root):
        return None, “ignored”

    return checked, “resolved”


def relative_href(
    source_dir: Path,
    destination: Path,
) -> str:
    “””Build a portable relative URL.”””

    href = os.path.relpath(
        destination,
        source_dir,
    ).replace(os.sep, “/“)

    return href if href.startswith(“.”) else “./“ + href


# ============================================================================
# 11. REPOSITORY DISCOVERY
# ============================================================================

def discover_files(
    root: Path,
    *,
    max_files: int,
    max_file_bytes: int,
    max_total_bytes: int,
) -> tuple[list[Path], int, list[dict[str, Any]]]:
    “””
    Discover eligible text files deterministically.

    Oversized files are skipped and reported.
    Symlinks and non-regular files are excluded.
    “””

    found: list[Path] = []
    skipped: list[dict[str, Any]] = []

    total_bytes = 0

    for directory, dirs, filenames in os.walk(
        root,
        topdown=True,
        followlinks=False,
    ):
        current = Path(directory)

        safe_dirs: list[str] = []

        for name in sorted(dirs):
            child = current / name

            if name in IGNORED_DIRS:
                continue

            try:
                info = child.lstat()
            except OSError:
                skipped.append({
                    “path”: relative_path(child, root),
                    “reason”: “directory inspection failed”,
                })
                continue

            if (
                stat.S_ISDIR(info.st_mode)
                and not stat.S_ISLNK(info.st_mode)
            ):
                safe_dirs.append(name)

        dirs[:] = safe_dirs

        for filename in sorted(filenames):
            path = current / filename

            if path.suffix.lower() not in TEXT_EXTENSIONS:
                continue

            if is_ignored(path, root):
                continue

            try:
                info = path.lstat()
            except OSError as exc:
                skipped.append({
                    “path”: relative_path(path, root),
                    “reason”: f”inspection failed: {exc}”,
                })
                continue

            if (
                not stat.S_ISREG(info.st_mode)
                or stat.S_ISLNK(info.st_mode)
            ):
                continue

            if info.st_size > max_file_bytes:
                skipped.append({
                    “path”: relative_path(path, root),
                    “reason”: “individual file size limit exceeded”,
                    “bytes”: info.st_size,
                })
                continue

            total_bytes += info.st_size

            if total_bytes > max_total_bytes:
                raise CompleterError(
                    “Repository scan exceeded “
                    f”{max_total_bytes:,} total bytes.”
                )

            found.append(path)

            if len(found) > max_files:
                raise CompleterError(
                    f”Repository scan exceeded {max_files:,} files.”
                )

    return sorted(found), total_bytes, skipped


# ============================================================================
# 12. CATALOG MATCHING
# ============================================================================

def catalog_path(
    item: dict[str, Any],
    root: Path,
) -> Path | None:
    “””Validate a catalog target.”””

    raw = item.get(“path”)

    if not isinstance(raw, str) or not raw.strip():
        return None

    candidate = root / raw

    if candidate.suffix.lower() not in HTML_EXTENSIONS:
        return None

    return safe_path(root, candidate)


def matching_catalog_items(
    index: Path,
    root: Path,
) -> list[dict[str, Any]]:
    “””Select related topics using bounded page content.”””

    title = page_title(index, root).lower()

    content = read_text(
        index,
        max_bytes=MAX_FILE_BYTES_DEFAULT,
    ).lower()

    context = (
        f”{index.relative_to(root).as_posix().lower()} “
        f”{title} “
        f”{content[:MAX_HTML_CONTEXT_BYTES]}”
    )

    if index.parent == root:
        return RELATED_PAGE_CATALOG.copy()

    matches: list[tuple[int, dict[str, Any]]] = []

    for item in RELATED_PAGE_CATALOG:
        keywords = item.get(“keywords”, [])

        score = sum(
            1
            for keyword in keywords
            if (
                isinstance(keyword, str)
                and keyword.lower() in context
            )
        )

        if score:
            matches.append((score, item))

    matches.sort(
        key=lambda pair: (
            -pair[0],
            pair[1][“title”],
        )
    )

    return [
        item
        for _, item in matches
    ]


# ============================================================================
# 13. EDITORIAL PAGE GENERATION
# ============================================================================

def create_page_html(
    target: Path,
    root: Path,
    context_index: Path | None,
    *,
    catalog_item: dict[str, Any] | None = None,
) -> str:
    “””Build a generic editorial starter page.”””

    title = (
        catalog_item.get(“title”)
        if catalog_item
        else page_title(target, root)
    )

    description = (
        catalog_item.get(“description”)
        if catalog_item
        else (
            f”Explore {title} resources, guidance “
            “and related information from MedOrbits.”
        )
    )

    relative = relative_path(target, root)

    home_href = escape(
        relative_href(
            target.parent,
            root / “index.html”,
        ),
        quote=True,
    )

    breadcrumb_parts = [
        f’<a href=“{home_href}”>Home</a>’
    ]

    if context_index and context_index != target:
        context_href = escape(
            relative_href(
                target.parent,
                context_index,
            ),
            quote=True,
        )

        context_title = escape(
            page_title(context_index, root)
        )

        breadcrumb_parts.append(
            f’<a href=“{context_href}”>{context_title}</a>’
        )

    breadcrumb_parts.append(
        ‘<span aria-current=“page”>’
        + escape(str(title))
        + “</span>”
    )

    breadcrumbs = “\n      / \n      “.join(
        breadcrumb_parts
    )

    return f”””<!doctype html>
<html lang=“en”>
<head>
  <meta charset=“utf-8”>
  <meta name=“viewport” content=“width=device-width, initial-scale=1”>
  <meta name=“description” content=“{escape(str(description), quote=True)}”>
  <meta name=“theme-color” content=“#162d25”>
  <meta name=“robots” content=“noindex,follow”>
  <title>{escape(str(title))} | MedOrbits</title>
</head>
<body>
  <header class=“site-header”>
    <nav aria-label=“Breadcrumb”>
      {breadcrumbs}
    </nav>
    <p>MedOrbits Education &amp; Career Guidance</p>
  </header>

  <main>
    <article>
      <section>
        <p>Explore your options</p>
        <h1>{escape(str(title))}</h1>
        <p>{escape(str(description))}</p>
      </section>

      <section aria-labelledby=“overview”>
        <h2 id=“overview”>Overview</h2>
        <p>
          Use this guide to organize your research, compare relevant
          options and identify the official information needed before
          making a decision.
        </p>
      </section>

      <section aria-labelledby=“planning”>
        <h2 id=“planning”>Planning checklist</h2>
        <ul>
          <li>Confirm eligibility using the latest official notification.</li>
          <li>Check deadlines, procedures and applicable fees.</li>
          <li>Verify recognition, accreditation and course requirements.</li>
          <li>Keep copies of documents and application receipts.</li>
          <li>Record official sources and publication dates.</li>
        </ul>
      </section>

      <section aria-labelledby=“verification”>
        <h2 id=“verification”>Verify before applying</h2>
        <p>
          Requirements can change by institution, course, jurisdiction
          and admission cycle. Confirm current details with the relevant
          official authority. This starter page is not an official notice.
        </p>
      </section>

      <aside aria-label=“Editorial notice”>
        <h2>Editorial status</h2>
        <p>
          This page contains generated starter content and requires
          editorial review. Add verified topic-specific information
          and official references before publication.
        </p>
      </aside>
    </article>
  </main>

  <footer>
    <p>MedOrbits - Education, admissions and career guidance.</p>
    <p><small>Internal page reference: {escape(relative)}</small></p>
  </footer>
</body>
</html>
“””


def create_related_hub_html(
    hub: Path,
    root: Path,
    pages: list[Path],
) -> str:
    “””Create a related-resources index page.”””

    entries: list[str] = []

    for page in sorted(set(pages)):
        if page == hub:
            continue

        if safe_path(root, page) is None:
            continue

        href = escape(
            relative_href(hub.parent, page),
            quote=True,
        )

        title = escape(
            page_title(page, root)
        )

        entries.append(
            f’      <li><a href=“{href}”>{title}</a></li>’
        )

    listing = “\n”.join(entries)

    if not listing:
        listing = (
            “      <li>”
            “Resources will be added after editorial review.”
            “</li>”
        )

    home_href = escape(
        relative_href(
            hub.parent,
            root / “index.html”,
        ),
        quote=True,
    )

    return f”””<!doctype html>
<html lang=“en”>
<head>
  <meta charset=“utf-8”>
  <meta name=“viewport” content=“width=device-width, initial-scale=1”>
  <meta name=“description” content=“Browse related MedOrbits education and career resources.”>
  <meta name=“theme-color” content=“#162d25”>
  <meta name=“robots” content=“noindex,follow”>
  <title>Related Resources | MedOrbits</title>
</head>
<body>
  <header>
    <nav aria-label=“Primary”>
      <a href=“{home_href}”>Home</a>
    </nav>
    <p>MedOrbits Resource Library</p>
  </header>

  <main>
    <h1>Related Resources</h1>
    <p>
      Browse related guides and review each page for current,
      verified information.
    </p>
    <ul>
{listing}
    </ul>
    <p>
      Verify admission, fee, eligibility and deadline information
      with official sources.
    </p>
  </main>

  <footer>
    <p>MedOrbits - Education and career guidance.</p>
  </footer>
</body>
</html>
“””


def create_upgrade_proposal(
    source: Path,
    root: Path,
) -> str:
    “””Create a separate proposal without modifying the source page.”””

    original = read_text(source)

    parsed = inspect_html(source)

    title = page_title(source, root)

    description = (
        parsed.description
        or f”Explore verified information and resources about {title}.”
    )

    return f”””<!doctype html>
<html lang=“en”>
<head>
  <meta charset=“utf-8”>
  <meta name=“viewport” content=“width=device-width, initial-scale=1”>
  <meta name=“description” content=“{escape(description, quote=True)}”>
  <meta name=“theme-color” content=“#162d25”>
  <meta name=“robots” content=“noindex,nofollow”>
  <title>Upgrade Proposal: {escape(title)} | MedOrbits</title>
</head>
<body>
  <header>
    <p>MedOrbits - Editorial Upgrade Proposal</p>
    <h1>{escape(title)}</h1>
    <p>This separate review draft does not replace the original page.</p>
  </header>

  <main>
    <section>
      <h2>Recommended improvements</h2>
      <ul>
        <li>Review the page title, description and canonical URL.</li>
        <li>Improve heading hierarchy and provide a clear introduction.</li>
        <li>Add verified, topic-specific information and official references.</li>
        <li>Add useful internal links to relevant existing pages.</li>
        <li>Review mobile layout, accessibility and page performance.</li>
        <li>Check structured data and metadata where appropriate.</li>
        <li>Remove stale claims, duplicate content and unsupported promises.</li>
      </ul>
    </section>

    <section>
      <h2>Original content for reference</h2>
      <pre>{escape(original)}</pre>
    </section>
  </main>

  <footer>
    <p>Review and manually merge approved changes into the original page.</p>
  </footer>
</body>
</html>
“””


# ============================================================================
# 14. SAFE FILE CREATION
# ============================================================================

def ensure_safe_parent(
    root: Path,
    parent: Path,
) -> None:
    “””Create missing parent directories while rejecting symlinks.”””

    checked = safe_path(root, parent)

    if checked is None:
        raise CompleterError(
            f”Unsafe directory path: {parent}”
        )

    current = root

    for part in checked.relative_to(root).parts:
        current = current / part

        try:
            info = current.lstat()

        except FileNotFoundError:
            try:
                current.mkdir(mode=0o755)
            except FileExistsError:
                pass

            info = current.lstat()

        if (
            stat.S_ISLNK(info.st_mode)
            or not stat.S_ISDIR(info.st_mode)
        ):
            raise CompleterError(
                f”Unsafe directory component: {current}”
            )


def write_all(
    descriptor: int,
    data: bytes,
) -> None:
    “””Write all bytes, handling partial operating-system writes.”””

    view = memoryview(data)

    while view:
        written = os.write(
            descriptor,
            view,
        )

        if written <= 0:
            raise OSError(
                “Could not finish writing output file.”
            )

        view = view[written:]


def create_exclusive_file(
    root: Path,
    target: Path,
    content: str,
) -> bool:
    “””
    Create a file exclusively.

    Returns:
        True: file created.
        False: target already exists.

    Existing files are never overwritten.
    “””

    data = content.encode(“utf-8”)

    if len(data) > MAX_OUTPUT_BYTES:
        raise CompleterError(
            f”Generated output exceeds “
            f”{MAX_OUTPUT_BYTES:,} bytes: {target}”
        )

    checked = safe_path(root, target)

    if checked is None:
        raise CompleterError(
            f”Unsafe output path: {target}”
        )

    ensure_safe_parent(
        root,
        target.parent,
    )

    flags = (
        os.O_WRONLY
        | os.O_CREAT
        | os.O_EXCL
    )

    if hasattr(os, “O_NOFOLLOW”):
        flags |= os.O_NOFOLLOW

    try:
        descriptor = os.open(
            target,
            flags,
            0o644,
        )

    except FileExistsError:
        return False

    completed = False

    try:
        write_all(
            descriptor,
            data,
        )

        os.fsync(descriptor)
        completed = True

    finally:
        os.close(descriptor)

        if not completed:
            try:
                target.unlink(missing_ok=True)
            except OSError:
                pass

    return True


# ============================================================================
# 15. JSON REPORTS
# ============================================================================

def save_report(
    root: Path,
    report: dict[str, Any],
    report_path: Path | None,
) -> Path:
    “””Save a bounded JSON report without overwriting existing files.”””

    if report_path is None:
        timestamp = datetime.now(
            timezone.utc
        ).strftime(“%Y%m%d-%H%M%S-%f”)

        report_path = (
            root
            / “reports”
            / “repository-completer”
            / f”report-{timestamp}.json”
        )

    elif not report_path.is_absolute():
        report_path = root / report_path

    report_path = Path(
        os.path.abspath(report_path)
    )

    if safe_path(root, report_path) is None:
        raise CompleterError(
            “Report path must be inside the repository “
            “and contain no symbolic links.”
        )

    payload = (
        json.dumps(
            report,
            indent=2,
            ensure_ascii=False,
            sort_keys=True,
        )
        + “\n”
    )

    if len(payload.encode(“utf-8”)) > MAX_REPORT_BYTES:
        raise CompleterError(
            “JSON report exceeds the configured safety limit.”
        )

    if not create_exclusive_file(
        root,
        report_path,
        payload,
    ):
        raise CompleterError(
            f”Report already exists; refusing to overwrite: {report_path}”
        )

    return report_path


# ============================================================================
# 16. COMMAND-LINE INTERFACE
# ============================================================================

def build_parser() -> argparse.ArgumentParser:
    “””Build the command-line interface.”””

    parser = argparse.ArgumentParser(
        description=(
            “Safely audit and expand the MedOrbits repository.”
        )
    )

    parser.add_argument(
        “—root”,
        default=“.”,
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—apply”,
        action=“store_true”,
        help=“Create requested files. Dry-run is the default.”,
    )

    parser.add_argument(
        “—expand-related”,
        action=“store_true”,
        help=“Discover related pages from the built-in topic catalog.”,
    )

    parser.add_argument(
        “—upgrade-thin”,
        action=“store_true”,
        help=“Create separate .proposed.html files for thin HTML pages.”,
    )

    parser.add_argument(
        “—report”,
        action=“store_true”,
        help=“Save a JSON report under reports/repository-completer/.”,
    )

    parser.add_argument(
        “—report-file”,
        type=Path,
        help=“Custom report path inside the repository; implies —report.”,
    )

    parser.add_argument(
        “—min-bytes”,
        type=int,
        default=80,
        help=“Report text files smaller than this size.”,
    )

    parser.add_argument(
        “—thin-html-bytes”,
        type=int,
        default=700,
        help=“Treat HTML files below this size as thin.”,
    )

    parser.add_argument(
        “—max-create”,
        type=int,
        default=200,
        help=“Maximum number of new topic, link and hub pages per run.”,
    )

    parser.add_argument(
        “—max-proposals”,
        type=int,
        default=MAX_PROPOSALS_DEFAULT,
        help=“Maximum number of upgrade proposals per run.”,
    )

    parser.add_argument(
        “—max-related-per-index”,
        type=int,
        default=MAX_CATALOG_MATCHES_DEFAULT,
        help=“Maximum catalog matches selected per index page.”,
    )

    parser.add_argument(
        “—max-files”,
        type=int,
        default=MAX_FILES_DEFAULT,
        help=“Maximum number of text files scanned.”,
    )

    parser.add_argument(
        “—max-file-bytes”,
        type=int,
        default=MAX_FILE_BYTES_DEFAULT,
        help=“Maximum size of an individual scanned file.”,
    )

    parser.add_argument(
        “—max-total-bytes”,
        type=int,
        default=MAX_TOTAL_BYTES_DEFAULT,
        help=“Maximum total bytes included in the scan.”,
    )

    parser.add_argument(
        “—list-catalog”,
        action=“store_true”,
        help=“List catalog pages without scanning or writing.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {VERSION}”,
    )

    return parser


def validate_args(
    parser: argparse.ArgumentParser,
    args: argparse.Namespace,
) -> None:
    “””Validate command-line limits.”””

    if args.min_bytes < 0:
        parser.error(
            “—min-bytes cannot be negative.”
        )

    if args.thin_html_bytes < 0:
        parser.error(
            “—thin-html-bytes cannot be negative.”
        )

    positive_limits = (
        “max_create”,
        “max_proposals”,
        “max_related_per_index”,
        “max_files”,
    )

    for name in positive_limits:
        if getattr(args, name) < 1:
            option = name.replace(“_”, “-“)

            parser.error(
                f”—{option} must be at least 1.”
            )

    if (
        args.max_file_bytes < 1
        or args.max_total_bytes < 1
    ):
        parser.error(
            “File-size limits must be greater than zero.”
        )


# ============================================================================
# 17. REPOSITORY AUDIT
# ============================================================================

def run(args: argparse.Namespace) -> int:
    “””Execute the repository audit and optional generation.”””

    root = validate_root(args.root)

    if args.list_catalog:
        print(
            f”MedOrbits page catalog “
            f”({len(RELATED_PAGE_CATALOG)} entries)”
        )

        for item in RELATED_PAGE_CATALOG:
            print(
                f”- {item[‘path’]} | {item[‘title’]}”
            )

        return 0

    files, total_bytes, scan_skipped = discover_files(
        root,
        max_files=args.max_files,
        max_file_bytes=args.max_file_bytes,
        max_total_bytes=args.max_total_bytes,
    )

    html_files = [
        path
        for path in files
        if path.suffix.lower() in HTML_EXTENSIONS
    ]

    indexes = [
        path
        for path in html_files
        if path.name.lower() == “index.html”
    ]

    missing: dict[Path, Path | None] = {}

    catalog_for_target: dict[
        Path,
        dict[str, Any],
    ] = {}

    broken_links: list[dict[str, str]] = []

    unsafe_links: list[dict[str, str]] = []

    malformed_links: list[dict[str, str]] = []

    small_files: list[dict[str, Any]] = []

    thin_pages: list[Path] = []

    # ————————————————————————
    # 17.1. Small-file audit
    # ————————————————————————

    for path in files:
        try:
            size = path.lstat().st_size
        except OSError:
            continue

        if size < args.min_bytes:
            small_files.append({
                “file”: relative_path(path, root),
                “bytes”: size,
                “action”: “review_only”,
            })

    # ————————————————————————
    # 17.2. HTML page and link audit
    # ————————————————————————

    for source in html_files:
        try:
            size = source.lstat().st_size
        except OSError:
            continue

        if size < args.thin_html_bytes:
            thin_pages.append(source)

        parsed = inspect_html(source)

        if len(parsed.links) > MAX_HTML_LINKS_PER_PAGE:
            raise CompleterError(
                “Too many links in one HTML page: “
                f”{relative_path(source, root)}”
            )

        for href in parsed.links:
            target, reason = local_html_target(
                source,
                href,
                root,
            )

            if reason in {“ignored”, “external”, “unsupported”}:
                continue

            if reason == “unsafe”:
                unsafe_links.append({
                    “source”: relative_path(source, root),
                    “href”: href,
                    “reason”: “unsafe or out-of-repository target”,
                })
                continue

            if reason == “malformed”:
                malformed_links.append({
                    “source”: relative_path(source, root),
                    “href”: href,
                    “reason”: “malformed local URL”,
                })
                continue

            if target is None:
                continue

            try:
                target_info = target.lstat()

            except FileNotFoundError:
                context = nearest_index(
                    target,
                    root,
                    indexes,
                )

                missing.setdefault(
                    target,
                    context,
                )

                broken_links.append({
                    “source”: relative_path(source, root),
                    “href”: href,
                    “target”: relative_path(target, root),
                    “reason”: “missing local HTML target”,
                })

                continue

            except OSError as exc:
                broken_links.append({
                    “source”: relative_path(source, root),
                    “href”: href,
                    “target”: relative_path(target, root),
                    “reason”: f”target inspection failed: {exc}”,
                })

                continue

            if (
                not stat.S_ISREG(target_info.st_mode)
                or stat.S_ISLNK(target_info.st_mode)
            ):
                broken_links.append({
                    “source”: relative_path(source, root),
                    “href”: href,
                    “target”: relative_path(target, root),
                    “reason”: “target is not a regular file”,
                })

    # ————————————————————————
    # 17.3. Related catalog discovery
    # ————————————————————————

    related_by_index: dict[str, list[str]] = {}

    if args.expand_related:
        for index in indexes:
            selected = matching_catalog_items(
                index,
                root,
            )[:args.max_related_per_index]

            selected_paths: list[str] = []

            for item in selected:
                candidate = catalog_path(
                    item,
                    root,
                )

                if candidate is None:
                    continue

                selected_paths.append(
                    relative_path(candidate, root)
                )

                try:
                    candidate_info = candidate.lstat()

                except FileNotFoundError:
                    missing.setdefault(
                        candidate,
                        index,
                    )

                    catalog_for_target[candidate] = item

                except OSError:
                    continue

                else:
                    if (
                        not stat.S_ISREG(candidate_info.st_mode)
                        or stat.S_ISLNK(candidate_info.st_mode)
                    ):
                        unsafe_links.append({
                            “source”: relative_path(index, root),
                            “href”: item[“path”],
                            “reason”: “catalog target is not a regular file”,
                        })

            related_by_index[
                relative_path(index, root)
            ] = selected_paths

    # ————————————————————————
    # 17.4. Candidate selection
    # ————————————————————————

    all_candidates = sorted(
        missing.items(),
        key=lambda pair: pair[0].relative_to(root).as_posix(),
    )

    limited_candidates = all_candidates[:args.max_create]

    truncated_candidates = max(
        0,
        len(all_candidates) - len(limited_candidates),
    )

    created: list[str] = []

    skipped: list[str] = []

    creation_errors: list[dict[str, str]] = []

    # ————————————————————————
    # 17.5. Related hub candidate
    # ————————————————————————

    hub = root / “related-resources.html”

    hub_candidate = False

    hub_created = False

    hub_skipped = False

    if args.expand_related:
        if safe_path(root, hub) is None:
            creation_errors.append({
                “file”: “related-resources.html”,
                “error”: “Unsafe hub path.”,
            })

        else:
            try:
                hub_info = hub.lstat()

                if (
                    not stat.S_ISREG(hub_info.st_mode)
                    or stat.S_ISLNK(hub_info.st_mode)
                ):
                    creation_errors.append({
                        “file”: “related-resources.html”,
                        “error”: “Hub target is not a regular file.”,
                    })
                else:
                    hub_skipped = True

            except FileNotFoundError:
                hub_candidate = True

    # The hub shares the same —max-create limit as ordinary pages.
    page_slots_remaining = (
        args.max_create - len(limited_candidates)
    )

    if hub_candidate and page_slots_remaining <= 0:
        hub_candidate = False
        hub_skipped = True

    # ————————————————————————
    # 17.6. Create missing pages
    # ————————————————————————

    if args.apply:
        for target, context in limited_candidates:
            relative = relative_path(
                target,
                root,
            )

            try:
                content = create_page_html(
                    target,
                    root,
                    context,
                    catalog_item=catalog_for_target.get(target),
                )

                if create_exclusive_file(
                    root,
                    target,
                    content,
                ):
                    created.append(relative)
                else:
                    skipped.append(relative)

            except (OSError, CompleterError) as exc:
                creation_errors.append({
                    “file”: relative,
                    “error”: str(exc),
                })

    # ————————————————————————
    # 17.7. Thin HTML proposals
    # ————————————————————————

    proposal_candidates: list[Path] = []

    proposals_created: list[str] = []

    proposal_truncated = 0

    if args.upgrade_thin:
        eligible: list[Path] = []

        for source in thin_pages:
            proposal = source.with_name(
                source.stem + “.proposed.html”
            )

            if safe_path(root, proposal) is None:
                skipped.append(
                    relative_path(proposal, root)
                )
                continue

            try:
                proposal.lstat()

                skipped.append(
                    relative_path(proposal, root)
                )

            except FileNotFoundError:
                eligible.append(source)

        proposal_candidates = eligible[:args.max_proposals]

        proposal_truncated = max(
            0,
            len(eligible) - len(proposal_candidates),
        )

        if args.apply:
            for source in proposal_candidates:
                proposal = source.with_name(
                    source.stem + “.proposed.html”
                )

                try:
                    content = create_upgrade_proposal(
                        source,
                        root,
                    )

                    if create_exclusive_file(
                        root,
                        proposal,
                        content,
                    ):
                        proposals_created.append(
                            relative_path(proposal, root)
                        )
                    else:
                        skipped.append(
                            relative_path(proposal, root)
                        )

                except (OSError, CompleterError) as exc:
                    creation_errors.append({
                        “file”: relative_path(proposal, root),
                        “error”: str(exc),
                    })

    # ————————————————————————
    # 17.8. Create related hub
    # ————————————————————————

    if hub_candidate and args.apply:
        hub_pages = [
            target
            for target, _ in limited_candidates
            if target.suffix.lower() in HTML_EXTENSIONS
        ]

        for item in RELATED_PAGE_CATALOG:
            candidate = catalog_path(
                item,
                root,
            )

            if candidate is None:
                continue

            try:
                info = candidate.lstat()

            except FileNotFoundError:
                continue

            except OSError:
                continue

            if (
                stat.S_ISREG(info.st_mode)
                and not stat.S_ISLNK(info.st_mode)
            ):
                hub_pages.append(candidate)

        try:
            content = create_related_hub_html(
                hub,
                root,
                hub_pages,
            )

            hub_created = create_exclusive_file(
                root,
                hub,
                content,
            )

            if hub_created:
                created.append(
                    relative_path(hub, root)
                )
            else:
                skipped.append(
                    relative_path(hub, root)
                )

        except (OSError, CompleterError) as exc:
            creation_errors.append({
                “file”: “related-resources.html”,
                “error”: str(exc),
            })

    # ————————————————————————
    # 17.9. Build report
    # ————————————————————————

    report: dict[str, Any] = {
        “tool”: TOOL_NAME,
        “version”: VERSION,
        “policy”: POLICY,
        “timestamp”: utc_now(),
        “repository”: str(root),
        “mode”: “apply” if args.apply else “dry-run”,

        “scan”: {
            “files_scanned”: len(files),
            “html_pages_found”: len(html_files),
            “index_pages_found”: len(indexes),
            “bytes_considered”: total_bytes,
            “max_files”: args.max_files,
            “max_file_bytes”: args.max_file_bytes,
            “max_total_bytes”: args.max_total_bytes,
            “skipped_files”: scan_skipped,
        },

        “missing_page_candidates”: [
            {
                “target”: relative_path(target, root),
                “context_index”: (
                    relative_path(context, root)
                    if context
                    else None
                ),
                “catalog_page”: target in catalog_for_target,
            }
            for target, context in limited_candidates
        ],

        “candidate_limit”: {
            “maximum”: args.max_create,
            “total_candidates”: len(all_candidates),
            “selected_candidates”: len(limited_candidates),
            “truncated_candidates”: truncated_candidates,
        },

        “related_pages_by_index”: related_by_index,

        “related_hub”: {
            “path”: “related-resources.html”,
            “candidate”: hub_candidate,
            “created”: hub_created,
            “skipped”: hub_skipped,
        },

        “small_files_review_only”: small_files,

        “thin_html_pages”: [
            relative_path(path, root)
            for path in thin_pages
        ],

        “upgrade_proposals”: {
            “requested”: args.upgrade_thin,
            “maximum”: args.max_proposals,
            “candidate_sources”: [
                relative_path(path, root)
                for path in proposal_candidates
            ],
            “truncated_candidates”: proposal_truncated,
            “created”: proposals_created,
        },

        “broken_local_html_links”: broken_links,

        “unsafe_links”: unsafe_links,

        “malformed_links”: malformed_links,

        “created”: created,

        “skipped”: sorted(set(skipped)),

        “creation_errors”: creation_errors,

        “safety”: {
            “dry_run_by_default”: True,
            “existing_files_overwritten”: False,
            “files_deleted”: False,
            “original_thin_pages_modified”: False,
            “repository_code_executed”: False,
            “dependencies_installed”: False,
            “git_operations_performed”: False,
            “deployment_performed”: False,
            “generated_pages_require_editorial_review”: True,
            “generated_pages_use_noindex”: True,
        },
    }

    # ————————————————————————
    # 17.10. Save optional report
    # ————————————————————————

    report_path: Path | None = None

    if args.report or args.report_file:
        report_path = save_report(
            root,
            report,
            args.report_file,
        )

    # ————————————————————————
    # 17.11. Console summary
    # ————————————————————————

    print(
        f”MedOrbits Repository Completer {VERSION}”
    )

    print(f”Repository: {root}”)

    print(f”Mode: {report[‘mode’]}\n”)

    print(f”Files scanned: {len(files)}”)

    print(f”HTML pages: {len(html_files)}”)

    print(f”Index pages: {len(indexes)}”)

    print(f”Missing page candidates: {len(all_candidates)}”)

    print(f”Small files for review: {len(small_files)}”)

    print(f”Thin HTML pages: {len(thin_pages)}”)

    print(f”Broken local HTML links: {len(broken_links)}”)

    print(f”Unsafe links: {len(unsafe_links)}”)

    print(f”Malformed links: {len(malformed_links)}”)

    if args.expand_related:
        print(“\nRelated-page discovery: enabled”)

        print(
            f”Related hub candidate: {hub_candidate}”
        )

    if args.apply:
        print(f”\nPages created: {len(created)}”)

        print(
            f”Upgrade proposals created: {len(proposals_created)}”
        )

        print(
            f”Files skipped: {len(set(skipped))}”
        )

        print(
            f”Creation errors: {len(creation_errors)}”
        )

    else:
        print(
            “\nDRY RUN: no repository pages were created.”
        )

        for target, _ in limited_candidates:
            print(
                f”  WOULD CREATE {relative_path(target, root)}”
            )

        if args.upgrade_thin:
            for source in proposal_candidates:
                proposal = source.with_name(
                    source.stem + “.proposed.html”
                )

                print(
                    “  WOULD CREATE PROPOSAL “
                    f”{relative_path(proposal, root)}”
                )

        if hub_candidate:
            print(
                “  WOULD CREATE related-resources.html”
            )

        if hub_skipped:
            print(
                “  HUB SKIPPED: existing file or creation limit.”
            )

    if report_path:
        print(
            f”\nJSON report: {relative_path(report_path, root)}”
        )

    print(
        “\nExisting pages are never overwritten.”
    )

    print(
        “Generated content requires editorial review.”
    )

    return 1 if creation_errors else 0


# ============================================================================
# 18. APPLICATION ENTRY POINT
# ============================================================================

def main() -> int:
    “””Run the command-line application.”””

    parser = build_parser()

    args = parser.parse_args()

    validate_args(
        parser,
        args,
    )

    try:
        return run(args)

    except KeyboardInterrupt:
        print(
            “Interrupted. No automatic rollback was attempted.”,
            file=sys.stderr,
        )
        return 130

    except (
        CompleterError,
        OSError,
        ValueError,
    ) as exc:
        print(
            f”Repository Completer error: {exc}”,
            file=sys.stderr,
        )
        return 2

    except Exception as exc:
        print(
            f”Unexpected error: {type(exc).__name__}: {exc}”,
            file=sys.stderr,
        )
        return 2


if __name__ == “__main__”:
    raise SystemExit(main())
