#!/usr/bin/env python3
"""
MedOrbits Live Notifications Downloader
=======================================

Purpose
-------
Import trusted HTTPS JSON, RSS, or Atom feeds into the MedOrbits
live-notifications dataset.

Default paths (relative to the Python project root):
    /python/config/live-source-import.json
    /python/assets/data/live-notifications.json

Security and reliability
------------------------
- HTTPS-only source endpoints and port 443 only.
- Exact-host allowlist with explicit wildcard/subdomain rules.
- DNS resolution rejects every non-global address.
- Connects to a validated, resolved IP while retaining TLS hostname
  verification and SNI, reducing DNS-rebinding/TOCTOU exposure.
- Manually validates every redirect and re-resolves each destination.
- Response-size, timeout, redirect, item, and field-length limits.
- JSON, RSS, and Atom parsing; DTD/entity declarations rejected.
- Plain-text normalization, URL validation, stable IDs and deduplication.
- Atomic output replacement, lock file, optional backup, and permissions.
- Dry-run, strict mode, health summary, and machine-readable exit codes.
- Standard library only; Python 3.10+.

Configuration
-------------
Example:
{
  "allowed_hosts": ["notifications.example.org"],
  "sources": [
    {
      "name": "Example announcements",
      "url": "https://notifications.example.org/feed.json",
      "format": "auto",
      "category": "announcement",
      "enabled": false
    }
  ]
}

Replace the example host with a real trusted publisher. Never enable a
source merely because its URL looks plausible. Review ownership and
publisher authenticity first.

Limitations
-----------
This script cannot establish that an announcement is true or authoritative.
Verify important notices with the original publishing organization.
The feed parser is intentionally conservative; dynamic APIs, JavaScript
rendered pages, authenticated feeds, and unsupported feed formats are not
handled. The source configuration is trusted local input and must be
protected from untrusted modification.
"""
from __future__ import annotations

import argparse
import hashlib
import http.client
import ipaddress
import json
import os
import re
import shutil
import socket
import ssl
import stat
import sys
import tempfile
import time
import urllib.parse
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable

# ---------------------------------------------------------------------------
# CONSTANTS
# ---------------------------------------------------------------------------

SCRIPT_PATH = Path(__file__).resolve()
PYTHON_ROOT = SCRIPT_PATH.parent.parent
DEFAULT_CONFIG = PYTHON_ROOT / "config" / "live-source-import.json"
DEFAULT_OUTPUT = PYTHON_ROOT / "assets" / "data" / "live-notifications.json"

SCRIPT_VERSION = "2.0.0"
USER_AGENT = f"MedOrbitsLiveNotifications/{SCRIPT_VERSION}"
DEFAULT_TIMEOUT = 15
MAX_TIMEOUT = 120
MAX_RESPONSE_BYTES = 2 * 1024 * 1024
MAX_ITEMS_PER_SOURCE = 200
MAX_TOTAL_ITEMS = 1000
MAX_REDIRECTS = 5
MAX_TITLE_LENGTH = 240
MAX_SUMMARY_LENGTH = 1200
MAX_URL_LENGTH = 2048
MAX_ID_LENGTH = 512
MAX_SOURCE_NAME_LENGTH = 120
MAX_CATEGORY_LENGTH = 80
MAX_CONFIG_BYTES = 1024 * 1024
LOCK_SUFFIX = ".lock"
BACKUP_SUFFIX = ".bak"
REDIRECT_CODES = {301, 302, 303, 307, 308}
ALLOWED_FORMATS = {"auto", "json", "xml", "rss", "atom"}
ALLOWED_ITEM_SCHEMES = {"https", "http"}
XML_DANGEROUS_DECLARATION = re.compile(
    rb"<!\s*(?:DOCTYPE|ENTITY)\b", re.IGNORECASE
)
HTML_TAG = re.compile(r"<[^>]*>")
SCRIPT_STYLE_BLOCK = re.compile(
    r"<(script|style)\b[^>]*>.*?</\1\s*>",
    re.IGNORECASE | re.DOTALL,
)
WHITESPACE = re.compile(r"\s+")


class DownloaderError(RuntimeError):
    """Base exception for expected downloader failures."""


class SecurityError(DownloaderError):
    """Raised when a security policy rejects an operation."""


class SourceError(DownloaderError):
    """Raised when a configured source cannot be imported."""


# ---------------------------------------------------------------------------
# GENERAL HELPERS
# ---------------------------------------------------------------------------

def utc_now() -> str:
    """Return an RFC 3339 UTC timestamp."""
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace(
        "+00:00", "Z"
    )


