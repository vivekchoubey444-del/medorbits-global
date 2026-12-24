#!/usr/bin/env python3
"""
MedOrbits HTML Page Connector
Version: 2.0.0

Purpose:
    Discover HTML pages and local resources.
    Extract HTML, CSS and JavaScript dependencies.
    Resolve local references safely within the repository.
    Detect missing references, invalid paths and orphaned resources.
    Identify shared resources and navigation cycles.
    Validate HTML fragments.
    Generate structured JSON, CSV and Markdown reports.
    Generate a non-destructive repair plan.

Safety:
    - Read-only source analysis.
    - No automatic source-file modification.
    - No deployment operations.
    - No Git operations.
    - No execution of discovered JavaScript.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import logging
import os
import re
import sys
import time

from collections import Counter, defaultdict
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlsplit


SCRIPT_NAME = "MedOrbits HTML Page Connector"
SCRIPT_VERSION = "2.0.0"

OUTPUT_DIRECTORY = Path(
    "python/scripts/automation/html-page-connector"
)

INDEX_FILE = "html_dependency_index.json"
BROKEN_FILE = "broken_references.json"
SHARED_FILE = "shared_resources.json"
ORPHANED_FILE = "orphaned_resources.json"
REPORT_FILE = "connector_report.md"
CSV_FILE = "connector_report.csv"
REPAIR_PLAN_FILE = "repair_plan.json"

LOG_FORMAT = "%(asctime)s | %(levelname)s | %(message)s"

EXCLUDED_DIRECTORIES = {
    ".git",
    ".github",
    ".venv",
    "venv",
    "node_modules",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".idea",
    ".vscode",
    "dist",
    "build",
    "coverage",
    ".next",
    ".nuxt",
    ".automation",
}

EXCLUDED_FILENAMES = {
    ".env",
    ".env.local",
    ".env.production",
    "id_rsa",
    "id_ed25519",
}

HTML_EXTENSIONS = {".html", ".htm"}

RESOURCE_EXTENSIONS = {
    ".css",
    ".js",
    ".mjs",
    ".cjs",
    ".json",
    ".svg",
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
    ".gif",
    ".ico",
    ".woff",
    ".woff2",
    ".ttf",
    ".otf",
    ".eot",
    ".mp4",
    ".webm",
    ".mp3",
    ".wav",
    ".pdf",
    ".avif",
}

ORPHAN_RESOURCE_EXTENSIONS = {
    ".css",
    ".js",
    ".mjs",
    ".cjs",
    ".svg",
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
    ".gif",
    ".ico",
    ".woff",
    ".woff2",
    ".ttf",
    ".otf",
    ".eot",
    ".mp4",
    ".webm",
    ".mp3",
    ".wav",
    ".avif",
}

EXTERNAL_SCHEMES = {
    "http",
    "https",
    "mailto",
    "tel",
    "data",
    "javascript",
    "blob",
    "ftp",
    "sms",
}

CSS_URL_PATTERN = re.compile(
    r"""url\(\s*(['"]?)(.*?)\1\s*\)""",
    re.IGNORECASE,
)

CSS_IMPORT_PATTERN = re.compile(
    r"""@import\s+(?:url\()?['"]([^'"]+)['"]""",
    re.IGNORECASE,
)

JS_IMPORT_PATTERNS = [
    re.compile(
        r"""(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]"""
    ),
    re.compile(
        r"""import\(\s*['"]([^'"]+)['"]\s*\)"""
    ),
    re.compile(
        r"""require\(\s*['"]([^'"]+)['"]\s*\)"""
    ),
]

MAX_REPORT_ENTRIES = 10000


# ---------------------------------------------------------------------
# Data models
# ---------------------------------------------------------------------

@dataclass
class ResourceReference:
    source_page: str
    original_reference: str
    resolved_path: str | None
    reference_type: str
    line: int | None = None
    exists: bool = False
    external: bool = False
    fragment: str | None = None
    query: str | None = None
    reason: str | None = None


@dataclass
class HTMLPage:
    path: str
    is_index: bool
    title: str | None
    references: list[ResourceReference] = field(default_factory=list)
    sha256: str | None = None
    size: int = 0


@dataclass
class ConnectorIssue:
    severity: str
    code: str
    page: str | None
    reference: str | None
    message: str


@dataclass
class ConnectorResult:
    repository: str
    generated_at: str
    scanned_files: int
    discovered_pages: int
    total_references: int
    valid_references: int
    broken_references: int
    external_references: int
    shared_resources: int
    orphaned_resources: int
    issues: list[ConnectorIssue] = field(default_factory=list)


# ---------------------------------------------------------------------
# Logging and utilities
# ---------------------------------------------------------------------

def configure_logging(verbose: bool = False) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format=LOG_FORMAT,
    )


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open("rb") as file:
        for chunk in iter(lambda: file.read(1024 * 1024), b""):
            digest.update(chunk)

    return digest.hexdigest()


def write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)

    temporary = path.with_suffix(path.suffix + ".tmp")

    with temporary.open("w", encoding="utf-8", newline="\n") as file:
        json.dump(
            data,
            file,
            indent=2,
            ensure_ascii=False,
            default=str,
        )
        file.write("\n")

    os.replace(temporary, path)


