#!/usr/bin/env python3
#
# =============================================================================
# MEDORBITS GLOBAL — AUTOMATED FILE AND PAGE CREATION ENGINE
# =============================================================================
#
# File: /scripts/create-new-files.py
# Version: 3.0.0
# Policy: MO-FILES-001
#
# Runtime:
#     Python >= 3.12
#
# PURPOSE:
#     Automatically discover, create, read, update, connect, and report
#     repository files and website pages.
#
# FEATURES:
#     - Recursive repository discovery.
#     - Automatic directory and file creation.
#     - HTML, CSS, JavaScript, JSON, Markdown and text support.
#     - Read and write operations.
#     - Reference-page template discovery.
#     - Empty and incomplete file detection.
#     - Broken HTML page detection.
#     - HTML page navigation linking.
#     - Sitemap and index updates.
#     - Automatic replacement of empty generated files.
#     - JSON execution report.
#     - Batch file creation from a manifest.
#     - Dry-run mode.
#     - No external Python dependencies.
#
# USAGE:
#     python scripts/create-new-files.py
#     python scripts/create-new-files.py —scan
#     python scripts/create-new-files.py —create
#     python scripts/create-new-files.py —repair
#     python scripts/create-new-files.py —connect
#     python scripts/create-new-files.py —all
#     python scripts/create-new-files.py —manifest scripts/file-manifest.json
#     python scripts/create-new-files.py —report
#     python scripts/create-new-files.py —dry-run
#
# MANIFEST:
#     {
#       “files”: [
#         {
#           “path”: “pages/example.html”,
#           “type”: “html”,
#           “title”: “Example”,
#           “reference”: “pages/about.html”
#         }
#       ]
#     }
#
# =============================================================================

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time

from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


# =============================================================================
# 01. CONFIGURATION
# =============================================================================

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPT_DIR.parent

DEFAULT_REPORT = ROOT_DIR / “reports” / “file-creation-report.json”
DEFAULT_MANIFEST = ROOT_DIR / “scripts” / “file-manifest.json”

SUPPORTED_TYPES = {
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
    “.yml”,
    “.yaml”,
    “.svg”,
}

IGNORED_DIRECTORIES = {
    “.git”,
    “.github”,
    “.next”,
    “.nuxt”,
    “.turbo”,
    “.vercel”,
    “.netlify”,
    “node_modules”,
    “vendor”,
    “__pycache__”,
    “.venv”,
    “venv”,
    “dist”,
    “build”,
    “coverage”,
    “.cache”,
}

IGNORED_FILES = {
    “.DS_Store”,
    “Thumbs.db”,
}

PAGE_DIRECTORIES = {
    “pages”,
    “public”,
    “site”,
    “website”,
}

HTML_EXTENSIONS = {
    “.html”,
    “.htm”,
}

TEXT_ENCODING = “utf-8”


# =============================================================================
# 02. EXECUTION STATE
# =============================================================================

REPORT: dict[str, Any] = {
    “application”: “MedOrbits Global”,
    “tool”: “Automated File and Page Creation Engine”,
    “version”: “3.0.0”,
    “started_at”: None,
    “completed_at”: None,
    “duration_seconds”: 0,
    “repository”: str(ROOT_DIR),
    “summary”: {
        “scanned”: 0,
        “created”: 0,
        “updated”: 0,
        “repaired”: 0,
        “linked”: 0,
        “empty”: 0,
        “broken”: 0,
        “skipped”: 0,
        “failed”: 0,
    },
    “files”: [],
    “errors”: [],
    “warnings”: [],
}

START_TIME = 0.0
DRY_RUN = False


# =============================================================================
# 03. LOGGING
# =============================================================================

def log(message: str) -> None:
    print(f”[MedOrbits Files] {message}”)


def warn(message: str) -> None:
    REPORT[“warnings”].append(message)
    print(f”[WARNING] {message}”, file=sys.stderr)


def error(message: str) -> None:
    REPORT[“errors”].append(message)
    REPORT[“summary”][“failed”] += 1
    print(f”[ERROR] {message}”, file=sys.stderr)


