#!/usr/bin/env python3
“””
MedOrbits Global — Link Validation Engine
==========================================

Features:
- HTML link extraction.
- Markdown link extraction.
- JSON URL extraction.
- Sitemap URL extraction.
- Internal link validation.
- External HTTP/HTTPS validation.
- Broken link detection.
- Redirect detection.
- Anchor and fragment validation.
- Relative path resolution.
- Image, stylesheet and script reference checks.
- Duplicate URL detection.
- URL normalization.
- Domain allowlist and blocklist.
- Request timeouts and retry limits.
- Bounded concurrent requests.
- JSON and CSV reports.
- Offline mode.
- Strict validation mode.

Python: 3.9+
Dependencies: Python standard library only.

Examples:

    python src/python/scripts/validate_links.py \
        —path apps/web

    python src/python/scripts/validate_links.py \
        —path apps/web \
        —recursive

    python src/python/scripts/validate_links.py \
        —path apps/web \
        —check-external

    python src/python/scripts/validate_links.py \
        —path apps/web \
        —check-external \
        —timeout 10 \
        —workers 5

    python src/python/scripts/validate_links.py \
        —path apps/web \
        —format json \
        —output reports/link-validation.json
“””

from __future__ import annotations

import argparse
import csv
import hashlib
import html
import json
import logging
import re
import socket
import sys
import threading
import time

from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass
from html.parser import HTMLParser
from pathlib import Path
from typing import Any, Optional, Sequence
from urllib.error import HTTPError, URLError
from urllib.parse import (
    unquote,
    urldefrag,
    urljoin,
    urlsplit,
    urlunsplit,
)
from urllib.request import (
    HTTPRedirectHandler,
    Request,
    build_opener,
)


LOGGER = logging.getLogger(“medorbits.validate_links”)

APP_NAME = “MedOrbits Global”
VERSION = “1.0.0”

MAX_FILES = 20_000
MAX_LINKS = 200_000
MAX_FILE_SIZE = 20 * 1024 * 1024
MAX_RESPONSE_BYTES = 1024 * 1024

DEFAULT_TIMEOUT = 10
DEFAULT_WORKERS = 5
DEFAULT_RETRIES = 1

DEFAULT_EXCLUDED_DIRECTORIES = {
    “.git”,
    “.venv”,
    “venv”,
    “__pycache__”,
    “node_modules”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “dist”,
    “build”,
    “coverage”,
}

SUPPORTED_EXTENSIONS = {
    “.html”,
    “.htm”,
    “.md”,
    “.markdown”,
    “.json”,
    “.xml”,
}

RESOURCE_ATTRIBUTES = {
    “a”: (“href”, “link”),
    “area”: (“href”, “link”),
    “img”: (“src”, “image”),
    “script”: (“src”, “script”),
    “link”: (“href”, “resource”),
    “iframe”: (“src”, “iframe”),
    “source”: (“src”, “resource”),
    “video”: (“src”, “media”),
    “audio”: (“src”, “media”),
    “form”: (“action”, “form”),
}


class LinkValidationError(Exception):
    “””Base link validation exception.”””


class HTMLLinkParser(HTMLParser):
    “””Extract links, anchors and document base URLs.”””

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)

        self.links: list[dict[str, Any]] = []
        self.anchors: set[str] = set()
        self.base_href: Optional[str] = None

    def handle_starttag(
        self,
        tag: str,
        attrs: list[tuple[str, Optional[str]]],
    ) -> None:
        attributes = dict(attrs)

        element_id = attributes.get(“id”)

        if element_id:
            self.anchors.add(element_id)

        if tag.lower() == “a”:
            name = attributes.get(“name”)

            if name:
                self.anchors.add(name)

        if tag.lower() == “base”:
            href = attributes.get(“href”)

            if href and self.base_href is None:
                self.base_href = href

        definition = RESOURCE_ATTRIBUTES.get(
            tag.lower()
        )

        if not definition:
            return

        attribute, category = definition
        value = attributes.get(attribute)

        if not value:
            return

        self.links.append({
            “url”: value.strip(),
            “category”: category,
            “tag”: tag.lower(),
            “attribute”: attribute,
            “line”: self.getpos()[0],
        })

        if tag.lower() == “img”:
            srcset = attributes.get(“srcset”)

            if srcset:
                for candidate in srcset.split(“,”):
                    parts = candidate.strip().split()

                    if parts:
                        self.links.append({
                            “url”: parts[0],
                            “category”: “image”,
                            “tag”: “img”,
                            “attribute”: “srcset”,
                            “line”: self.getpos()[0],
                        })


