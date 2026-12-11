#!/usr/bin/env python3
“””
MedOrbits - Page-Type-Aware Design Enforcement
================================================

File: tools/enforce-folder-index-design.py
Version: 2.2.0
Python: >= 3.10

PURPOSE
- Classify HTML pages into page-specific design categories.
- Find the nearest applicable folder index.html reference.
- Generate a JSON audit report and design instructions.
- Never automatically redesign HTML pages.

SAFETY
- Audit-only by default.
- —apply explicitly enables report and instruction generation.
- Existing instruction files are preserved unless —force is supplied.
- Existing files are backed up before replacement.
- Symlinked files and directories are excluded.
- File count and file size are bounded.
- No dependencies are installed.
- No deployment, database, or Git operations are performed.

USAGE
python tools/enforce-folder-index-design.py
python tools/enforce-folder-index-design.py —dry-run
python tools/enforce-folder-index-design.py —apply
python tools/enforce-folder-index-design.py —apply —force
python tools/enforce-folder-index-design.py —strict
python tools/enforce-folder-index-design.py —root .
python tools/enforce-folder-index-design.py —max-files 10000
“””

from __future__ import annotations

import argparse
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


VERSION = “2.2.0”

REPORT_DIR = “.design-audit”
BACKUP_DIR = “.design-backups”
INSTRUCTION_FILE = “tools/DESIGN-ENFORCEMENT-INSTRUCTIONS.md”

DEFAULT_MAX_FILES = 20_000
DEFAULT_MAX_BYTES = 10 * 1024 * 1024

MAX_REPORT_BYTES = 20 * 1024 * 1024
MAX_BACKUP_BYTES = 10 * 1024 * 1024
READ_CHUNK_SIZE = 65_536

EXCLUDED_DIRS = {
    “.git”,
    “.github”,
    “.next”,
    “.nuxt”,
    “.cache”,
    “.design-audit”,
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
    “template”,
    “partials”,
    “includes”,
}

EXCLUDED_FILES = {
    “index.html”,
    “404.html”,
    “offline.html”,
}


# =============================================================================
# PAGE PROFILES
# =============================================================================

