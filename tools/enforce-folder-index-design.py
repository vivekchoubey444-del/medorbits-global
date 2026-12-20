#!/usr/bin/env python3
# MedOrbits - Autonomous Page-Type-Aware Design Engine
# ====================================================
#
# File: tools/enforce-folder-index-design.py
# Version: 3.0.0
# Python: >= 3.10
#
# CAPABILITIES
# - Learns design patterns from existing repository files.
# - Extracts CSS variables, colors, typography and breakpoints.
# - Learns navigation, stylesheets, scripts and page components.
# - Classifies HTML pages by purpose.
# - Finds the nearest applicable index.html reference.
# - Generates missing folder index pages.
# - Generates page-specific HTML drafts.
# - Produces design system, component catalogue and audit reports.
# - Creates page-specific implementation instructions.
#
# MODES
# - Audit only by default.
# - —apply writes reports and design instructions.
# - —generate creates page drafts and missing folder index pages.
# - —force replaces previously generated outputs.
# - Existing production pages are never automatically overwritten.
#
# SAFETY
# - No external dependencies.
# - No JavaScript execution.
# - No deployment, database or Git operations.
# - Symbolic links are excluded.
# - Generated files are separated from production source files.

from __future__ import annotations

import argparse
from collections import Counter
from datetime import datetime, timezone
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import stat
import sys
import tempfile
from typing import Any


VERSION = “3.0.0”

OUTPUT_DIR = “.design-generated”
REPORT_DIR = “.design-audit”

DEFAULT_MAX_FILES = 30000
DEFAULT_MAX_BYTES = 12 * 1024 * 1024

READ_CHUNK_SIZE = 65536

EXCLUDED_DIRS = {
    “.git”,
    “.github”,
    “.next”,
    “.nuxt”,
    “.cache”,
    “.design-audit”,
    “.design-generated”,
    “.design-backups”,
    “node_modules”,
    “vendor”,
    “dist”,
    “build”,
    “coverage”,
    “__pycache__”,
    “.venv”,
    “venv”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “templates”,
    “partials”,
    “includes”,
}

EXCLUDED_FILES = {
    “404.html”,
    “offline.html”,
}

SOURCE_EXTENSIONS = {
    “.html”,
    “.htm”,
    “.css”,
    “.js”,
    “.mjs”,
    “.json”,
}

PAGE_PROFILES: dict[str, dict[str, Any]] = {
    “landing”: {
        “label”: “Landing / Homepage”,
        “keywords”: [
            “home”, “homepage”, “landing”, “welcome”,
        ],
        “sections”: [
            “Hero and value proposition”,
            “Featured services”,
            “Platform highlights”,
            “Trust and credibility”,
            “Primary call to action”,
        ],
    },
    “course-college”: {
        “label”: “Courses / Colleges / Universities”,
        “keywords”: [
            “course”, “courses”, “college”, “colleges”,
            “university”, “universities”, “program”,
            “programs”, “degree”, “mbbs”, “bds”,
            “bams”, “bums”, “paramedical”, “nursing”,
        ],
        “sections”: [
            “Course or institution overview”,
            “Eligibility requirements”,
            “Duration and academic structure”,
            “Fees and financial information”,
            “Admission process”,
            “Related courses and institutions”,
        ],
    },
    “admission-application”: {
        “label”: “Admissions / Applications”,
        “keywords”: [
            “admission”, “application”, “apply”,
            “counselling”, “counseling”, “registration”,
            “enrollment”, “enrolment”, “verification”,
            “scholarship-application”,
        ],
        “sections”: [
            “Application overview”,
            “Eligibility checklist”,
            “Application stages”,
            “Required documents”,
            “Application form”,
            “Submission confirmation”,
        ],
    },
    “authentication”: {
        “label”: “Authentication”,
        “keywords”: [
            “login”, “signin”, “sign-in”, “register”,
            “registration”, “signup”, “sign-up”,
            “forgot-password”, “reset-password”,
            “verify-email”, “otp”, “authentication”,
            “auth”,
        ],
        “sections”: [
            “Authentication heading”,
            “Login or registration form”,
            “Account recovery”,
            “Security and privacy information”,
        ],
    },
    “dashboard”: {
        “label”: “Dashboard / Management”,
        “keywords”: [
            “dashboard”, “admin”, “panel”, “portal”,
            “profile”, “account”, “settings”,
            “management”, “control-center”,
        ],
        “sections”: [
            “Dashboard navigation”,
            “Summary metrics”,
            “Recent activity”,
            “Operational data”,
            “Account controls”,
        ],
    },
    “career-jobs”: {
        “label”: “Careers / Jobs / Recruitment”,
        “keywords”: [
            “career”, “careers”, “job”, “jobs”,
            “recruitment”, “vacancy”, “vacancies”,
            “placement”, “employer”, “resume”,
            “internship”,
        ],
        “sections”: [
            “Career overview”,
            “Opportunity listings”,
            “Eligibility and requirements”,
            “Recruitment information”,
            “Application actions”,
        ],
    },
    “legal-policy”: {
        “label”: “Legal / Privacy / Policies”,
        “keywords”: [
            “privacy”, “policy”, “terms”, “legal”,
            “disclaimer”, “refund”, “cookie”,
            “compliance”, “license”, “security”,
        ],
        “sections”: [
            “Document introduction”,
            “Policy sections”,
            “User rights and responsibilities”,
            “Effective date and revisions”,
            “Related policies”,
        ],
    },
    “contact-support”: {
        “label”: “Contact / Support / Help Centre”,
        “keywords”: [
            “contact”, “support”, “help”,
            “help-center”, “help-centre”,
            “faq”, “faqs”, “feedback”,
            “complaint”, “ticket”, “enquiry”,
        ],
        “sections”: [
            “Support introduction”,
            “Support categories”,
            “Frequently asked questions”,
            “Contact information”,
            “Contact form”,
        ],
    },
    “directory-search”: {
        “label”: “Directory / Search / Listing”,
        “keywords”: [
            “search”, “directory”, “listing”,
            “listings”, “catalog”, “catalogue”,
            “explore”, “results”, “compare”,
            “finder”, “browse”,
        ],
        “sections”: [
            “Search heading”,
            “Search and filters”,
            “Result summary”,
            “Listing area”,
            “Pagination and empty states”,
        ],
    },
    “content-article”: {
        “label”: “Articles / Guides / News”,
        “keywords”: [
            “article”, “articles”, “blog”, “news”,
            “guide”, “guides”, “resources”,
            “tutorial”, “information”, “updates”,
        ],
        “sections”: [
            “Article heading”,
            “Introduction”,
            “Main content”,
            “Related information”,
            “Sources and references”,
        ],
    },
    “generic”: {
        “label”: “General / Unclassified”,
        “keywords”: [],
        “sections”: [
            “Page introduction”,
            “Primary content”,
            “Relevant supporting information”,
            “Related resources”,
        ],
    },
}


