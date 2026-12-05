
#!/usr/bin/env python3
"""
===============================================================================
MEDORBITS -- REPOSITORY LINK VALIDATOR
File: .github/scripts/check-links.py
Version: 3.1.0

Purpose:
    Detect broken local links, invalid references and malformed URLs in
    repository Markdown, MDX and HTML files.

Features:
    - Markdown inline links and images
    - Markdown reference-style links and images
    - HTML href, src, poster, action and formaction attributes
    - HTML id and name anchor extraction
    - GitHub-style Markdown heading anchors
    - Duplicate heading anchor handling
    - Relative and repository-root path resolution
    - URL-encoded paths and fragments
    - External HTTP, HTTPS and FTP URL syntax validation
    - Git-tracked scanning by default
    - Optional working-tree scanning
    - Symlink protection
    - UTF-8 validation
    - Configurable file-size limit
    - Incomplete scan reporting
    - CI-compatible exit codes

Requirements:
    Python 3.10+

Exit codes:
    0 = No broken links; scan completed, or incomplete non-strict scan
    1 = Broken links detected
    2 = Execution error or incomplete strict scan

Limitations:
    - External websites are not contacted.
    - JavaScript-generated links are not evaluated.
    - Markdown parsing supports common syntax, not every extension.
===============================================================================
"""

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


VERSION = "3.1.0"
ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DIRECTORY = ROOT
DEFAULT_MAX_FILE_SIZE = 2 * 1024 * 1024

SUPPORTED_EXTENSIONS = {
    ".md",
    ".mdx",
    ".html",
    ".htm",
}

EXCLUDED_DIRECTORIES = {
    ".git",
    ".hg",
    ".svn",
    "node_modules",
    ".venv",
    "venv",
    "__pycache__",
    "dist",
    "build",
    "coverage",
    ".next",
    ".nuxt",
    ".cache",
    ".turbo",
}

EXCLUDED_FILES = {
    ".DS_Store",
    "Thumbs.db",
}

IGNORED_SCHEMES = {
    "mailto",
    "tel",
    "sms",
    "javascript",
    "data",
    "blob",
}

SUPPORTED_EXTERNAL_SCHEMES = {
    "http",
    "https",
    "ftp",
}


# =============================================================================
# REGULAR EXPRESSIONS
# =============================================================================

FENCED_CODE_PATTERN = re.compile(
    r"(?ms)^[ \t]{0,3}(`{3,}|~{3,})[^\n]*\n"
    r".*?^[ \t]{0,3}\1[ \t]*$"
)

HTML_COMMENT_PATTERN = re.compile(
    r"<!--.*?-->",
    re.DOTALL,
)

INLINE_CODE_PATTERN = re.compile(
    r"(?<!`)`+[^`\n]*`+(?!`)"
)

MARKDOWN_INLINE_LINK_PATTERN = re.compile(
    r"""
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
                    \\.
                    |
                    [^()\s]
                    |
                    \([^()\n]*\)
                )+
            )
        )
        (?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?
        \s*
    \)
    """,
    re.VERBOSE,
)

MARKDOWN_REFERENCE_DEFINITION_PATTERN = re.compile(
    r"""
    ^[ \t]{0,3}
    \[([^\]]+)\]:
    [ \t]*
    (?:
        <([^>\n]+)>
        |
        (\S+)
    )
    """,
    re.MULTILINE | re.VERBOSE,
)

MARKDOWN_REFERENCE_USE_PATTERN = re.compile(
    r"""
    !?
    \[
        ((?:\\.|[^\]])*)
    \]
    (?:
        \[
            ((?:\\.|[^\]])*)
        \]
        |
        (?!\s*\()
    )
    """,
    re.VERBOSE,
)

ATX_HEADING_PATTERN = re.compile(
    r"^[ \t]{0,3}#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$",
    re.MULTILINE,
)

SETEXT_HEADING_PATTERN = re.compile(
    r"(?m)^(.+)\n[ \t]*(?:={3,}|-{3,})[ \t]*$"
)