PAGE_PROFILES: dict[str, dict[str, Any]] = {
    “landing”: {
        “label”: “Landing / Homepage”,
        “keywords”: [
            “home”, “landing”, “welcome”, “main”,
            “about”, “foundation”,
        ],
        “required”: [
            “header”, “navigation”, “hero”, “main”, “footer”,
        ],
        “recommended”: [
            “featured sections”,
            “service or product highlights”,
            “primary call to action”,
            “trust indicators”,
            “responsive navigation”,
        ],
        “design”: “””
- Use a distinctive hero with a clear value proposition.
- Preserve the reference header, navigation and branding.
- Present major services using structured sections.
- Use prominent but accessible calls to action.
- Include relevant trust indicators.
- Maintain visual hierarchy from hero to footer.
- Avoid turning the homepage into a dense data table.
“””,
    },

    “course-college”: {
        “label”: “Courses / Colleges / Universities”,
        “keywords”: [
            “course”, “courses”, “college”, “colleges”,
            “university”, “universities”, “program”,
            “programs”, “degree”, “degrees”, “mbbs”,
            “bds”, “bams”, “bums”, “paramedical”, “nursing”,
        ],
        “required”: [
            “header”, “navigation”, “main”,
            “information sections”, “footer”,
        ],
        “recommended”: [
            “course or institution overview”,
            “eligibility information”,
            “fees and duration”,
            “admission information”,
            “relevant images”,
            “related courses or institutions”,
        ],
        “design”: “””
- Use structured course or institution information.
- Present eligibility, duration and fees in readable sections.
- Use comparison tables only when useful.
- Use relevant course, campus or institution imagery.
- Provide admission-related calls to action where applicable.
- Preserve data sources, JSON bindings and dynamic content.
- Avoid unverified fees, rankings or admission claims.
“””,
    },

    “admission-application”: {
        “label”: “Admissions / Applications”,
        “keywords”: [
            “admission”, “application”, “apply”,
            “counselling”, “counseling”, “registration”,
            “enrollment”, “enrolment”, “document-upload”,
            “verification”, “scholarship-application”,
        ],
        “required”: [
            “header”, “main”, “form or application workflow”,
            “accessible field labels”,
        ],
        “recommended”: [
            “step-by-step progress”,
            “eligibility checklist”,
            “document checklist”,
            “form validation feedback”,
            “submission confirmation”,
            “privacy and consent information”,
        ],
        “design”: “””
- Prioritize a clear application journey.
- Use step indicators for multi-stage workflows.
- Group form fields into logical sections.
- Preserve field names, IDs and validation rules.
- Preserve API endpoints and submission logic.
- Explain upload requirements and accepted file formats.
- Provide accessible error and success messages.
- Never remove payment, document or application functionality.
“””,
    },

    “authentication”: {
        “label”: “Login / Registration / Authentication”,
        “keywords”: [
            “login”, “log-in”, “signin”, “sign-in”,
            “register”, “registration”, “signup”, “sign-up”,
            “forgot-password”, “reset-password”, “verify-email”,
            “otp”, “two-factor”, “authentication”, “auth”,
        ],
        “required”: [
            “main”, “authentication form”,
            “accessible labels”, “security messaging”,
        ],
        “recommended”: [
            “clear login or registration heading”,
            “password visibility control”,
            “password recovery link”,
            “form validation feedback”,
            “privacy information”,
            “mobile-friendly form layout”,
        ],
        “design”: “””
- Use a focused login or registration layout.
- Keep the authentication form visually prominent.
- Preserve password, OTP, recovery and verification workflows.
- Preserve CSRF protections and authentication endpoints.
- Do not expose secrets, tokens or internal authentication data.
- Use accessible validation and password controls.
- Avoid distracting marketing sections.
“””,
    },

    “dashboard”: {
        “label”: “User / Admin Dashboard”,
        “keywords”: [
            “dashboard”, “admin”, “panel”, “portal”,
            “profile”, “account”, “settings”, “management”,
            “control-center”, “student-dashboard”,
            “recruiter-dashboard”,
        ],
        “required”: [
            “main”, “dashboard navigation”, “content area”,
        ],
        “recommended”: [
            “sidebar or dashboard navigation”,
            “summary cards”,
            “tables or data lists”,
            “filters and search”,
            “account controls”,
            “responsive navigation”,
        ],
        “design”: “””
- Use a consistent dashboard shell.
- Preserve sidebar, top navigation and account controls.
- Present key metrics using readable summary cards.
- Use tables or lists for operational data.
- Preserve role-based navigation and permissions.
- Preserve API calls, filters, sorting and pagination.
- Make dense data usable on mobile.
- Never expose administrative controls to unauthorized roles.
“””,
    },

    “career-jobs”: {
        “label”: “Careers / Jobs / Recruitment”,
        “keywords”: [
            “career”, “careers”, “job”, “jobs”,
            “recruitment”, “vacancy”, “vacancies”,
            “placement”, “placements”, “employer”,
            “employers”, “resume”, “internship”,
        ],
        “required”: [
            “header”, “main”, “career or job content”,
        ],
        “recommended”: [
            “job or career cards”,
            “search and filtering”,
            “eligibility and requirements”,
            “application actions”,
            “employer information”,
            “career guidance sections”,
        ],
        “design”: “””
- Use structured job or career opportunity cards.
- Provide search and relevant filtering where available.
- Clearly distinguish role, location and eligibility.
- Preserve recruitment and application workflows.
- Preserve resume upload and profile functionality.
- Do not invent vacancies, salaries or employer claims.
- Use career-related imagery only when relevant.
“””,
    },

    “legal-policy”: {
        “label”: “Legal / Privacy / Policies”,
        “keywords”: [
            “privacy”, “policy”, “terms”, “legal”,
            “disclaimer”, “refund”, “cookie”, “cookies”,
            “gdpr”, “compliance”, “license”, “licence”,
            “security”, “accessibility-statement”,
        ],
        “required”: [
            “main”, “document heading”, “readable legal content”,
        ],
        “recommended”: [
            “table of contents”,
            “section headings”,
            “effective date”,
            “last updated date”,
            “related policy links”,
            “print-friendly layout”,
        ],
        “design”: “””
- Prioritize readability and document navigation.
- Use a clear heading hierarchy.
- Include effective and revision dates where applicable.
- Use a table of contents for long documents.
- Preserve legal wording and disclaimers.
- Do not paraphrase legal obligations during visual redesign.
- Avoid distracting animations and decorative elements.
“””,
    },

    “contact-support”: {
        “label”: “Contact / Support / Help Centre”,
        “keywords”: [
            “contact”, “support”, “help”, “help-center”,
            “help-centre”, “faq”, “faqs”, “feedback”,
            “complaint”, “ticket”, “enquiry”, “inquiry”,
        ],
        “required”: [
            “main”, “contact or support content”,
        ],
        “recommended”: [
            “accessible contact form”,
            “support categories”,
            “frequently asked questions”,
            “contact information”,
            “submission feedback”,
            “verified response expectations”,
        ],
        “design”: “””
- Make support options easy to find.
- Group contact methods by purpose.
- Use accessible forms with clear labels.
- Preserve ticket submission and contact endpoints.
- Provide clear validation and submission feedback.
- Do not invent phone numbers, email addresses or response times.
“””,
    },

    “directory-search”: {
        “label”: “Directory / Search / Listing”,
        “keywords”: [
            “search”, “directory”, “listing”, “listings”,
            “catalog”, “catalogue”, “explore”, “results”,
            “compare”, “comparison”, “finder”, “browse”,
        ],
        “required”: [
            “main”, “search or listing content”,
        ],
        “recommended”: [
            “search field”,
            “filters”,
            “sorting”,
            “result counts”,
            “empty-state messaging”,
            “pagination or load-more controls”,
        ],
        “design”: “””
- Prioritize search and result discovery.
- Use consistent cards or structured result rows.
- Provide relevant filters and sorting.
- Preserve query parameters and search state.
- Preserve pagination and dynamic data connections.
- Include useful empty and error states.
- Avoid decorative layouts that obstruct result scanning.
“””,
    },

    “content-article”: {
        “label”: “Articles / Guides / News / Educational Content”,
        “keywords”: [
            “article”, “articles”, “blog”, “news”,
            “guide”, “guides”, “resources”, “resource”,
            “tutorial”, “information”, “updates”, “announcement”,
        ],
        “required”: [
            “main”, “article or content heading”,
            “readable content structure”,
        ],
        “recommended”: [
            “article title”,
            “introductory summary”,
            “section headings”,
            “related content”,
            “verified author or publication metadata”,
            “share controls where appropriate”,
        ],
        “design”: “””
- Prioritize readable typography and content width.
- Use a clear title, introduction and section hierarchy.
- Preserve citations, links and source attribution.
- Use relevant images with descriptive alternative text.
- Provide related content when available.
- Preserve publication dates and authorship information.
- Avoid unsupported factual claims.
“””,
    },

    “generic”: {
        “label”: “General / Unclassified”,
        “keywords”: [],
        “required”: [
            “main”,
            “page heading”,
        ],
        “recommended”: [
            “appropriate page-specific sections”,
            “consistent navigation”,
            “responsive layout”,
            “accessible controls”,
        ],
        “design”: “””
- Follow the nearest valid folder index.html.
- Retain the target page’s purpose and content.
- Use components appropriate to the page.
- Preserve functionality and accessibility.
- Do not invent a new reference layout.
“””,
    },
}


