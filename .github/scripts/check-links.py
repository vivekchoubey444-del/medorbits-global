
#!/usr/bin/env python3
“””
MedOrbits Repository Link Validator
====================================

File:
    .github/scripts/check-links.py

Purpose:
    Validate internal repository links and local asset references.

Supported files:
    - .html
    - .htm
    - .md
    - .markdown
    - .css
    - .json

Checks:
    - Broken relative links.
    - Missing local assets.
    - Missing HTML anchor fragments.
    - Invalid local file references.
    - Unsafe path traversal.
    - Symbolic-link rejection.
    - Malformed URL references.
    - Optional external URL availability checks.

External checks:
    Disabled by default.
    Enable with —check-external.

Safety:
    - Read-only operation.
    - No file modifications.
    - No credentials printed.
    - External requests use bounded timeouts.
    - No shell execution for URL checks.

Python:
    >= 3.10

Usage:
    python .github/scripts/check-links.py

    python .github/scripts/check-links.py —check-external

    python .github/scripts/check-links.py —root . —strict
“””

from __future__ import annotations

import argparse
import html.parser
import json
import re
import socket
import sys
import time

from dataclasses import dataclass
from pathlib import Path
from typing import Iterable
from urllib.error import HTTPError, URLError
from urllib.parse import (
    unquote,
    urldefrag,
    urljoin,
    urlparse,
)
from urllib.request import (
    HTTPRedirectHandler,
    Request,
    build_opener,
)


VERSION = “1.0.0”

SUPPORTED_EXTENSIONS = {
    “.html”,
    “.htm”,
    “.md”,
    “.markdown”,
    “.css”,
    “.json”,
}

EXCLUDED_DIRECTORIES = {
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
}

MAX_FILE_SIZE = 5 * 1024 * 1024

MAX_FILES = 50_000

MAX_EXTERNAL_URLS = 500

REQUEST_TIMEOUT = 8

MAX_REDIRECTS = 5

IGNORED_SCHEMES = {
    “mailto”,
    “tel”,
    “sms”,
    “javascript”,
    “data”,
    “blob”,
    “ftp”,
    “file”,
}

MARKDOWN_LINK_RE = re.compile(
    r”””
    (?<!!)\[
        (?P<text>[^\]]*)
    \]
    \(
        \s*
        <?(?P<url>[^)\s>]+)>?
        (?:\s+[“’][^)]*[“’])?
        \s*
    \)
    “””,
    re.VERBOSE,
)

MARKDOWN_REFERENCE_RE = re.compile(
    r”(?m)^\s*\[[^\]]+\]:\s*(\S+)”
)

CSS_URL_RE = re.compile(
    r”””url\(\s*[‘”]?([^’”)]+)[‘”]?\s*\)”””,
    re.IGNORECASE,
)

