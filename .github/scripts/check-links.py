
#!/usr/bin/env python3
“””
===============================================================================
MEDORBITS — REPOSITORY LINK VALIDATOR
File: .github/scripts/check-links.py
Version: 3.0.0

Purpose:
    Detect broken local links, invalid references and malformed URLs in
    repository Markdown, MDX and HTML files.

Features:
    - Markdown inline link validation
    - Markdown image reference validation
    - Markdown reference-style link validation
    - HTML href and src validation
    - HTML id and name anchor extraction
    - GitHub-style Markdown heading anchors
    - Duplicate heading anchor handling
    - Relative and repository-root path resolution
    - URL-encoded path and fragment handling
    - External HTTP/HTTPS/FTP URL syntax validation
    - Git-tracked file scanning
    - Optional working-tree scanning
    - Symbolic link protection
    - UTF-8 validation
    - Configurable file-size limit
    - Incomplete scan reporting
    - CI-compatible exit codes

Requirements:
    Python 3.10+

Usage:
    python .github/scripts/check-links.py
    python .github/scripts/check-links.py —all-files
    python .github/scripts/check-links.py —strict
    python .github/scripts/check-links.py —all-files —strict
    python .github/scripts/check-links.py —directory pages
    python .github/scripts/check-links.py —version
    python .github/scripts/check-links.py —help

Exit codes:
    0 = No broken links detected and scan completed
    1 = Broken links detected
    2 = Execution error or incomplete strict scan

Limitations:
    - External websites are not contacted.
    - JavaScript-generated links are not evaluated.
    - Markdown parsing supports common inline and reference syntax,
      not every possible CommonMark extension.
    - Links inside dynamically generated content are not inspected.
===============================================================================
“””

from __future__ import annotations

import argparse
import os
import re
import subprocess
import sys

from dataclasses import dataclass, field
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit


# =============================================================================
# CONFIGURATION
# =============================================================================

VERSION = “3.0.0”

ROOT = Path(__file__).resolve().parents[2]

DEFAULT_DIRECTORY = ROOT

MAX_FILE_SIZE = 2 * 1024 * 1024

SUPPORTED_EXTENSIONS = {
    “.md”,
    “.mdx”,
    “.html”,
    “.htm”,
}

EXCLUDED_DIRECTORIES = {
    “.git”,
    “.hg”,
    “.svn”,
    “node_modules”,
    “.venv”,
    “venv”,
    “__pycache__”,
    “dist”,
    “build”,
    “coverage”,
    “.next”,
    “.nuxt”,
    “.cache”,
    “.turbo”,
}

EXCLUDED_FILES = {
    “.DS_Store”,
    “Thumbs.db”,
}

IGNORED_SCHEMES = {
    “mailto”,
    “tel”,
    “sms”,
    “javascript”,
    “data”,
    “blob”,
}

SUPPORTED_EXTERNAL_SCHEMES = {
    “http”,
    “https”,
    “ftp”,
}

# =============================================================================
# REGULAR EXPRESSIONS
# =============================================================================

# Markdown inline links and images.
# Supports angle-bracket destinations and ordinary destinations with
# one level of nested parentheses.
MARKDOWN_LINK_PATTERN = re.compile(
    r”””
    !?
    \[
        (?:\\.|[^\]])*
    \]
    \(
        \s*
        (?:
            <([^>\n]+)>
            |
            (
                (?:
                    \\.|
                    [^()\s]|
                    \([^()\n]*\)
                )+
            )
        )
        (?:\s+(?:’[^’]*’|”[^”]*”|\([^)]*\)))?
        \s*
    \)
    “””,
    re.VERBOSE,
)

# Markdown reference definitions.
MARKDOWN_REFERENCE_DEFINITION_PATTERN = re.compile(
    r”””
    ^[ \t]{0,3}
    \[([^\]]+)\]:
    [ \t]*
    (?:
        <([^>\n]+)>
        |
        (\S+)
    )
    “””,
    re.MULTILINE | re.VERBOSE,
)

# Markdown reference-style links and images.
MARKDOWN_REFERENCE_USE_PATTERN = re.compile(
    r”””
    !?
    \[
        (?:\\.|[^\]])*
    \]
    (?:
        \[
            ([^\]]*)
        \]
        |
        (?!\()
    )
    “””,
    re.VERBOSE,
)

HEADING_PATTERN = re.compile(
    r”^[ \t]{0,3}#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$”,
    re.MULTILINE,
)