GLOBAL_DIRECTIVE = “””
MEDORBITS SHARED DESIGN REQUIREMENTS
====================================

REFERENCE SELECTION
-——————
1. Use the nearest applicable folder index.html.
2. Use a parent folder index.html only when the current folder has none.
3. Use root index.html as the final fallback.
4. Never use the target page itself as its reference.
5. Never overwrite an index.html reference.
6. If no valid reference exists, mark the page BLOCKED.
7. Never invent a replacement reference.

SHARED VISUAL SYSTEM
———————
- Preserve the reference header and navigation architecture.
- Preserve the reference footer architecture.
- Maintain consistent typography and spacing patterns.
- Use the reference’s card geometry and component language.
- Preserve responsive breakpoints and mobile navigation.
- Adapt colors without breaking visual consistency.
- Use premium tinted backgrounds where appropriate.
- Avoid pure-white backgrounds where the established design requires
  tinted surfaces.
- Do not force every folder to use the same color palette.

CONTENT AND FUNCTIONALITY
-————————
- Preserve page-specific text and metadata.
- Preserve canonical URLs and SEO metadata.
- Preserve forms, field names and IDs.
- Preserve scripts, API endpoints and data bindings.
- Preserve login, payment, search and application workflows.
- Preserve accessibility attributes and keyboard behaviour.
- Do not remove functionality to simplify visual matching.

IMAGES AND ICONS
-—————
- Prefer relevant, licensed project assets.
- Use descriptive alt text for meaningful images.
- Use empty alt text for decorative images.
- Do not invent image URLs or asset paths.
- Do not reuse unrelated images.
- Use emojis sparingly and never as a replacement for accessible labels.

ACCESSIBILITY
-————
- Use semantic HTML.
- Maintain logical heading hierarchy.
- Provide visible keyboard focus.
- Ensure accessible form labels.
- Maintain sufficient contrast.
- Avoid horizontal overflow.
- Respect prefers-reduced-motion.
- Do not communicate meaning through color alone.

IMPLEMENTATION SAFETY
———————
- Inspect the reference and target before editing.
- Inventory the reference components.
- Map target content to suitable components.
- Back up files before approved modifications.
- Never replace a target page with index.html contents.
- Never delete existing functionality.
- Validate HTML, scripts, links and assets after changes.
- Report only changes that were actually applied and verified.
“””


# =============================================================================
# PATH AND FILE SAFETY
# =============================================================================

def log(message: str) -> None:
    print(message, flush=True)


def relative_path(path: Path, root: Path) -> str:
    return path.relative_to(root).as_posix()


def is_within(path: Path, root: Path) -> bool:
    try:
        path.relative_to(root)
        return True
    except ValueError:
        return False


def validate_root(value: Path) -> Path:
    candidate = value.expanduser().absolute()

    try:
        metadata = candidate.lstat()
    except OSError as exc:
        raise ValueError(
            f”Cannot inspect repository root: {exc}”
        ) from exc

    if stat.S_ISLNK(metadata.st_mode):
        raise ValueError(
            “Repository root cannot be a symbolic link.”
        )

    if not stat.S_ISDIR(metadata.st_mode):
        raise ValueError(
            “Repository root is not a directory.”
        )

    try:
        root = candidate.resolve(strict=True)
    except (OSError, RuntimeError) as exc:
        raise ValueError(
            f”Cannot resolve repository root: {exc}”
        ) from exc

    if not root.is_dir():
        raise ValueError(
            “Resolved repository root is not a directory.”
        )

    return root


def safe_path(
    path: Path,
    root: Path,
    allow_missing: bool = False,
) -> bool:
    “””Reject symlink components beneath the repository root.”””
    try:
        absolute = Path(os.path.abspath(path))

        if not is_within(absolute, root):
            return False

        relative = absolute.relative_to(root)
        current = root

        root_info = root.lstat()

        if stat.S_ISLNK(root_info.st_mode):
            return False

        for component in relative.parts:
            current = current / component

            try:
                metadata = current.lstat()
            except FileNotFoundError:
                if allow_missing:
                    continue
                return False

            if stat.S_ISLNK(metadata.st_mode):
                return False

        return True

    except (OSError, RuntimeError, ValueError):
        return False