def record(
    path: Path,
    action: str,
    status: str,
    details: str = “”,
) -> None:
    REPORT[“files”].append({
        “path”: relative(path),
        “action”: action,
        “status”: status,
        “details”: details,
        “timestamp”: datetime.now(timezone.utc).isoformat(),
    })


def relative(path: Path) -> str:
    try:
        return path.relative_to(ROOT_DIR).as_posix()
    except ValueError:
        return str(path)


# =============================================================================
# 04. PATH RESOLUTION
# =============================================================================

def resolve_path(value: str | Path) -> Path:
    path = Path(value)

    if not path.is_absolute():
        path = ROOT_DIR / path

    return path.resolve()


def is_repository_path(path: Path) -> bool:
    try:
        path.resolve().relative_to(ROOT_DIR)
        return True
    except ValueError:
        return False


def normalize_path(value: str) -> Path:
    path = resolve_path(value)

    if not is_repository_path(path):
        raise ValueError(
            f”Path is outside the repository: {value}”
        )

    if path == ROOT_DIR:
        raise ValueError(
            “A file path cannot be the repository root.”
        )

    return path


# =============================================================================
# 05. FILE READING
# =============================================================================

def read_text(path: Path) -> str:
    return path.read_text(
        encoding=TEXT_ENCODING,
        errors=“replace”,
    )


def read_json(path: Path) -> Any:
    return json.loads(read_text(path))


def read_file(path: Path) -> dict[str, Any]:
    if not path.exists():
        return {
            “success”: False,
            “path”: relative(path),
            “error”: “File does not exist.”,
        }

    if not path.is_file():
        return {
            “success”: False,
            “path”: relative(path),
            “error”: “Path is not a file.”,
        }

    try:
        content = read_text(path)

        return {
            “success”: True,
            “path”: relative(path),
            “content”: content,
            “size_bytes”: path.stat().st_size,
            “line_count”: len(content.splitlines()),
        }

    except OSError as exc:
        return {
            “success”: False,
            “path”: relative(path),
            “error”: str(exc),
        }


# =============================================================================
# 06. REPOSITORY DISCOVERY
# =============================================================================

def discover_files() -> list[Path]:
    discovered: list[Path] = []

    for current, directories, filenames in os.walk(
        ROOT_DIR,
        followlinks=False,
    ):
        current_path = Path(current)

        directories[:] = [
            name
            for name in directories
            if name not in IGNORED_DIRECTORIES
            and not (current_path / name).is_symlink()
        ]

        for filename in filenames:
            if filename in IGNORED_FILES:
                continue

            path = current_path / filename

            if path.is_symlink():
                continue

            if path.suffix.lower() not in SUPPORTED_TYPES:
                continue

            discovered.append(path)

    discovered.sort(
        key=lambda item: item.as_posix().lower()
    )

    REPORT[“summary”][“scanned”] = len(discovered)

    return discovered


def discover_html_pages() -> list[Path]:
    return [
        path
        for path in discover_files()
        if path.suffix.lower() in HTML_EXTENSIONS
    ]


def find_reference_pages(
    pages: list[Path],
) -> list[Path]:
    preferred = [
        “index.html”,
        “about.html”,
        “contact.html”,
        “services.html”,
        “courses.html”,
    ]

    references = []

    for name in preferred:
        matches = [
            page
            for page in pages
            if page.name.lower() == name
        ]

        references.extend(matches)

    return references


# =============================================================================
# 07. FILE TYPE DETECTION
# =============================================================================

def detect_file_type(path: Path) -> str:
    extension = path.suffix.lower()

    mapping = {
        “.html”: “html”,
        “.htm”: “html”,
        “.css”: “css”,
        “.js”: “javascript”,
        “.mjs”: “javascript”,
        “.cjs”: “javascript”,
        “.json”: “json”,
        “.md”: “markdown”,
        “.txt”: “text”,
        “.xml”: “xml”,
        “.yml”: “yaml”,
        “.yaml”: “yaml”,
        “.svg”: “svg”,
    }

    return mapping.get(extension, “text”)


# =============================================================================
# 08. REFERENCE TEMPLATE GENERATION
# =============================================================================

def html_template(
    title: str,
    reference: str = “”,
) -> str:
    title = title.strip() or “New Page”

    return f”””<!DOCTYPE html>