def clean_text(value: Any, max_length: int = MAX_SUMMARY_LENGTH) -> str:
    """Convert markup-bearing input into bounded plain text."""
    if value is None:
        return ""
    text_value = str(value)
    text_value = SCRIPT_STYLE_BLOCK.sub(" ", text_value)
    text_value = HTML_TAG.sub(" ", text_value)
    from html import unescape
    text_value = unescape(text_value)
    text_value = WHITESPACE.sub(" ", text_value).strip()
    return text_value[:max_length]


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def load_json_file(path: Path, max_bytes: int = MAX_CONFIG_BYTES) -> Any:
    """Load bounded UTF-8 JSON without accepting an oversized config."""
    try:
        if path.is_symlink():
            raise SecurityError(f"Configuration must not be a symlink: {path}")
        size = path.stat().st_size
        if size > max_bytes:
            raise ValueError(f"JSON file exceeds {max_bytes} bytes: {path}")
        with path.open("r", encoding="utf-8") as handle:
            return json.load(handle)
    except FileNotFoundError as exc:
        raise DownloaderError(f"File not found: {path}") from exc
    except json.JSONDecodeError as exc:
        raise DownloaderError(
            f"Invalid JSON in {path}: line {exc.lineno}, "
            f"column {exc.colno}: {exc.msg}"
        ) from exc


def ensure_regular_parent(path: Path) -> None:
    """Create parent directories and reject symlinked parent components."""
    parent = path.parent
    missing: list[Path] = []
    cursor = parent
    while not cursor.exists():
        missing.append(cursor)
        if cursor.parent == cursor:
            break
        cursor = cursor.parent
    if cursor.is_symlink() or not cursor.is_dir():
        raise SecurityError(f"Unsafe output parent directory: {cursor}")
    for component in reversed(missing):
        component.mkdir(mode=0o750)
        if component.is_symlink() or not component.is_dir():
            raise SecurityError(f"Unsafe output directory: {component}")
    current = parent
    while True:
        if current.is_symlink():
            raise SecurityError(f"Symlinked output directory is not allowed: {current}")
        if current == current.parent:
            break
        current = current.parent


def validate_output_path(path: Path, config_path: Path) -> Path:
    """Resolve output and reject dangerous file/path relationships."""
    output = path.expanduser().absolute()
    config = config_path.expanduser().resolve()
    if output == config:
        raise SecurityError("Output path cannot be the source configuration.")
    if output.name in {"", ".", ".."}:
        raise SecurityError("Output path must identify a file.")
    if output.exists() and output.is_symlink():
        raise SecurityError("Refusing to replace a symlink output.")
    if output.exists() and not output.is_file():
        raise SecurityError("Output destination exists and is not a regular file.")
    if output.parent.exists() and output.parent.is_symlink():
        raise SecurityError("Output parent directory must not be a symlink.")
    return output


# ---------------------------------------------------------------------------
# URL, HOST, DNS AND TLS SECURITY
# ---------------------------------------------------------------------------

def validate_https_url(url: str) -> urllib.parse.SplitResult:
    """Validate source URL syntax and enforce HTTPS/443."""
    if not isinstance(url, str) or not url.strip():
        raise SecurityError("Source URL is empty.")
    if len(url) > MAX_URL_LENGTH:
        raise SecurityError("Source URL exceeds the maximum length.")
    try:
        parsed = urllib.parse.urlsplit(url.strip())
        hostname = parsed.hostname
        port = parsed.port
    except ValueError as exc:
        raise SecurityError(f"Malformed source URL: {exc}") from exc

    if parsed.scheme.lower() != "https":
        raise SecurityError("Only HTTPS source URLs are permitted.")
    if not hostname:
        raise SecurityError("Source URL has no hostname.")
    if parsed.username is not None or parsed.password is not None:
        raise SecurityError("Credentials in source URLs are not permitted.")
    if parsed.fragment:
        raise SecurityError("URL fragments are not permitted.")
    if port not in (None, 443):
        raise SecurityError("Only the default HTTPS port 443 is permitted.")

    hostname = hostname.lower().rstrip(".")
    if hostname in {"localhost", "localhost.localdomain"}:
        raise SecurityError("Localhost URLs are not permitted.")
    if hostname.endswith(".local"):
        raise SecurityError("Local-network hostnames are not permitted.")

    try:
        literal = ipaddress.ip_address(hostname)
    except ValueError:
        literal = None
    if literal is not None and not literal.is_global:
        raise SecurityError("Non-public IP addresses are not permitted.")
    return parsed