# =============================================================================
# FILE READ / WRITE
# =============================================================================

def read_file(path: Path, max_bytes: int) -> str:
    “””Read a regular UTF-8 file with a bounded size.”””
    metadata = path.lstat()

    if stat.S_ISLNK(metadata.st_mode):
        raise ValueError(f”Symbolic link rejected: {path}”)

    if not stat.S_ISREG(metadata.st_mode):
        raise ValueError(f”Not a regular file: {path}”)

    if metadata.st_size > max_bytes:
        raise ValueError(f”File exceeds size limit: {path}”)

    chunks: list[bytes] = []
    total = 0

    with path.open(“rb”) as handle:
        while True:
            chunk = handle.read(READ_CHUNK_SIZE)

            if not chunk:
                break

            total += len(chunk)

            if total > max_bytes:
                raise ValueError(f”File exceeds size limit: {path}”)

            chunks.append(chunk)

    return b””.join(chunks).decode(“utf-8-sig”)


def ensure_directory(path: Path, root: Path) -> None:
    “””Create a directory while rejecting symbolic-link components.”””
    path = Path(os.path.abspath(path))

    try:
        relative = path.relative_to(root)
    except ValueError as exc:
        raise ValueError(“Output directory is outside repository.”) from exc

    current = root

    for component in relative.parts:
        current = current / component

        try:
            metadata = current.lstat()
        except FileNotFoundError:
            current.mkdir(mode=0o755)
            metadata = current.lstat()

        if (
            stat.S_ISLNK(metadata.st_mode)
            or not stat.S_ISDIR(metadata.st_mode)
        ):
            raise ValueError(f”Unsafe directory: {current}”)


def write_file(
    path: Path,
    content: str,
    root: Path,
    force: bool = False,
) -> str:
    “””Atomically create or replace a generated file.”””
    ensure_directory(path.parent, root)

    if path.is_symlink():
        raise ValueError(f”Symbolic-link destination rejected: {path}”)

    if path.exists() and not force:
        return “PRESERVED”

    encoded = content.encode(“utf-8”)

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=“.medorbits-“,
        suffix=“.tmp”,
        dir=path.parent,
    )

    temporary = Path(temporary_name)

    try:
        with os.fdopen(descriptor, “wb”) as handle:
            handle.write(encoded)
            handle.flush()
            os.fsync(handle.fileno())

        if path.is_symlink():
            raise ValueError(f”Destination became a symbolic link: {path}”)

        os.replace(temporary, path)

        try:
            directory_fd = os.open(path.parent, os.O_RDONLY)
            try:
                os.fsync(directory_fd)
            finally:
                os.close(directory_fd)
        except OSError:
            pass

    finally:
        temporary.unlink(missing_ok=True)

    return “UPDATED” if path.exists() else “CREATED”


# =============================================================================
# HTML INSPECTION
# =============================================================================

class HTMLInspector(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)

        self.tags: Counter[str] = Counter()
        self.ids: list[str] = []
        self.classes: list[str] = []
        self.links: list[dict[str, str]] = []
        self.stylesheets: list[str] = []
        self.scripts: list[str] = []
        self.images: list[dict[str, str | None]] = []
        self.headings: list[str] = []
        self.title_parts: list[str] = []

        self.in_title = False
        self.in_heading = False

    def handle_starttag(self, tag: str, attrs: list) -> None:
        tag = tag.lower()
        values = dict(attrs)

        self.tags[tag] += 1

        if values.get(“id”):
            self.ids.append(str(values[“id”]))

        if values.get(“class”):
            self.classes.extend(
                str(values[“class”]).split()
            )

        if tag == “a” and values.get(“href”):
            self.links.append({
                “text”: “”,
                “href”: str(values[“href”]),
            })

        if tag == “link”:
            rel = (values.get(“rel”) or “”).lower().split()

            if “stylesheet” in rel and values.get(“href”):
                self.stylesheets.append(str(values[“href”]))

        if tag == “script” and values.get(“src”):
            self.scripts.append(str(values[“src”]))

        if tag == “img”:
            self.images.append({
                “src”: values.get(“src”),
                “alt”: values.get(“alt”),
            })

        if tag == “title”:
            self.in_title = True

        if tag in {“h1”, “h2”, “h3”}:
            self.in_heading = True

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() == “title”:
            self.in_title = False

        if tag.lower() in {“h1”, “h2”, “h3”}:
            self.in_heading = False

    def handle_data(self, data: str) -> None:
        text = data.strip()

        if not text:
            return

        if self.in_title:
            self.title_parts.append(text)

        if self.in_heading:
            self.headings.append(text)