def write_csv(path: Path, rows: list[dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)

    temporary = path.with_suffix(path.suffix + ".tmp")

    fieldnames = [
        "severity",
        "code",
        "page",
        "reference",
        "message",
    ]

    with temporary.open(
        "w",
        encoding="utf-8",
        newline="",
    ) as file:
        writer = csv.DictWriter(
            file,
            fieldnames=fieldnames,
            extrasaction="ignore",
        )

        writer.writeheader()
        writer.writerows(rows)

    os.replace(temporary, path)


def ensure_output_directory(root: Path) -> Path:
    output = root / OUTPUT_DIRECTORY
    output.mkdir(parents=True, exist_ok=True)
    return output


def discover_repository(start: Path) -> Path:
    current = start.resolve()

    if current.is_file():
        current = current.parent

    for candidate in [current, *current.parents]:
        if (candidate / ".git").exists():
            return candidate

    return current


def safe_relative_path(path: Path, root: Path) -> str:
    return path.resolve().relative_to(root.resolve()).as_posix()


def should_exclude(path: Path, root: Path) -> bool:
    try:
        relative = path.relative_to(root)
    except ValueError:
        return True

    if any(part in EXCLUDED_DIRECTORIES for part in relative.parts):
        return True

    if path.name in EXCLUDED_FILENAMES:
        return True

    if path.is_symlink():
        return True

    return False


# ---------------------------------------------------------------------
# HTML parser
# ---------------------------------------------------------------------

class HTMLReferenceParser(HTMLParser):
    """
    Extract local HTML resource and navigation references.

    This parser performs static extraction only. It does not execute
    scripts, stylesheets or embedded content.
    """

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)

        self.references: list[tuple[str, str, int]] = []
        self.title_parts: list[str] = []
        self.inside_title = False

    def add_reference(
        self,
        value: str | None,
        reference_type: str,
    ) -> None:
        if not value:
            return

        value = value.strip()

        if not value:
            return

        self.references.append(
            (value, reference_type, self.getpos()[0])
        )

    def handle_starttag(
        self,
        tag: str,
        attrs: list[tuple[str, str | None]],
    ) -> None:
        attributes = dict(attrs)
        tag = tag.lower()

        if tag == "title":
            self.inside_title = True

        if tag == "script":
            self.add_reference(
                attributes.get("src"),
                "script",
            )

        if tag == "link":
            self.add_reference(
                attributes.get("href"),
                "link",
            )

        if tag == "a":
            self.add_reference(
                attributes.get("href"),
                "navigation",
            )

        if tag in {
            "img",
            "source",
            "video",
            "audio",
            "iframe",
            "embed",
        }:
            self.add_reference(
                attributes.get("src"),
                "media",
            )

        if tag == "video":
            self.add_reference(
                attributes.get("poster"),
                "poster",
            )

        if tag == "object":
            self.add_reference(
                attributes.get("data"),
                "object",
            )

        if tag == "track":
            self.add_reference(
                attributes.get("src"),
                "track",
            )

        if tag == "form":
            self.add_reference(
                attributes.get("action"),
                "form",
            )

        if tag == "img":
            self.add_reference(
                attributes.get("srcset"),
                "srcset",
            )

        if tag == "source":
            self.add_reference(
                attributes.get("srcset"),
                "srcset",
            )

        style = attributes.get("style")

        if style:
            for match in CSS_URL_PATTERN.finditer(style):
                self.add_reference(
                    match.group(2),
                    "inline-style",
                )

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() == "title":
            self.inside_title = False

    def handle_data(self, data: str) -> None:
        if self.inside_title:
            self.title_parts.append(data.strip())

    @property
    def title(self) -> str | None:
        value = " ".join(
            part for part in self.title_parts if part
        )

        return value or None