def read_regular_file(
    path: Path,
    root: Path,
    max_bytes: int,
) -> str:
    if not safe_path(path, root):
        raise ValueError(f”Unsafe file path: {path}”)

    flags = os.O_RDONLY

    if hasattr(os, “O_NOFOLLOW”):
        flags |= os.O_NOFOLLOW

    descriptor = os.open(path, flags)

    try:
        metadata = os.fstat(descriptor)

        if not stat.S_ISREG(metadata.st_mode):
            raise ValueError(
                f”Not a regular file: {path}”
            )

        if metadata.st_size > max_bytes:
            raise ValueError(
                f”File exceeds size limit: {path}”
            )

        chunks: list[bytes] = []
        total = 0

        while True:
            chunk = os.read(
                descriptor,
                READ_CHUNK_SIZE,
            )

            if not chunk:
                break

            total += len(chunk)

            if total > max_bytes:
                raise ValueError(
                    f”File exceeds size limit: {path}”
                )

            chunks.append(chunk)

        return b””.join(chunks).decode(“utf-8-sig”)

    finally:
        os.close(descriptor)


def ensure_directory(
    directory: Path,
    root: Path,
) -> None:
    “””Create directories without accepting symlink components.”””
    directory = Path(os.path.abspath(directory))

    if not is_within(directory, root):
        raise ValueError(
            f”Directory is outside repository: {directory}”
        )

    current = root

    for component in directory.relative_to(root).parts:
        current = current / component

        try:
            metadata = current.lstat()
        except FileNotFoundError:
            try:
                current.mkdir(mode=0o700)
            except FileExistsError:
                pass

            metadata = current.lstat()

        if (
            stat.S_ISLNK(metadata.st_mode)
            or not stat.S_ISDIR(metadata.st_mode)
        ):
            raise ValueError(
                f”Unsafe directory: {current}”
            )


# =============================================================================
# HTML INSPECTION
# =============================================================================

class PageInspector(HTMLParser):
    “””Collect HTML structure without executing page scripts.”””

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)

        self.tags: dict[str, int] = {}
        self.ids: list[str] = []
        self.images: list[dict[str, str | None]] = []

        self.forms = 0
        self.inputs = 0
        self.buttons = 0
        self.links = 0

        self.title_text: list[str] = []
        self.in_title = False

        self.meta: dict[str, str] = {}

        self.stylesheets = 0
        self.scripts = 0
        self.inline_style_count = 0

    def handle_starttag(
        self,
        tag: str,
        attrs: list[tuple[str, str | None]],
    ) -> None:
        tag = tag.lower()
        values = dict(attrs)

        self.tags[tag] = self.tags.get(tag, 0) + 1

        if values.get(“id”):
            self.ids.append(str(values[“id”]))

        if tag == “img”:
            self.images.append({
                “src”: values.get(“src”),
                “alt”: values.get(“alt”),
            })

        if tag == “form”:
            self.forms += 1

        if tag in {“input”, “textarea”, “select”}:
            self.inputs += 1

        if tag == “button”:
            self.buttons += 1

        if tag == “a”:
            self.links += 1

        if tag == “script”:
            self.scripts += 1

        if tag == “style” or values.get(“style”) is not None:
            self.inline_style_count += 1

        if tag == “link”:
            rel = (values.get(“rel”) or “”).lower().split()

            if “stylesheet” in rel:
                self.stylesheets += 1

        if tag == “meta”:
            name = (values.get(“name”) or “”).lower()
            content = values.get(“content”) or “”

            if name:
                self.meta[name] = content

        if tag == “title”:
            self.in_title = True

    def handle_startendtag(
        self,
        tag: str,
        attrs: list[tuple[str, str | None]],
    ) -> None:
        self.handle_starttag(tag, attrs)
        self.handle_endtag(tag)

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() == “title”:
            self.in_title = False

    def handle_data(self, data: str) -> None:
        if self.in_title:
            self.title_text.append(data)


def inspect_page(
    path: Path,
    root: Path,
    max_bytes: int,
) -> dict[str, Any]:
    source = read_regular_file(
        path,
        root,
        max_bytes,
    )

    parser = PageInspector()
    parser.feed(source)
    parser.close()

    lower = source.lower()

    id_counts: dict[str, int] = {}

    for value in parser.ids:
        id_counts[value] = id_counts.get(value, 0) + 1

    duplicates = sorted(
        key
        for key, count in id_counts.items()
        if count > 1
    )

    missing_alt = sum(
        1
        for image in parser.images
        if image[“alt”] is None
    )

    canonical = False

    for match in re.finditer(
        r”<link\b[^>]*>”,
        source,
        re.IGNORECASE,
    ):
        tag = match.group(0)

        rel_match = re.search(
            r”””\brel\s*=\s*[“’]([^”’]+)[“’]”””,
            tag,
            re.IGNORECASE,
        )

        if rel_match:
            relations = rel_match.group(1).lower().split()

            if “canonical” in relations:
                canonical = True
                break

    return {
        “path”: relative_path(path, root),
        “bytes”: path.stat().st_size,
        “title”: “ “.join(parser.title_text).strip() or None,
        “has_doctype”: bool(
            re.search(r”<!doctype\s+html”, source, re.IGNORECASE)
        ),
        “has_viewport”: “viewport” in parser.meta,
        “has_title”: parser.tags.get(“title”, 0) > 0,
        “has_header”: parser.tags.get(“header”, 0) > 0,
        “has_navigation”: parser.tags.get(“nav”, 0) > 0,
        “has_main”: parser.tags.get(“main”, 0) > 0,
        “has_footer”: parser.tags.get(“footer”, 0) > 0,
        “has_forms”: parser.forms > 0,
        “form_count”: parser.forms,
        “input_count”: parser.inputs,
        “button_count”: parser.buttons,
        “link_count”: parser.links,
        “image_count”: len(parser.images),
        “images_missing_alt”: missing_alt,
        “stylesheet_count”: parser.stylesheets,
        “script_count”: parser.scripts,
        “inline_style_count”: parser.inline_style_count,
        “has_reduced_motion”: (
            “prefers-reduced-motion” in lower
        ),
        “has_responsive_css”: “@media” in lower,
        “has_canonical”: canonical,
        “has_description”: “description” in parser.meta,
        “duplicate_ids”: duplicates,
    }