# =============================================================================
# DATA MODELS
# =============================================================================

@dataclass
class LinkFinding:
    file: str
    line: int
    target: str
    reason: str


@dataclass
class ExtractedLink:
    line: int
    target: str


@dataclass
class ScanReport:
    files_discovered: int = 0
    files_scanned: int = 0
    files_skipped: int = 0

    findings: list[LinkFinding] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    @property
    def broken_links(self) -> int:
        return len(self.findings)

    @property
    def incomplete(self) -> bool:
        return self.files_skipped > 0 or bool(self.warnings)


# =============================================================================
# HTML PARSER
# =============================================================================

class RepositoryHTMLParser(HTMLParser):
    """Extract HTML links and anchor identifiers."""

    LINK_ATTRIBUTES = {
        "href",
        "src",
        "poster",
        "action",
        "formaction",
    }

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.links: list[ExtractedLink] = []
        self.anchors: set[str] = set()

    def handle_starttag(self, tag, attrs) -> None:
        self._process_attributes(attrs)

    def handle_startendtag(self, tag, attrs) -> None:
        self._process_attributes(attrs)

    def _process_attributes(self, attrs) -> None:
        line_number = self.getpos()[0]

        for name, value in attrs:
            if value is None:
                continue

            name = name.lower()
            value = value.strip()

            if name in {"id", "name"} and value:
                self.anchors.add(value)

            if name in self.LINK_ATTRIBUTES and value:
                self.links.append(
                    ExtractedLink(
                        line=line_number,
                        target=value,
                    )
                )


# =============================================================================
# PATH SAFETY
# =============================================================================

def ensure_inside_repository(path: Path) -> Path:
    """Resolve a path and reject paths outside the repository."""

    root = ROOT.resolve(strict=True)
    resolved = path.resolve(strict=False)

    try:
        resolved.relative_to(root)
    except ValueError as exc:
        raise ValueError(
            "Path resolves outside the repository root."
        ) from exc

    return resolved


def relative_path(path: Path) -> str:
    try:
        return str(path.relative_to(ROOT))
    except ValueError:
        return str(path)


def is_excluded(path: Path) -> bool:
    if any(part in EXCLUDED_DIRECTORIES for part in path.parts):
        return True

    return path.name in EXCLUDED_FILES


def validate_regular_file(path: Path) -> tuple[bool, str | None]:
    """Reject symlinks and paths escaping the repository."""

    try:
        if path.is_symlink():
            return False, "Symbolic link skipped"

        resolved = path.resolve(strict=True)
        resolved.relative_to(ROOT.resolve(strict=True))

        if not resolved.is_file():
            return False, "Not a regular file"

        return True, None

    except FileNotFoundError:
        return False, "File does not exist"

    except ValueError:
        return False, "Path escapes repository root"

    except OSError:
        return False, "Unable to inspect file"


# =============================================================================
# GIT AND FILE DISCOVERY
# =============================================================================

def run_git(*arguments: str) -> bytes:
    try:
        result = subprocess.run(
            ["git", "-C", str(ROOT), *arguments],
            capture_output=True,
            check=True,
            timeout=30,
        )
        return result.stdout

    except FileNotFoundError as exc:
        raise RuntimeError("Git executable not found.") from exc

    except subprocess.TimeoutExpired as exc:
        raise RuntimeError("Git command timed out.") from exc

    except subprocess.CalledProcessError as exc:
        raise RuntimeError("Git command failed.") from exc


def get_tracked_files() -> list[Path]:
    """Return eligible Git-tracked Markdown and HTML files."""

    output = run_git("ls-files", "-z")
    files: list[Path] = []

    for item in output.split(b"\x00"):
        if not item:
            continue

        relative = Path(os.fsdecode(item))

        if relative.is_absolute() or ".." in relative.parts:
            continue

        if relative.suffix.lower() not in SUPPORTED_EXTENSIONS:
            continue

        if is_excluded(relative):
            continue

        absolute = ROOT / relative

        valid, _ = validate_regular_file(absolute)

        if valid:
            files.append(absolute)

    return sorted(set(files), key=lambda item: str(item).lower())