<html lang=“en”>
<head>
    <meta charset=“UTF-8”>
    <meta name=“viewport” content=“width=device-width, initial-scale=1.0”>
    <meta name=“theme-color” content=“#162d4a”>
    <meta name=“description” content=“{title} | MedOrbits Global”>
    <title>{title} | MedOrbits Global</title>
    <link rel=“stylesheet” href=“/assets/css/main.css”>
</head>
<body>
    <header class=“site-header” id=“site-header”>
        <a class=“site-logo” href=“/“>
            <span class=“site-logo__name”>MedOrbits</span>
            <span class=“site-logo__tagline”>Global Education & Career Guidance</span>
        </a>

        <nav class=“site-navigation” aria-label=“Main navigation”>
            <a href=“/“>Home</a>
            <a href=“/about.html”>About</a>
            <a href=“/courses.html”>Courses</a>
            <a href=“/services.html”>Services</a>
            <a href=“/contact.html”>Contact</a>
        </nav>
    </header>

    <main id=“main-content”>
        <section class=“page-hero”>
            <div class=“container”>
                <p class=“eyebrow”>MedOrbits Global</p>
                <h1>{title}</h1>
                <p class=“page-description”>
                    Explore education, admission and career guidance
                    resources from MedOrbits Global.
                </p>
            </div>
        </section>

        <section class=“page-content”>
            <div class=“container”>
                <h2>{title}</h2>
                <p>
                    This page is ready for its verified content and
                    connected resources.
                </p>
            </div>
        </section>
    </main>

    <footer class=“site-footer”>
        <div class=“container”>
            <p>&copy; {datetime.now().year} MedOrbits Global.</p>
        </div>
    </footer>

    <script src=“/assets/js/main.js” defer></script>
</body>
</html>
“””


def css_template() -> str:
    return “””/*
 * MedOrbits Global
 * Automatically generated stylesheet.
 */

:root {
    —mo-navy-900: #162d4a;
    —mo-navy-800: #203e60;
    —mo-blue-700: #315f91;
    —mo-gold-500: #c5a46d;
    —mo-champagne-100: #f6f0e5;
    —mo-sand-100: #f2ede3;
    —mo-sage-100: #e9eee8;
    —mo-text: #25354a;
    —mo-muted: #68778a;
    —mo-radius: 14px;
}

* {
    box-sizing: border-box;
}

html {
    scroll-behavior: smooth;
}

body {
    margin: 0;
    color: var(—mo-text);
    background: var(—mo-sand-100);
    font-family: Inter, system-ui, sans-serif;
    line-height: 1.6;
}

.container {
    width: min(1180px, calc(100% - 40px));
    margin-inline: auto;
}

.site-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px;
    padding: 18px max(20px, calc((100% - 1180px) / 2));
    background: var(—mo-navy-900);
    color: #f6f0e5;
}

.site-logo {
    display: grid;
    color: inherit;
    text-decoration: none;
}

.site-navigation {
    display: flex;
    flex-wrap: wrap;
    gap: 18px;
}

.site-navigation a {
    color: inherit;
    text-decoration: none;
}

.page-hero {
    padding: 72px 0;
    background: var(—mo-champagne-100);
}

.page-content {
    padding: 48px 0;
}

.site-footer {
    padding: 28px 0;
    background: var(—mo-navy-900);
    color: #f6f0e5;
}

@media (max-width: 700px) {
    .site-header {
        align-items: flex-start;
        flex-direction: column;
    }

    .site-navigation {
        gap: 12px;
    }

    .page-hero {
        padding: 44px 0;
    }
}
“””


def javascript_template() -> str:
    return “””/**
 * MedOrbits Global
 * Automatically generated JavaScript entry point.
 */

‘use strict’;

document.addEventListener(‘DOMContentLoaded’, () => {
    document.documentElement.classList.add(‘mo-ready’);
});
“””


def json_template() -> str:
    return json.dumps(
        {
            “schemaVersion”: “1.0.0”,
            “generatedBy”: “MedOrbits File Creation Engine”,
            “generatedAt”: datetime.now(timezone.utc).isoformat(),
            “data”: [],
        },
        indent=2,
        ensure_ascii=False,
    ) + “\n”