CSS_IMPORT_RE = re.compile(
    r”””@import\s+(?:url\()?[‘”]([^’”]+)[‘”]”””,
    re.IGNORECASE,
)

HTML_URL_ATTRIBUTES = {
    “href”,
    “src”,
    “poster”,
    “action”,
    “data”,
    “srcset”,
    “formaction”,
    “xlink:href”,
}


@dataclass(frozen=True)
class LinkReference:
    source: Path
    line: int
    target: str
    kind: str


@dataclass(frozen=True)
class Issue:
    source: str
    line: int
    target: str
    message: str


def info(message: str) -> None:
    print(f”[INFO] {message}”)


def warning(message: str) -> None:
    print(f”[WARN] {message}”)


def error(message: str) -> None:
    print(f”[ERROR] {message}”, file=sys.stderr)


def excluded(path: Path, root: Path) -> bool:
    try:
        relative = path.relative_to(root)
    except ValueError:
        return True

    return any(
        part in EXCLUDED_DIRECTORIES
        for part in relative.parts
    )


def discover_files(root: Path) -> list[Path]:
    files = []

    for path in root.rglob(“*”):
        if excluded(path, root):
            continue

        try:
            if path.is_symlink():
                continue

            if not path.is_file():
                continue

            if path.suffix.lower() not in SUPPORTED_EXTENSIONS:
                continue

            if path.stat().st_size > MAX_FILE_SIZE:
                warning(
                    f”Skipping oversized file: “
                    f”{path.relative_to(root)}”
                )
                continue

            files.append(path)

            if len(files) > MAX_FILES:
                raise RuntimeError(
                    f”File discovery exceeded {MAX_FILES} files.”
                )

        except OSError:
            continue

    return sorted(files)


def line_number(content: str, offset: int) -> int:
    return content.count(“\n”, 0, offset) + 1


class HTMLLinkParser(html.parser.HTMLParser):
    def __init__(self, source: Path):
        super().__init__(convert_charrefs=True)
        self.source = source
        self.references: list[LinkReference] = []
        self.anchors: set[str] = set()

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        line = self.getpos()[0]

        for attribute, value in attrs:
            if not value:
                continue

            if attribute.lower() in {“id”, “name”}:
                if tag.lower() in {“a”, “map”} or attribute.lower() == “id”:
                    self.anchors.add(value)

            if attribute.lower() == “srcset”:
                for candidate in value.split(“,”):
                    parts = candidate.strip().split()

                    if parts:
                        self.references.append(
                            LinkReference(
                                self.source,
                                line,
                                parts[0],
                                “html-srcset”,
                            )
                        )

            elif attribute.lower() in HTML_URL_ATTRIBUTES:
                self.references.append(
                    LinkReference(
                        self.source,
                        line,
                        value.strip(),
                        f”html-{attribute.lower()}”,
                    )
                )

        # Inline CSS may contain additional local asset URLs.
        style = attributes.get(“style”)

        if style:
            for match in CSS_URL_RE.finditer(style):
                self.references.append(
                    LinkReference(
                        self.source,
                        line,
                        match.group(1).strip(),
                        “html-inline-css”,
                    )
                )


def extract_html(
    path: Path,
    content: str,
) -> tuple[list[LinkReference], set[str]]:
    parser = HTMLLinkParser(path)

    try:
        parser.feed(content)
        parser.close()
    except Exception as exc:
        warning(
            f”HTML parsing issue in {path}: {type(exc).__name__}”
        )

    return parser.references, parser.anchors


def extract_markdown(
    path: Path,
    content: str,
) -> list[LinkReference]:
    references = []

    for match in MARKDOWN_LINK_RE.finditer(content):
        references.append(
            LinkReference(
                path,
                line_number(content, match.start()),
                match.group(“url”),
                “markdown”,
            )
        )

    for match in MARKDOWN_REFERENCE_RE.finditer(content):
        references.append(
            LinkReference(
                path,
                line_number(content, match.start()),
                match.group(1),
                “markdown-reference”,
            )
        )

    return references


def extract_css(
    path: Path,
    content: str,
) -> list[LinkReference]:
    references = []

    for match in CSS_URL_RE.finditer(content):
        references.append(
            LinkReference(
                path,
                line_number(content, match.start()),
                match.group(1).strip(),
                “css-url”,
            )
        )

    for match in CSS_IMPORT_RE.finditer(content):
        references.append(
            LinkReference(
                path,
                line_number(content, match.start()),
                match.group(1).strip(),
                “css-import”,
            )
        )

    return references


def extract_json(
    path: Path,
    content: str,
) -> list[LinkReference]:
    “””
    Extract URL-like values from JSON strings.

    JSON parsing is performed first to avoid scanning malformed files
    as if they were valid structured data.
    “””

    try:
        data = json.loads(content)
    except json.JSONDecodeError as exc:
        warning(
            f”Invalid JSON skipped: {path} “
            f”(line {exc.lineno})”
        )
        return []

    references = []

    def walk(value, line_hint=1):
        if isinstance(value, dict):
            for child in value.values():
                walk(child, line_hint)

        elif isinstance(value, list):
            for child in value:
                walk(child, line_hint)

        elif isinstance(value, str):
            if (
                value.startswith((“./“, “../“, “/“, “#”))
                or value.lower().endswith(
                    (
                        “.html”,
                        “.htm”,
                        “.css”,
                        “.js”,
                        “.json”,
                        “.png”,
                        “.jpg”,
                        “.jpeg”,
                        “.svg”,
                        “.webp”,
                        “.pdf”,
                    )
                )
            ):
                references.append(
                    LinkReference(
                        path,
                        line_hint,
                        value,
                        “json-reference”,
                    )
                )

    walk(data)

    return references


def extract_references(
    path: Path,
    content: str,
) -> tuple[list[LinkReference], set[str]]:
    suffix = path.suffix.lower()

    if suffix in {“.html”, “.htm”}:
        references, anchors = extract_html(path, content)
        return references, anchors

    if suffix in {“.md”, “.markdown”}:
        return extract_markdown(path, content), set()

    if suffix == “.css”:
        return extract_css(path, content), set()

    if suffix == “.json”:
        return extract_json(path, content), set()

    return [], set()


def is_external(parsed) -> bool:
    return parsed.scheme.lower() in {“http”, “https”}


def safe_local_target(
    reference: LinkReference,
    root: Path,
) -> tuple[Path | None, str | None]:

    raw_target = reference.target.strip()

    if not raw_target:
        return None, “Empty link target.”

    try:
        decoded = unquote(raw_target)
    except Exception:
        return None, “Invalid URL encoding.”

    parsed = urlparse(decoded)

    if parsed.scheme.lower() in IGNORED_SCHEMES:
        return None, None

    if parsed.scheme:
        if is_external(parsed):
            return None, None

        return None, None

    if parsed.netloc:
        return None, None

    if decoded.startswith(“//“):
        return None, None

    if decoded.startswith(“#”):
        return None, None

    target_path = parsed.path

    if not target_path:
        return reference.source, None

    if target_path.startswith(“/“):
        # Repository-root-relative URL.
        candidate = root / target_path.lstrip(“/“)
    else:
        candidate = reference.source.parent / target_path

    try:
        resolved = candidate.resolve(strict=False)
        resolved_root = root.resolve(strict=True)

        if not resolved.is_relative_to(resolved_root):
            return None, “Link escapes repository root.”

        current = root.resolve(strict=True)

        relative = resolved.relative_to(current)

        for part in relative.parts:
            current = current / part

            if current.is_symlink():
                return None, “Symbolic-link target is not allowed.”

        return resolved, None

    except (OSError, ValueError):
        return None, “Invalid or inaccessible local path.”


def collect_html_anchors(
    root: Path,
    files: list[Path],
) -> dict[Path, set[str]]:
    anchors = {}

    for path in files:
        if path.suffix.lower() not in {“.html”, “.htm”}:
            continue

        try:
            content = path.read_text(encoding=“utf-8”)
            _, file_anchors = extract_html(path, content)
            anchors[path.resolve()] = file_anchors

        except (OSError, UnicodeError):
            continue

    return anchors


def validate_local_reference(
    reference: LinkReference,
    root: Path,
    html_anchors: dict[Path, set[str]],
) -> Issue | None:

    parsed = urlparse(reference.target)

    if parsed.scheme.lower() in IGNORED_SCHEMES:
        return None

    if is_external(parsed):
        return None

    target, path_error = safe_local_target(
        reference,
        root,
    )

    source_name = reference.source.relative_to(root).as_posix()

    if path_error:
        return Issue(
            source_name,
            reference.line,
            reference.target,
            path_error,
        )

    if target is None:
        return None

    if not target.exists():
        return Issue(
            source_name,
            reference.line,
            reference.target,
            “Local target does not exist.”,
        )

    if target.is_dir():
        index_candidates = (
            target / “index.html”,
            target / “index.htm”,
        )

        if not any(item.is_file() for item in index_candidates):
            return Issue(
                source_name,
                reference.line,
                reference.target,
                “Directory target has no index.html or index.htm.”,
            )

        target = next(
            item for item in index_candidates if item.is_file()
        )

    if not target.is_file():
        return Issue(
            source_name,
            reference.line,
            reference.target,
            “Local target is not a regular file.”,
        )

    fragment = unquote(parsed.fragment)

    if fragment and target.suffix.lower() in {“.html”, “.htm”}:
        known_anchors = html_anchors.get(
            target.resolve(),
            set(),
        )

        if fragment not in known_anchors:
            return Issue(
                source_name,
                reference.line,
                reference.target,
                f”HTML anchor #{fragment} does not exist.”,
            )

    return None


class NoRedirectHandler(HTTPRedirectHandler):
    def redirect_request(
        self,
        req,
        fp,
        code,
        msg,
        headers,
        newurl,
    ):
        return None


def check_external_url(url: str) -> tuple[bool, str]:
    “””
    Perform a bounded HTTP HEAD request.

    Some servers reject HEAD requests. In that case, a bounded GET
    request is used without downloading the response body.
    “””

    try:
        parsed = urlparse(url)

        if parsed.scheme not in {“http”, “https”}:
            return True, “Unsupported scheme skipped.”

        if not parsed.hostname:
            return False, “Missing hostname.”

        if parsed.username or parsed.password:
            return False, “URLs containing embedded credentials are rejected.”

        request = Request(
            url,
            method=“HEAD”,
            headers={
                “User-Agent”: “MedOrbits-Link-Validator/1.0”,
                “Accept”: “*/*”,
            },
        )

        opener = build_opener(
            NoRedirectHandler()
        )

        try:
            response = opener.open(
                request,
                timeout=REQUEST_TIMEOUT,
            )

            with response:
                status = response.status

            if 200 <= status < 400:
                return True, f”HTTP {status}”

            return False, f”HTTP {status}”

        except HTTPError as exc:
            if exc.code in {401, 403, 405, 501}:
                get_request = Request(
                    url,
                    method=“GET”,
                    headers={
                        “User-Agent”: “MedOrbits-Link-Validator/1.0”,
                        “Range”: “bytes=0-0”,
                    },
                )

                response = opener.open(
                    get_request,
                    timeout=REQUEST_TIMEOUT,
                )

                with response:
                    status = response.status

                if 200 <= status < 400:
                    return True, f”HTTP {status}”

                return False, f”HTTP {status}”

            return False, f”HTTP {exc.code}”

    except HTTPError as exc:
        return False, f”HTTP {exc.code}”

    except (URLError, TimeoutError, socket.timeout) as exc:
        return False, f”Connection error: {type(exc).__name__}”

    except ValueError:
        return False, “Invalid URL.”

    except Exception as exc:
        return False, f”Check failed: {type(exc).__name__}”


def validate_external_links(
    references: list[LinkReference],
    root: Path,
) -> list[Issue]:

    issues = []

    unique_urls = {}

    for reference in references:
        parsed = urlparse(reference.target)

        if not is_external(parsed):
            continue

        normalized, _ = urldefrag(reference.target)

        unique_urls.setdefault(
            normalized,
            reference,
        )

    if len(unique_urls) > MAX_EXTERNAL_URLS:
        warning(
            f”External URL limit reached: checking first “
            f”{MAX_EXTERNAL_URLS} unique URLs.”
        )

    for url, reference in list(unique_urls.items())[
        :MAX_EXTERNAL_URLS
    ]:
        success, message = check_external_url(url)

        if not success:
            issues.append(
                Issue(
                    reference.source.relative_to(root).as_posix(),
                    reference.line,
                    url,
                    message,
                )
            )

        time.sleep(0.05)

    return issues


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=“Validate internal and optional external repository links.”
    )

    parser.add_argument(
        “—root”,
        default=“.”,
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—check-external”,
        action=“store_true”,
        help=“Check HTTP and HTTPS URLs.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Treat malformed source files as validation failures.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits Link Validator {VERSION}”,
    )

    return parser.parse_args()


def main() -> int:
    args = parse_arguments()

    root = Path(args.root).resolve()

    if not root.is_dir():
        error(“Repository root is not a valid directory.”)
        return 1

    info(f”Repository: {root}”)

    files = discover_files(root)

    info(f”Source files discovered: {len(files)}”)

    html_anchors = collect_html_anchors(
        root,
        files,
    )

    references = []
    issues = []

    for path in files:
        try:
            if path.is_symlink():
                issues.append(
                    Issue(
                        path.relative_to(root).as_posix(),
                        0,
                        “”,
                        “Symbolic-link source file rejected.”,
                    )
                )
                continue

            content = path.read_text(
                encoding=“utf-8”
            )

            extracted, _ = extract_references(
                path,
                content,
            )

            references.extend(extracted)

        except UnicodeDecodeError:
            if args.strict:
                issues.append(
                    Issue(
                        path.relative_to(root).as_posix(),
                        0,
                        “”,
                        “Source file is not valid UTF-8.”,
                    )
                )

        except OSError:
            issues.append(
                Issue(
                    path.relative_to(root).as_posix(),
                    0,
                    “”,
                    “Source file could not be read.”,
                )
            )

    info(f”Link references discovered: {len(references)}”)

    for reference in references:
        issue = validate_local_reference(
            reference,
            root,
            html_anchors,
        )

        if issue:
            issues.append(issue)

    if args.check_external:
        info(“Checking external HTTP/HTTPS links.”)

        issues.extend(
            validate_external_links(
                references,
                root,
            )
        )
    else:
        info(“External link checks disabled.”)

    issues.sort(
        key=lambda item: (
            item.source,
            item.line,
            item.target,
        )
    )

    print()

    if issues:
        print(“[FAIL] Link validation failed.”)

        for issue in issues:
            location = (
                f”{issue.source}:{issue.line}”
                if issue.line
                else issue.source
            )

            print(
                f”[FAIL] {location} -> “
                f”{issue.target or ‘(source file)’}”
            )

            print(f”       {issue.message}”)

        print()
        print(f”[SUMMARY] Issues: {len(issues)}”)
        print(f”[SUMMARY] Source files: {len(files)}”)
        print(f”[SUMMARY] References: {len(references)}”)

        return 1

    print(“[PASS] Link validation completed successfully.”)
    print(f”[SUMMARY] Source files: {len(files)}”)
    print(f”[SUMMARY] References: {len(references)}”)

    return 0


if __name__ == “__main__”:
    raise SystemExit(main())