def hostname_is_allowed(hostname: str, allowed_hosts: list[str]) -> bool:
    """Match exact hosts or explicit .example.org / *.example.org rules."""
    hostname = hostname.lower().rstrip(".")
    for entry in allowed_hosts:
        if not isinstance(entry, str):
            continue
        rule = entry.strip().lower().rstrip(".")
        if not rule or rule.startswith("YOUR-"):
            continue
        if rule.startswith("*."):
            rule = "." + rule[2:]
        if rule.startswith("."):
            root = rule[1:]
            if hostname == root or hostname.endswith("." + root):
                return True
        elif hostname == rule:
            return True
    return False


def validate_source_url(url: str, allowed_hosts: list[str]) -> str:
    parsed = validate_https_url(url)
    hostname = parsed.hostname.lower().rstrip(".")
    if not hostname_is_allowed(hostname, allowed_hosts):
        raise SecurityError(
            f"Host '{hostname}' is not in the configured allowed_hosts list."
        )
    return urllib.parse.urlunsplit(parsed)


def resolve_public_addresses(hostname: str) -> list[str]:
    """Resolve hostname and reject the entire result if any IP is non-global."""
    try:
        literal = ipaddress.ip_address(hostname)
        addresses = [str(literal)]
    except ValueError:
        try:
            results = socket.getaddrinfo(
                hostname, 443, family=socket.AF_UNSPEC,
                type=socket.SOCK_STREAM, proto=socket.IPPROTO_TCP
            )
        except socket.gaierror as exc:
            raise SourceError(
                f"Could not resolve source hostname '{hostname}': {exc}"
            ) from exc
        addresses = sorted({result[4][0].split("%", 1)[0] for result in results})

    if not addresses:
        raise SecurityError(f"No DNS addresses found for '{hostname}'.")
    for address_text in addresses:
        try:
            address = ipaddress.ip_address(address_text)
        except ValueError as exc:
            raise SecurityError("DNS returned an invalid IP address.") from exc
        if not address.is_global:
            raise SecurityError(
                f"Hostname '{hostname}' resolves to a non-public IP address."
            )
    return addresses


class PinnedHTTPSConnection(http.client.HTTPSConnection):
    """HTTPS connection pinned to a previously validated public IP address."""

    def __init__(
        self,
        hostname: str,
        address: str,
        timeout: float,
        context: ssl.SSLContext,
    ) -> None:
        super().__init__(
            host=hostname,
            port=443,
            timeout=timeout,
            context=context,
        )
        self._validated_address = address

    def connect(self) -> None:
        raw = socket.create_connection(
            (self._validated_address, 443), self.timeout, self.source_address
        )
        try:
            self.sock = self._context.wrap_socket(
                raw, server_hostname=self.host
            )
        except Exception:
            raw.close()
            raise


def request_once(
    url: str,
    allowed_hosts: list[str],
    timeout: int,
) -> tuple[int, dict[str, str], bytes, str]:
    """Perform one HTTPS request to a DNS-pinned, allowlisted host."""
    validated = validate_source_url(url, allowed_hosts)
    parsed = urllib.parse.urlsplit(validated)
    hostname = parsed.hostname.lower().rstrip(".")
    addresses = resolve_public_addresses(hostname)
    context = ssl.create_default_context()
    context.minimum_version = ssl.TLSVersion.TLSv1_2
    target = parsed.path or "/"
    if parsed.query:
        target += "?" + parsed.query

    last_error: Exception | None = None
    for address in addresses:
        connection = PinnedHTTPSConnection(
            hostname, address, timeout, context
        )
        try:
            connection.request(
                "GET",
                target,
                headers={
                    "User-Agent": USER_AGENT,
                    "Accept": (
                        "application/json, application/rss+xml, "
                        "application/atom+xml, application/xml, text/xml"
                    ),
                    "Accept-Encoding": "identity",
                    "Connection": "close",
                },
            )
            response = connection.getresponse()
            headers = {
                key.lower(): value.strip()
                for key, value in response.getheaders()
            }
            status = response.status
            if status in REDIRECT_CODES:
                response.read(min(MAX_RESPONSE_BYTES, 65536))
                location = headers.get("location", "")
                return status, headers, b"", location
            if status < 200 or status >= 300:
                response.read(min(MAX_RESPONSE_BYTES, 65536))
                raise SourceError(f"HTTP status {status} from source.")
            encoding = headers.get("content-encoding", "").lower()
            if encoding not in {"", "identity"}:
                raise SecurityError(
                    "Compressed HTTP responses are not accepted; "
                    "source must return identity encoding."
                )
            length_text = headers.get("content-length")
            if length_text:
                try:
                    declared = int(length_text)
                except ValueError as exc:
                    raise SourceError("Invalid Content-Length header.") from exc
                if declared < 0 or declared > MAX_RESPONSE_BYTES:
                    raise SecurityError("Source response exceeds size limit.")
            chunks: list[bytes] = []
            total = 0
            while True:
                chunk = response.read(min(65536, MAX_RESPONSE_BYTES + 1 - total))
                if not chunk:
                    break
                chunks.append(chunk)
                total += len(chunk)
                if total > MAX_RESPONSE_BYTES:
                    raise SecurityError("Source response exceeds size limit.")
            return status, headers, b"".join(chunks), ""
        except (OSError, ssl.SSLError, http.client.HTTPException) as exc:
            last_error = exc
        finally:
            connection.close()

    raise SourceError(
        f"HTTPS connection failed for '{hostname}': {last_error}"
    )


