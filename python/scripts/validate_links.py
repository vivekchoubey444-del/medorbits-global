#!/usr/bin/env python3
“””
MedOrbits Link Validator
========================

Validates URLs and internal file links in HTML, CSS, JavaScript, JSON,
Markdown, and text files.

Features:
- Detects malformed URLs and unsupported URL schemes.
- Checks local file links and relative asset references.
- Detects broken HTML href/src/action links.
- Checks Markdown links and CSS url(...) references.
- Supports optional HTTP/HTTPS availability checks.
- Validates redirects and blocks non-public destinations during external checks.
- Supports configurable exclusions and allowed domains.
- Generates JSON reports.
- Never modifies source files.

Python: 3.12+
Dependencies: Python standard library only.

Exit codes:
    0 = No errors found.
    1 = One or more validation errors found.
    2 = Invalid arguments or execution error.
“””

from __future__ import annotations

import argparse
import ipaddress
import json
import re
import socket
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

from collections import Counter
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from typing import Any


VERSION = “2.0.0”
POLICY_ID = “MO-PY-LINK-001”

DEFAULT_EXTENSIONS = {
    “.html”,
    “.htm”,
    “.css”,
    “.js”,
    “.mjs”,
    “.json”,
    “.md”,
    “.txt”,
}

DEFAULT_EXCLUDED_DIRS = {
    “.git”,
    “.hg”,
    “.svn”,
    “.venv”,
    “venv”,
    “node_modules”,
    “__pycache__”,
    “.pytest_cache”,
    “dist”,
    “build”,
    “coverage”,
}

IGNORED_SCHEMES = {
    “mailto”,
    “tel”,
    “sms”,
    “javascript”,
    “data”,
    “blob”,
}

ALLOWED_SCHEMES = {
    “http”,
    “https”,
    “mailto”,
    “tel”,
    “sms”,
    “javascript”,
    “data”,
    “blob”,
    “ftp”,
}

HTML_LINK_ATTRIBUTES = {
    “href”,
    “src”,
    “action”,
    “poster”,
    “data”,
    “formaction”,
    “cite”,
    “manifest”,
}

JSON_URL_KEYS = {
    “url”,
    “uri”,
    “href”,
    “src”,
    “link”,
    “website”,
    “official_url”,
    “application_url”,
    “source_url”,
    “image_url”,
}

RETRYABLE_HEAD_STATUSES = {403, 405, 501}
WARNING_HTTP_STATUSES = {401, 403, 429}

URL_PATTERN = re.compile(
    r”””url\(\s*(?:”([^”]*)”|’([^’]*)’|([^)]*?))\s*\)”””,
    re.IGNORECASE,
)

MARKDOWN_LINK_PATTERN = re.compile(
    r”””!?\[[^\]]*\]\(\s*(?:<([^>]+)>|([^\s)]+))”””
)

PLAIN_URL_PATTERN = re.compile(
    r”””(?<![“’=])\bhttps?://[^\s<>”’`]+”””,
    re.IGNORECASE,
)


@dataclass
class LinkFinding:
    “””One link-validation finding.”””

    file: str
    line: int
    link: str
    kind: str
    severity: str
    message: str


@dataclass
class LinkReference:
    “””A discovered link reference.”””

    file: Path
    line: int
    link: str
    kind: str


class UnsafeExternalURL(ValueError):
    “””Raised when an external URL violates network safety rules.”””