def markdown_template(title: str) -> str:
    return f”””# {title}

## Overview

MedOrbits Global resource.

## Content

Add verified information here.

## Related resources

- [Home](/)
- [About](/about.html)
“””


def generate_template(
    path: Path,
    title: str | None = None,
    reference: Path | None = None,
) -> str:
    file_type = detect_file_type(path)

    if reference and reference.is_file():
        if file_type == “html”:
            source = read_text(reference)

            source = re.sub(
                r”<title>.*?</title>”,
                f”<title>{title or path.stem}</title>”,
                source,
                count=1,
                flags=re.IGNORECASE | re.DOTALL,
            )

            return source

        return read_text(reference)

    if file_type == “html”:
        return html_template(
            title or path.stem.replace(“-“, “ “).title(),
        )

    if file_type == “css”:
        return css_template()

    if file_type == “javascript”:
        return javascript_template()

    if file_type == “json”:
        return json_template()

    if file_type == “markdown”:
        return markdown_template(
            title or path.stem.replace(“-“, “ “).title(),
        )

    if file_type == “xml”:
        return ‘<?xml version=“1.0” encoding=“UTF-8”?>\n’

    if file_type == “yaml”:
        return “# MedOrbits Global configuration\n”

    if file_type == “svg”:
        return (
            ‘<svg xmlns=“http://www.w3.org/2000/svg” ‘
            ‘viewBox=“0 0 100 100”></svg>\n’
        )

    return “”


# =============================================================================
# 09. AUTOMATIC FILE CREATION
# =============================================================================

def create_file(
    path: Path,
    content: str,
    overwrite: bool = False,
) -> bool:
    path = normalize_path(str(path))

    if path.exists() and not overwrite:
        REPORT[“summary”][“skipped”] += 1

        record(
            path,
            “create”,
            “skipped”,
            “File already exists.”,
        )

        return False

    if DRY_RUN:
        record(
            path,
            “create”,
            “dry-run”,
        )

        return True

    path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    path.write_text(
        content,
        encoding=TEXT_ENCODING,
        newline=“\n”,
    )

    REPORT[“summary”][“created”] += 1

    record(
        path,
        “create”,
        “created”,
    )

    return True


def create_from_manifest(
    manifest_path: Path,
) -> None:
    if not manifest_path.is_file():
        warn(
            f”Manifest not found: {relative(manifest_path)}”
        )
        return

    try:
        manifest = read_json(manifest_path)
    except (OSError, json.JSONDecodeError) as exc:
        error(f”Invalid manifest: {exc}”)
        return

    entries = manifest.get(“files”, [])

    if not isinstance(entries, list):
        error(‘Manifest “files” must be a list.’)
        return

    pages = discover_html_pages()
    references = find_reference_pages(pages)

    default_reference = references[0] if references else None

    for entry in entries:
        if not isinstance(entry, dict):
            warn(“Invalid manifest entry skipped.”)
            continue

        relative_path = entry.get(“path”)

        if not isinstance(relative_path, str) or not relative_path.strip():
            warn(“Manifest entry without a valid path skipped.”)
            continue

        try:
            target = normalize_path(relative_path)

            reference_value = entry.get(“reference”)
            reference = (
                normalize_path(reference_value)
                if reference_value
                else default_reference
            )

            title = entry.get(“title”) or target.stem.replace(
                “-“, “ “
            ).title()

            content = generate_template(
                target,
                title=title,
                reference=reference,
            )

            create_file(
                target,
                content,
                overwrite=bool(entry.get(“overwrite”, False)),
            )

        except (ValueError, OSError) as exc:
            error(
                f”Cannot create {relative_path}: {exc}”
            )


# =============================================================================
# 10. EMPTY AND BROKEN FILE DETECTION
# =============================================================================

def is_empty_file(path: Path) -> bool:
    try:
        return path.stat().st_size == 0
    except OSError:
        return False


def is_broken_html(path: Path) -> bool:
    try:
        content = read_text(path).strip()
    except OSError:
        return True

    if not content:
        return True

    required_patterns = (
        r”<!doctype\s+html”,
        r”<html\b”,
        r”<head\b”,
        r”<body\b”,
    )

    return not all(
        re.search(pattern, content, re.IGNORECASE)
        for pattern in required_patterns
    )