def inspect_html(path: Path, root: Path, max_bytes: int) -> dict[str, Any]:
    source = read_file(path, max_bytes)

    parser = HTMLInspector()
    parser.feed(source)
    parser.close()

    return {
        “path”: path.relative_to(root).as_posix(),
        “title”: “ “.join(parser.title_parts),
        “headings”: parser.headings[:40],
        “tags”: dict(parser.tags),
        “classes”: parser.classes[:300],
        “ids”: parser.ids[:300],
        “links”: parser.links[:100],
        “stylesheets”: parser.stylesheets,
        “scripts”: parser.scripts,
        “images”: parser.images[:100],
        “has_doctype”: bool(
            re.search(r”<!doctype\s+html”, source, re.I)
        ),
        “has_viewport”: “viewport” in source.lower(),
        “has_header”: parser.tags[“header”] > 0,
        “has_navigation”: parser.tags[“nav”] > 0,
        “has_main”: parser.tags[“main”] > 0,
        “has_footer”: parser.tags[“footer”] > 0,
        “has_forms”: parser.tags[“form”] > 0,
        “responsive”: “@media” in source.lower(),
        “reduced_motion”: “prefers-reduced-motion” in source.lower(),
        “source”: source,
    }


# =============================================================================
# REPOSITORY DISCOVERY
# =============================================================================

def discover_files(
    root: Path,
    max_files: int,
) -> tuple[list[Path], bool]:
    found: list[Path] = []
    truncated = False

    for current, directories, filenames in os.walk(
        root,
        topdown=True,
        followlinks=False,
    ):
        current_path = Path(current)

        directories[:] = sorted(
            name
            for name in directories
            if name.lower() not in EXCLUDED_DIRS
            and not (current_path / name).is_symlink()
        )

        for filename in sorted(filenames):
            path = current_path / filename

            if path.is_symlink():
                continue

            if path.suffix.lower() not in SOURCE_EXTENSIONS:
                continue

            if len(found) >= max_files:
                truncated = True
                break

            found.append(path)

        if truncated:
            break

    return found, truncated


# =============================================================================
# DESIGN LEARNING
# =============================================================================