SETEXT_HEADING_PATTERN = re.compile(
    r”(?m)^(.+)\n[ \t]*(?:={3,}|-{3,})[ \t]*$”
)

FENCED_CODE_PATTERN = re.compile(
    r”(?ms)^[ \t]{0,3}(`{3,}|~{3,})[^\n]*\n.*?^[ \t]{0,3}\1[ \t]*$”
)

HTML_COMMENT_PATTERN = re.compile(
    r”<!—.*?—>”,
    re.DOTALL,
)

INLINE_CODE_PATTERN = re.compile(
    r”(?<!`)`+[^`\n]*`+(?!`)”
)


# =============================================================================
# DATA MODEL
# =============================================================================

@dataclass
class LinkFinding:
    “””Represent a broken repository link.”””

    file: str
    line: int
    target: str
    reason: str


@dataclass
class ScanReport:
    “””Collect repository scan results.”””

    files_discovered: int = 0
    files_scanned: int = 0
    files_skipped: int = 0

    findings: list[LinkFinding] = field(
        default_factory=list
    )

    warnings: list[str] = field(
        default_factory=list
    )

    @property
    def broken_links(self) -> int:
        return len(self.findings)

    @property
    def incomplete(self) -> bool:
        return self.files_skipped > 0 or bool(self.warnings)


@dataclass
class ExtractedLink:
    “””Represent an extracted link and its source location.”””

    line: int
    target: str


# =============================================================================
# HTML PARSER
# =============================================================================

class RepositoryHTMLParser(HTMLParser):
    “””Extract HTML href, src and anchor attributes.”””

    LINK_ATTRIBUTES = {
        “href”,
        “src”,
        “poster”,
        “action”,
        “formaction”,
    }

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)

        self.links: list[ExtractedLink] = []
        self.anchors: set[str] = set()

    def handle_starttag(
        self,
        tag: str,
        attrs: list[tuple[str, str | None]],
    ) -> None:

        self._process_attributes(attrs)

    def handle_startendtag(
        self,
        tag: str,
        attrs: list[tuple[str, str | None]],
    ) -> None:

        self._process_attributes(attrs)

    def _process_attributes(
        self,
        attrs: list[tuple[str, str | None]],
    ) -> None:

        line_number = self.getpos()[0]

        for name, value in attrs:

            if value is None:
                continue

            name = name.lower()

            if name in {“id”, “name”}:
                self.anchors.add(value)

            if name in self.LINK_ATTRIBUTES:

                self.links.append(
                    ExtractedLink(
                        line=line_number,
                        target=value.strip(),
                    )
                )


# =============================================================================
# PATH SAFETY
# =============================================================================

def ensure_inside_repository(path: Path) -> Path:
    “””Resolve a path and ensure it remains inside the repository.”””

    root = ROOT.resolve()
    resolved = path.resolve()

    try:
        resolved.relative_to(root)

    except ValueError as exc:
        raise ValueError(
            “Path resolves outside the repository root.”
        ) from exc

    return resolved


def relative_path(path: Path) -> str:
    “””Return a repository-relative display path.”””

    try:
        return str(path.relative_to(ROOT))

    except ValueError:
        return str(path)


# =============================================================================
# FILE EXCLUSIONS
# =============================================================================

def is_excluded(path: Path) -> bool:
    “””Determine whether a file or directory should be excluded.”””

    if any(
        part in EXCLUDED_DIRECTORIES
        for part in path.parts
    ):
        return True

    if path.name in EXCLUDED_FILES:
        return True

    return False


# =============================================================================
# FILE DISCOVERY
# =============================================================================

def get_tracked_files() -> list[Path]:
    “””Return Git-tracked Markdown and HTML files.”””

    try:
        result = subprocess.run(
            [
                “git”,
                “-C”,
                str(ROOT),
                “ls-files”,
                “-z”,
            ],
            check=True,
            capture_output=True,
            text=False,
        )

    except FileNotFoundError as exc:
        raise RuntimeError(
            “Git executable not found.”
        ) from exc

    except subprocess.CalledProcessError as exc:
        raise RuntimeError(
            “Unable to retrieve Git-tracked files.”
        ) from exc

    files: list[Path] = []

    for item in result.stdout.split(b”\0”):

        if not item:
            continue

        relative = Path(os.fsdecode(item))

        if relative.suffix.lower() not in SUPPORTED_EXTENSIONS:
            continue

        if is_excluded(relative):
            continue

        absolute = ROOT / relative

        if absolute.is_symlink():
            continue

        if not absolute.is_file():
            continue

        try:
            ensure_inside_repository(absolute)

        except ValueError:
            continue

        files.append(absolute)

    return sorted(
        set(files),
        key=lambda item: str(item).lower(),
    )