def parse_html_file(path: Path) -> HTMLReferenceParser:
    parser = HTMLReferenceParser()

    content = path.read_text(
        encoding="utf-8",
        errors="replace",
    )

    parser.feed(content)
    parser.close()

    return parser


# ---------------------------------------------------------------------
# Reference resolution
# ---------------------------------------------------------------------

def is_external_reference(value: str) -> bool:
    parsed = urlsplit(value)

    if parsed.scheme.lower() in EXTERNAL_SCHEMES:
        return True

    if parsed.netloc:
        return True

    return False


def resolve_reference(
    source_file: Path,
    reference: str,
    root: Path,
    reference_type: str,
    line: int | None = None,
) -> ResourceReference:
    original = reference.strip()

    parsed = urlsplit(original)

    if is_external_reference(original):
        return ResourceReference(
            source_page=safe_relative_path(source_file, root),
            original_reference=original,
            resolved_path=None,
            reference_type=reference_type,
            line=line,
            exists=True,
            external=True,
            fragment=parsed.fragment or None,
            query=parsed.query or None,
        )

    decoded_path = unquote(parsed.path)

    if not decoded_path:
        target = source_file
    elif decoded_path.startswith("/"):
        target = root / decoded_path.lstrip("/")
    else:
        target = source_file.parent / decoded_path

    try:
        resolved = target.resolve(strict=False)
        resolved_relative = resolved.relative_to(root.resolve())
    except (ValueError, OSError, RuntimeError):
        return ResourceReference(
            source_page=safe_relative_path(source_file, root),
            original_reference=original,
            resolved_path=None,
            reference_type=reference_type,
            line=line,
            exists=False,
            external=False,
            fragment=parsed.fragment or None,
            query=parsed.query or None,
            reason="Reference escapes repository root.",
        )

    exists = resolved.exists() and resolved.is_file()

    reason = None

    if not exists:
        reason = "Local target does not exist."

    return ResourceReference(
        source_page=safe_relative_path(source_file, root),
        original_reference=original,
        resolved_path=resolved_relative.as_posix(),
        reference_type=reference_type,
        line=line,
        exists=exists,
        external=False,
        fragment=parsed.fragment or None,
        query=parsed.query or None,
        reason=reason,
    )


# ---------------------------------------------------------------------
# File discovery
# ---------------------------------------------------------------------

def discover_files(root: Path) -> list[Path]:
    discovered: list[Path] = []

    for directory, dirs, filenames in os.walk(
        root,
        followlinks=False,
    ):
        current = Path(directory)

        dirs[:] = [
            name
            for name in dirs
            if not should_exclude(current / name, root)
        ]

        for filename in filenames:
            path = current / filename

            if should_exclude(path, root):
                continue

            if not path.is_file():
                continue

            discovered.append(path)

    return sorted(discovered)


def discover_html_pages(files: list[Path]) -> list[Path]:
    return [
        path
        for path in files
        if path.suffix.lower() in HTML_EXTENSIONS
    ]


# ---------------------------------------------------------------------
# CSS and JavaScript dependency extraction
# ---------------------------------------------------------------------

def extract_css_references(
    path: Path,
    root: Path,
) -> list[ResourceReference]:
    references: list[ResourceReference] = []

    content = path.read_text(
        encoding="utf-8",
        errors="replace",
    )

    matches: dict[tuple[str, str], int] = {}

    for match in CSS_URL_PATTERN.finditer(content):
        value = match.group(2).strip()

        if value:
            line = content.count("\n", 0, match.start()) + 1
            matches[(value, "css-url")] = line

    for match in CSS_IMPORT_PATTERN.finditer(content):
        value = match.group(1).strip()

        if value:
            line = content.count("\n", 0, match.start()) + 1
            matches[(value, "css-import")] = line

    for (value, reference_type), line in matches.items():
        references.append(
            resolve_reference(
                path,
                value,
                root,
                reference_type,
                line,
            )
        )

    return references


def extract_js_references(
    path: Path,
    root: Path,
) -> list[ResourceReference]:
    references: list[ResourceReference] = []

    content = path.read_text(
        encoding="utf-8",
        errors="replace",
    )

    seen: set[str] = set()

    for pattern in JS_IMPORT_PATTERNS:
        for match in pattern.finditer(content):
            value = match.group(1).strip()

            if not value or value in seen:
                continue

            seen.add(value)

            # Bare package imports are not local filesystem paths.
            if not value.startswith((".", "/")):
                continue

            line = content.count("\n", 0, match.start()) + 1

            references.append(
                resolve_reference(
                    path,
                    value,
                    root,
                    "javascript-import",
                    line,
                )
            )

    return references