def get_all_files(directory: Path) -> list[Path]:
    """Discover working-tree files without following symbolic links."""

    directory = ensure_inside_repository(directory)

    if not directory.exists():
        raise FileNotFoundError(
            f"Directory does not exist: {directory}"
        )

    if directory.is_symlink():
        raise ValueError("Scan directory cannot be a symbolic link.")

    if not directory.is_dir():
        raise NotADirectoryError(
            f"Not a directory: {directory}"
        )

    files: list[Path] = []

    def on_walk_error(error: OSError) -> None:
        raise error

    for current_root, directories, filenames in os.walk(
        directory,
        topdown=True,
        followlinks=False,
        onerror=on_walk_error,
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

            valid, _ = validate_regular_file(path)

            if valid:
                files.append(path)

    return sorted(set(files), key=lambda item: str(item).lower())


# =============================================================================
# DOCUMENT CLEANING
# =============================================================================

def mask_matches(content: str, pattern: re.Pattern) -> str:
    """Replace matched content while preserving newlines."""

    def replace(match: re.Match) -> str:
        return re.sub(r"[^\n]", " ", match.group(0))

    return pattern.sub(replace, content)


def clean_document(content: str) -> str:
    """
    Remove comments and code examples before link extraction.

    Newlines are preserved for accurate line reporting.
    """

    content = mask_matches(content, HTML_COMMENT_PATTERN)
    content = mask_matches(content, FENCED_CODE_PATTERN)
    content = mask_matches(content, INLINE_CODE_PATTERN)

    return content


# =============================================================================
# MARKDOWN REFERENCE LINKS
# =============================================================================

def normalize_reference_label(label: str) -> str:
    return " ".join(label.strip().split()).casefold()


def extract_reference_definitions(
    content: str,
) -> tuple[dict[str, str], set[int]]:
    """Extract reference definitions and their line numbers."""

    definitions: dict[str, str] = {}
    definition_lines: set[int] = set()

    for match in MARKDOWN_REFERENCE_DEFINITION_PATTERN.finditer(content):
        label = normalize_reference_label(match.group(1))
        target = (match.group(2) or match.group(3) or "").strip()

        if label and target:
            definitions.setdefault(label, target)
            definition_lines.add(
                content.count("\n", 0, match.start()) + 1
            )

    return definitions, definition_lines


def extract_markdown_links(content: str) -> list[ExtractedLink]:
    """Extract inline, image and reference-style Markdown links."""

    links: list[ExtractedLink] = []

    definitions, definition_lines = extract_reference_definitions(
        content
    )

    # Inline links and images.
    for match in MARKDOWN_INLINE_LINK_PATTERN.finditer(content):
        target = (match.group(1) or match.group(2) or "").strip()

        if target:
            links.append(
                ExtractedLink(
                    line=content.count("\n", 0, match.start()) + 1,
                    target=target,
                )
            )

    # Reference definitions themselves are link destinations.
    for match in MARKDOWN_REFERENCE_DEFINITION_PATTERN.finditer(content):
        target = (match.group(2) or match.group(3) or "").strip()

        if target:
            links.append(
                ExtractedLink(
                    line=content.count("\n", 0, match.start()) + 1,
                    target=target,
                )
            )

    # Reference-style usages: [label][id], [label][] and [label].
    for match in MARKDOWN_REFERENCE_USE_PATTERN.finditer(content):
        line = content.count("\n", 0, match.start()) + 1

        if line in definition_lines:
            continue

        visible_label = match.group(1)
        reference_label = match.group(2)

        if reference_label is None or reference_label == "":
            reference_label = visible_label

        normalized = normalize_reference_label(reference_label)
        target = definitions.get(normalized)

        if target:
            links.append(
                ExtractedLink(
                    line=line,
                    target=target,
                )
            )

    return links


# =============================================================================
# HTML EXTRACTION
# =============================================================================

def extract_html_data(
    content: str,
) -> tuple[list[ExtractedLink], set[str]]:
    """Extract HTML links and explicit anchor IDs."""

    parser = RepositoryHTMLParser()

    try:
        parser.feed(content)
        parser.close()

    except Exception as exc:
        raise ValueError("Unable to parse HTML document.") from exc

    return parser.links, parser.anchors


# =============================================================================
# ANCHOR EXTRACTION
# =============================================================================

def slugify_heading(heading: str) -> str:
    """Generate a GitHub-style heading slug."""

    heading = re.sub(r"`([^`]*)`", r"\1", heading)

    heading = re.sub(
        r"\[([^\]]+)\]\([^)]+\)",
        r"\1",
        heading,
    )

    heading = heading.strip().lower()

    heading = re.sub(
        r"[^\w\- ]",
        "",
        heading,
        flags=re.UNICODE,
    )

    heading = re.sub(r"\s+", "-", heading)

    return heading


def extract_anchors(
    content: str,
    explicit_anchors: set[str] | None = None,
) -> set[str]:
    """Extract HTML anchors and Markdown heading slugs."""

    anchors = set(explicit_anchors or set())
    counts: dict[str, int] = {}

    headings = []

    for match in ATX_HEADING_PATTERN.finditer(content):
        headings.append((match.start(), match.group(1)))

    for match in SETEXT_HEADING_PATTERN.finditer(content):
        headings.append((match.start(), match.group(1)))

    headings.sort(key=lambda item: item[0])

    for _, heading in headings:
        slug = slugify_heading(heading)

        if not slug:
            continue

        count = counts.get(slug, 0)

        final_slug = slug if count == 0 else f"{slug}-{count}"

        counts[slug] = count + 1
        anchors.add(final_slug)

    return anchors


# =============================================================================
# DOCUMENT CACHE
# =============================================================================

@dataclass
class DocumentData:
    content: str
    anchors: set[str]


def read_document(
    path: Path,
    cache: dict[Path, DocumentData],
    max_file_size: int,
) -> DocumentData:
    """Read a supported document and cache its anchors."""

    resolved = ensure_inside_repository(path)

    if resolved in cache:
        return cache[resolved]

    valid, error = validate_regular_file(resolved)

    if not valid:
        raise OSError(error or "Invalid document path.")

    if resolved.stat().st_size > max_file_size:
        raise OSError("Document exceeds configured file-size limit.")

    content = resolved.read_text(encoding="utf-8")
    cleaned = clean_document(content)

    _, html_anchors = extract_html_data(cleaned)

    anchors = extract_anchors(cleaned, html_anchors)

    document = DocumentData(
        content=content,
        anchors=anchors,
    )

    cache[resolved] = document

    return document


# =============================================================================
# URL VALIDATION
# =============================================================================

def validate_external_url(
    target: str,
    scheme: str,
    parsed,
) -> str | None:
    """Validate external URL syntax without making a network request."""

    if any(character.isspace() for character in target):
        return "External URL contains whitespace."

    if not parsed.netloc:
        return "External URL has no hostname."

    if scheme in {"http", "https"}:
        if not parsed.hostname:
            return "External URL has an invalid hostname."

    try:
        if parsed.port is not None and not (
            1 <= parsed.port <= 65535
        ):
            return "External URL has an invalid port."

    except ValueError:
        return "External URL has an invalid port."

    if parsed.username is not None or parsed.password is not None:
        return "External URL contains embedded credentials."

    return None


def resolve_local_target(
    source_file: Path,
    target: str,
) -> tuple[Path | None, str]:
    """Resolve a local link and return its decoded fragment."""

    try:
        parsed = urlsplit(target)
    except ValueError:
        return None, ""

    path_part = unquote(parsed.path)
    fragment = unquote(parsed.fragment)

    if not path_part:
        return source_file, fragment

    if path_part.startswith("/"):
        resolved = ROOT / path_part.lstrip("/")
    else:
        resolved = source_file.parent / path_part

    try:
        resolved = ensure_inside_repository(resolved)
    except (ValueError, OSError):
        return None, fragment

    return resolved, fragment


# =============================================================================
# LINK VALIDATION
# =============================================================================

def validate_target(
    source_file: Path,
    target: str,
    document_cache: dict[Path, DocumentData],
    max_file_size: int,
) -> str | None:
    """Return an error reason when a link target is invalid."""

    if not target:
        return "Empty link target."

    if any(character in target for character in ("\n", "\r", "\x00")):
        return "Link target contains invalid control characters."

    try:
        parsed = urlsplit(target)
    except ValueError:
        return "Malformed URL."

    scheme = parsed.scheme.lower()

    if scheme in IGNORED_SCHEMES:
        return None

    if scheme in SUPPORTED_EXTERNAL_SCHEMES:
        return validate_external_url(target, scheme, parsed)

    if scheme:
        return f"Unsupported URL scheme: {scheme}"

    resolved, anchor = resolve_local_target(source_file, target)

    if resolved is None:
        return "Target resolves outside the repository."

    if not resolved.exists():
        return "Local target does not exist."

    if resolved.is_symlink():
        return "Symbolic link targets are not supported."

    try:
        resolved = resolved.resolve(strict=True)
        resolved.relative_to(ROOT.resolve(strict=True))
    except (OSError, ValueError):
        return "Target resolves outside the repository."

    if resolved.is_dir():
        if anchor:
            return "Anchor target is a directory."

        # Directory links are accepted when the directory exists.
        return None

    if not resolved.is_file():
        return "Target is not a regular file."

    if anchor:
        if resolved.suffix.lower() not in SUPPORTED_EXTENSIONS:
            return (
                "Anchor validation is supported only for "
                "Markdown and HTML files."
            )

        try:
            document = read_document(
                resolved,
                document_cache,
                max_file_size,
            )
        except (OSError, UnicodeDecodeError, ValueError):
            return "Unable to read anchor target."

        if anchor not in document.anchors:
            return f"Anchor not found: #{anchor}"

    return None


# =============================================================================
# FILE SCANNING
# =============================================================================

def scan_file(
    path: Path,
    document_cache: dict[Path, DocumentData],
    report: ScanReport,
    max_file_size: int,
) -> None:
    """Scan one Markdown, MDX or HTML document."""

    valid, error = validate_regular_file(path)

    if not valid:
        report.files_skipped += 1
        report.warnings.append(
            f"{relative_path(path)}: {error or 'Invalid file.'}"
        )
        return

    try:
        if path.stat().st_size > max_file_size:
            report.files_skipped += 1
            report.warnings.append(
                f"{relative_path(path)}: exceeds "
                f"the {max_file_size}-byte file-size limit."
            )
            return

        content = path.read_text(encoding="utf-8")

    except UnicodeDecodeError:
        report.files_skipped += 1
        report.warnings.append(
            f"{relative_path(path)}: invalid UTF-8 encoding."
        )
        return

    except OSError:
        report.files_skipped += 1
        report.warnings.append(
            f"{relative_path(path)}: unable to read file."
        )
        return

    report.files_scanned += 1

    cleaned = clean_document(content)

    try:
        markdown_links = extract_markdown_links(cleaned)
        html_links, html_anchors = extract_html_data(cleaned)

    except ValueError as exc:
        report.files_skipped += 1
        report.warnings.append(
            f"{relative_path(path)}: {exc}"
        )
        return

    document_cache[path.resolve()] = DocumentData(
        content=content,
        anchors=extract_anchors(cleaned, html_anchors),
    )

    all_links = markdown_links + html_links
    seen: set[tuple[int, str]] = set()

    for link in all_links:
        key = (link.line, link.target)

        if key in seen:
            continue

        seen.add(key)

        reason = validate_target(
            source_file=path,
            target=link.target,
            document_cache=document_cache,
            max_file_size=max_file_size,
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
    max_file_size: int = DEFAULT_MAX_FILE_SIZE,
) -> ScanReport:
    """Scan repository documents and return a structured report."""

    report = ScanReport()

    files = (
        get_all_files(directory)
        if all_files
        else get_tracked_files()
    )

    report.files_discovered = len(files)

    print(f"[INFO] Discovered {len(files)} document(s).")

    document_cache: dict[Path, DocumentData] = {}

    for path in files:
        scan_file(
            path=path,
            document_cache=document_cache,
            report=report,
            max_file_size=max_file_size,
        )

    return report


# =============================================================================
# REPORTING
# =============================================================================

def print_report(report: ScanReport) -> None:
    """Display repository link validation results."""

    print()
    print("=" * 76)
    print("MEDORBITS REPOSITORY LINK VALIDATION")
    print("=" * 76)

    if report.findings:
        for finding in report.findings:
            print(f"[BROKEN] {finding.file}:{finding.line}")
            print(f"  Target: {finding.target}")
            print(f"  Reason: {finding.reason}")
    else:
        print("[PASS] No broken links detected.")

    if report.warnings:
        print()
        print("SCAN WARNINGS:")

        for warning in report.warnings:
            print(f"[WARNING] {warning}")

    print()
    print(f"Files discovered : {report.files_discovered}")
    print(f"Files scanned    : {report.files_scanned}")
    print(f"Files skipped    : {report.files_skipped}")
    print(f"Broken links     : {report.broken_links}")
    print(f"Warnings         : {len(report.warnings)}")
    print("=" * 76)

    if report.findings:
        print("[FAILED] Broken repository links detected.")
    elif report.incomplete:
        print("[WARNING] Repository link scan was incomplete.")
    else:
        print("[SUCCESS] Repository link validation passed.")


# =============================================================================
# ARGUMENT PARSING
# =============================================================================

def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="MedOrbits repository link validator.",
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        "--all-files",
        action="store_true",
        help="Scan eligible tracked and untracked working-tree files.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Return exit code 2 when files cannot be fully scanned.",
    )

    parser.add_argument(
        "--directory",
        type=Path,
        default=DEFAULT_DIRECTORY,
        help="Working-tree directory to scan with --all-files.",
    )

    parser.add_argument(
        "--max-file-size",
        type=int,
        default=DEFAULT_MAX_FILE_SIZE,
        help="Maximum document size in bytes.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"MedOrbits Link Validator {VERSION}",
    )

    return parser.parse_args()