def get_all_files(
    directory: Path,
) -> list[Path]:
    “””Return eligible working-tree files without following symlinks.”””

    directory = ensure_inside_repository(directory)

    if not directory.exists():
        raise FileNotFoundError(
            f”Directory does not exist: {directory}”
        )

    if not directory.is_dir():
        raise NotADirectoryError(
            f”Not a directory: {directory}”
        )

    files: list[Path] = []

    def handle_walk_error(error: OSError) -> None:
        raise error

    for current_root, directories, filenames in os.walk(
        directory,
        topdown=True,
        followlinks=False,
        onerror=handle_walk_error,
    ):

        current = Path(current_root)

        directories[:] = [
            name
            for name in directories
            if (
                name not in EXCLUDED_DIRECTORIES
                and not (current / name).is_symlink()
            )
        ]

        for filename in filenames:

            path = current / filename

            if path.is_symlink():
                continue

            if path.suffix.lower() not in SUPPORTED_EXTENSIONS:
                continue

            if is_excluded(path.relative_to(ROOT)):
                continue

            if not path.is_file():
                continue

            files.append(path)

    return sorted(
        files,
        key=lambda item: str(item).lower(),
    )


# =============================================================================
# DOCUMENT CLEANING
# =============================================================================

def mask_matches(
    content: str,
    pattern: re.Pattern[str],
) -> str:
    “””Mask matched text while preserving source line numbers.”””

    def replacement(match: re.Match[str]) -> str:
        return re.sub(
            r”[^\n]”,
            “ “,
            match.group(0),
        )

    return pattern.sub(
        replacement,
        content,
    )


def clean_document(content: str) -> str:
    “””
    Remove comments, fenced code and inline code.

    Newline positions are preserved so link line numbers remain accurate.
    “””

    content = mask_matches(
        content,
        HTML_COMMENT_PATTERN,
    )

    content = mask_matches(
        content,
        FENCED_CODE_PATTERN,
    )

    content = mask_matches(
        content,
        INLINE_CODE_PATTERN,
    )

    return content


# =============================================================================
# MARKDOWN REFERENCE DEFINITIONS
# =============================================================================

def normalize_reference_label(label: str) -> str:
    “””Normalize Markdown reference labels.”””

    return “ “.join(
        label.strip().split()
    ).casefold()


def extract_reference_definitions(
    content: str,
) -> dict[str, str]:
    “””Extract Markdown reference definitions.”””

    definitions: dict[str, str] = {}

    for match in MARKDOWN_REFERENCE_DEFINITION_PATTERN.finditer(
        content
    ):

        label = normalize_reference_label(
            match.group(1)
        )

        target = (
            match.group(2)
            or match.group(3)
            or “”
        ).strip()

        if label and target:
            definitions.setdefault(label, target)

    return definitions


# =============================================================================
# MARKDOWN LINK EXTRACTION
# =============================================================================