# =============================================================================
# HTML DISCOVERY
# =============================================================================

def should_skip(
    path: Path,
    root: Path,
) -> bool:
    try:
        relative = path.relative_to(root)
    except ValueError:
        return True

    if any(
        part.lower() in EXCLUDED_DIRS
        for part in relative.parts[:-1]
    ):
        return True

    if path.name.lower() in EXCLUDED_FILES:
        return True

    if path.name.lower().endswith(“.template.html”):
        return True

    return path.is_symlink()


def discover_html(
    root: Path,
    max_files: int,
) -> tuple[list[Path], bool]:
    “””Discover HTML pages without following symbolic links.”””
    found: list[Path] = []
    truncated = False

    for current, dirs, files in os.walk(
        root,
        topdown=True,
        followlinks=False,
    ):
        current_path = Path(current)

        dirs[:] = sorted(
            name
            for name in dirs
            if name.lower() not in EXCLUDED_DIRS
            and not (current_path / name).is_symlink()
        )

        for filename in sorted(files):
            if not filename.lower().endswith((“.html”, “.htm”)):
                continue

            path = current_path / filename

            if should_skip(path, root):
                continue

            if len(found) >= max_files:
                truncated = True
                break

            if safe_path(path, root):
                found.append(path)

        if truncated:
            break

    return sorted(found), truncated


# =============================================================================
# PAGE CLASSIFICATION
# =============================================================================

def classify_page(
    path: Path,
    root: Path,
    source: str,
) -> tuple[str, str]:
    “””Classify by path tokens and limited HTML content signals.”””
    relative = relative_path(path, root).lower()
    filename = path.stem.lower()

    haystack = relative.replace(“_”, “-“).replace(“.”, “-“)
    tokens = set(re.split(r”[^a-z0-9]+”, haystack))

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
            keyword_tokens = set(keyword.replace(“_”, “-“).split(“-“))

            if keyword in tokens or keyword_tokens.issubset(tokens):
                return (
                    profile_name,
                    f”path or filename matched ‘{keyword}’”,
                )

    lower = source.lower()

    if (
        re.search(r”<form\b”, lower)
        and any(
            term in lower
            for term in (
                “password”,
                “otp”,
                “sign in”,
                “login”,
                “log in”,
            )
        )
    ):
        return (
            “authentication”,
            “authentication form content detected”,
        )

    if (
        re.search(r”<form\b”, lower)
        and any(
            term in lower
            for term in (
                “application”,
                “upload”,
                “admission”,
            )
        )
    ):
        return (
            “admission-application”,
            “application form content detected”,
        )

    if (
        “search” in lower
        and (“filter” in lower or “results” in lower)
    ):
        return (
            “directory-search”,
            “search interface content detected”,
        )

    if re.search(r”<article\b”, lower):
        return (
            “content-article”,
            “article element detected”,
        )

    if filename in {“home”, “homepage”, “landing”}:
        return (
            “landing”,
            “homepage filename detected”,
        )

    return (
        “generic”,
        “no specific page type detected”,
    )


# =============================================================================
# REFERENCE SELECTION
# =============================================================================

def find_reference(
    target: Path,
    root: Path,
) -> Path | None:
    “””
    Find the nearest ancestor index.html.

    The target page itself is never accepted as its own reference.
    “””
    current = target.parent

    while is_within(current, root):
        candidate = current / “index.html”

        if candidate != target and safe_path(candidate, root):
            try:
                metadata = candidate.lstat()
            except OSError:
                metadata = None

            if (
                metadata is not None
                and stat.S_ISREG(metadata.st_mode)
            ):
                return candidate

        if current == root:
            break

        parent = current.parent

        if parent == current:
            break

        current = parent

    return None


# =============================================================================
# DESIGN INSTRUCTION GENERATION
# =============================================================================

def build_type_directive(page_type: str) -> str:
    profile = PAGE_PROFILES[page_type]

    required = “\n”.join(
        f”- {item}”
        for item in profile[“required”]
    )

    recommended = “\n”.join(
        f”- {item}”
        for item in profile[“recommended”]
    )

    return (
        “\n\n”
        + “=“ * 72
        + “\n”
        + profile[“label”].upper()
        + “\n”
        + “=“ * 72
        + “\n”
        + profile[“design”].strip()
        + “\n\nREQUIRED COMPONENTS\n”
        + required
        + “\n\nRECOMMENDED COMPONENTS\n”
        + recommended
        + “\n”
    )