class HTMLLinkParser(HTMLParser):
    “””Extract links from HTML tags and inline styles.”””

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.references: list[tuple[int, str, str]] = []

    def handle_starttag(
        self,
        tag: str,
        attrs: list[tuple[str, str | None]],
    ) -> None:
        line = self.getpos()[0]

        for attribute, value in attrs:
            if value is None:
                continue

            attribute = attribute.lower()

            if attribute in HTML_LINK_ATTRIBUTES:
                self.references.append(
                    (line, value.strip(), attribute)
                )

            elif attribute == “srcset”:
                for item in value.split(“,”):
                    parts = item.strip().split()
                    if parts:
                        self.references.append(
                            (line, parts[0], “srcset”)
                        )

            elif attribute == “style”:
                for match in URL_PATTERN.finditer(value):
                    url = next(
                        (
                            group
                            for group in match.groups()
                            if group is not None
                        ),
                        “”,
                    ).strip()

                    if url:
                        self.references.append(
                            (line, url, “css-url”)
                        )

    def handle_startendtag(
        self,
        tag: str,
        attrs: list[tuple[str, str | None]],
    ) -> None:
        self.handle_starttag(tag, attrs)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=“Validate links in MedOrbits project files.”
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=Path(“.”),
        help=“Project directory or a single supported file.”,
    )

    parser.add_argument(
        “—extensions”,
        default=“,”.join(sorted(DEFAULT_EXTENSIONS)),
        help=“Comma-separated file extensions to scan.”,
    )

    parser.add_argument(
        “—exclude-dir”,
        action=“append”,
        default=[],
        help=“Directory name to exclude. May be repeated.”,
    )

    parser.add_argument(
        “—exclude”,
        action=“append”,
        default=[],
        help=“Relative file or directory path to exclude. May be repeated.”,
    )

    parser.add_argument(
        “—allow-domain”,
        action=“append”,
        default=[],
        help=“External domain to skip during online checks. May be repeated.”,
    )

    parser.add_argument(
        “—check-external”,
        action=“store_true”,
        help=“Check HTTP/HTTPS links online. Disabled by default.”,
    )

    parser.add_argument(
        “—timeout”,
        type=float,
        default=8.0,
        help=“Timeout per external request in seconds. Default: 8.”,
    )

    parser.add_argument(
        “—user-agent”,
        default=“MedOrbits-LinkValidator/2.0”,
        help=“User-Agent for external link checks.”,
    )

    parser.add_argument(
        “—report”,
        type=Path,
        help=“Write a JSON report to this path.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Treat warnings as errors for the final exit code.”,
    )

    parser.add_argument(
        “—include-hidden”,
        action=“store_true”,
        help=“Include hidden files and directories.”,
    )

    parser.add_argument(
        “—allow-root-escape”,
        action=“store_true”,
        help=“Allow relative file links to resolve outside the project root.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {VERSION}”,
    )

    args = parser.parse_args()

    if args.timeout <= 0:
        parser.error(“—timeout must be greater than zero.”)

    if args.timeout > 120:
        parser.error(“—timeout cannot exceed 120 seconds.”)

    if not args.user_agent.strip():
        parser.error(“—user-agent cannot be empty.”)

    if any(
        character in args.user_agent
        for character in (“\r”, “\n”, “\x00”)
    ):
        parser.error(“—user-agent contains invalid characters.”)

    return args


def normalize_extensions(value: str) -> set[str]:
    extensions: set[str] = set()

    for item in value.split(“,”):
        extension = item.strip().lower()

        if not extension:
            continue

        if not extension.startswith(“.”):
            extension = “.” + extension

        if “/“ in extension or “\\” in extension:
            raise ValueError(
                f”Invalid file extension: {item!r}”
            )

        extensions.add(extension)

    if not extensions:
        raise ValueError(
            “At least one file extension is required.”
        )

    return extensions


def is_hidden(path: Path, root: Path) -> bool:
    try:
        relative = path.relative_to(root)
    except ValueError:
        relative = path

    return any(part.startswith(“.”) for part in relative.parts)


def discover_files(
    root: Path,
    extensions: set[str],
    excluded_dirs: set[str],
    excluded_paths: set[Path],
    include_hidden: bool,
) -> list[Path]:

    if root.is_file():
        resolved = root.resolve()

        if resolved.suffix.lower() not in extensions:
            raise ValueError(
                f”Unsupported file extension: {resolved.suffix or ‘(none)’}”
            )

        if resolved in excluded_paths:
            return []

        return [resolved]

    if not root.is_dir():
        raise FileNotFoundError(
            f”Root path does not exist or is not accessible: {root}”
        )

    root = root.resolve()
    found: list[Path] = []

    for path in root.rglob(“*”):
        try:
            if not path.is_file():
                continue

            resolved = path.resolve()

            if resolved in excluded_paths:
                continue

            if resolved.suffix.lower() not in extensions:
                continue

            relative_parts = path.relative_to(root).parts

            if any(
                part in excluded_dirs
                for part in relative_parts
            ):
                continue

            if not include_hidden and is_hidden(path, root):
                continue

            found.append(resolved)

        except (OSError, ValueError, RuntimeError):
            continue

    return sorted(set(found))


def read_text(path: Path) -> str:
    return path.read_text(
        encoding=“utf-8-sig”,
        errors=“replace”,
    )