# ---------------------------------------------------------------------
# HTML and resource scanning
# ---------------------------------------------------------------------

def scan_html_pages(
    pages: list[Path],
    root: Path,
) -> list[HTMLPage]:
    results: list[HTMLPage] = []

    for page_path in pages:
        try:
            parser = parse_html_file(page_path)

            references = [
                resolve_reference(
                    page_path,
                    value,
                    root,
                    reference_type,
                    line,
                )
                for value, reference_type, line
                in parser.references
            ]

            results.append(
                HTMLPage(
                    path=safe_relative_path(page_path, root),
                    is_index=page_path.name.lower() == "index.html",
                    title=parser.title,
                    references=references,
                    sha256=sha256_file(page_path),
                    size=page_path.stat().st_size,
                )
            )

        except (OSError, UnicodeError) as error:
            logging.exception(
                "Could not scan HTML page: %s",
                page_path,
            )

    return results


def scan_css_and_js(
    files: list[Path],
    root: Path,
) -> list[ResourceReference]:
    references: list[ResourceReference] = []

    for path in files:
        suffix = path.suffix.lower()

        try:
            if suffix == ".css":
                references.extend(
                    extract_css_references(path, root)
                )

            elif suffix in {".js", ".mjs", ".cjs"}:
                references.extend(
                    extract_js_references(path, root)
                )

        except (OSError, UnicodeError):
            logging.exception(
                "Could not scan resource: %s",
                path,
            )

    return references


# ---------------------------------------------------------------------
# Fragment validation
# ---------------------------------------------------------------------

def extract_html_fragments(path: Path) -> set[str]:
    content = path.read_text(
        encoding="utf-8",
        errors="replace",
    )

    fragments = set()

    for match in re.finditer(
        r"""(?:id|name)\s*=\s*(['"])(.*?)\1""",
        content,
        re.IGNORECASE,
    ):
        fragments.add(match.group(2))

    return fragments


def validate_fragments(
    references: list[ResourceReference],
    root: Path,
) -> list[ConnectorIssue]:
    issues: list[ConnectorIssue] = []

    cache: dict[str, set[str]] = {}

    for reference in references:
        if reference.external:
            continue

        if not reference.exists:
            continue

        if not reference.fragment:
            continue

        if not reference.resolved_path:
            continue

        target = root / reference.resolved_path

        if target.suffix.lower() not in HTML_EXTENSIONS:
            continue

        relative = reference.resolved_path

        try:
            if relative not in cache:
                cache[relative] = extract_html_fragments(target)

            if reference.fragment not in cache[relative]:
                issues.append(
                    ConnectorIssue(
                        severity="warning",
                        code="INVALID_FRAGMENT",
                        page=reference.source_page,
                        reference=reference.original_reference,
                        message=(
                            "The referenced HTML fragment was not "
                            "found in the target document."
                        ),
                    )
                )

        except OSError:
            continue

    return issues


# ---------------------------------------------------------------------
# Dependency analysis
# ---------------------------------------------------------------------

def build_resource_usage(
    references: list[ResourceReference],
) -> dict[str, list[str]]:
    usage: dict[str, set[str]] = defaultdict(set)

    for reference in references:
        if reference.external or not reference.exists:
            continue

        if not reference.resolved_path:
            continue

        usage[reference.resolved_path].add(
            reference.source_page
        )

    return {
        resource: sorted(pages)
        for resource, pages in usage.items()
    }


def detect_shared_resources(
    usage: dict[str, list[str]],
) -> list[dict[str, Any]]:
    shared = []

    for resource, pages in usage.items():
        if len(pages) > 1:
            shared.append(
                {
                    "resource": resource,
                    "usage_count": len(pages),
                    "used_by": pages,
                }
            )

    return sorted(
        shared,
        key=lambda item: (
            -item["usage_count"],
            item["resource"],
        ),
    )


def detect_orphaned_resources(
    files: list[Path],
    references: list[ResourceReference],
    root: Path,
) -> list[str]:
    referenced = {
        reference.resolved_path
        for reference in references
        if (
            not reference.external
            and reference.exists
            and reference.resolved_path
        )
    }

    orphaned = []

    for path in files:
        if path.suffix.lower() not in ORPHAN_RESOURCE_EXTENSIONS:
            continue

        relative = safe_relative_path(path, root)

        if relative not in referenced:
            orphaned.append(relative)

    return sorted(orphaned)