def build_instruction() -> str:
    parts = [
        “# MedOrbits Page-Type-Aware Design Directive”,
        “”,
        f”Version: {VERSION}”,
        “”,
        (
            “This directive defines separate structural design “
            “requirements for different page categories.”
        ),
        “”,
        GLOBAL_DIRECTIVE.strip(),
    ]

    for page_type in PAGE_PROFILES:
        parts.append(build_type_directive(page_type))

    parts.append(
        “””
CLASSIFICATION RULE
-——————
Use the page classification recorded in the design audit report.
If classification is incorrect, correct the page-type mapping before
implementation. Do not force an unrelated page profile.
“””
    )

    return “\n”.join(parts).strip() + “\n”


# =============================================================================
# AUDIT
# =============================================================================

def audit_repository(
    root: Path,
    strict: bool,
    max_files: int,
    max_bytes: int,
) -> dict[str, Any]:

    pages, truncated = discover_html(
        root,
        max_files,
    )

    results: list[dict[str, Any]] = []

    for page in pages:
        try:
            source = read_regular_file(
                page,
                root,
                max_bytes,
            )

            page_type, reason = classify_page(
                page,
                root,
                source,
            )

            target_info = inspect_page(
                page,
                root,
                max_bytes,
            )

            reference = find_reference(
                page,
                root,
            )

            warnings: list[str] = []

            if not target_info[“has_doctype”]:
                warnings.append(“Missing HTML doctype.”)

            if not target_info[“has_viewport”]:
                warnings.append(“Missing viewport metadata.”)

            if not target_info[“has_title”]:
                warnings.append(“Missing document title.”)

            if not target_info[“has_main”]:
                warnings.append(“Missing main landmark.”)

            if target_info[“duplicate_ids”]:
                warnings.append(
                    “Duplicate IDs: “
                    + “, “.join(target_info[“duplicate_ids”])
                )

            if target_info[“images_missing_alt”]:
                warnings.append(
                    f”{target_info[‘images_missing_alt’]} image(s) “
                    “missing alt attributes.”
                )

            if (
                page_type in {
                    “admission-application”,
                    “authentication”,
                    “contact-support”,
                }
                and not target_info[“has_forms”]
            ):
                warnings.append(
                    f”{PAGE_PROFILES[page_type][‘label’]} “
                    “page has no detected form.”
                )

            if (
                page_type == “dashboard”
                and not target_info[“has_navigation”]
            ):
                warnings.append(
                    “Dashboard has no detected navigation landmark.”
                )

            reference_info = None

            if reference is None:
                status = “BLOCKED_NO_REFERENCE”

                warnings.append(
                    “No valid nearest index.html reference found. “
                    “Approve a reference before implementation.”
                )

            else:
                status = “REFERENCE_FOUND”

                reference_info = inspect_page(
                    reference,
                    root,
                    max_bytes,
                )

                if strict:
                    for feature in (
                        “has_header”,
                        “has_navigation”,
                        “has_main”,
                        “has_footer”,
                    ):
                        if (
                            reference_info[feature]
                            and not target_info[feature]
                        ):
                            warnings.append(
                                f”Reference has {feature}; target does not.”
                            )

            results.append({
                **target_info,
                “page_type”: page_type,
                “page_type_label”: PAGE_PROFILES[page_type][“label”],
                “classification_reason”: reason,
                “reference”: (
                    relative_path(reference, root)
                    if reference else None
                ),
                “reference_features”: (
                    {
                        key: reference_info[key]
                        for key in (
                            “has_header”,
                            “has_navigation”,
                            “has_main”,
                            “has_footer”,
                            “has_responsive_css”,
                            “has_reduced_motion”,
                        )
                    }
                    if reference_info else None
                ),
                “status”: status,
                “warnings”: warnings,
            })

        except (OSError, UnicodeError, ValueError) as exc:
            results.append({
                “path”: relative_path(page, root),
                “page_type”: “unknown”,
                “reference”: None,
                “status”: “SCAN_ERROR”,
                “warnings”: [str(exc)],
            })

    type_counts = {
        name: sum(
            1
            for item in results
            if item.get(“page_type”) == name
        )
        for name in PAGE_PROFILES
    }

    return {
        “project”: “MedOrbits”,
        “version”: VERSION,
        “generated_at_utc”: datetime.now(
            timezone.utc
        ).isoformat(),
        “root”: str(root),
        “mode”: “audit-only”,
        “strict”: strict,
        “scan_limit”: max_files,
        “file_size_limit_bytes”: max_bytes,
        “scan_truncated”: truncated,
        “pages_scanned”: len(results),
        “pages_with_reference”: sum(
            item.get(“reference”) is not None
            for item in results
        ),
        “pages_blocked”: sum(
            item.get(“status”) == “BLOCKED_NO_REFERENCE”
            for item in results
        ),
        “pages_with_scan_errors”: sum(
            item.get(“status”) == “SCAN_ERROR”
            for item in results
        ),
        “pages_with_warnings”: sum(
            bool(item.get(“warnings”))
            for item in results
        ),
        “page_type_counts”: type_counts,
        “page_profiles”: {
            name: {
                “label”: profile[“label”],
                “required”: profile[“required”],
                “recommended”: profile[“recommended”],
            }
            for name, profile in PAGE_PROFILES.items()
        },
        “results”: results,
    }