def download_url(
    url: str,
    allowed_hosts: list[str],
    timeout: int = DEFAULT_TIMEOUT,
) -> tuple[bytes, str, str, list[str]]:
    """Download a feed while validating and pinning every redirect hop."""
    current_url = validate_source_url(url, allowed_hosts)
    redirect_chain: list[str] = [redact_url(current_url)]

    for redirect_number in range(MAX_REDIRECTS + 1):
        status, headers, body, location = request_once(
            current_url, allowed_hosts, timeout
        )
        if status not in REDIRECT_CODES:
            content_type = headers.get("content-type", "").lower()
            return body, current_url, content_type, redirect_chain
        if redirect_number >= MAX_REDIRECTS:
            raise SecurityError("Source exceeded the maximum redirect count.")
        if not location:
            raise SourceError("Redirect response did not include Location.")
        next_url = urllib.parse.urljoin(current_url, location)
        current_url = validate_source_url(next_url, allowed_hosts)
        redirect_chain.append(redact_url(current_url))

    raise SecurityError("Redirect processing stopped unexpectedly.")


def redact_url(url: str) -> str:
    """Remove userinfo and sensitive query values from a URL for logs."""
    try:
        parsed = urllib.parse.urlsplit(url)
        safe_host = parsed.hostname or ""
        if parsed.port:
            safe_host += f":{parsed.port}"
        sensitive = {
            "token", "access_token", "api_key", "apikey", "key",
            "secret", "password", "auth", "authorization", "signature",
        }
        query = []
        for key, value in urllib.parse.parse_qsl(
            parsed.query, keep_blank_values=True
        ):
            if key.lower() in sensitive:
                value = "[REDACTED]"
            query.append((key, value))
        return urllib.parse.urlunsplit((
            parsed.scheme, safe_host, parsed.path,
            urllib.parse.urlencode(query), ""
        ))
    except Exception:
        return "[URL REDACTED]"


# ---------------------------------------------------------------------------
# SOURCE PARSERS
# ---------------------------------------------------------------------------