def build_navigation_graph(
    pages: list[HTMLPage],
) -> dict[str, set[str]]:
    known_pages = {
        page.path
        for page in pages
    }

    graph: dict[str, set[str]] = defaultdict(set)

    for page in pages:
        for reference in page.references:
            if reference.reference_type != "navigation":
                continue

            if not reference.exists:
                continue

            if not reference.resolved_path:
                continue

            if reference.resolved_path not in known_pages:
                continue

            if reference.resolved_path != page.path:
                graph[page.path].add(
                    reference.resolved_path
                )

    return graph


def detect_navigation_cycles(
    graph: dict[str, set[str]],
) -> list[list[str]]:
    cycles: list[list[str]] = []
    visited: set[str] = set()
    active: list[str] = []
    active_set: set[str] = set()

    def normalize_cycle(cycle: list[str]) -> tuple[str, ...]:
        if not cycle:
            return ()

        rotations = [
            tuple(cycle[index:] + cycle[:index])
            for index in range(len(cycle))
        ]

        return min(rotations)

    known_cycles: set[tuple[str, ...]] = set()

    def visit(node: str) -> None:
        visited.add(node)
        active.append(node)
        active_set.add(node)

        for neighbour in graph.get(node, set()):
            if neighbour in active_set:
                start = active.index(neighbour)
                cycle = active[start:] + [neighbour]

                normalized = normalize_cycle(cycle[:-1])

                if normalized not in known_cycles:
                    known_cycles.add(normalized)
                    cycles.append(cycle)

            elif neighbour not in visited:
                visit(neighbour)

        active.pop()
        active_set.remove(node)

    for node in sorted(graph):
        if node not in visited:
            visit(node)

    return cycles


# ---------------------------------------------------------------------
# Issue generation
# ---------------------------------------------------------------------

def build_issues(
    references: list[ResourceReference],
) -> list[ConnectorIssue]:
    issues: list[ConnectorIssue] = []

    for reference in references:
        if reference.external:
            continue

        if reference.reason:
            if "outside" in reference.reason.lower() or (
                "escapes" in reference.reason.lower()
            ):
                code = "INVALID_REFERENCE"
                severity = "error"
            else:
                code = "BROKEN_REFERENCE"
                severity = "error"

            issues.append(
                ConnectorIssue(
                    severity=severity,
                    code=code,
                    page=reference.source_page,
                    reference=reference.original_reference,
                    message=reference.reason,
                )
            )

    return issues


def build_repair_plan(
    references: list[ResourceReference],
) -> list[dict[str, Any]]:
    """
    Produce suggestions only.

    No source files are changed by this function.
    """

    plan = []

    for reference in references:
        if reference.external or reference.exists:
            continue

        plan.append(
            {
                "source_page": reference.source_page,
                "reference": reference.original_reference,
                "reference_type": reference.reference_type,
                "line": reference.line,
                "resolved_path": reference.resolved_path,
                "reason": reference.reason,
                "action": "MANUAL_REVIEW",
                "automatic_repair": False,
            }
        )

    return plan


# ---------------------------------------------------------------------
# Structured report generation
# ---------------------------------------------------------------------