# =============================================================================
# BACKUPS
# =============================================================================

def write_all(
    descriptor: int,
    content: bytes,
) -> None:
    view = memoryview(content)

    while view:
        written = os.write(descriptor, view)

        if written <= 0:
            raise OSError(
                “Write operation did not make progress.”
            )

        view = view[written:]


def backup_file(
    source: Path,
    root: Path,
) -> Path:
    if not safe_path(source, root):
        raise ValueError(
            f”Unsafe backup source: {source}”
        )

    timestamp = datetime.now(
        timezone.utc
    ).strftime(“%Y%m%dT%H%M%S%fZ”)

    relative = source.relative_to(root)

    backup_root = root / BACKUP_DIR
    destination = backup_root / timestamp / relative

    ensure_directory(
        destination.parent,
        root,
    )

    if not safe_path(
        destination,
        root,
        allow_missing=True,
    ):
        raise ValueError(
            f”Unsafe backup destination: {destination}”
        )

    source_flags = os.O_RDONLY

    if hasattr(os, “O_NOFOLLOW”):
        source_flags |= os.O_NOFOLLOW

    source_fd = os.open(
        source,
        source_flags,
    )

    destination_fd = None

    try:
        metadata = os.fstat(source_fd)

        if not stat.S_ISREG(metadata.st_mode):
            raise ValueError(
                “Backup source is not a regular file.”
            )

        if metadata.st_size > MAX_BACKUP_BYTES:
            raise ValueError(
                “Backup source exceeds the size limit.”
            )

        destination_fd = os.open(
            destination,
            os.O_WRONLY | os.O_CREAT | os.O_EXCL,
            0o600,
        )

        total = 0

        while True:
            chunk = os.read(
                source_fd,
                READ_CHUNK_SIZE,
            )

            if not chunk:
                break

            total += len(chunk)

            if total > MAX_BACKUP_BYTES:
                raise ValueError(
                    “Backup exceeded the size limit.”
                )

            write_all(
                destination_fd,
                chunk,
            )

        os.fsync(destination_fd)

    except Exception:
        if destination_fd is not None:
            os.close(destination_fd)
            destination_fd = None

        try:
            destination.unlink(missing_ok=True)
        except OSError:
            pass

        raise

    finally:
        os.close(source_fd)

        if destination_fd is not None:
            os.close(destination_fd)

    return destination


# =============================================================================
# ATOMIC WRITES
# =============================================================================

def atomic_write(
    destination: Path,
    content: str,
    root: Path,
    backup_existing: bool,
    max_bytes: int,
) -> None:

    encoded = content.encode(“utf-8”)

    if len(encoded) > max_bytes:
        raise ValueError(
            f”Output exceeds configured size limit: {destination}”
        )

    ensure_directory(
        destination.parent,
        root,
    )

    if not safe_path(
        destination,
        root,
        allow_missing=True,
    ):
        raise ValueError(
            f”Unsafe destination: {destination}”
        )

    existed_before = destination.exists()

    if existed_before:
        metadata = destination.lstat()

        if not stat.S_ISREG(metadata.st_mode):
            raise ValueError(
                f”Destination is not a regular file: {destination}”
            )

        if backup_existing:
            backup = backup_file(
                destination,
                root,
            )

            log(
                f”BACKUP: {relative_path(backup, root)}”
            )

    old_mode = 0o644

    if existed_before:
        old_mode = stat.S_IMODE(
            destination.lstat().st_mode
        )

    descriptor = None
    temporary = None

    try:
        descriptor, temporary_name = tempfile.mkstemp(
            prefix=f”.{destination.name}.”,
            suffix=“.tmp”,
            dir=destination.parent,
        )

        temporary = Path(temporary_name)

        os.fchmod(
            descriptor,
            old_mode,
        )

        with os.fdopen(
            descriptor,
            “wb”,
        ) as handle:
            descriptor = None
            handle.write(encoded)
            handle.flush()
            os.fsync(handle.fileno())

        if not safe_path(
            destination,
            root,
            allow_missing=True,
        ):
            raise ValueError(
                “Destination became unsafe before replacement.”
            )

        os.replace(
            temporary,
            destination,
        )

        temporary = None

        try:
            directory_fd = os.open(
                destination.parent,
                os.O_RDONLY,
            )

            try:
                os.fsync(directory_fd)
            finally:
                os.close(directory_fd)

        except OSError:
            pass

    finally:
        if descriptor is not None:
            os.close(descriptor)

        if temporary is not None:
            try:
                temporary.unlink(missing_ok=True)
            except OSError:
                pass


# =============================================================================
# APPLY OUTPUTS
# =============================================================================