def extract_markdown_links(
    content: str,
) -> list[ExtractedLink]:
    “””Extract common Markdown inline and reference-style links.”””

    links: list[ExtractedLink] = []

    definitions = extract_reference_definitions(
        content
    )

    for match in MARKDOWN_LINK_PATTERN.finditer(content):

        target = (
            match.group(1)
            or match.group(2)
            or “”
        ).strip()

        if not target:
            continue

        links.append(
            ExtractedLink(
                line=content.count(“\n”, 0, match.start()) + 1,
                target=target,
            )
        )

    # Validate reference definitions themselves.
    for match in MARKDOWN_REFERENCE_DEFINITION_PATTERN.finditer(
        content
    ):

        target = (
            match.group(2)
            or match.group(3)
            or “”
        ).strip()

        if target:

            links.append(
                ExtractedLink(
                    line=content.count(“\n”, 0, match.start()) + 1,
                    target=target,
                )
            )

    # Resolve full, collapsed and shortcut reference usages.
    for match in MARKDOWN_REFERENCE_USE_PATTERN.finditer(
        content
    ):

        if match.start() > 0 and content[match.start() - 1] == “!”:
            pass

        if match.end() < len(content) and content[match.end()] == “(“:
            continue

        label = match.group(1)

        if label is None:
            # Shortcut reference: [label]
            raw = match.group(0)
            label = raw.lstrip(“!”)[1:-1]

        if not label:
            raw = match.group(0)
            label = raw.lstrip(“!”)[1:-1]

        normalized = normalize_reference_label(label)

        target = definitions.get(normalized)

        if target:

            links.append(
                ExtractedLink(
                    line=content.count(“\n”, 0, match.start()) + 1,
                    target=target,
                )
            )

    return links


# =============================================================================
# HTML LINK EXTRACTION
# =============================================================================

def extract_html_data(
    content: str,
) -> tuple[list[ExtractedLink], set[str]]:
    “””Extract HTML links and explicit anchor identifiers.”””

    parser = RepositoryHTMLParser()

    try:
        parser.feed(content)
        parser.close()

    except Exception as exc:
        raise ValueError(
            f”Unable to parse HTML attributes: {exc}”
        ) from exc

    return parser.links, parser.anchors


# =============================================================================
# DOCUMENT ANCHORS
# =============================================================================

def slugify_heading(
    heading: str,
) -> str:
    “””Generate a GitHub-style Markdown heading slug.”””

    heading = re.sub(
        r”`([^`]*)`”,
        r”\1”,
        heading,
    )

    heading = re.sub(
        r”\[([^\]]+)\]\([^)]+\)”,
        r”\1”,
        heading,
    )

    heading = heading.strip().lower()

    # Preserve Unicode letters and numbers.
    heading = re.sub(
        r”[^\w\- ]”,
        “”,
        heading,
        flags=re.UNICODE,
    )

    heading = re.sub(
        r”\s+”,
        “-“,
        heading,
    )

    return heading


def extract_anchors(
    content: str,
    explicit_anchors: set[str] | None = None,
) -> set[str]:
    “””Extract Markdown heading anchors and explicit HTML anchors.”””

    anchors = set(
        explicit_anchors or set()
    )

    counts: dict[str, int] = {}

    for match in HEADING_PATTERN.finditer(content):

        heading = match.group(1)

        slug = slugify_heading(heading)

        if not slug:
            continue

        count = counts.get(slug, 0)

        final_slug = (
            slug
            if count == 0
            else f”{slug}-{count}”
        )

        counts[slug] = count + 1

        anchors.add(final_slug)

    for match in SETEXT_HEADING_PATTERN.finditer(content):

        slug = slugify_heading(
            match.group(1)
        )

        if slug:
            count = counts.get(slug, 0)

            final_slug = (
                slug
                if count == 0
                else f”{slug}-{count}”
            )

            counts[slug] = count + 1

            anchors.add(final_slug)

    return anchors


# =============================================================================
# DOCUMENT CACHE
# =============================================================================

def read_document(
    path: Path,
    cache: dict[Path, str],
) -> str:
    “””Read and cache a document.”””

    resolved = ensure_inside_repository(path)

    if resolved not in cache:

        cache[resolved] = resolved.read_text(
            encoding=“utf-8”
        )

    return cache[resolved]


# =============================================================================
# LOCAL LINK RESOLUTION
# =============================================================================

def resolve_local_target(
    source_file: Path,
    target: str,
) -> tuple[Path | None, str]:
    “””Resolve a local link into a repository path and fragment.”””

    try:
        parsed = urlsplit(target)

    except ValueError:
        return None, “”

    path_part = unquote(parsed.path)
    anchor = unquote(parsed.fragment)

    if not path_part:
        return source_file, anchor

    if path_part.startswith(“/“):
        resolved = ROOT / path_part.lstrip(“/“)

    else:
        resolved = source_file.parent / path_part

    try:
        resolved = ensure_inside_repository(resolved)

    except (ValueError, OSError):
        return None, anchor

    return resolved, anchor


# =============================================================================
# URL VALIDATION
# =============================================================================

def validate_external_url(
    target: str,
    scheme: str,
    parsed,
) -> str | None:
    “””Perform syntax-only validation of an external URL.”””

    if scheme in SUPPORTED_EXTERNAL_SCHEMES:

        if not parsed.netloc:
            return “External URL has no hostname.”

        if scheme in {“http”, “https”} and not parsed.hostname:
            return “External URL has an invalid hostname.”

        try:
            if parsed.port is not None and not (
                1 <= parsed.port <= 65535
            ):
                return “External URL has an invalid port.”

        except ValueError:
            return “External URL has an invalid port.”

        if any(character.isspace() for character in target):
            return “External URL contains whitespace.”

        return None

    return None


# =============================================================================
# TARGET VALIDATION
# =============================================================================

def validate_target(
    source_file: Path,
    target: str,
    document_cache: dict[Path, str],
    anchor_cache: dict[Path, set[str]],
    explicit_anchor_cache: dict[Path, set[str]],
) -> str | None:
    “””Return an error reason when a link target is invalid.”””

    if not target:
        return “Empty link target.”

    if any(
        character in target
        for character in (“\n”, “\r”, “\x00”)
    ):
        return “Link target contains invalid control characters.”

    try:
        parsed = urlsplit(target)

    except ValueError:
        return “Malformed URL.”

    scheme = parsed.scheme.lower()

    if scheme in IGNORED_SCHEMES:
        return None

    if scheme in SUPPORTED_EXTERNAL_SCHEMES:
        return validate_external_url(
            target,
            scheme,
            parsed,
        )

    if scheme == “file”:
        return “File URI references are not supported.”

    if scheme:
        return f”Unsupported URL scheme: {scheme}”

    resolved, anchor = resolve_local_target(
        source_file,
        target,
    )

    if resolved is None:
        return “Target resolves outside the repository.”

    if not resolved.exists():
        return “Local target does not exist.”

    if not resolved.is_file() and not resolved.is_dir():
        return “Target is not a file or directory.”

    if anchor:

        if not resolved.is_file():
            return “Anchor target is not a file.”

        if resolved.suffix.lower() not in SUPPORTED_EXTENSIONS:
            return “Anchor validation is supported only for Markdown and HTML files.”

        try:
            content = read_document(
                resolved,
                document_cache,
            )

        except (OSError, UnicodeDecodeError, ValueError):
            return “Unable to read anchor target.”

        if resolved not in anchor_cache:

            cleaned = clean_document(content)

            html_anchors = explicit_anchor_cache.get(
                resolved,
                set(),
            )

            anchor_cache[resolved] = extract_anchors(
                cleaned,
                html_anchors,
            )

        if anchor not in anchor_cache[resolved]:
            return f”Anchor not found: #{anchor}”

    return None


# =============================================================================
# DOCUMENT SCANNING
# =============================================================================

def scan_file(
    path: Path,
    document_cache: dict[Path, str],
    anchor_cache: dict[Path, set[str]],
    explicit_anchor_cache: dict[Path, set[str]],
    report: ScanReport,
) -> None:
    “””Scan one document and collect broken links.”””

    try:

        if path.is_symlink():
            report.files_skipped += 1
            report.warnings.append(
                f”{relative_path(path)}: symbolic link skipped.”
            )
            return

        ensure_inside_repository(path)

        if path.stat().st_size > MAX_FILE_SIZE:

            report.files_skipped += 1

            report.warnings.append(
                f”{relative_path(path)}: exceeds the “
                f”{MAX_FILE_SIZE}-byte file-size limit.”
            )

            return

        content = path.read_text(
            encoding=“utf-8”
        )

    except UnicodeDecodeError:

        report.files_skipped += 1

        report.warnings.append(
            f”{relative_path(path)}: invalid UTF-8 encoding.”
        )

        return

    except (OSError, ValueError) as exc:

        report.files_skipped += 1

        report.warnings.append(
            f”{relative_path(path)}: unable to read file ({exc}).”
        )

        return

    report.files_scanned += 1

    document_cache[path] = content

    cleaned = clean_document(content)

    try:
        markdown_links = extract_markdown_links(
            cleaned
        )

        html_links, explicit_anchors = extract_html_data(
            cleaned
        )

    except ValueError as exc:

        report.files_skipped += 1

        report.warnings.append(
            f”{relative_path(path)}: {exc}”
        )

        return

    explicit_anchor_cache[path] = explicit_anchors

    anchor_cache[path] = extract_anchors(
        cleaned,
        explicit_anchors,
    )

    all_links = markdown_links + html_links

    seen: set[tuple[int, str]] = set()

    for link in all_links:

        key = (
            link.line,
            link.target,
        )

        if key in seen:
            continue

        seen.add(key)

        reason = validate_target(
            source_file=path,
            target=link.target,
            document_cache=document_cache,
            anchor_cache=anchor_cache,
            explicit_anchor_cache=explicit_anchor_cache,
        )

        if reason:

            report.findings.append(
                LinkFinding(
                    file=relative_path(path),
                    line=link.line,
                    target=link.target,
                    reason=reason,
                )
            )


# =============================================================================
# REPOSITORY SCANNING
# =============================================================================

def scan_repository(
    all_files: bool = False,
    directory: Path = DEFAULT_DIRECTORY,
) -> ScanReport:
    “””Scan repository documents and return a structured report.”””

    report = ScanReport()

    if all_files:
        files = get_all_files(directory)

    else:
        files = get_tracked_files()

    report.files_discovered = len(files)

    print(
        f”[INFO] Discovered {len(files)} document(s).”
    )

    document_cache: dict[Path, str] = {}

    anchor_cache: dict[Path, set[str]] = {}

    explicit_anchor_cache: dict[Path, set[str]] = {}

    for path in files:

        scan_file(
            path=path,
            document_cache=document_cache,
            anchor_cache=anchor_cache,
            explicit_anchor_cache=explicit_anchor_cache,
            report=report,
        )

    return report


# =============================================================================
# REPORTING
# =============================================================================

def print_report(
    report: ScanReport,
) -> None:
    “””Display repository link validation results.”””

    print()
    print(“=“ * 76)
    print(“MEDORBITS REPOSITORY LINK VALIDATION”)
    print(“=“ * 76)

    if report.findings:

        for finding in report.findings:

            print(
                f”[BROKEN] {finding.file}:{finding.line}”
            )

            print(
                f”  Target: {finding.target}”
            )

            print(
                f”  Reason: {finding.reason}”
            )

    else:

        print(
            “[PASS] No broken links detected.”
        )

    if report.warnings:

        print()
        print(“SCAN WARNINGS:”)

        for warning in report.warnings:
            print(
                f”[WARNING] {warning}”
            )

    print()
    print(
        f”Files discovered : {report.files_discovered}”
    )

    print(
        f”Files scanned    : {report.files_scanned}”
    )

    print(
        f”Files skipped    : {report.files_skipped}”
    )

    print(
        f”Broken links     : {report.broken_links}”
    )

    print(
        f”Warnings         : {len(report.warnings)}”
    )

    print(“=“ * 76)

    if report.findings:

        print(
            “[FAILED] Broken repository links detected.”
        )

    elif report.incomplete:

        print(
            “[WARNING] Repository link scan was incomplete.”
        )

    else:

        print(
            “[SUCCESS] Repository link validation passed.”
        )


# =============================================================================
# ARGUMENT PARSING
# =============================================================================

def parse_args() -> argparse.Namespace:
    “””Parse command-line arguments.”””

    parser = argparse.ArgumentParser(
        description=(
            “MedOrbits repository link validator.”
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—all-files”,
        action=“store_true”,
        help=(
            “Scan eligible tracked and untracked working-tree files.”
        ),
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=(
            “Return exit code 2 when files cannot be fully scanned.”
        ),
    )

    parser.add_argument(
        “—directory”,
        type=Path,
        default=DEFAULT_DIRECTORY,
        help=(
            “Working-tree directory to scan with —all-files.”
        ),
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits Link Validator {VERSION}”,
    )

    return parser.parse_args()


# =============================================================================
# MAIN
# =============================================================================

def main() -> int:
    “””Execute repository link validation.”””

    try:

        args = parse_args()

        directory = args.directory.expanduser()

        if not directory.is_absolute():
            directory = ROOT / directory

        directory = ensure_inside_repository(
            directory
        )

        print(
            f”[INFO] MedOrbits Link Validator {VERSION}”
        )

        print(
            f”[INFO] Repository: {ROOT}”
        )

        print(
            f”[INFO] All files: {args.all_files}”
        )

        print(
            f”[INFO] Strict mode: {args.strict}”
        )

        if args.all_files:
            print(
                f”[INFO] Scan directory: {directory}”
            )

        report = scan_repository(
            all_files=args.all_files,
            directory=directory,
        )

        print_report(report)

        if report.findings:
            return 1

        if args.strict and report.incomplete:
            return 2

        return 0

    except KeyboardInterrupt:

        print(
            “\n[ERROR] Link validation interrupted.”,
            file=sys.stderr,
        )

        return 2

    except (OSError, RuntimeError, ValueError) as exc:

        print(
            f”[ERROR] Link validation failed: {exc}”,
            file=sys.stderr,
        )

        return 2


if __name__ == “__main__”:
    raise SystemExit(main())


# =============================================================================
# END OF MEDORBITS REPOSITORY LINK VALIDATOR
# =============================================================================