def build_broken_reference_report(
    references: list[ResourceReference],
    issues: list[ConnectorIssue],
    root: Path,
    generated_at: str,
) -> dict[str, Any]:
    broken = [
        reference
        for reference in references
        if not reference.external and not reference.exists
    ]

    missing_targets = [
        reference
        for reference in broken
        if reference.reason
        and "does not exist" in reference.reason.lower()
    ]

    invalid_paths = [
        reference
        for reference in broken
        if reference.reason
        and (
            "escapes" in reference.reason.lower()
            or "invalid" in reference.reason.lower()
        )
    ]

    outside_repository = [
        reference
        for reference in broken
        if reference.reason
        and "outside" in reference.reason.lower()
    ]

    affected_pages = sorted(
        {
            reference.source_page
            for reference in broken
        }
    )

    affected_resources = sorted(
        {
            reference.resolved_path
            or reference.original_reference
            for reference in broken
        }
    )

    broken_issues = [
        asdict(issue)
        for issue in issues
        if issue.code in {
            "BROKEN_REFERENCE",
            "INVALID_REFERENCE",
        }
    ]

    return {
        "schema_version": "1.0.0",
        "name": "MedOrbits Broken References Report",
        "description": (
            "Structured report of missing local targets and "
            "invalid repository references discovered during "
            "read-only HTML, CSS and JavaScript dependency analysis."
        ),
        "generated_at": generated_at,
        "repository": str(root),
        "summary": {
            "total_broken_references": len(broken),
            "missing_targets": len(missing_targets),
            "invalid_paths": len(invalid_paths),
            "references_outside_repository": len(outside_repository),
            "affected_pages": len(affected_pages),
            "affected_resources": len(affected_resources),
        },
        "references": [
            asdict(reference)
            for reference in broken[:MAX_REPORT_ENTRIES]
        ],
        "issues": broken_issues[:MAX_REPORT_ENTRIES],
        "metadata": {
            "generator": SCRIPT_NAME,
            "generator_version": SCRIPT_VERSION,
            "report_type": "broken_references",
            "analysis_mode": "read_only",
            "source_files_modified": False,
            "automatically_repaired": False,
        },
    }


def build_dependency_index(
    pages: list[HTMLPage],
    references: list[ResourceReference],
    root: Path,
    generated_at: str,
) -> dict[str, Any]:
    return {
        "schema_version": "1.0.0",
        "generated_at": generated_at,
        "repository": str(root),
        "generator": SCRIPT_NAME,
        "generator_version": SCRIPT_VERSION,
        "summary": {
            "discovered_pages": len(pages),
            "total_references": len(references),
            "valid_references": sum(
                1 for item in references
                if item.exists and not item.external
            ),
            "broken_references": sum(
                1 for item in references
                if not item.exists and not item.external
            ),
            "external_references": sum(
                1 for item in references
                if item.external
            ),
        },
        "pages": [
            {
                "path": page.path,
                "is_index": page.is_index,
                "title": page.title,
                "sha256": page.sha256,
                "size": page.size,
                "references": [
                    asdict(reference)
                    for reference in page.references
                ],
            }
            for page in pages
        ],
        "resource_references": [
            asdict(reference)
            for reference in references
        ],
    }


def build_markdown_report(
    result: ConnectorResult,
    shared_resources: list[dict[str, Any]],
    orphaned_resources: list[str],
    cycles: list[list[str]],
) -> str:
    lines = [
        "# MedOrbits HTML Page Connector Report",
        "",
        f"- Version: `{SCRIPT_VERSION}`",
        f"- Generated: `{result.generated_at}`",
        f"- Repository: `{result.repository}`",
        "- Analysis mode: `Read-only`",
        "",
        "## Summary",
        "",
        "| Metric | Count |",
        "|---|---:|",
        f"| Scanned files | {result.scanned_files} |",
        f"| Discovered HTML pages | {result.discovered_pages} |",
        f"| Total references | {result.total_references} |",
        f"| Valid local references | {result.valid_references} |",
        f"| Broken references | {result.broken_references} |",
        f"| External references | {result.external_references} |",
        f"| Shared resources | {result.shared_resources} |",
        f"| Orphaned resources | {result.orphaned_resources} |",
        f"| Navigation cycles | {len(cycles)} |",
        "",
        "## Issues",
        "",
    ]

    if not result.issues:
        lines.append("No issues detected.")
    else:
        lines.extend(
            [
                "| Severity | Code | Page | Reference | Message |",
                "|---|---|---|---|---|",
            ]
        )

        for issue in result.issues[:MAX_REPORT_ENTRIES]:
            values = [
                issue.severity,
                issue.code,
                issue.page or "",
                issue.reference or "",
                issue.message,
            ]

            values = [
                value.replace("|", "\\|").replace("\n", " ")
                for value in values
            ]

            lines.append(
                "| " + " | ".join(values) + " |"
            )

    lines.extend(
        [
            "",
            "## Shared resources",
            "",
        ]
    )

    if not shared_resources:
        lines.append("No shared resources detected.")
    else:
        for resource in shared_resources:
            lines.append(
                f"- `{resource['resource']}` "
                f"({resource['usage_count']} references)"
            )

    lines.extend(
        [
            "",
            "## Orphaned resources",
            "",
        ]
    )

    if not orphaned_resources:
        lines.append("No orphaned resources detected.")
    else:
        lines.extend(
            f"- `{resource}`"
            for resource in orphaned_resources
        )

    lines.extend(
        [
            "",
            "## Navigation cycles",
            "",
        ]
    )

    if not cycles:
        lines.append("No navigation cycles detected.")
    else:
        for cycle in cycles:
            lines.append(
                "- " + " -> ".join(f"`{item}`" for item in cycle)
            )

    lines.extend(
        [
            "",
            "## Safety statement",
            "",
            "This report was generated using read-only source analysis.",
            "No source files were automatically repaired or modified.",
            "",
        ]
    )

    return "\n".join(lines)