def apply_outputs(
    root: Path,
    report: dict[str, Any],
    force: bool,
) -> None:

    report_path = root / REPORT_DIR / “report.json”
    instruction_path = root / INSTRUCTION_FILE

    report_content = (
        json.dumps(
            report,
            indent=2,
            ensure_ascii=False,
            allow_nan=False,
        )
        + “\n”
    )

    atomic_write(
        report_path,
        report_content,
        root,
        backup_existing=report_path.exists(),
        max_bytes=MAX_REPORT_BYTES,
    )

    instruction_content = build_instruction()

    if instruction_path.exists() and not force:
        log(
            “PRESERVED: Existing design directive. “
            “Use —force to replace it.”
        )

    else:
        was_existing = instruction_path.exists()

        atomic_write(
            instruction_path,
            instruction_content,
            root,
            backup_existing=was_existing,
            max_bytes=MAX_REPORT_BYTES,
        )

        action = “UPDATED” if was_existing else “CREATED”

        log(
            f”{action}: {relative_path(instruction_path, root)}”
        )

    log(
        f”CREATED/UPDATED: {relative_path(report_path, root)}”
    )


# =============================================================================
# CLI
# =============================================================================

def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            “Classify MedOrbits HTML pages and audit them against “
            “their nearest folder index.html.”
        )
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=Path(__file__).resolve().parent.parent,
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—apply”,
        action=“store_true”,
        help=“Write the audit report and design directive.”,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Audit without writing files. This is the default.”,
    )

    parser.add_argument(
        “—force”,
        action=“store_true”,
        help=“Replace an existing design directive after backing it up.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Report missing structural features compared with references.”,
    )

    parser.add_argument(
        “—max-files”,
        type=int,
        default=DEFAULT_MAX_FILES,
        help=“Maximum HTML pages to scan.”,
    )

    parser.add_argument(
        “—max-bytes”,
        type=int,
        default=DEFAULT_MAX_BYTES,
        help=“Maximum bytes per HTML file.”,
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

    if args.force and not args.apply:
        parser.error(“—force requires —apply.”)

    if args.apply and args.dry_run:
        parser.error(“—apply and —dry-run cannot be used together.”)

    return args


# =============================================================================
# MAIN
# =============================================================================

def main() -> int:
    args = parse_args()

    try:
        root = validate_root(args.root)

    except ValueError as exc:
        print(
            f”ERROR: {exc}”,
            file=sys.stderr,
        )
        return 2

    print(“=“ * 72)
    print(“MEDORBITS - PAGE-TYPE-AWARE DESIGN AUDIT”)
    print(“=“ * 72)
    print(f”Version:       {VERSION}”)
    print(f”Repository:    {root}”)
    print(f”Apply mode:    {args.apply}”)
    print(f”Strict mode:   {args.strict}”)
    print(f”Max files:     {args.max_files}”)
    print()

    try:
        report = audit_repository(
            root=root,
            strict=args.strict,
            max_files=args.max_files,
            max_bytes=args.max_bytes,
        )

    except (OSError, ValueError) as exc:
        print(
            f”ERROR: Audit failed: {exc}”,
            file=sys.stderr,
        )
        return 2

    print(“PAGE TYPE SUMMARY”)
    print(“-“ * 72)

    for name, count in report[“page_type_counts”].items():
        if count:
            print(
                f”{PAGE_PROFILES[name][‘label’]:<45} {count:>6}”
            )

    print()
    print(f”Pages scanned:       {report[‘pages_scanned’]}”)
    print(f”References found:    {report[‘pages_with_reference’]}”)
    print(f”Pages blocked:       {report[‘pages_blocked’]}”)
    print(f”Pages with warnings: {report[‘pages_with_warnings’]}”)
    print(f”Scan errors:         {report[‘pages_with_scan_errors’]}”)
    print(f”Scan truncated:      {report[‘scan_truncated’]}”)

    print()
    print(“PAGE AUDIT DETAILS”)
    print(“-“ * 72)

    for item in report[“results”]:
        if (
            item.get(“status”) != “REFERENCE_FOUND”
            or item.get(“warnings”)
        ):
            print(
                f”\n[{item.get(‘status’)}] “
                f”{item.get(‘path’)}”
            )

            if item.get(“page_type”):
                print(
                    f”  Type: {item[‘page_type’]}”
                )

            if item.get(“reference”):
                print(
                    f”  Reference: {item[‘reference’]}”
                )

            for warning in item.get(“warnings”, []):
                print(
                    f”  WARNING: {warning}”
                )

    if report[“scan_truncated”]:
        print(
            “\nERROR: The scan reached —max-files. “
            “Increase the limit to complete the audit.”,
            file=sys.stderr,
        )

    if args.apply:
        try:
            apply_outputs(
                root,
                report,
                args.force,
            )

        except (OSError, ValueError) as exc:
            print(
                f”ERROR: Could not write outputs: {exc}”,
                file=sys.stderr,
            )
            return 2

    else:
        print()
        print(“AUDIT-ONLY MODE”)
        print(“No files were created or modified.”)
        print(
            “Use —apply to create the report and design directive.”
        )

    print()
    print(“IMPORTANT”)
    print(“-“ * 72)
    print(
        “Each page type receives its own design requirements.”
    )
    print(
        “The nearest valid folder index.html remains its visual reference.”
    )
    print(
        “This tool does not automatically redesign HTML pages.”
    )
    print(
        “An implementation process must apply and validate the requirements.”
    )

    if (
        report[“scan_truncated”]
        or report[“pages_with_scan_errors”]
    ):
        return 2

    if args.strict and (
        report[“pages_blocked”] > 0
        or report[“pages_with_warnings”] > 0
    ):
        return 1

    print(“\nRESULT: AUDIT COMPLETED.”)
    return 0


if __name__ == “__main__”:
    raise SystemExit(main())