def extract_html_links(
    path: Path,
    content: str,
) -> list[LinkReference]:

    parser = HTMLLinkParser()

    try:
        parser.feed(content)
        parser.close()
    except Exception:
        # Preserve references extracted before a malformed HTML section.
        pass

    return [
        LinkReference(path, line, link, kind)
        for line, link, kind in parser.references
    ]


def extract_css_links(
    path: Path,
    content: str,
) -> list[LinkReference]:

    references: list[LinkReference] = []

    for match in URL_PATTERN.finditer(content):
        line = content.count(“\n”, 0, match.start()) + 1

        link = next(
            (
                group
                for group in match.groups()
                if group is not None
            ),
            “”,
        ).strip()

        if link:
            references.append(
                LinkReference(path, line, link, “css-url”)
            )

    return references


def extract_markdown_links(
    path: Path,
    content: str,
) -> list[LinkReference]:

    references: list[LinkReference] = []

    for match in MARKDOWN_LINK_PATTERN.finditer(content):
        link = (match.group(1) or match.group(2) or “”).strip()

        if link:
            line = content.count(“\n”, 0, match.start()) + 1

            references.append(
                LinkReference(path, line, link, “markdown”)
            )

    return references


def extract_plain_urls(
    path: Path,
    content: str,
) -> list[LinkReference]:

    references: list[LinkReference] = []

    for match in PLAIN_URL_PATTERN.finditer(content):
        link = match.group(0).rstrip(“.,;:!?)”)

        if link:
            line = content.count(“\n”, 0, match.start()) + 1

            references.append(
                LinkReference(path, line, link, “external-url”)
            )

    return references


def extract_json_links(
    path: Path,
    content: str,
) -> list[LinkReference]:

    references: list[LinkReference] = []

    try:
        data = json.loads(content)
    except json.JSONDecodeError:
        return references

    def visit(value: Any, line_hint: int = 1) -> None:
        if isinstance(value, dict):
            for key, item in value.items():
                if isinstance(item, str):
                    normalized_key = key.lower()

                    if (
                        normalized_key in JSON_URL_KEYS
                        or normalized_key.endswith(“_url”)
                        or normalized_key.endswith(“_uri”)
                    ):
                        references.append(
                            LinkReference(
                                path,
                                line_hint,
                                item.strip(),
                                f”json:{key}”,
                            )
                        )

                visit(item, line_hint)

        elif isinstance(value, list):
            for item in value:
                visit(item, line_hint)

    visit(data)
    return references


def extract_references(
    path: Path,
    content: str,
) -> list[LinkReference]:

    suffix = path.suffix.lower()
    references: list[LinkReference] = []

    if suffix in {“.html”, “.htm”}:
        references.extend(
            extract_html_links(path, content)
        )
        references.extend(
            extract_css_links(path, content)
        )

    elif suffix == “.css”:
        references.extend(
            extract_css_links(path, content)
        )

    elif suffix == “.md”:
        references.extend(
            extract_markdown_links(path, content)
        )
        references.extend(
            extract_plain_urls(path, content)
        )

    elif suffix == “.json”:
        references.extend(
            extract_json_links(path, content)
        )

    elif suffix in {“.js”, “.mjs”, “.txt”}:
        references.extend(
            extract_plain_urls(path, content)
        )

    seen: set[tuple[int, str, str]] = set()
    unique: list[LinkReference] = []

    for reference in references:
        key = (
            reference.line,
            reference.link,
            reference.kind,
        )

        if key not in seen:
            seen.add(key)
            unique.append(reference)

    return unique