# =============================================================================
# MAIN
# =============================================================================

def main() -> int:
    try:
        args = parse_args()

        if args.max_file_size <= 0:
            print(
                "[ERROR] Maximum file size must be positive.",
                file=sys.stderr,
            )
            return 2

        directory = args.directory.expanduser()

        if not directory.is_absolute():
            directory = ROOT / directory

        directory = ensure_inside_repository(directory)

        print(f"[INFO] MedOrbits Link Validator {VERSION}")
        print(f"[INFO] Repository: {ROOT}")
        print(f"[INFO] All files: {args.all_files}")
        print(f"[INFO] Strict mode: {args.strict}")
        print(f"[INFO] Maximum file size: {args.max_file_size} bytes")

        if args.all_files:
            print(f"[INFO] Scan directory: {directory}")

        report = scan_repository(
            all_files=args.all_files,
            directory=directory,
            max_file_size=args.max_file_size,
        )

        print_report(report)

        if report.findings:
            return 1

        if args.strict and report.incomplete:
            return 2

        return 0

    except KeyboardInterrupt:
        print(
            "\n[ERROR] Link validation interrupted.",
            file=sys.stderr,
        )
        return 2

    except (OSError, RuntimeError, ValueError) as exc:
        print(
            f"[ERROR] Link validation failed: {exc}",
            file=sys.stderr,
        )
        return 2


if __name__ == "__main__":
    raise SystemExit(main())


# =============================================================================
# END OF MEDORBITS REPOSITORY LINK VALIDATOR
# =============================================================================