def scan_file_health(
    files: list[Path],
) -> list[Path]:
    repair_candidates = []

    for path in files:
        empty = is_empty_file(path)

        broken = (
            path.suffix.lower() in HTML_EXTENSIONS
            and not empty
            and is_broken_html(path)
        )

        if empty:
            REPORT[“summary”][“empty”] += 1

        if broken:
            REPORT[“summary”][“broken”] += 1

        if empty or broken:
            repair_candidates.append(path)

            record(
                path,
                “inspect”,
                “empty” if empty else “broken”,
            )

    return repair_candidates


# =============================================================================
# 11. AUTOMATIC REPAIR
# =============================================================================

def repair_files(
    candidates: list[Path],
    pages: list[Path],
) -> None:
    references = find_reference_pages(pages)

    reference = references[0] if references else None

    for path in candidates:
        try:
            title = path.stem.replace(
                “-“, “ “
            ).replace(“_”, “ “).title()

            content = generate_template(
                path,
                title=title,
                reference=reference if path.suffix.lower() in HTML_EXTENSIONS else None,
            )

            if DRY_RUN:
                record(
                    path,
                    “repair”,
                    “dry-run”,
                )
                continue

            path.write_text(
                content,
                encoding=TEXT_ENCODING,
                newline=“\n”,
            )

            REPORT[“summary”][“repaired”] += 1

            record(
                path,
                “repair”,
                “repaired”,
            )

        except (OSError, ValueError) as exc:
            error(
                f”Repair failed for {relative(path)}: {exc}”
            )


# =============================================================================
# 12. HTML LINK GENERATION
# =============================================================================

def html_escape(value: str) -> str:
    return (
        value.replace(“&”, “&amp;”)
        .replace(‘”’, “&quot;”)
        .replace(“<“, “&lt;”)
        .replace(“>”, “&gt;”)
    )


def page_url(page: Path) -> str:
    return “/“ + page.relative_to(ROOT_DIR).as_posix()


def extract_page_title(page: Path) -> str:
    try:
        content = read_text(page)
    except OSError:
        return page.stem.replace(“-“, “ “).title()

    match = re.search(
        r”<title[^>]*>(.*?)</title>”,
        content,
        re.IGNORECASE | re.DOTALL,
    )

    if match:
        title = re.sub(
            r”\s+”,
            “ “,
            match.group(1),
        ).strip()

        return title or page.stem.title()

    heading = re.search(
        r”<h1[^>]*>(.*?)</h1>”,
        content,
        re.IGNORECASE | re.DOTALL,
    )

    if heading:
        return re.sub(
            r”<[^>]+>”,
            “”,
            heading.group(1),
        ).strip()

    return page.stem.replace(“-“, “ “).title()


def navigation_markup(
    pages: list[Path],
    current_page: Path,
) -> str:
    links = []

    for page in pages:
        if page.resolve() == current_page.resolve():
            continue

        title = html_escape(extract_page_title(page))
        url = html_escape(page_url(page))

        links.append(
            f’<a href=“{url}”>{title}</a>’
        )

    if not links:
        return “”

    return (
        ‘<nav class=“mo-generated-navigation” ‘
        ‘aria-label=“Related pages”>\n’
        + “\n”.join(f”    {item}” for item in links)
        + “\n</nav>”
    )


def connect_page(
    page: Path,
    pages: list[Path],
) -> bool:
    if not page.is_file():
        return False

    try:
        content = read_text(page)
    except OSError as exc:
        error(
            f”Cannot read {relative(page)}: {exc}”
        )
        return False

    marker = “mo-generated-navigation”

    if marker in content:
        return False

    navigation = navigation_markup(
        pages,
        page,
    )

    if not navigation:
        return False

    footer_match = re.search(
        r”</footer\s*>”,
        content,
        re.IGNORECASE,
    )

    if footer_match:
        insertion = footer_match.start()
    else:
        body_match = re.search(
            r”</body\s*>”,
            content,
            re.IGNORECASE,
        )

        if not body_match:
            return False

        insertion = body_match.start()

    updated = (
        content[:insertion]
        + “\n”
        + navigation
        + “\n”
        + content[insertion:]
    )

    if DRY_RUN:
        record(
            page,
            “connect”,
            “dry-run”,
        )
        return True

    page.write_text(
        updated,
        encoding=TEXT_ENCODING,
        newline=“\n”,
    )

    REPORT[“summary”][“linked”] += 1

    record(
        page,
        “connect”,
        “linked”,
    )

    return True