def is_ignored_link(link: str) -> bool:
    value = link.strip()

    if not value:
        return True

    if value.startswith(“#”):
        return True

    try:
        parsed = urllib.parse.urlsplit(value)
    except ValueError:
        return False

    return parsed.scheme.lower() in IGNORED_SCHEMES


def normalize_domain(domain: str) -> str:
    value = domain.strip().lower().rstrip(“.”)

    if value.startswith(“*.”):
        value = value[2:]

    return value


def domain_is_allowed(
    hostname: str,
    allowed_domains: set[str],
) -> bool:

    hostname = normalize_domain(hostname)

    for domain in allowed_domains:
        domain = normalize_domain(domain)

        if not domain:
            continue

        if hostname == domain or hostname.endswith(“.” + domain):
            return True

    return False


def validate_http_url(link: str) -> urllib.parse.SplitResult:
    “””Validate URL structure before any external network operation.”””

    if not link or link != link.strip():
        raise UnsafeExternalURL(
            “URL is empty or contains surrounding whitespace.”
        )

    if any(
        character.isspace() or ord(character) < 32
        for character in link
    ):
        raise UnsafeExternalURL(
            “URL contains whitespace or control characters.”
        )

    try:
        parsed = urllib.parse.urlsplit(link)
        hostname = parsed.hostname
        port = parsed.port
    except ValueError as exc:
        raise UnsafeExternalURL(
            f”Malformed URL: {exc}”
        ) from exc

    scheme = parsed.scheme.lower()

    if scheme not in {“http”, “https”}:
        raise UnsafeExternalURL(
            f”Unsupported external URL scheme: {scheme or ‘(missing)’}”
        )

    if not hostname:
        raise UnsafeExternalURL(
            “HTTP/HTTPS URL is missing a hostname.”
        )

    if parsed.username is not None or parsed.password is not None:
        raise UnsafeExternalURL(
            “URLs containing embedded credentials are not permitted.”
        )

    if port is not None and not 1 <= port <= 65535:
        raise UnsafeExternalURL(
            “URL contains an invalid port.”
        )

    if parsed.fragment:
        # Fragments are not sent to the remote server.
        parsed = parsed._replace(fragment=“”)

    return parsed


def validate_public_destination(hostname: str) -> None:
    “””
    Reject loopback, private, link-local, reserved and non-global IPs.

    DNS resolution is performed before external requests and again
    for redirects. This is a defensive check, not a complete defence
    against DNS rebinding between resolution and connection.
    “””

    hostname = hostname.rstrip(“.”).lower()

    if hostname in {“localhost”, “localhost.localdomain”}:
        raise UnsafeExternalURL(
            “Localhost destinations are not permitted.”
        )

    try:
        direct_ip = ipaddress.ip_address(hostname)
        addresses = {direct_ip}

    except ValueError:
        try:
            results = socket.getaddrinfo(
                hostname,
                None,
                type=socket.SOCK_STREAM,
            )
        except socket.gaierror as exc:
            raise UnsafeExternalURL(
                f”DNS resolution failed for {hostname}: {exc}”
            ) from exc

        addresses = {
            ipaddress.ip_address(result[4][0].split(“%”)[0])
            for result in results
        }

    if not addresses:
        raise UnsafeExternalURL(
            f”No IP addresses were resolved for {hostname}.”
        )

    for address in addresses:
        if not address.is_global:
            raise UnsafeExternalURL(
                f”Non-public destination blocked: {hostname} ({address}).”
            )


class SafeRedirectHandler(urllib.request.HTTPRedirectHandler):
    “””Validate every redirect before following it.”””

    def redirect_request(
        self,
        request: urllib.request.Request,
        response: Any,
        code: int,
        message: str,
        headers: Any,
        newurl: str,
    ) -> urllib.request.Request | None:

        try:
            old_url = validate_http_url(request.full_url)
            new_url = validate_http_url(newurl)

            if (
                old_url.scheme.lower() == “https”
                and new_url.scheme.lower() != “https”
            ):
                raise UnsafeExternalURL(
                    “HTTPS-to-HTTP redirects are not permitted.”
                )

            validate_public_destination(
                new_url.hostname or “”
            )

        except UnsafeExternalURL as exc:
            raise urllib.error.URLError(str(exc)) from exc

        redirected = super().redirect_request(
            request,
            response,
            code,
            message,
            headers,
            newurl,
        )

        if redirected is None:
            return None

        # This validator only sends non-sensitive request headers.
        # Remove credentials if a redirect changes origin.
        old_origin = (
            old_url.scheme.lower(),
            (old_url.hostname or “”).lower(),
            old_url.port,
        )

        new_origin = (
            new_url.scheme.lower(),
            (new_url.hostname or “”).lower(),
            new_url.port,
        )

        if old_origin != new_origin:
            for header in (
                “Authorization”,
                “Proxy-Authorization”,
                “Cookie”,
            ):
                redirected.remove_header(header)

                redirected.unredirected_hdrs.pop(
                    header,
                    None,
                )

        return redirected


def build_safe_opener() -> urllib.request.OpenerDirector:
    “””Create an opener with explicit HTTP and redirect handling.”””

    return urllib.request.build_opener(
        urllib.request.HTTPHandler(),
        urllib.request.HTTPSHandler(),
        SafeRedirectHandler(),
    )


def external_request(
    link: str,
    timeout: float,
    user_agent: str,
    method: str,
    use_range: bool = False,
) -> int:

    parsed = validate_http_url(link)

    validate_public_destination(
        parsed.hostname or “”
    )

    headers = {
        “User-Agent”: user_agent,
        “Accept”: “*/*”,
    }

    if use_range:
        headers[“Range”] = “bytes=0-0”

    request = urllib.request.Request(
        urllib.parse.urlunsplit(parsed),
        headers=headers,
        method=method,
    )

    opener = build_safe_opener()

    # Use the configured opener, not urllib.request.urlopen().
    with opener.open(request, timeout=timeout) as response:
        return int(response.status)


def finding(
    reference: LinkReference,
    severity: str,
    message: str,
) -> LinkFinding:

    return LinkFinding(
        file=str(reference.file),
        line=reference.line,
        link=reference.link,
        kind=reference.kind,
        severity=severity,
        message=message,
    )


def validate_external_url(
    link: str,
    reference: LinkReference,
    allowed_domains: set[str],
    check_external: bool,
    timeout: float,
    user_agent: str,
) -> list[LinkFinding]:

    try:
        parsed = validate_http_url(link)

    except UnsafeExternalURL as exc:
        return [
            finding(reference, “error”, str(exc))
        ]

    hostname = parsed.hostname or “”

    if domain_is_allowed(hostname, allowed_domains):
        return []

    if not check_external:
        return []

    normalized_url = urllib.parse.urlunsplit(parsed)

    try:
        status = external_request(
            normalized_url,
            timeout,
            user_agent,
            “HEAD”,
        )

        if status >= 400:
            return [
                finding(
                    reference,
                    “warning”
                    if status in WARNING_HTTP_STATUSES
                    else “error”,
                    f”External URL returned HTTP {status}.”,
                )
            ]

        return []

    except urllib.error.HTTPError as exc:
        if exc.code not in RETRYABLE_HEAD_STATUSES:
            return [
                finding(
                    reference,
                    “warning”
                    if exc.code in WARNING_HTTP_STATUSES
                    else “error”,
                    f”External URL returned HTTP {exc.code}.”,
                )
            ]

    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        return [
            finding(
                reference,
                “warning”,
                f”External URL could not be verified: {exc}”,
            )
        ]

    # Some servers reject HEAD requests. Retry using a one-byte GET.
    try:
        status = external_request(
            normalized_url,
            timeout,
            user_agent,
            “GET”,
            use_range=True,
        )

        if status >= 400:
            return [
                finding(
                    reference,
                    “warning”
                    if status in WARNING_HTTP_STATUSES
                    else “error”,
                    f”External URL returned HTTP {status}.”,
                )
            ]

        return []

    except urllib.error.HTTPError as exc:
        return [
            finding(
                reference,
                “warning”
                if exc.code in WARNING_HTTP_STATUSES
                else “error”,
                f”External URL returned HTTP {exc.code}.”,
            )
        ]

    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        return [
            finding(
                reference,
                “warning”,
                f”External URL could not be verified: {exc}”,
            )
        ]


def resolve_local_target(
    link: str,
    source_file: Path,
    root: Path,
) -> tuple[Path | None, str | None]:

    value = link.strip()

    if not value:
        return None, “Empty local link.”

    try:
        parsed = urllib.parse.urlsplit(value)
    except ValueError as exc:
        return None, f”Malformed local link: {exc}”

    path_part = urllib.parse.unquote(parsed.path)

    if not path_part:
        return None, None

    path_part = path_part.replace(“\\”, “/“)

    if path_part.startswith(“/“):
        target = root / path_part.lstrip(“/“)
    else:
        target = source_file.parent / path_part

    try:
        resolved_target = target.resolve()
        resolved_root = root.resolve()

        if (
            resolved_target != resolved_root
            and resolved_root not in resolved_target.parents
        ):
            return (
                resolved_target,
                “Link resolves outside the project root.”,
            )

        return resolved_target, None

    except (OSError, RuntimeError, ValueError) as exc:
        return None, f”Could not resolve local path: {exc}”


def validate_local_link(
    reference: LinkReference,
    root: Path,
    allow_root_escape: bool,
) -> list[LinkFinding]:

    link = reference.link.strip()

    if is_ignored_link(link):
        return []

    try:
        parsed = urllib.parse.urlsplit(link)
    except ValueError as exc:
        return [
            finding(
                reference,
                “error”,
                f”Malformed link: {exc}”,
            )
        ]

    if parsed.scheme:
        return []

    if link.startswith(“//“):
        return []

    target, resolution_error = resolve_local_target(
        link,
        reference.file,
        root,
    )

    if resolution_error:
        if (
            allow_root_escape
            and “outside the project root” in resolution_error
        ):
            return []

        return [
            finding(
                reference,
                “error”,
                resolution_error,
            )
        ]

    if target is None:
        return []

    if not target.exists():
        return [
            finding(
                reference,
                “error”,
                f”Local target does not exist: {target}”,
            )
        ]

    return []


def validate_reference(
    reference: LinkReference,
    root: Path,
    allowed_domains: set[str],
    check_external: bool,
    timeout: float,
    user_agent: str,
    allow_root_escape: bool,
) -> list[LinkFinding]:

    link = reference.link.strip()

    if is_ignored_link(link):
        return []

    try:
        parsed = urllib.parse.urlsplit(link)
    except ValueError as exc:
        return [
            finding(
                reference,
                “error”,
                f”Malformed link: {exc}”,
            )
        ]

    scheme = parsed.scheme.lower()

    if scheme in {“http”, “https”}:
        return validate_external_url(
            link,
            reference,
            allowed_domains,
            check_external,
            timeout,
            user_agent,
        )

    if scheme:
        if scheme in ALLOWED_SCHEMES:
            return []

        return [
            finding(
                reference,
                “error”,
                f”Unsupported URL scheme: {scheme}”,
            )
        ]

    if link.startswith(“//“):
        if not parsed.netloc or not parsed.hostname:
            return [
                finding(
                    reference,
                    “error”,
                    “Protocol-relative URL is missing a hostname.”,
                )
            ]

        if check_external:
            absolute_url = “https:” + link

            return validate_external_url(
                absolute_url,
                reference,
                allowed_domains,
                check_external,
                timeout,
                user_agent,
            )

        return []

    return validate_local_link(
        reference,
        root,
        allow_root_escape,
    )


def relative_display(path: Path, root: Path) -> str:
    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return path.as_posix()


def write_report(
    output_path: Path,
    report: dict[str, Any],
    overwrite: bool = False,
) -> None:

    output_path = output_path.resolve()
    output_path.parent.mkdir(parents=True, exist_ok=True)

    if output_path.exists() and not overwrite:
        raise FileExistsError(
            f”Report already exists: {output_path}. “
            “Choose another path or remove the old report.”
        )

    output_path.write_text(
        json.dumps(
            report,
            indent=2,
            ensure_ascii=False,
        ) + “\n”,
        encoding=“utf-8”,
    )


def main() -> int:
    args = parse_args()
    started = time.monotonic()

    try:
        root = args.root.expanduser().resolve()

        extensions = normalize_extensions(
            args.extensions
        )

        excluded_dirs = (
            DEFAULT_EXCLUDED_DIRS
            | set(args.exclude_dir)
        )

        excluded_paths = {
            (root / item).resolve()
            for item in args.exclude
        }

        report_path = (
            args.report.expanduser().resolve()
            if args.report
            else None
        )

        if report_path is not None:
            if root.is_file() and report_path == root:
                raise ValueError(
                    “The report path cannot overwrite the scanned source file.”
                )

            if root.is_dir():
                try:
                    report_path.relative_to(root)
                except ValueError:
                    pass
                else:
                    # Exclude the report from scanning, including if it
                    # already exists and is a supported source extension.
                    excluded_paths.add(report_path)

        files = discover_files(
            root,
            extensions,
            excluded_dirs,
            excluded_paths,
            args.include_hidden,
        )

        project_root = root if root.is_dir() else root.parent

        allowed_domains = {
            normalize_domain(domain)
            for domain in args.allow_domain
            if domain.strip()
        }

        findings: list[LinkFinding] = []
        files_scanned = 0
        links_checked = 0
        unreadable_files = 0

        for path in files:
            try:
                content = read_text(path)

            except OSError as exc:
                unreadable_files += 1

                findings.append(
                    LinkFinding(
                        relative_display(path, project_root),
                        1,
                        “”,
                        “file”,
                        “error”,
                        f”Could not read file: {exc}”,
                    )
                )

                continue

            files_scanned += 1

            references = extract_references(
                path,
                content,
            )

            for reference in references:
                links_checked += 1

                link_findings = validate_reference(
                    reference,
                    project_root,
                    allowed_domains,
                    args.check_external,
                    args.timeout,
                    args.user_agent,
                    args.allow_root_escape,
                )

                for item in link_findings:
                    item.file = relative_display(
                        reference.file,
                        project_root,
                    )

                    findings.append(item)

        counts = Counter(
            item.severity
            for item in findings
        )

        errors = counts.get(“error”, 0)
        warnings = counts.get(“warning”, 0)

        passed = (
            errors == 0
            and (warnings == 0 or not args.strict)
        )

        report = {
            “metadata”: {
                “tool”: “MedOrbits Link Validator”,
                “version”: VERSION,
                “policy”: POLICY_ID,
                “generatedAt”: datetime.now(
                    timezone.utc
                ).isoformat(),
                “root”: str(project_root),
                “externalChecksEnabled”: args.check_external,
                “durationSeconds”: round(
                    time.monotonic() - started,
                    3,
                ),
            },
            “summary”: {
                “filesDiscovered”: len(files),
                “filesScanned”: files_scanned,
                “unreadableFiles”: unreadable_files,
                “linksChecked”: links_checked,
                “errors”: errors,
                “warnings”: warnings,
                “passed”: passed,
            },
            “findings”: [
                asdict(item)
                for item in findings
            ],
        }

        print(“MedOrbits Link Validator”)
        print(“=“ * 26)
        print(f”Version:           {VERSION}”)
        print(f”Project root:      {project_root}”)
        print(f”Files discovered:  {len(files)}”)
        print(f”Files scanned:     {files_scanned}”)
        print(f”Links checked:     {links_checked}”)
        print(f”Errors:            {errors}”)
        print(f”Warnings:          {warnings}”)
        print(f”Result:            {‘PASS’ if passed else ‘FAIL’}”)

        if findings:
            print(“\nFindings:”)

            for item in findings:
                location = f”{item.file}:{item.line}”

                print(
                    f”[{item.severity.upper()}] “
                    f”{location} | {item.link or ‘(file)’}”
                )

                print(f”  {item.message}”)

        if report_path is not None:
            write_report(
                report_path,
                report,
                overwrite=False,
            )

            print(f”\nJSON report: {report_path}”)

        if errors > 0 or (args.strict and warnings > 0):
            return 1

        return 0

    except (OSError, ValueError) as exc:
        print(
            f”ERROR: {exc}”,
            file=sys.stderr,
        )
        return 2


if __name__ == “__main__”:
    raise SystemExit(main())


# ============================================================
# USAGE
# ============================================================
#
# Scan the entire MedOrbits project:
# python python/scripts/validate_links.py —root .
#
# Scan website pages and assets:
# python python/scripts/validate_links.py —root pages
#
# Check external HTTP/HTTPS links:
# python python/scripts/validate_links.py —root . —check-external
#
# Save a JSON report:
# python python/scripts/validate_links.py \
#   —root . \
#   —report reports/link-validation.json
#
# Fail on warnings as well as errors:
# python python/scripts/validate_links.py —root . —strict
#
# Exclude a directory and a file:
# python python/scripts/validate_links.py \
#   —root . \
#   —exclude-dir archives \
#   —exclude pages/legacy.html
#
# Skip external checks for a known domain:
# python python/scripts/validate_links.py \
#   —root . \
#   —check-external \
#   —allow-domain example.com
#
# Include hidden files:
# python python/scripts/validate_links.py \
#   —root . \
#   —include-hidden
#
# Important:
# - External checks are disabled by default.
# - Online checks reject non-public IP destinations.
# - Redirects are checked before they are followed.
# - HTTPS-to-HTTP redirects are rejected.
# - Allowed domains are skipped during online checks.
# - Root-relative website links resolve against the project root.
# - Local checks verify target existence, not fragment identifiers.
# - DNS validation reduces SSRF exposure but cannot fully prevent
#   DNS rebinding between address validation and the HTTP connection.
# - The script never edits scanned source files.