# ---------------------------------------------------------------------
# Main connector
# ---------------------------------------------------------------------

def run_connector(
    root: Path,
    write_reports: bool = True,
) -> ConnectorResult:
    root = root.resolve()

    generated_at = utc_now()

    logging.info("Starting %s", SCRIPT_NAME)
    logging.info("Repository: %s", root)

    files = discover_files(root)
    html_pages = discover_html_pages(files)

    logging.info("Discovered %d files", len(files))
    logging.info("Discovered %d HTML pages", len(html_pages))

    scanned_pages = scan_html_pages(
        html_pages,
        root,
    )

    page_references = [
        reference
        for page in scanned_pages
        for reference in page.references
    ]

    resource_references = scan_css_and_js(
        files,
        root,
    )

    all_references = (
        page_references
        + resource_references
    )

    issues = build_issues(all_references)

    issues.extend(
        validate_fragments(
            all_references,
            root,
        )
    )

    usage = build_resource_usage(all_references)

    shared_resources = detect_shared_resources(usage)

    orphaned_resources = detect_orphaned_resources(
        files,
        all_references,
        root,
    )

    navigation_graph = build_navigation_graph(scanned_pages)

    navigation_cycles = detect_navigation_cycles(
        navigation_graph
    )

    for cycle in navigation_cycles:
        issues.append(
            ConnectorIssue(
                severity="info",
                code="NAVIGATION_CYCLE",
                page=cycle[0] if cycle else None,
                reference=None,
                message=(
                    "Navigation cycle detected: "
                    + " -> ".join(cycle)
                ),
            )
        )

    total_references = len(all_references)

    valid_references = sum(
        1
        for item in all_references
        if item.exists and not item.external
    )

    broken_references = sum(
        1
        for item in all_references
        if not item.exists and not item.external
    )

    external_references = sum(
        1
        for item in all_references
        if item.external
    )

    result = ConnectorResult(
        repository=str(root),
        generated_at=generated_at,
        scanned_files=len(files),
        discovered_pages=len(scanned_pages),
        total_references=total_references,
        valid_references=valid_references,
        broken_references=broken_references,
        external_references=external_references,
        shared_resources=len(shared_resources),
        orphaned_resources=len(orphaned_resources),
        issues=issues,
    )

    if write_reports:
        output = ensure_output_directory(root)

        index_data = build_dependency_index(
            scanned_pages,
            all_references,
            root,
            generated_at,
        )

        write_json(
            output / INDEX_FILE,
            index_data,
        )

        # Structured broken_references.json report.
        broken_report = build_broken_reference_report(
            all_references,
            issues,
            root,
            generated_at,
        )

        write_json(
            output / BROKEN_FILE,
            broken_report,
        )

        write_json(
            output / SHARED_FILE,
            {
                "schema_version": "1.0.0",
                "generated_at": generated_at,
                "total_shared_resources": len(shared_resources),
                "resources": shared_resources,
            },
        )

        write_json(
            output / ORPHANED_FILE,
            {
                "schema_version": "1.0.0",
                "generated_at": generated_at,
                "total_orphaned_resources": len(orphaned_resources),
                "resources": orphaned_resources,
            },
        )

        write_csv(
            output / CSV_FILE,
            [
                asdict(issue)
                for issue in issues
            ],
        )

        markdown = build_markdown_report(
            result,
            shared_resources,
            orphaned_resources,
            navigation_cycles,
        )

        (output / REPORT_FILE).write_text(
            markdown,
            encoding="utf-8",
        )

        logging.info(
            "Reports written to: %s",
            output,
        )

    logging.info(
        "Completed: %d broken references, %d issues",
        result.broken_references,
        len(result.issues),
    )

    return result


# ---------------------------------------------------------------------
# Watch mode
# ---------------------------------------------------------------------