def connect_pages(
    pages: list[Path],
) -> None:
    for page in pages:
        connect_page(
            page,
            pages,
        )


# =============================================================================
# 13. SITEMAP GENERATION
# =============================================================================

def update_sitemap(
    pages: list[Path],
) -> None:
    sitemap = ROOT_DIR / “sitemap.xml”

    urls = []

    for page in pages:
        location = page_url(page)

        urls.append(
            “    <url>\n”
            f”        <loc>https://medorbits.in{location}</loc>\n”
            “    </url>”
        )

    content = (
        ‘<?xml version=“1.0” encoding=“UTF-8”?>\n’
        ‘<urlset xmlns=“http://www.sitemaps.org/schemas/sitemap/0.9”>\n’
        + “\n”.join(urls)
        + “\n</urlset>\n”
    )

    try:
        existing = read_text(sitemap) if sitemap.exists() else “”

        if existing == content:
            return

        if DRY_RUN:
            record(
                sitemap,
                “sitemap”,
                “dry-run”,
            )
            return

        sitemap.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        sitemap.write_text(
            content,
            encoding=TEXT_ENCODING,
            newline=“\n”,
        )

        REPORT[“summary”][“updated”] += 1

        record(
            sitemap,
            “sitemap”,
            “updated”,
        )

    except OSError as exc:
        error(
            f”Sitemap update failed: {exc}”
        )


# =============================================================================
# 14. INDEX GENERATION
# =============================================================================

def update_page_index(
    pages: list[Path],
) -> None:
    index_path = ROOT_DIR / “data” / “page-index.json”

    page_records = []

    for page in pages:
        page_records.append({
            “title”: extract_page_title(page),
            “path”: relative(page),
            “url”: page_url(page),
            “extension”: page.suffix.lower(),
            “type”: “html”,
        })

    index_data = {
        “schemaVersion”: “1.0.0”,
        “application”: “MedOrbits Global”,
        “generatedAt”: datetime.now(timezone.utc).isoformat(),
        “total”: len(page_records),
        “pages”: page_records,
    }

    content = json.dumps(
        index_data,
        indent=2,
        ensure_ascii=False,
    ) + “\n”

    try:
        existing = read_text(index_path) if index_path.exists() else “”

        if existing == content:
            return

        if DRY_RUN:
            record(
                index_path,
                “index”,
                “dry-run”,
            )
            return

        index_path.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        index_path.write_text(
            content,
            encoding=TEXT_ENCODING,
            newline=“\n”,
        )

        REPORT[“summary”][“updated”] += 1

        record(
            index_path,
            “index”,
            “updated”,
        )

    except OSError as exc:
        error(
            f”Page index update failed: {exc}”
        )


# =============================================================================
# 15. REPORT OUTPUT
# =============================================================================

def write_report(
    output_path: Path = DEFAULT_REPORT,
) -> None:
    REPORT[“completed_at”] = datetime.now(
        timezone.utc
    ).isoformat()

    REPORT[“duration_seconds”] = round(
        time.monotonic() - START_TIME,
        3,
    )

    if DRY_RUN:
        return

    try:
        output_path = normalize_path(str(output_path))

        output_path.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        temporary = output_path.with_suffix(
            output_path.suffix + “.tmp”
        )

        temporary.write_text(
            json.dumps(
                REPORT,
                indent=2,
                ensure_ascii=False,
            ) + “\n”,
            encoding=TEXT_ENCODING,
        )

        temporary.replace(output_path)

        log(
            f”Report written: {relative(output_path)}”
        )

    except (OSError, ValueError) as exc:
        error(
            f”Report writing failed: {exc}”
        )