def utc_now() -> str:
    from datetime import datetime, timezone

    return datetime.now(timezone.utc).isoformat()


def normalize_url(url: str) -> str:
    “””Normalize URL without changing its query semantics.”””

    parsed = urlsplit(url.strip())

    scheme = parsed.scheme.lower()
    hostname = (
        parsed.hostname.lower()
        if parsed.hostname
        else “”
    )

    if not scheme:
        return url.strip()

    netloc = hostname

    try:
        port = parsed.port
    except ValueError:
        port = None

    if port is not None:
        if not (
            scheme == “http” and port == 80
        ) and not (
            scheme == “https” and port == 443
        ):
            netloc = f”{netloc}:{port}”

    if parsed.username or parsed.password:
        # Do not expose URL credentials in reports.
        netloc = “[redacted]@“ + netloc

    return urlunsplit((
        scheme,
        netloc,
        parsed.path or “/“,
        parsed.query,
        parsed.fragment,
    ))


def is_external_url(url: str) -> bool:
    return urlsplit(url).scheme.lower() in {
        “http”,
        “https”,
    }


def extract_html(
    path: Path,
) -> tuple[list[dict[str, Any]], set[str], Optional[str]]:
    parser = HTMLLinkParser()

    try:
        with path.open(
            “r”,
            encoding=“utf-8-sig”,
        ) as handle:
            content = handle.read(
                MAX_FILE_SIZE + 1
            )

        if len(content.encode(“utf-8”)) > MAX_FILE_SIZE:
            raise LinkValidationError(
                f”HTML file exceeds size limit: {path}”
            )

        parser.feed(content)
        parser.close()

    except (
        OSError,
        UnicodeError,
        ValueError,
    ) as exc:
        raise LinkValidationError(
            f”HTML parsing failed: {exc}”
        ) from exc

    return (
        parser.links,
        parser.anchors,
        parser.base_href,
    )


def extract_markdown(
    path: Path,
) -> list[dict[str, Any]]:
    try:
        content = path.read_text(
            encoding=“utf-8-sig”
        )

    except (
        OSError,
        UnicodeError,
    ) as exc:
        raise LinkValidationError(
            f”Markdown reading failed: {exc}”
        ) from exc

    if len(content.encode(“utf-8”)) > MAX_FILE_SIZE:
        raise LinkValidationError(
            f”Markdown file exceeds size limit: {path}”
        )

    links = []

    pattern = re.compile(
        r”!?\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+[‘\”][^’\”]*[‘\”])?\s*\)”
        r”|<((?:https?://|mailto:)[^>]+)>”,
        re.IGNORECASE,
    )

    for line_number, line in enumerate(
        content.splitlines(),
        start=1,
    ):
        for match in pattern.finditer(line):
            url = match.group(1) or match.group(2)

            if not url:
                continue

            links.append({
                “url”: url.strip(),
                “category”: “markdown”,
                “tag”: “markdown”,
                “attribute”: “link”,
                “line”: line_number,
            })

    reference_pattern = re.compile(
        r”^\s*\[[^\]]+\]:\s*(\S+)”,
        re.MULTILINE,
    )

    for match in reference_pattern.finditer(content):
        line_number = (
            content.count(“\n”, 0, match.start()) + 1
        )

        links.append({
            “url”: match.group(1).strip(“<>”),
            “category”: “markdown”,
            “tag”: “markdown-reference”,
            “attribute”: “reference”,
            “line”: line_number,
        })

    return links