def parse_json_items(data: bytes) -> list[dict[str, Any]]:
    """Parse common JSON feed shapes."""
    try:
        payload = json.loads(data.decode("utf-8-sig"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise SourceError(f"Source is not valid UTF-8 JSON: {exc}") from exc

    if isinstance(payload, list):
        records = payload
    elif isinstance(payload, dict):
        records = None
        for key in ("items", "notifications", "announcements", "results", "data"):
            candidate = payload.get(key)
            if isinstance(candidate, list):
                records = candidate
                break
        if records is None and any(
            key in payload for key in ("title", "headline", "message", "summary")
        ):
            records = [payload]
        if records is None:
            raise SourceError(
                "JSON feed must contain an array named items, notifications, "
                "announcements, results, or data."
            )
    else:
        raise SourceError("Unsupported JSON feed structure.")

    return [
        item for item in records[:MAX_ITEMS_PER_SOURCE]
        if isinstance(item, dict)
    ]


def xml_local_name(tag: str) -> str:
    return tag.rsplit("}", 1)[-1].lower()


def xml_child_text(element: ET.Element, names: set[str]) -> str:
    for child in element.iter():
        if xml_local_name(child.tag) in names:
            value = "".join(child.itertext()).strip()
            if value:
                return value
    return ""


def parse_xml_items(data: bytes) -> list[dict[str, Any]]:
    """Parse RSS and Atom after rejecting DTD/entity declarations."""
    if XML_DANGEROUS_DECLARATION.search(data):
        raise SecurityError("XML DTD and entity declarations are not permitted.")
    try:
        root = ET.fromstring(data)
    except ET.ParseError as exc:
        raise SourceError(f"Invalid RSS/Atom XML: {exc}") from exc

    items: list[dict[str, Any]] = []
    for element in root.iter():
        if xml_local_name(element.tag) not in {"item", "entry"}:
            continue
        title = xml_child_text(element, {"title"})
        summary = xml_child_text(
            element, {"description", "summary", "content", "encoded"}
        )
        published = xml_child_text(
            element, {"pubdate", "published", "updated", "date"}
        )
        item_id = xml_child_text(element, {"guid", "id"})
        link = ""
        for child in element:
            if xml_local_name(child.tag) != "link":
                continue
            href = child.attrib.get("href", "").strip()
            rel = child.attrib.get("rel", "alternate").lower()
            if href and rel in {"alternate", ""}:
                link = href
                break
            if child.text and child.text.strip():
                link = child.text.strip()
                break
        items.append({
            "id": item_id,
            "title": title,
            "summary": summary,
            "published": published,
            "url": link,
        })
        if len(items) >= MAX_ITEMS_PER_SOURCE:
            break
    return items


# ---------------------------------------------------------------------------
# NORMALIZATION
# ---------------------------------------------------------------------------

def first_value(record: dict[str, Any], keys: Iterable[str]) -> Any:
    for key in keys:
        value = record.get(key)
        if value is not None and str(value).strip():
            return value
    return ""


def normalize_link(value: Any, base_url: str) -> str:
    """Resolve a notification link and reject unsafe schemes/credentials."""
    if not isinstance(value, str) or not value.strip():
        return ""
    value = value.strip()
    if len(value) > MAX_URL_LENGTH:
        return ""
    try:
        absolute = urllib.parse.urljoin(base_url, value)
        parsed = urllib.parse.urlsplit(absolute)
        if parsed.scheme.lower() not in ALLOWED_ITEM_SCHEMES:
            return ""
        if not parsed.hostname or parsed.username is not None or parsed.password is not None:
            return ""
        if parsed.scheme.lower() == "https":
            # Notification links may point outside source allowlist, but must
            # still be syntactically safe HTTPS URLs. They are not fetched.
            validate_https_url(absolute)
        elif parsed.scheme.lower() == "http":
            if parsed.port not in (None, 80):
                return ""
            host = parsed.hostname.lower().rstrip(".")
            if host in {"localhost", "localhost.localdomain"} or host.endswith(".local"):
                return ""
            try:
                ip = ipaddress.ip_address(host)
                if not ip.is_global:
                    return ""
            except ValueError:
                pass
        return urllib.parse.urlunsplit(parsed)
    except (ValueError, SecurityError):
        return ""


def normalize_record(
    record: dict[str, Any],
    source: dict[str, Any],
    source_url: str,
) -> dict[str, Any] | None:
    title = clean_text(
        first_value(record, ("title", "headline", "name", "subject")),
        MAX_TITLE_LENGTH,
    )
    summary = clean_text(
        first_value(
            record, ("summary", "description", "message", "content", "body")
        ),
        MAX_SUMMARY_LENGTH,
    )
    if not title:
        title = summary[:MAX_TITLE_LENGTH]
    if not title:
        return None

    raw_id = first_value(
        record, ("id", "guid", "uuid", "notification_id", "slug")
    )
    if raw_id:
        item_id = clean_text(raw_id, MAX_ID_LENGTH)
    else:
        identity = "|".join((
            str(source.get("name", "")),
            title,
            summary,
            str(first_value(record, ("published", "date", "created_at"))),
        ))
        item_id = hashlib.sha256(identity.encode("utf-8")).hexdigest()[:24]

    raw_url = first_value(record, ("url", "link", "href", "source_url"))
    link = normalize_link(raw_url, source_url)
    category = clean_text(
        record.get("category") or source.get("category") or "announcement",
        MAX_CATEGORY_LENGTH,
    ).lower()
    published = clean_text(
        first_value(
            record, ("published", "pubDate", "date", "created_at", "updated")
        ),
        100,
    )
    source_name = clean_text(
        source.get("name", "External source"), MAX_SOURCE_NAME_LENGTH
    )

    return {
        "id": item_id,
        "title": title,
        "summary": summary,
        "url": link,
        "category": category or "announcement",
        "source": source_name or "External source",
        "publishedAt": published,
        "fetchedAt": utc_now(),
    }


def normalize_source_records(
    records: list[dict[str, Any]],
    source: dict[str, Any],
    source_url: str,
) -> list[dict[str, Any]]:
    normalized: list[dict[str, Any]] = []
    seen: set[str] = set()
    for record in records[:MAX_ITEMS_PER_SOURCE]:
        item = normalize_record(record, source, source_url)
        if item is None:
            continue
        key = item["id"].strip().casefold()
        if not key or key in seen:
            continue
        seen.add(key)
        normalized.append(item)
    return normalized


# ---------------------------------------------------------------------------
# CONFIGURATION
# ---------------------------------------------------------------------------

def validate_host_rule(value: str) -> str:
    rule = value.strip().lower()
    if rule.startswith("*."):
        rule = "." + rule[2:]
    wildcard = rule.startswith(".")
    hostname = rule[1:] if wildcard else rule
    if not hostname or "/" in hostname or ":" in hostname or "@" in hostname:
        raise ValueError(f"Invalid allowed host rule: {value!r}")
    if hostname.startswith("YOUR-"):
        raise ValueError("Placeholder host rules must be replaced.")
    try:
        hostname.encode("idna")
    except UnicodeError as exc:
        raise ValueError(f"Invalid hostname in allowlist: {value!r}") from exc
    if any(not label or len(label) > 63 for label in hostname.split(".")):
        raise ValueError(f"Invalid hostname in allowlist: {value!r}")
    return ("." if wildcard else "") + hostname.rstrip(".")


def load_config(path: Path) -> dict[str, Any]:
    config = load_json_file(path)
    if not isinstance(config, dict):
        raise ValueError("Configuration must be a JSON object.")

    raw_hosts = config.get("allowed_hosts", [])
    sources = config.get("sources", [])
    if not isinstance(raw_hosts, list):
        raise ValueError("'allowed_hosts' must be a list.")
    if not isinstance(sources, list):
        raise ValueError("'sources' must be a list.")

    allowed_hosts: list[str] = []
    for host in raw_hosts:
        if not isinstance(host, str):
            raise ValueError("Each allowed_hosts entry must be a string.")
        if not host.strip() or host.strip().startswith("YOUR-"):
            continue
        normalized = validate_host_rule(host)
        if normalized not in allowed_hosts:
            allowed_hosts.append(normalized)
    if not allowed_hosts:
        raise ValueError(
            "No real trusted hosts are configured. Edit allowed_hosts first."
        )

    validated_sources: list[dict[str, Any]] = []
    seen_names: set[str] = set()
    for index, source in enumerate(sources, start=1):
        if not isinstance(source, dict):
            raise ValueError(f"Source #{index} must be an object.")
        enabled = source.get("enabled", False)
        if not isinstance(enabled, bool):
            raise ValueError(f"Source #{index}: 'enabled' must be boolean.")
        name = source.get("name", f"Source {index}")
        if not isinstance(name, str) or not name.strip():
            raise ValueError(f"Source #{index}: name must be a non-empty string.")
        if len(name) > MAX_SOURCE_NAME_LENGTH:
            raise ValueError(f"Source #{index}: name is too long.")
        if name.casefold() in seen_names:
            raise ValueError(f"Duplicate source name: {name}")
        seen_names.add(name.casefold())

        url = source.get("url")
        if enabled:
            if not isinstance(url, str) or not url.strip():
                raise ValueError(f"{name}: enabled source requires a URL.")
            validate_source_url(url, allowed_hosts)
        elif url is not None and not isinstance(url, str):
            raise ValueError(f"{name}: URL must be a string.")

        format_name = str(source.get("format", "auto")).lower().strip()
        if format_name not in ALLOWED_FORMATS:
            raise ValueError(
                f"{name}: unsupported format '{format_name}'. "
                f"Allowed: {', '.join(sorted(ALLOWED_FORMATS))}."
            )
        category = source.get("category", "announcement")
        if not isinstance(category, str):
            raise ValueError(f"{name}: category must be a string.")
        validated_sources.append({
            "name": name.strip(),
            "url": url.strip() if isinstance(url, str) else "",
            "format": format_name,
            "category": clean_text(category, MAX_CATEGORY_LENGTH).lower()
                         or "announcement",
            "enabled": enabled,
        })

    return {
        "allowed_hosts": allowed_hosts,
        "sources": validated_sources,
    }


# ---------------------------------------------------------------------------
# FEED GENERATION
# ---------------------------------------------------------------------------

def detect_format(
    configured_format: str,
    final_url: str,
    content_type: str,
    data: bytes,
) -> str:
    if configured_format != "auto":
        return "xml" if configured_format in {"rss", "atom"} else configured_format
    path = urllib.parse.urlsplit(final_url).path.lower()
    if path.endswith((".rss", ".xml", ".atom")):
        return "xml"
    if any(token in content_type for token in ("xml", "rss", "atom")):
        return "xml"
    prefix = data.lstrip()[:128].lower()
    if prefix.startswith(b"<?xml") or b"<rss" in prefix or b"<feed" in prefix:
        return "xml"
    return "json"


def fetch_source(
    source: dict[str, Any],
    allowed_hosts: list[str],
    timeout: int,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    data, final_url, content_type, redirect_chain = download_url(
        source["url"], allowed_hosts, timeout
    )
    format_name = detect_format(
        source["format"], final_url, content_type, data
    )
    if format_name == "json":
        records = parse_json_items(data)
    elif format_name == "xml":
        records = parse_xml_items(data)
    else:
        raise SourceError(f"Unsupported resolved format: {format_name}")

    items = normalize_source_records(records, source, final_url)
    details = {
        "name": source["name"],
        "url": redact_url(source["url"]),
        "final_url": redact_url(final_url),
        "format": format_name,
        "http_content_type": content_type,
        "bytes_received": len(data),
        "records_parsed": len(records),
        "items_imported": len(items),
        "redirect_chain": redirect_chain,
        "status": "success",
    }
    return items, details


def create_feed(
    config: dict[str, Any],
    timeout: int,
    strict: bool = False,
) -> tuple[dict[str, Any], list[str]]:
    all_items: list[dict[str, Any]] = []
    errors: list[str] = []
    source_results: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    enabled_sources = [
        source for source in config["sources"] if source["enabled"]
    ]
    successful_sources = 0
    started = time.monotonic()

    for source in enabled_sources:
        name = source["name"]
        try:
            records, details = fetch_source(
                source, config["allowed_hosts"], timeout
            )
            successful_sources += 1
            added = 0
            for item in records:
                key = item["id"].casefold()
                if key in seen_ids:
                    continue
                seen_ids.add(key)
                all_items.append(item)
                added += 1
                if len(all_items) >= MAX_TOTAL_ITEMS:
                    break
            details["items_added_after_global_deduplication"] = added
            source_results.append(details)
            print(
                f"[OK] {name}: imported {added} item(s).",
                file=sys.stderr,
            )
        except Exception as exc:
            message = f"{name}: {type(exc).__name__}: {exc}"
            errors.append(message)
            source_results.append({
                "name": name,
                "url": redact_url(source.get("url", "")),
                "status": "failed",
                "error_type": type(exc).__name__,
                "error": str(exc)[:1000],
            })
            print(f"[ERROR] {message}", file=sys.stderr)
        if len(all_items) >= MAX_TOTAL_ITEMS:
            break

    generated_at = utc_now()
    feed = {
        "metadata": {
            "schemaVersion": "2.0.0",
            "dataset": "medorbits-live-notifications",
            "generator": "live_notifications_downloader.py",
            "generatorVersion": SCRIPT_VERSION,
            "generatedAt": generated_at,
            "totalItems": len(all_items),
            "enabledSources": len(enabled_sources),
            "successfulSources": successful_sources,
            "failedSources": len(errors),
            "partialImport": bool(errors),
            "durationMs": round((time.monotonic() - started) * 1000),
            "verificationPolicy": (
                "Verify important announcements with the original "
                "publishing organization before acting on them."
            ),
            "sourceResults": source_results,
        },
        "notifications": all_items,
    }
    if strict and errors:
        return feed, errors
    return feed, errors


# ---------------------------------------------------------------------------
# LOCKING AND SAFE OUTPUT
# ---------------------------------------------------------------------------

class ExclusiveFileLock:
    """Portable exclusive-create lock with conservative stale-lock handling."""

    def __init__(self, lock_path: Path) -> None:
        self.path = lock_path
        self.fd: int | None = None

    def __enter__(self) -> "ExclusiveFileLock":
        flags = os.O_CREAT | os.O_EXCL | os.O_WRONLY
        if hasattr(os, "O_NOFOLLOW"):
            flags |= os.O_NOFOLLOW
        try:
            self.fd = os.open(self.path, flags, 0o600)
            os.write(
                self.fd,
                json.dumps({
                    "pid": os.getpid(),
                    "createdAt": utc_now(),
                }).encode("utf-8"),
            )
            os.fsync(self.fd)
        except FileExistsError as exc:
            raise DownloaderError(
                f"Another downloader may be running; lock exists: {self.path}. "
                "Inspect the lock before removing it."
            ) from exc
        return self

    def __exit__(self, exc_type: Any, exc: Any, traceback: Any) -> None:
        if self.fd is not None:
            os.close(self.fd)
            self.fd = None
        try:
            self.path.unlink(missing_ok=True)
        except OSError:
            print(
                f"[WARNING] Could not remove lock file: {self.path}",
                file=sys.stderr,
            )


def write_json_atomic(
    output_path: Path,
    payload: dict[str, Any],
    overwrite: bool,
    backup: bool = False,
) -> None:
    """Atomically publish JSON; never follow or replace symlink destinations."""
    output_path = output_path.absolute()
    ensure_regular_parent(output_path)
    if output_path.is_symlink():
        raise SecurityError("Refusing to write through a symlink output.")
    if output_path.exists() and not output_path.is_file():
        raise SecurityError("Output path is not a regular file.")
    if output_path.exists() and not overwrite:
        raise FileExistsError(
            f"Output already exists: {output_path}. Use --overwrite."
        )

    lock_path = output_path.with_name(output_path.name + LOCK_SUFFIX)
    with ExclusiveFileLock(lock_path):
        # Recheck after lock acquisition to reduce overwrite races.
        if output_path.is_symlink():
            raise SecurityError("Output became a symlink before publication.")
        if output_path.exists() and not overwrite:
            raise FileExistsError(
                f"Output already exists: {output_path}. Use --overwrite."
            )

        temporary_name: str | None = None
        try:
            with tempfile.NamedTemporaryFile(
                mode="w",
                encoding="utf-8",
                newline="\n",
                dir=str(output_path.parent),
                prefix=f".{output_path.name}.",
                suffix=".tmp",
                delete=False,
            ) as handle:
                temporary_name = handle.name
                json.dump(payload, handle, ensure_ascii=False, indent=2)
                handle.write("\n")
                handle.flush()
                os.fsync(handle.fileno())
                os.chmod(temporary_name, 0o640)

            if backup and output_path.exists():
                backup_path = output_path.with_name(
                    output_path.name + BACKUP_SUFFIX
                )
                if backup_path.is_symlink():
                    raise SecurityError("Backup destination is a symlink.")
                shutil.copy2(output_path, backup_path)
                with backup_path.open("rb") as backup_handle:
                    os.fsync(backup_handle.fileno())

            os.replace(temporary_name, output_path)
            temporary_name = None

            # Persist directory entry where supported.
            try:
                directory_fd = os.open(output_path.parent, os.O_RDONLY)
                try:
                    os.fsync(directory_fd)
                finally:
                    os.close(directory_fd)
            except OSError:
                pass
        finally:
            if temporary_name:
                try:
                    Path(temporary_name).unlink(missing_ok=True)
                except OSError:
                    pass


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------

def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Download trusted MedOrbits live notification feeds."
    )
    parser.add_argument(
        "--config",
        type=Path,
        default=Path(os.environ.get(
            "MEDORBITS_LIVE_CONFIG", str(DEFAULT_CONFIG)
        )),
        help="Path to live-source-import.json.",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=Path(os.environ.get(
            "MEDORBITS_LIVE_OUTPUT", str(DEFAULT_OUTPUT)
        )),
        help="Destination live-notifications.json path.",
    )
    parser.add_argument(
        "--timeout",
        type=int,
        default=DEFAULT_TIMEOUT,
        help=f"Per-connection timeout in seconds (1-{MAX_TIMEOUT}).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Print generated JSON; do not write an output file.",
    )
    parser.add_argument(
        "--overwrite",
        action="store_true",
        help="Allow replacing an existing output file.",
    )
    parser.add_argument(
        "--backup",
        action="store_true",
        help="Create/replace a .bak copy before replacing existing output.",
    )
    parser.add_argument(
        "--strict",
        action="store_true",
        help="Return failure if any enabled source fails.",
    )
    parser.add_argument(
        "--version",
        action="version",
        version=f"%(prog)s {SCRIPT_VERSION}",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    if not 1 <= args.timeout <= MAX_TIMEOUT:
        print(
            f"[ERROR] Timeout must be between 1 and {MAX_TIMEOUT} seconds.",
            file=sys.stderr,
        )
        return 2

    try:
        config_path = args.config.expanduser().absolute()
        if config_path.is_symlink():
            raise SecurityError("Configuration file must not be a symlink.")
        config_path = config_path.resolve(strict=True)
        output_path = validate_output_path(args.output, config_path)

        config = load_config(config_path)
        enabled_sources = [
            source for source in config["sources"] if source["enabled"]
        ]
        if not enabled_sources:
            raise DownloaderError(
                "No sources are enabled. Configure a trusted host and enable "
                "at least one reviewed source."
            )

        feed, errors = create_feed(
            config=config,
            timeout=args.timeout,
            strict=args.strict,
        )

        if args.dry_run:
            print(json.dumps(feed, ensure_ascii=False, indent=2))
        else:
            write_json_atomic(
                output_path=output_path,
                payload=feed,
                overwrite=args.overwrite,
                backup=args.backup,
            )
            print(f"[OK] Feed saved to: {output_path}", file=sys.stderr)
            print(
                f"[OK] Total notifications: "
                f"{feed['metadata']['totalItems']}",
                file=sys.stderr,
            )

        if errors:
            print(
                f"[WARNING] {len(errors)} source(s) failed.",
                file=sys.stderr,
            )
            return 1
        return 0

    except (ValueError, OSError, DownloaderError) as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