def print_summary() -> None:
    log(“=“ * 60)
    log(“MEDORBITS FILE CREATION SUMMARY”)
    log(“=“ * 60)

    for key, value in REPORT[“summary”].items():
        log(f”{key.replace(‘_’, ‘ ‘).title()}: {value}”)

    log(f”Warnings: {len(REPORT[‘warnings’])}”)
    log(f”Errors: {len(REPORT[‘errors’])}”)

    if DRY_RUN:
        log(“Dry run completed. No files were written.”)


# =============================================================================
# 16. PIPELINE
# =============================================================================

def execute_pipeline(
    scan: bool = False,
    create: bool = False,
    repair: bool = False,
    connect: bool = False,
    all_operations: bool = False,
    manifest: Path | None = None,
) -> None:
    log(“Starting repository discovery.”)

    files = discover_files()
    pages = [
        path
        for path in files
        if path.suffix.lower() in HTML_EXTENSIONS
    ]

    if scan or all_operations:
        log(
            f”Discovered {len(files)} supported files.”
        )

        candidates = scan_file_health(files)

        if not repair and not all_operations:
            for path in candidates:
                log(
                    f”Needs attention: {relative(path)}”
                )

    if create or all_operations:
        log(“Creating files from manifest.”)

        create_from_manifest(
            manifest or DEFAULT_MANIFEST
        )

    if repair or all_operations:
        log(“Repairing empty and broken files.”)

        candidates = scan_file_health(files)

        repair_files(
            candidates,
            pages,
        )

    if connect or all_operations:
        log(“Connecting website pages.”)

        pages = discover_html_pages()

        connect_pages(pages)

        update_sitemap(pages)

        update_page_index(pages)


# =============================================================================
# 17. COMMAND LINE
# =============================================================================

def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            “MedOrbits automated repository file and page creation engine.”
        )
    )

    parser.add_argument(
        “—scan”,
        action=“store_true”,
        help=“Scan repository files and detect empty or broken pages.”,
    )

    parser.add_argument(
        “—create”,
        action=“store_true”,
        help=“Create files declared in the manifest.”,
    )

    parser.add_argument(
        “—repair”,
        action=“store_true”,
        help=“Replace empty and structurally broken HTML pages.”,
    )

    parser.add_argument(
        “—connect”,
        action=“store_true”,
        help=“Connect pages and update sitemap and page index.”,
    )

    parser.add_argument(
        “—all”,
        action=“store_true”,
        help=“Run the complete discovery, creation, repair and linking pipeline.”,
    )

    parser.add_argument(
        “—manifest”,
        type=Path,
        default=DEFAULT_MANIFEST,
        help=“File creation manifest.”,
    )

    parser.add_argument(
        “—report”,
        action=“store_true”,
        help=“Print the complete JSON report.”,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Show planned operations without writing files.”,
    )

    return parser.parse_args()


# =============================================================================
# 18. MAIN
# =============================================================================

def main() -> int:
    global START_TIME, DRY_RUN

    START_TIME = time.monotonic()

    REPORT[“started_at”] = datetime.now(
        timezone.utc
    ).isoformat()

    args = parse_arguments()

    DRY_RUN = args.dry_run

    try:
        if not any((
            args.scan,
            args.create,
            args.repair,
            args.connect,
            args.all,
            args.report,
        )):
            args.all = True

        execute_pipeline(
            scan=args.scan,
            create=args.create,
            repair=args.repair,
            connect=args.connect,
            all_operations=args.all,
            manifest=args.manifest,
        )

        REPORT[“completed_at”] = datetime.now(
            timezone.utc
        ).isoformat()

        REPORT[“duration_seconds”] = round(
            time.monotonic() - START_TIME,
            3,
        )

        print_summary()

        if args.report:
            print(
                json.dumps(
                    REPORT,
                    indent=2,
                    ensure_ascii=False,
                )
            )

        write_report()

        return 1 if REPORT[“errors”] else 0

    except KeyboardInterrupt:
        error(“Operation interrupted.”)
        write_report()
        return 130

    except Exception as exc:
        error(
            f”Unexpected execution failure: {exc}”
        )

        write_report()

        return 1


if __name__ == “__main__”:
    raise SystemExit(main())


# =============================================================================
# END OF MEDORBITS AUTOMATED FILE AND PAGE CREATION ENGINE
# =============================================================================