def extract_json_urls(
    path: Path,
) -> list[dict[str, Any]]:
    try:
        with path.open(
            “r”,
            encoding=“utf-8-sig”,
        ) as handle:
            data = json.load(handle)

    except (
        OSError,
        UnicodeError,
        json.JSONDecodeError,
    ) as exc:
        raise LinkValidationError(
            f”JSON parsing failed: {exc}”
        ) from exc

    links = []

    def visit(
        value: Any,
        location: str = “$”,
    ) -> None:
        if isinstance(value, dict):
            for key, item in value.items():
                child_location = f”{location}.{key}”

                if (
                    isinstance(item, str)
                    and key.lower() in {
                        “url”,
                        “href”,
                        “link”,
                        “src”,
                        “image”,
                        “website”,
                        “homepage”,
                        “canonical”,
                    }
                ):
                    links.append({
                        “url”: item.strip(),
                        “category”: “json”,
                        “tag”: “json”,
                        “attribute”: key,
                        “line”: None,
                        “location”: child_location,
                    })

                else:
                    visit(
                        item,
                        child_location,
                    )

        elif isinstance(value, list):
            for index, item in enumerate(value):
                visit(
                    item,
                    f”{location}[{index}]”,
                )

    visit(data)

    return links


def extract_xml_urls(
    path: Path,
) -> list[dict[str, Any]]:
    import xml.etree.ElementTree as ET

    try:
        if path.stat().st_size > MAX_FILE_SIZE:
            raise LinkValidationError(
                “XML file exceeds size limit.”
            )

        root = ET.parse(path).getroot()

    except (
        OSError,
        ET.ParseError,
    ) as exc:
        raise LinkValidationError(
            f”XML parsing failed: {exc}”
        ) from exc

    links = []

    for element in root.iter():
        local_name = element.tag.split(“}”)[-1].lower()

        if local_name in {
            “loc”,
            “link”,
        } and element.text:
            links.append({
                “url”: element.text.strip(),
                “category”: “xml”,
                “tag”: local_name,
                “attribute”: “text”,
                “line”: None,
            })

    return links


def extract_links(
    path: Path,
) -> tuple[list[dict[str, Any]], set[str], Optional[str]]:
    extension = path.suffix.lower()

    if extension in {“.html”, “.htm”}:
        return extract_html(path)

    if extension in {“.md”, “.markdown”}:
        return extract_markdown(path), set(), None

    if extension == “.json”:
        return extract_json_urls(path), set(), None

    if extension == “.xml”:
        return extract_xml_urls(path), set(), None

    return [], set(), None


def discover_files(
    root: Path,
    recursive: bool,
) -> list[Path]:
    if root.is_symlink():
        raise LinkValidationError(
            “Input root cannot be a symbolic link.”
        )

    if root.is_file():
        return [root]

    if not root.is_dir():
        raise LinkValidationError(
            f”Input path does not exist: {root}”
        )

    files = []

    if recursive:
        def on_error(error: OSError) -> None:
            raise LinkValidationError(
                f”Directory scan failed: {error}”
            )

        for current, directories, filenames in __import__(
            “os”
        ).walk(
            root,
            topdown=True,
            followlinks=False,
            onerror=on_error,
        ):
            current_path = Path(current)

            directories[:] = [
                name
                for name in directories
                if name not in DEFAULT_EXCLUDED_DIRECTORIES
                and not name.startswith(“.”)
                and not (current_path / name).is_symlink()
            ]

            for filename in filenames:
                path = current_path / filename

                if (
                    path.is_file()
                    and not path.is_symlink()
                    and path.suffix.lower() in SUPPORTED_EXTENSIONS
                ):
                    files.append(path)

                if len(files) > MAX_FILES:
                    raise LinkValidationError(
                        “Maximum file count exceeded.”
                    )

    else:
        files = [
            path
            for path in root.iterdir()
            if path.is_file()
            and not path.is_symlink()
            and path.suffix.lower() in SUPPORTED_EXTENSIONS
        ]

    return sorted(
        files,
        key=lambda item: str(item).casefold(),
    )