def learn_design_system(
    files: list[Path],
    root: Path,
    max_bytes: int,
) -> dict[str, Any]:
    colors: Counter[str] = Counter()
    fonts: Counter[str] = Counter()
    breakpoints: Counter[str] = Counter()
    css_variables: dict[str, str] = {}

    selectors: Counter[str] = Counter()
    component_classes: Counter[str] = Counter()

    navigation_examples: list[dict[str, Any]] = []
    stylesheet_examples: Counter[str] = Counter()
    script_examples: Counter[str] = Counter()

    html_count = 0
    css_count = 0
    js_count = 0
    json_count = 0

    for path in files:
        try:
            source = read_file(path, max_bytes)
        except (OSError, UnicodeError, ValueError):
            continue

        extension = path.suffix.lower()

        if extension in {“.html”, “.htm”}:
            html_count += 1

            parser = HTMLInspector()
            parser.feed(source)
            parser.close()

            if parser.links:
                navigation_examples.append({
                    “file”: path.relative_to(root).as_posix(),
                    “links”: parser.links[:30],
                    “stylesheets”: parser.stylesheets,
                    “scripts”: parser.scripts,
                })

            stylesheet_examples.update(parser.stylesheets)
            script_examples.update(parser.scripts)
            component_classes.update(parser.classes)

        elif extension == “.css”:
            css_count += 1

            for match in re.finditer(
                r”(—[\w-]+)\s*:\s*([^;{}]+)”,
                source,
            ):
                name = match.group(1)
                value = match.group(2).strip()

                if name not in css_variables:
                    css_variables[name] = value

            for color in re.findall(
                r”#[0-9a-fA-F]{3,8}\b”,
                source,
            ):
                colors[color.lower()] += 1

            for color in re.findall(
                r”rgba?\([^)]+\)|hsla?\([^)]+\)”,
                source,
                re.I,
            ):
                colors[color.lower()] += 1

            for font in re.findall(
                r”font-family\s*:\s*([^;{}]+)”,
                source,
                re.I,
            ):
                fonts[font.strip()] += 1

            for breakpoint in re.findall(
                r”@media[^{]*”,
                source,
                re.I,
            ):
                breakpoints[breakpoint.strip()] += 1

            for selector in re.findall(
                r”(?m)([^{}]+)\{“,
                source,
            ):
                selector = selector.strip()

                if selector and not selector.startswith(“@“):
                    selectors[selector[:100]] += 1

        elif extension in {“.js”, “.mjs”}:
            js_count += 1

        elif extension == “.json”:
            json_count += 1

    preferred_fonts = [
        item
        for item, _ in fonts.most_common(12)
    ]

    preferred_colors = [
        item
        for item, _ in colors.most_common(24)
    ]

    return {
        “version”: VERSION,
        “files_analyzed”: len(files),
        “html_files”: html_count,
        “css_files”: css_count,
        “javascript_files”: js_count,
        “json_files”: json_count,
        “css_variables”: css_variables,
        “frequent_colors”: preferred_colors,
        “frequent_fonts”: preferred_fonts,
        “responsive_breakpoints”: [
            item for item, _ in breakpoints.most_common(20)
        ],
        “frequent_selectors”: [
            item for item, _ in selectors.most_common(60)
        ],
        “frequent_component_classes”: [
            item for item, _ in component_classes.most_common(80)
        ],
        “stylesheet_paths”: [
            item for item, _ in stylesheet_examples.most_common(40)
        ],
        “javascript_paths”: [
            item for item, _ in script_examples.most_common(40)
        ],
        “navigation_examples”: navigation_examples[:30],
        “learning_method”: “Repository source-pattern analysis”,
    }


# =============================================================================
# PAGE CLASSIFICATION
# =============================================================================

def classify_page(path: Path, root: Path, source: str) -> tuple[str, str]:
    relative = path.relative_to(root).as_posix().lower()

    tokens = set(
        re.split(r”[^a-z0-9]+”, relative.replace(“_”, “-“))
    )

    priority = [
        “authentication”,
        “admission-application”,
        “dashboard”,
        “legal-policy”,
        “contact-support”,
        “career-jobs”,
        “course-college”,
        “directory-search”,
        “content-article”,
        “landing”,
    ]

    for profile_name in priority:
        profile = PAGE_PROFILES[profile_name]

        for keyword in profile[“keywords”]:
            keyword_tokens = set(keyword.split(“-“))

            if (
                keyword in tokens
                or keyword_tokens.issubset(tokens)
            ):
                return profile_name, f”Path matched: {keyword}”

    lower = source.lower()

    if (
        “<form” in lower
        and any(term in lower for term in (
            “password”, “otp”, “sign in”, “login”,
        ))
    ):
        return “authentication”, “Authentication content detected”

    if (
        “<form” in lower
        and any(term in lower for term in (
            “application”, “admission”, “upload”,
        ))
    ):
        return “admission-application”, “Application form detected”

    if “search” in lower and (
        “filter” in lower or “results” in lower
    ):
        return “directory-search”, “Search interface detected”

    if “<article” in lower:
        return “content-article”, “Article element detected”

    if path.stem.lower() in {“home”, “homepage”, “landing”}:
        return “landing”, “Homepage filename detected”

    return “generic”, “No specific profile detected”


# =============================================================================
# REFERENCE DISCOVERY
# =============================================================================

def find_reference(target: Path, root: Path) -> Path | None:
    current = target.parent

    while True:
        candidate = current / “index.html”

        if candidate != target and candidate.is_file():
            if not candidate.is_symlink():
                return candidate

        if current == root:
            return None

        parent = current.parent

        if parent == current or root not in parent.parents and parent != root:
            return None

        current = parent


# =============================================================================
# DESIGN TOKENS AND GENERATION
# =============================================================================

def learned_css(design: dict[str, Any]) -> str:
    variables = design.get(“css_variables”, {})

    if variables:
        declarations = “\n”.join(
            f”  {name}: {value};”
            for name, value in list(variables.items())[:100]
        )
        return f”:root {{\n{declarations}\n}}”

    colors = design.get(“frequent_colors”, [])

    primary = colors[0] if colors else “#315b50”
    secondary = colors[1] if len(colors) > 1 else “#d8c6a5”

    return f”””
:root {{
  —mo-primary: {primary};
  —mo-secondary: {secondary};
  —mo-background: #f3f0e9;
  —mo-surface: #e9e5dc;
  —mo-text: #252c2a;
  —mo-muted: #626b66;
  —mo-border: #d5d0c5;
  —mo-radius: 16px;
  —mo-shadow: 0 12px 32px rgba(25, 35, 30, .08);
}}
“””.strip()


def learned_font(design: dict[str, Any]) -> str:
    fonts = design.get(“frequent_fonts”, [])

    if fonts:
        return fonts[0]

    return “Inter, system-ui, sans-serif”


def extract_reference_navigation(
    reference: Path | None,
    root: Path,
    max_bytes: int,
) -> list[dict[str, str]]:
    if reference is None:
        return []

    try:
        info = inspect_html(reference, root, max_bytes)
    except (OSError, UnicodeError, ValueError):
        return []

    result = []

    for link in info[“links”]:
        href = link[“href”].strip()

        if (
            href
            and not href.startswith((“javascript:”, “data:”))
            and not href.startswith(“#”)
        ):
            result.append(link)

    return result[:12]


def html_escape(value: str) -> str:
    return (
        value.replace(“&”, “&amp;”)
        .replace(“<“, “&lt;”)
        .replace(“>”, “&gt;”)
        .replace(‘”’, “&quot;”)
    )


def generate_page(
    title: str,
    page_type: str,
    design: dict[str, Any],
    navigation: list[dict[str, str]],
    reference_path: str | None,
) -> str:
    profile = PAGE_PROFILES[page_type]
    css_tokens = learned_css(design)
    font = learned_font(design)

    safe_title = html_escape(title or profile[“label”])

    nav_items = []

    for item in navigation:
        href = html_escape(item[“href”])
        text = html_escape(item[“text”] or item[“href”])

        nav_items.append(
            f’<a href=“{href}”>{text}</a>’
        )

    if not nav_items:
        nav_items = [
            ‘<a href=“/“>Home</a>’,
            ‘<a href=“/courses.html”>Courses</a>’,
            ‘<a href=“/contact.html”>Contact</a>’,
        ]

    nav_html = “\n”.join(nav_items)

    sections = []

    for index, section in enumerate(profile[“sections”], start=1):
        section_id = f”section-{index}”

        sections.append(f”””
<section class=“content-section” id=“{section_id}”>
  <div class=“section-heading”>
    <span class=“eyebrow”>SECTION {index:02d}</span>
    <h2>{html_escape(section)}</h2>
  </div>
  <div class=“content-panel”>
    <p>
      Add verified MedOrbits content for {html_escape(section.lower())}.
      Preserve existing project data, API connections and functionality
      when integrating this generated layout.
    </p>
  </div>
</section>
“””.strip())

    sections_html = “\n”.join(sections)

    reference_note = (
        f”Reference design: {html_escape(reference_path)}”
        if reference_path
        else “Generated using repository-wide learned design patterns.”
    )

    return f”””<!doctype html>
<html lang=“en”>
<head>
  <meta charset=“utf-8”>
  <meta name=“viewport” content=“width=device-width, initial-scale=1”>
  <meta name=“description” content=“{safe_title} | MedOrbits”>
  <meta name=“theme-color” content=“#315b50”>
  <title>{safe_title} | MedOrbits</title>

  <style>
    {css_tokens}

    * {{
      box-sizing: border-box;
    }}

    html {{
      scroll-behavior: smooth;
    }}

    body {{
      margin: 0;
      color: var(—mo-text, #252c2a);
      background: var(—mo-background, #f3f0e9);
      font-family: {font};
      line-height: 1.65;
    }}

    a {{
      color: inherit;
    }}

    a:focus-visible,
    button:focus-visible {{
      outline: 3px solid var(—mo-secondary, #b89c69);
      outline-offset: 3px;
    }}

    .site-header {{
      position: relative;
      z-index: 5;
      background: var(—mo-surface, #e9e5dc);
      border-bottom: 1px solid var(—mo-border, #d5d0c5);
    }}

    .header-inner {{
      width: min(1200px, 92%);
      margin: auto;
      min-height: 76px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 24px;
    }}

    .brand {{
      font-weight: 800;
      font-size: 1.25rem;
      text-decoration: none;
      letter-spacing: -.03em;
    }}

    .site-nav {{
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 20px;
    }}

    .site-nav a {{
      text-decoration: none;
      font-size: .92rem;
    }}

    .page-hero {{
      padding: clamp(56px, 9vw, 112px) 4%;
      background: var(—mo-surface, #e9e5dc);
    }}

    .hero-inner {{
      width: min(1200px, 100%);
      margin: auto;
    }}

    .eyebrow {{
      color: var(—mo-primary, #315b50);
      font-size: .75rem;
      font-weight: 800;
      letter-spacing: .12em;
      text-transform: uppercase;
    }}

    h1 {{
      max-width: 900px;
      margin: 12px 0;
      font-size: clamp(2.2rem, 6vw, 4.8rem);
      line-height: 1.08;
      letter-spacing: -.045em;
    }}

    .hero-description {{
      max-width: 720px;
      color: var(—mo-muted, #626b66);
      font-size: 1.1rem;
    }}

    .page-content {{
      width: min(1200px, 92%);
      margin: 0 auto;
      padding: 48px 0 80px;
    }}

    .content-section {{
      margin: 0 0 32px;
      padding: clamp(22px, 4vw, 36px);
      border: 1px solid var(—mo-border, #d5d0c5);
      border-radius: var(—mo-radius, 16px);
      background: var(—mo-surface, #e9e5dc);
      box-shadow: var(—mo-shadow, 0 12px 32px rgba(25,35,30,.08));
    }}

    .section-heading h2 {{
      margin: 8px 0 20px;
      font-size: clamp(1.35rem, 3vw, 2rem);
      line-height: 1.2;
    }}

    .content-panel {{
      color: var(—mo-muted, #626b66);
    }}

    .site-footer {{
      padding: 30px 4%;
      background: var(—mo-surface, #e9e5dc);
      border-top: 1px solid var(—mo-border, #d5d0c5);
    }}

    .footer-inner {{
      width: min(1200px, 100%);
      margin: auto;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 16px;
    }}

    @media (max-width: 760px) {{
      .header-inner {{
        align-items: flex-start;
        flex-direction: column;
        padding: 18px 0;
      }}

      .site-nav {{
        gap: 12px;
      }}

      .content-section {{
        padding: 22px;
      }}
    }}

    @media (prefers-reduced-motion: reduce) {{
      *,
      *::before,
      *::after {{
        scroll-behavior: auto !important;
        animation-duration: .01ms !important;
        transition-duration: .01ms !important;
      }}
    }}
  </style>
</head>

<body>
  <header class=“site-header”>
    <div class=“header-inner”>
      <a class=“brand” href=“/“>MedOrbits</a>
      <nav class=“site-nav” aria-label=“Main navigation”>
        {nav_html}
      </nav>
    </div>
  </header>

  <main>
    <section class=“page-hero”>
      <div class=“hero-inner”>
        <span class=“eyebrow”>{html_escape(profile[“label”])}</span>
        <h1>{safe_title}</h1>
        <p class=“hero-description”>
          Explore verified information, resources and services
          from MedOrbits.
        </p>
      </div>
    </section>

    <div class=“page-content”>
      {sections_html}
    </div>
  </main>

  <footer class=“site-footer”>
    <div class=“footer-inner”>
      <strong>MedOrbits</strong>
      <span>Education, admissions and career guidance.</span>
    </div>
  </footer>

  <!— {reference_note} —>
</body>
</html>
“””


# =============================================================================
# REFERENCE INDEX GENERATION
# =============================================================================

def generate_folder_index(
    folder_name: str,
    design: dict[str, Any],
    navigation: list[dict[str, str]],
) -> str:
    title = folder_name.replace(“-“, “ “).replace(“_”, “ “).title()

    return generate_page(
        title=title,
        page_type=“landing”,
        design=design,
        navigation=navigation,
        reference_path=None,
    )


# =============================================================================
# DESIGN DOCUMENTS
# =============================================================================

def build_component_catalog(design: dict[str, Any]) -> str:
    classes = design[“frequent_component_classes”]
    selectors = design[“frequent_selectors”]

    return f”””# MedOrbits Learned Component Catalogue

Version: {VERSION}

## Learning summary

- Files analyzed: {design[“files_analyzed”]}
- HTML files: {design[“html_files”]}
- CSS files: {design[“css_files”]}
- JavaScript files: {design[“javascript_files”]}
- JSON files: {design[“json_files”]}

## Frequently used CSS classes

{chr(10).join(“- `” + item + “`” for item in classes) or “- No classes detected.”}

## Frequently used CSS selectors

{chr(10).join(“- `” + item + “`” for item in selectors) or “- No selectors detected.”}

## Stylesheet paths

{chr(10).join(“- `” + item + “`” for item in design[“stylesheet_paths”]) or “- None detected.”}

## JavaScript paths

{chr(10).join(“- `” + item + “`” for item in design[“javascript_paths”]) or “- None detected.”}

## Design learning policy

These patterns are extracted from repository files. They are evidence
of existing project conventions, not proof that every component is
appropriate for every page type.
“””


def build_design_directive(design: dict[str, Any]) -> str:
    parts = [
        “# MedOrbits Autonomous Design Directive”,
        “”,
        f”Version: {VERSION}”,
        “”,
        “## Shared design principles”,
        “”,
        “- Learn from existing project files before creating new layouts.”,
        “- Use the nearest valid folder index.html as the preferred reference.”,
        “- Preserve the purpose and content of each target page.”,
        “- Keep page-specific layouts distinct.”,
        “- Preserve working forms, APIs, scripts and data connections.”,
        “- Preserve accessibility and responsive behaviour.”,
        “- Use existing project assets when their paths are verified.”,
        “- Do not invent fees, rankings, vacancies or institutional claims.”,
        “- Review generated drafts before production promotion.”,
        “”,
        “## Page-specific requirements”,
        “”,
    ]

    for name, profile in PAGE_PROFILES.items():
        parts.extend([
            f”### {profile[‘label’]}”,
            “”,
            *[f”- {section}” for section in profile[“sections”]],
            “”,
        ])

    parts.extend([
        “## Learned typography”,
        “”,
        *[
            f”- `{font}`”
            for font in design[“frequent_fonts”]
        ],
        “”,
        “## Learned colors”,
        “”,
        *[
            f”- `{color}`”
            for color in design[“frequent_colors”]
        ],
        “”,
        “## Implementation policy”,
        “”,
        “Generated pages are drafts. Preserve and integrate existing “
        “business logic deliberately rather than replacing working “
        “application workflows with static placeholders.”,
        “”,
    ])

    return “\n”.join(parts)


# =============================================================================
# AUDIT ENGINE
# =============================================================================

def audit_repository(
    root: Path,
    max_files: int,
    max_bytes: int,
    strict: bool,
) -> tuple[dict[str, Any], dict[str, Any], list[Path]]:
    files, truncated = discover_files(root, max_files)

    design = learn_design_system(
        files,
        root,
        max_bytes,
    )

    html_files = [
        path
        for path in files
        if path.suffix.lower() in {“.html”, “.htm”}
        and path.name.lower() not in EXCLUDED_FILES
    ]

    results = []

    for path in html_files:
        try:
            info = inspect_html(path, root, max_bytes)

            page_type, reason = classify_page(
                path,
                root,
                info[“source”],
            )

            reference = find_reference(path, root)

            warnings = []

            if not info[“has_doctype”]:
                warnings.append(“Missing HTML doctype.”)

            if not info[“has_viewport”]:
                warnings.append(“Missing viewport metadata.”)

            if not info[“title”]:
                warnings.append(“Missing document title.”)

            if not info[“has_main”]:
                warnings.append(“Missing main landmark.”)

            if not info[“has_navigation”] and strict:
                warnings.append(“Missing navigation landmark.”)

            if reference is None:
                status = “NO_REFERENCE”
                warnings.append(“No applicable index.html reference.”)
            else:
                status = “REFERENCE_FOUND”

            results.append({
                “path”: info[“path”],
                “title”: info[“title”],
                “page_type”: page_type,
                “page_type_label”: PAGE_PROFILES[page_type][“label”],
                “classification_reason”: reason,
                “reference”: (
                    reference.relative_to(root).as_posix()
                    if reference else None
                ),
                “headings”: info[“headings”],
                “stylesheets”: info[“stylesheets”],
                “scripts”: info[“scripts”],
                “components”: info[“classes”][:80],
                “status”: status,
                “warnings”: warnings,
            })

        except (OSError, UnicodeError, ValueError) as exc:
            results.append({
                “path”: path.relative_to(root).as_posix(),
                “page_type”: “unknown”,
                “reference”: None,
                “status”: “SCAN_ERROR”,
                “warnings”: [str(exc)],
            })

    counts = {
        name: sum(
            item.get(“page_type”) == name
            for item in results
        )
        for name in PAGE_PROFILES
    }

    report = {
        “project”: “MedOrbits”,
        “version”: VERSION,
        “generated_at_utc”: datetime.now(timezone.utc).isoformat(),
        “repository”: str(root),
        “mode”: “audit”,
        “strict”: strict,
        “files_analyzed”: len(files),
        “html_pages_scanned”: len(results),
        “scan_truncated”: truncated,
        “page_type_counts”: counts,
        “pages_with_reference”: sum(
            item.get(“reference”) is not None
            for item in results
        ),
        “pages_without_reference”: sum(
            item.get(“status”) == “NO_REFERENCE”
            for item in results
        ),
        “pages_with_warnings”: sum(
            bool(item.get(“warnings”))
            for item in results
        ),
        “scan_errors”: sum(
            item.get(“status”) == “SCAN_ERROR”
            for item in results
        ),
        “design_learning”: {
            key: value
            for key, value in design.items()
            if key != “navigation_examples”
        },
        “results”: results,
    }

    return report, design, html_files


# =============================================================================
# AUTONOMOUS GENERATION
# =============================================================================

def generate_outputs(
    root: Path,
    report: dict[str, Any],
    design: dict[str, Any],
    html_files: list[Path],
    max_bytes: int,
    force: bool,
) -> dict[str, int]:
    generated = Counter()

    output_root = root / OUTPUT_DIR

    # 1. Generate design intelligence files.
    documents = {
        output_root / “design-system.json”: (
            json.dumps(
                design,
                indent=2,
                ensure_ascii=False,
            ) + “\n”
        ),
        output_root / “component-catalogue.md”: (
            build_component_catalog(design)
        ),
        output_root / “DESIGN-DIRECTIVE.md”: (
            build_design_directive(design)
        ),
        root / REPORT_DIR / “report.json”: (
            json.dumps(
                report,
                indent=2,
                ensure_ascii=False,
            ) + “\n”
        ),
    }

    for path, content in documents.items():
        result = write_file(
            path,
            content,
            root,
            force=force,
        )
        generated[result] += 1

    # 2. Generate a page-specific draft for each existing page.
    for item in report[“results”]:
        if item.get(“status”) == “SCAN_ERROR”:
            continue

        source_path = root / item[“path”]
        relative = Path(item[“path”])

        reference = (
            root / item[“reference”]
            if item.get(“reference”)
            else None
        )

        navigation = extract_reference_navigation(
            reference,
            root,
            max_bytes,
        )

        title = item.get(“title”) or relative.stem.replace(“-“, “ “).title()

        draft = generate_page(
            title=title,
            page_type=item[“page_type”],
            design=design,
            navigation=navigation,
            reference_path=item.get(“reference”),
        )

        destination = (
            output_root / “pages” / relative.with_suffix(“.html”)
        )

        result = write_file(
            destination,
            draft,
            root,
            force=force,
        )
        generated[result] += 1

        # Generate a page-specific implementation brief.
        profile = PAGE_PROFILES[item[“page_type”]]

        brief = [
            f”# Implementation Brief: {title}”,
            “”,
            f”- Source page: `{item[‘path’]}`”,
            f”- Page type: {profile[‘label’]}”,
            f”- Reference: `{item.get(‘reference’) or ‘Not found’}`”,
            “”,
            “## Required sections”,
            “”,
            *[f”- {section}” for section in profile[“sections”]],
            “”,
            “## Existing page information”,
            “”,
            *[
                f”- Heading: {heading}”
                for heading in item.get(“headings”, [])
            ],
            “”,
            “## Existing assets and functionality”,
            “”,
            *[
                f”- Stylesheet: `{value}`”
                for value in item.get(“stylesheets”, [])
            ],
            *[
                f”- Script: `{value}`”
                for value in item.get(“scripts”, [])
            ],
            “”,
            “Review existing application logic before promoting “
            “the generated page.”,
        ]

        brief_path = (
            output_root / “briefs” / relative.with_suffix(“.md”)
        )

        result = write_file(
            brief_path,
            “\n”.join(brief) + “\n”,
            root,
            force=force,
        )
        generated[result] += 1

    # 3. Generate missing folder index references.
    folders = sorted({
        path.parent
        for path in html_files
        if path.parent != root
    })

    for folder in folders:
        index_path = folder / “index.html”

        if index_path.exists():
            continue

        relative_folder = folder.relative_to(root)
        folder_title = relative_folder.name.replace(
            “-“, “ “
        ).replace(“_”, “ “).title()

        parent_reference = find_reference(
            folder / “__reference_probe__.html”,
            root,
        )

        navigation = extract_reference_navigation(
            parent_reference,
            root,
            max_bytes,
        )

        content = generate_folder_index(
            folder_title,
            design,
            navigation,
        )

        # Missing folder references are created in the generated
        # output tree, not silently inserted into production folders.
        destination = (
            output_root / “indexes” / relative_folder / “index.html”
        )

        result = write_file(
            destination,
            content,
            root,
            force=force,
        )
        generated[result] += 1

    return dict(generated)


# =============================================================================
# CLI
# =============================================================================

def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            “Learn MedOrbits design patterns and generate “
            “page-specific design outputs.”
        )
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=Path(__file__).resolve().parent.parent,
    )

    parser.add_argument(
        “—apply”,
        action=“store_true”,
        help=“Write audit, design system and directive outputs.”,
    )

    parser.add_argument(
        “—generate”,
        action=“store_true”,
        help=“Generate page drafts, briefs and missing index references.”,
    )

    parser.add_argument(
        “—force”,
        action=“store_true”,
        help=“Replace existing generated outputs.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Enable stricter structural audit warnings.”,
    )

    parser.add_argument(
        “—max-files”,
        type=int,
        default=DEFAULT_MAX_FILES,
    )

    parser.add_argument(
        “—max-bytes”,
        type=int,
        default=DEFAULT_MAX_BYTES,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {VERSION}”,
    )

    args = parser.parse_args()

    if args.max_files < 1:
        parser.error(“—max-files must be greater than zero.”)

    if args.max_bytes < 1024:
        parser.error(“—max-bytes must be at least 1024.”)

    if args.force and not args.generate and not args.apply:
        parser.error(“—force requires —apply or —generate.”)

    return args


# =============================================================================
# MAIN
# =============================================================================

def main() -> int:
    args = parse_args()

    root_candidate = args.root.expanduser().absolute()

    try:
        root_info = root_candidate.lstat()

        if (
            stat.S_ISLNK(root_info.st_mode)
            or not stat.S_ISDIR(root_info.st_mode)
        ):
            raise ValueError(“Repository root must be a real directory.”)

        root = root_candidate.resolve(strict=True)

        report, design, html_files = audit_repository(
            root=root,
            max_files=args.max_files,
            max_bytes=args.max_bytes,
            strict=args.strict,
        )

    except (OSError, ValueError, UnicodeError) as exc:
        print(f”ERROR: {exc}”, file=sys.stderr)
        return 2

    print(“=“ * 72)
    print(“MEDORBITS AUTONOMOUS DESIGN ENGINE”)
    print(“=“ * 72)
    print(f”Version:             {VERSION}”)
    print(f”Repository:          {root}”)
    print(f”Files analyzed:      {design[‘files_analyzed’]}”)
    print(f”HTML pages:          {report[‘html_pages_scanned’]}”)
    print(f”CSS files:           {design[‘css_files’]}”)
    print(f”JavaScript files:    {design[‘javascript_files’]}”)
    print(f”JSON files:          {design[‘json_files’]}”)
    print(f”References found:    {report[‘pages_with_reference’]}”)
    print(f”Pages without refs:  {report[‘pages_without_reference’]}”)
    print()

    print(“PAGE TYPE SUMMARY”)
    print(“-“ * 72)

    for name, count in report[“page_type_counts”].items():
        if count:
            print(f”{PAGE_PROFILES[name][‘label’]:<44} {count:>6}”)

    print()
    print(“LEARNED DESIGN SYSTEM”)
    print(“-“ * 72)

    for color in design[“frequent_colors”][:12]:
        print(f”Color: {color}”)

    for font in design[“frequent_fonts”][:8]:
        print(f”Font:  {font}”)

    print()
    print(“PAGE AUDIT”)
    print(“-“ * 72)

    for item in report[“results”]:
        if item.get(“status”) != “REFERENCE_FOUND” or item.get(“warnings”):
            print(f”\n[{item.get(‘status’)}] {item.get(‘path’)}”)
            print(f”  Type: {item.get(‘page_type’)}”)

            if item.get(“reference”):
                print(f”  Reference: {item[‘reference’]}”)

            for warning in item.get(“warnings”, []):
                print(f”  WARNING: {warning}”)

    if not args.apply and not args.generate:
        print()
        print(“AUDIT-ONLY MODE”)
        print(“No files were created or modified.”)
        print(“Use —apply to write design intelligence.”)
        print(“Use —apply —generate to generate page drafts.”)
    else:
        try:
            generated = generate_outputs(
                root=root,
                report=report,
                design=design,
                html_files=html_files,
                max_bytes=args.max_bytes,
                force=args.force,
            )

            print()
            print(“GENERATION SUMMARY”)
            print(“-“ * 72)

            for status, count in generated.items():
                print(f”{status:<15} {count:>6}”)

            print()
            print(f”Output directory: {OUTPUT_DIR}/“)
            print(f”Audit report:     {REPORT_DIR}/report.json”)

        except (OSError, ValueError, UnicodeError) as exc:
            print(
                f”ERROR: Generation failed: {exc}”,
                file=sys.stderr,
            )
            return 2

    if report[“scan_truncated”] or report[“scan_errors”]:
        print(“\nRESULT: INCOMPLETE AUDIT.”)
        return 2

    if args.strict and (
        report[“pages_without_reference”] > 0
        or report[“pages_with_warnings”] > 0
    ):
        print(“\nRESULT: STRICT AUDIT WARNINGS.”)
        return 1

    print(“\nRESULT: DESIGN AUDIT COMPLETED.”)
    return 0


if __name__ == “__main__”:
    raise SystemExit(main())