def repository_fingerprint(root: Path) -> str:
    digest = hashlib.sha256()

    for path in discover_files(root):
        try:
            stat = path.stat()

            relative = safe_relative_path(path, root)

            digest.update(relative.encode("utf-8"))
            digest.update(str(stat.st_size).encode("ascii"))
            digest.update(str(stat.st_mtime_ns).encode("ascii"))

        except OSError:
            continue

    return digest.hexdigest()


def watch_repository(
    root: Path,
    interval: float,
) -> None:
    logging.info(
        "Watch mode started. Poll interval: %.2f seconds",
        interval,
    )

    previous = repository_fingerprint(root)

    try:
        while True:
            time.sleep(interval)

            current = repository_fingerprint(root)

            if current == previous:
                continue

            logging.info("Repository change detected.")

            previous = current

            run_connector(
                root,
                write_reports=True,
            )

    except KeyboardInterrupt:
        logging.info("Watch mode stopped.")


# ---------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------

def build_argument_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "MedOrbits HTML, CSS and JavaScript dependency connector."
        )
    )

    parser.add_argument(
        "--root",
        type=Path,
        default=Path.cwd(),
        help="Repository root or a directory inside the repository.",
    )

    parser.add_argument(
        "--scan",
        action="store_true",
        help="Run a read-only scan without generating reports.",
    )

    parser.add_argument(
        "--report",
        action="store_true",
        help="Run the scan and generate all reports.",
    )

    parser.add_argument(
        "--index",
        action="store_true",
        help="Run the scan and generate the dependency index.",
    )

    parser.add_argument(
        "--check",
        action="store_true",
        help="Run the scan and return a failure code if references are broken.",
    )

    parser.add_argument(
        "--repair-plan",
        action="store_true",
        help="Generate a non-destructive repair plan.",
    )

    parser.add_argument(
        "--watch",
        action="store_true",
        help="Watch the repository for changes.",
    )

    parser.add_argument(
        "--interval",
        type=float,
        default=3.0,
        help="Watch polling interval in seconds.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Return a failure code when broken references exist.",
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable debug logging.",
    )

    return parser


def main() -> int:
    parser = build_argument_parser()

    args = parser.parse_args()

    configure_logging(args.verbose)

    if args.interval <= 0:
        parser.error("--interval must be greater than zero.")

    root = discover_repository(args.root)

    if not root.exists() or not root.is_dir():
        logging.error("Repository root is not a directory: %s", root)
        return 2

    if args.watch:
        watch_repository(
            root,
            args.interval,
        )
        return 0

    write_reports = not args.scan

    result = run_connector(
        root,
        write_reports=write_reports,
    )

    if args.repair_plan:
        output = ensure_output_directory(root)

        references = []

        # Read the freshly generated dependency index when available.
        index_path = output / INDEX_FILE

        if index_path.exists():
            try:
                data = json.loads(
                    index_path.read_text(encoding="utf-8")
                )

                references = [
                    ResourceReference(**item)
                    for item in data.get(
                        "resource_references",
                        [],
                    )
                ]

            except (OSError, ValueError, TypeError):
                logging.exception(
                    "Could not load dependency index."
                )

        if not references:
            # Re-run the analysis to obtain the reference objects.
            files = discover_files(root)
            pages = discover_html_pages(files)
            scanned = scan_html_pages(pages, root)

            references = [
                reference
                for page in scanned
                for reference in page.references
            ]

            references.extend(
                scan_css_and_js(files, root)
            )

        plan = build_repair_plan(references)

        write_json(
            output / REPAIR_PLAN_FILE,
            {
                "schema_version": "1.0.0",
                "generated_at": utc_now(),
                "repository": str(root),
                "automatic_repairs": False,
                "total_suggestions": len(plan),
                "suggestions": plan[:MAX_REPORT_ENTRIES],
            },
        )

        logging.info(
            "Repair plan written: %s",
            output / REPAIR_PLAN_FILE,
        )

    print()
    print("MedOrbits HTML Page Connector")
    print("--------------------------------")
    print(f"Repository:          {result.repository}")
    print(f"Scanned files:       {result.scanned_files}")
    print(f"HTML pages:          {result.discovered_pages}")
    print(f"Total references:    {result.total_references}")
    print(f"Valid references:    {result.valid_references}")
    print(f"Broken references:   {result.broken_references}")
    print(f"External references: {result.external_references}")
    print(f"Shared resources:    {result.shared_resources}")
    print(f"Orphaned resources:  {result.orphaned_resources}")
    print(f"Total issues:        {len(result.issues)}")
    print("--------------------------------")

    if args.strict or args.check:
        if result.broken_references > 0:
            return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