def validate_local_link(
    url: str,
    source_file: Path,
    site_root: Path,
    base_href: Optional[str],
    anchors_by_file: dict[str, set[str]],
) -> dict[str, Any]:
    raw_url = html.unescape(
        url.strip()
    )

    if not raw_url:
        return {
            “status”: “invalid”,
            “message”: “Empty URL.”,
        }

    if raw_url.startswith(“#”):
        target = source_file
        fragment = unquote(raw_url[1:])

    else:
        parsed = urlsplit(raw_url)

        if parsed.scheme or parsed.netloc:
            return {
                “status”: “external”,
                “message”: “External URL.”,
            }

        if parsed.scheme.lower() in {
            “javascript”,
            “data”,
            “vbscript”,
        }:
            return {
                “status”: “unsafe”,
                “message”: “Unsafe URL scheme.”,
            }

        if raw_url.startswith(“//“):
            return {
                “status”: “external”,
                “message”: “Protocol-relative URL.”,
            }

        fragment = unquote(
            parsed.fragment
        )

        path_part = unquote(
            parsed.path
        )

        if base_href:
            base_parsed = urlsplit(base_href)

            if base_parsed.scheme in {“http”, “https”}:
                return {
                    “status”: “external”,
                    “message”: “HTML base URL points to an external origin.”,
                }

            base_path = (
                site_root / base_parsed.path.lstrip(“/“)
                if base_parsed.path.startswith(“/“)
                else source_file.parent / base_parsed.path
            )

            base_directory = (
                base_path
                if base_parsed.path.endswith(“/“)
                else base_path.parent
            )

            target = base_directory / path_part

        elif path_part.startswith(“/“):
            target = site_root / path_part.lstrip(“/“)

        else:
            target = source_file.parent / path_part

        if not path_part:
            target = source_file

    try:
        resolved = target.resolve(strict=False)
        root_resolved = site_root.resolve(strict=True)

        if (
            resolved != root_resolved
            and root_resolved not in resolved.parents
        ):
            return {
                “status”: “unsafe”,
                “message”: “Link resolves outside the website root.”,
            }

    except OSError:
        return {
            “status”: “invalid”,
            “message”: “Unable to resolve local link.”,
        }

    if not resolved.exists():
        # Some websites use extensionless routes.
        if not resolved.suffix:
            candidates = [
                resolved.with_suffix(“.html”),
                resolved / “index.html”,
            ]

            resolved = next(
                (
                    candidate
                    for candidate in candidates
                    if candidate.is_file()
                ),
                resolved,
            )

        if not resolved.exists():
            return {
                “status”: “broken”,
                “message”: “Local target does not exist.”,
            }

    if resolved.is_symlink():
        return {
            “status”: “unsafe”,
            “message”: “Local target is a symbolic link.”,
        }

    if fragment and resolved.suffix.lower() in {
        “.html”,
        “.htm”,
    }:
        try:
            relative = resolved.relative_to(
                site_root
            ).as_posix()

            anchors = anchors_by_file.get(
                relative
            )

            if anchors is not None and fragment not in anchors:
                return {
                    “status”: “broken_anchor”,
                    “message”: f”Anchor not found: #{fragment}”,
                }

        except ValueError:
            return {
                “status”: “unsafe”,
                “message”: “Target is outside the website root.”,
            }

    return {
        “status”: “valid”,
        “message”: “Local target exists.”,
    }


class NoRedirectHandler(HTTPRedirectHandler):
    “””Expose redirect responses instead of following them.”””

    def redirect_request(
        self,
        req: Request,
        fp: Any,
        code: int,
        msg: str,
        headers: Any,
        newurl: str,
    ) -> None:
        return None


def validate_external_url(
    url: str,
    timeout: int,
    retries: int,
    user_agent: str,
) -> dict[str, Any]:
    parsed = urlsplit(url)

    if parsed.scheme.lower() not in {“http”, “https”}:
        return {
            “status”: “unsafe”,
            “http_status”: None,
            “message”: “Unsupported URL scheme.”,
        }

    if not parsed.hostname:
        return {
            “status”: “invalid”,
            “http_status”: None,
            “message”: “URL has no hostname.”,
        }

    try:
        if parsed.username or parsed.password:
            return {
                “status”: “unsafe”,
                “http_status”: None,
                “message”: “URLs containing credentials are rejected.”,
            }

        if parsed.port and not 1 <= parsed.port <= 65535:
            return {
                “status”: “invalid”,
                “http_status”: None,
                “message”: “Invalid port number.”,
            }

    except ValueError:
        return {
            “status”: “invalid”,
            “http_status”: None,
            “message”: “Invalid URL port.”,
        }

    opener = build_opener(
        NoRedirectHandler()
    )

    headers = {
        “User-Agent”: user_agent,
        “Accept”: “*/*”,
        “Range”: “bytes=0-0”,
    }

    last_error = “Unknown connection error”

    for attempt in range(retries + 1):
        for method in (“HEAD”, “GET”):
            request = Request(
                url,
                headers=headers,
                method=method,
            )

            try:
                with opener.open(
                    request,
                    timeout=timeout,
                ) as response:
                    status = response.getcode()

                    if method == “GET”:
                        response.read(
                            MAX_RESPONSE_BYTES
                        )

                    if 200 <= status < 300:
                        return {
                            “status”: “valid”,
                            “http_status”: status,
                            “message”: “HTTP request successful.”,
                        }

                    return {
                        “status”: “http_error”,
                        “http_status”: status,
                        “message”: f”Unexpected HTTP status: {status}”,
                    }

            except HTTPError as exc:
                status = exc.code

                if status in {405, 501} and method == “HEAD”:
                    continue

                if 300 <= status < 400:
                    return {
                        “status”: “redirect”,
                        “http_status”: status,
                        “message”: “URL redirects to another location.”,
                    }

                if status in {403, 429}:
                    return {
                        “status”: “restricted”,
                        “http_status”: status,
                        “message”: “Remote server denied or rate-limited the request.”,
                    }

                return {
                    “status”: “http_error”,
                    “http_status”: status,
                    “message”: f”HTTP error: {status}”,
                }

            except (
                URLError,
                TimeoutError,
                socket.timeout,
                OSError,
            ) as exc:
                last_error = str(exc)

                if method == “HEAD”:
                    continue

        if attempt < retries:
            time.sleep(
                min(2 ** attempt, 4)
            )

    return {
        “status”: “unreachable”,
        “http_status”: None,
        “message”: last_error,
    }


def domain_allowed(
    url: str,
    allowlist: Sequence[str],
    blocklist: Sequence[str],
) -> bool:
    hostname = (
        urlsplit(url).hostname or “”
    ).lower()

    for blocked in blocklist:
        blocked = blocked.lower().lstrip(“.”)

        if (
            hostname == blocked
            or hostname.endswith(“.” + blocked)
        ):
            return False

    if allowlist:
        return any(
            hostname == allowed.lower().lstrip(“.”)
            or hostname.endswith(
                “.” + allowed.lower().lstrip(“.”)
            )
            for allowed in allowlist
        )

    return True


def build_anchor_index(
    files: list[Path],
    root: Path,
) -> dict[str, set[str]]:
    anchors = {}

    for path in files:
        if path.suffix.lower() not in {“.html”, “.htm”}:
            continue

        try:
            _, page_anchors, _ = extract_html(path)

            relative = path.relative_to(
                root
            ).as_posix()

            anchors[relative] = page_anchors

        except (
            OSError,
            LinkValidationError,
        ) as exc:
            LOGGER.warning(
                “Unable to index anchors for %s: %s”,
                path,
                exc,
            )

    return anchors


def build_link_records(
    files: list[Path],
    root: Path,
) -> list[dict[str, Any]]:
    records = []

    for path in files:
        try:
            links, _, base_href = extract_links(
                path
            )

        except LinkValidationError as exc:
            records.append({
                “source”: path.relative_to(root).as_posix(),
                “url”: None,
                “category”: “file”,
                “line”: None,
                “status”: “parse_error”,
                “http_status”: None,
                “message”: str(exc),
            })
            continue

        relative = path.relative_to(
            root
        ).as_posix()

        for link in links:
            url = link[“url”]

            if not url:
                continue

            records.append({
                “source”: relative,
                “source_absolute”: path,
                “url”: url,
                “category”: link[“category”],
                “tag”: link.get(“tag”),
                “line”: link.get(“line”),
                “location”: link.get(“location”),
                “base_href”: base_href,
                “status”: “pending”,
                “http_status”: None,
                “message”: “”,
            })

            if len(records) > MAX_LINKS:
                raise LinkValidationError(
                    “Maximum extracted link count exceeded.”
                )

    return records


def validate_records(
    records: list[dict[str, Any]],
    root: Path,
    anchors: dict[str, set[str]],
    check_external: bool,
    timeout: int,
    retries: int,
    workers: int,
    allowlist: Sequence[str],
    blocklist: Sequence[str],
    user_agent: str,
) -> None:
    external_tasks = {}

    for index, record in enumerate(records):
        raw_url = html.unescape(
            (record.get(“url”) or “”).strip()
        )

        if record[“status”] == “parse_error”:
            continue

        if raw_url.startswith(
            (
                “mailto:”,
                “tel:”,
                “sms:”,
            )
        ):
            record[“status”] = “skipped”
            record[“message”] = “Non-HTTP contact link.”
            continue

        if raw_url.startswith(
            (
                “javascript:”,
                “data:”,
                “vbscript:”,
            )
        ):
            record[“status”] = “unsafe”
            record[“message”] = “Unsafe URL scheme.”
            continue

        if raw_url.startswith(“//“):
            record[“status”] = “unsafe”
            record[“message”] = (
                “Protocol-relative URL requires explicit review.”
            )
            continue

        parsed = urlsplit(raw_url)

        if parsed.scheme.lower() in {“http”, “https”}:
            if not check_external:
                record[“status”] = “not_checked”
                record[“message”] = “External checking disabled.”
                continue

            if not domain_allowed(
                raw_url,
                allowlist,
                blocklist,
            ):
                record[“status”] = “blocked”
                record[“message”] = (
                    “External domain is not permitted by policy.”
                )
                continue

            external_tasks[index] = normalize_url(
                raw_url
            )

            continue

        if parsed.scheme and parsed.scheme.lower() not in {
            “file”,
        }:
            record[“status”] = “skipped”
            record[“message”] = (
                f”Non-web URI scheme: {parsed.scheme}”
            )
            continue

        if parsed.scheme.lower() == “file”:
            record[“status”] = “unsafe”
            record[“message”] = (
                “File URI links are not accepted.”
            )
            continue

        local_result = validate_local_link(
            raw_url,
            record[“source_absolute”],
            root,
            record.get(“base_href”),
            anchors,
        )

        record[“status”] = local_result[“status”]
        record[“message”] = local_result[“message”]

    if not external_tasks:
        return

    with ThreadPoolExecutor(
        max_workers=workers
    ) as executor:
        futures = {
            executor.submit(
                validate_external_url,
                url,
                timeout,
                retries,
                user_agent,
            ): index
            for index, url in external_tasks.items()
        }

        for future in as_completed(futures):
            index = futures[future]

            try:
                result = future.result()

            except Exception as exc:
                result = {
                    “status”: “unreachable”,
                    “http_status”: None,
                    “message”: str(exc),
                }

            records[index].update(
                result
            )


def build_report(
    root: Path,
    records: list[dict[str, Any]],
) -> dict[str, Any]:
    statuses = Counter(
        record[“status”]
        for record in records
    )

    duplicates = Counter(
        (
            record[“url”]
            for record in records
            if record.get(“url”)
        )
    )

    duplicate_urls = {
        url: count
        for url, count in duplicates.items()
        if count > 1
    }

    return {
        “metadata”: {
            “application”: APP_NAME,
            “script”: “validate_links.py”,
            “version”: VERSION,
            “generated_at”: utc_now(),
        },
        “source”: {
            “path”: str(root),
        },
        “summary”: {
            “links_checked”: len(records),
            “valid”: statuses.get(“valid”, 0),
            “broken”: statuses.get(“broken”, 0),
            “broken_anchors”: statuses.get(“broken_anchor”, 0),
            “redirects”: statuses.get(“redirect”, 0),
            “http_errors”: statuses.get(“http_error”, 0),
            “unreachable”: statuses.get(“unreachable”, 0),
            “unsafe”: statuses.get(“unsafe”, 0),
            “blocked”: statuses.get(“blocked”, 0),
            “not_checked”: statuses.get(“not_checked”, 0),
            “parse_errors”: statuses.get(“parse_error”, 0),
            “duplicates”: len(duplicate_urls),
            “statuses”: dict(statuses),
        },
        “duplicate_urls”: duplicate_urls,
        “links”: [
            {
                key: value
                for key, value in record.items()
                if key != “source_absolute”
            }
            for record in records
        ],
    }


def write_atomic(
    destination: Path,
    content: bytes,
) -> None:
    import os
    import tempfile

    if destination.is_symlink():
        raise LinkValidationError(
            “Report destination cannot be a symbolic link.”
        )

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f”.{destination.name}.”,
        suffix=“.tmp”,
        dir=str(destination.parent),
    )

    os.close(descriptor)
    temporary = Path(temporary_name)

    try:
        with temporary.open(“wb”) as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        if destination.is_symlink():
            raise LinkValidationError(
                “Report destination became a symbolic link.”
            )

        os.replace(
            temporary,
            destination,
        )

    finally:
        temporary.unlink(missing_ok=True)


def write_json_report(
    report: dict[str, Any],
    destination: Path,
) -> None:
    content = (
        json.dumps(
            report,
            indent=2,
            ensure_ascii=False,
            default=str,
        ) + “\n”
    ).encode(“utf-8”)

    write_atomic(
        destination,
        content,
    )


def write_csv_report(
    report: dict[str, Any],
    destination: Path,
) -> None:
    import io

    buffer = io.StringIO(newline=“”)

    columns = [
        “source”,
        “url”,
        “category”,
        “line”,
        “status”,
        “http_status”,
        “message”,
    ]

    writer = csv.DictWriter(
        buffer,
        fieldnames=columns,
    )

    writer.writeheader()

    for record in report[“links”]:
        writer.writerow({
            key: record.get(key)
            for key in columns
        })

    write_atomic(
        destination,
        buffer.getvalue().encode(“utf-8-sig”),
    )


def print_summary(
    report: dict[str, Any],
) -> None:
    summary = report[“summary”]

    print(“\nMEDORBITS LINK VALIDATION REPORT”)
    print(“=“ * 48)

    print(
        f”Links checked:    {summary[‘links_checked’]}”
    )
    print(
        f”Valid:            {summary[‘valid’]}”
    )
    print(
        f”Broken:           {summary[‘broken’]}”
    )
    print(
        f”Broken anchors:   {summary[‘broken_anchors’]}”
    )
    print(
        f”Redirects:        {summary[‘redirects’]}”
    )
    print(
        f”HTTP errors:      {summary[‘http_errors’]}”
    )
    print(
        f”Unreachable:      {summary[‘unreachable’]}”
    )
    print(
        f”Unsafe:           {summary[‘unsafe’]}”
    )
    print(
        f”Parse errors:     {summary[‘parse_errors’]}”
    )
    print(
        f”Duplicate URLs:   {summary[‘duplicates’]}”
    )

    print(“\nPROBLEM LINKS”)

    problem_statuses = {
        “broken”,
        “broken_anchor”,
        “redirect”,
        “http_error”,
        “unreachable”,
        “unsafe”,
        “parse_error”,
    }

    for record in report[“links”]:
        if record[“status”] not in problem_statuses:
            continue

        print(
            f”[{record[‘status’].upper()}] “
            f”{record[‘source’]}: “
            f”{record[‘url’] or record[‘message’]}”
        )


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            “Validate links in MedOrbits Global website files.”
        )
    )

    parser.add_argument(
        “—path”,
        required=True,
        help=“Website directory or supported source file.”,
    )

    parser.add_argument(
        “—recursive”,
        action=“store_true”,
        help=“Scan subdirectories.”,
    )

    parser.add_argument(
        “—check-external”,
        action=“store_true”,
        help=“Check external HTTP and HTTPS links.”,
    )

    parser.add_argument(
        “—timeout”,
        type=int,
        default=DEFAULT_TIMEOUT,
    )

    parser.add_argument(
        “—workers”,
        type=int,
        default=DEFAULT_WORKERS,
    )

    parser.add_argument(
        “—retries”,
        type=int,
        default=DEFAULT_RETRIES,
    )

    parser.add_argument(
        “—allow-domain”,
        action=“append”,
        default=[],
        help=“Allowed external domain; repeatable.”,
    )

    parser.add_argument(
        “—block-domain”,
        action=“append”,
        default=[],
        help=“Blocked external domain; repeatable.”,
    )

    parser.add_argument(
        “—user-agent”,
        default=“MedOrbits-LinkValidator/1.0”,
    )

    parser.add_argument(
        “—format”,
        choices=[
            “console”,
            “json”,
            “csv”,
        ],
        default=“console”,
    )

    parser.add_argument(
        “—output”,
        help=“Report output path.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Treat redirects, warnings and skipped checks as failures.”,
    )

    parser.add_argument(
        “—verbose”,
        action=“store_true”,
    )

    return parser


def main(
    argv: Optional[Sequence[str]] = None,
) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    logging.basicConfig(
        level=(
            logging.DEBUG
            if args.verbose
            else logging.INFO
        ),
        format=“%(asctime)s | %(levelname)s | %(message)s”,
    )

    if args.timeout < 1:
        parser.error(“—timeout must be positive.”)

    if not 1 <= args.workers <= 20:
        parser.error(“—workers must be between 1 and 20.”)

    if not 0 <= args.retries <= 5:
        parser.error(“—retries must be between 0 and 5.”)

    if args.format in {“json”, “csv”} and not args.output:
        parser.error(
            “—output is required for JSON and CSV reports.”
        )

    try:
        raw_root = Path(
            args.path
        ).expanduser()

        if raw_root.is_symlink():
            raise LinkValidationError(
                “Input path cannot be a symbolic link.”
            )

        root = raw_root.resolve(
            strict=True
        )

        files = discover_files(
            root,
            args.recursive,
        )

        if len(files) > MAX_FILES:
            raise LinkValidationError(
                “Maximum file count exceeded.”
            )

        LOGGER.info(
            “Scanning %d files.”,
            len(files),
        )

        anchors = build_anchor_index(
            files,
            root if root.is_dir() else root.parent,
        )

        site_root = (
            root
            if root.is_dir()
            else root.parent
        )

        records = build_link_records(
            files,
            site_root,
        )

        validate_records(
            records=records,
            root=site_root,
            anchors=anchors,
            check_external=args.check_external,
            timeout=args.timeout,
            retries=args.retries,
            workers=args.workers,
            allowlist=args.allow_domain,
            blocklist=args.block_domain,
            user_agent=args.user_agent,
        )

        report = build_report(
            root,
            records,
        )

        print_summary(report)

        if args.format in {“json”, “csv”}:
            raw_output = Path(
                args.output
            ).expanduser()

            output = (
                raw_output
                if raw_output.is_absolute()
                else Path.cwd() / raw_output
            )

            if output.is_symlink():
                raise LinkValidationError(
                    “Report destination cannot be a symbolic link.”
                )

            output = output.resolve()

            if (
                output == root
                or (
                    root.is_dir()
                    and root in output.parents
                )
            ):
                raise LinkValidationError(
                    “Report cannot overwrite a scanned source file or be written inside the scanned directory.”
                )

            if args.format == “json”:
                write_json_report(
                    report,
                    output,
                )
            else:
                write_csv_report(
                    report,
                    output,
                )

            LOGGER.info(
                “Report written: %s”,
                output,
            )

        failure_statuses = {
            “broken”,
            “broken_anchor”,
            “http_error”,
            “unreachable”,
            “unsafe”,
            “parse_error”,
        }

        if args.strict:
            failure_statuses.update({
                “redirect”,
                “restricted”,
                “blocked”,
                “not_checked”,
                “invalid”,
            })

        failures = sum(
            1
            for record in records
            if record[“status”] in failure_statuses
        )

        if failures:
            LOGGER.error(
                “Link validation found %d problem(s).”,
                failures,
            )
            return 1

        LOGGER.info(
            “Link validation completed successfully.”
        )

        return 0

    except (
        LinkValidationError,
        OSError,
        ValueError,
    ) as exc:
        LOGGER.error(
            “Link validation failed: %s”,
            exc,
        )
        return 2


if __name__ == “__main__”:
    try:
        sys.exit(main())

    except KeyboardInterrupt:
        LOGGER.warning(
            “Link validation interrupted.”
        )
        sys.exit(130)
