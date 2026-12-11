#!/usr/bin/env python3
“””
MedOrbits Live Notifications Downloader
=======================================

Version: 2.0.0
Python: 3.10+

Dependencies:
    - Python standard library
    - defusedxml

Configuration:
    python/config/live-source-import.json

Default output:
    python/assets/data/live-notifications.json

Supported feeds:
    - JSON
    - RSS
    - Atom

Security:
    - HTTPS-only source URLs.
    - Exact hostname allowlisting.
    - Explicit wildcard subdomain rules.
    - Public DNS address validation.
    - Redirect destination validation.
    - HTTPS downgrade prevention.
    - Verified TLS certificates.
    - Bounded response sizes.
    - Network timeouts.
    - Safe XML parsing.
    - Atomic output writing.
    - No-overwrite by default.
    - Symbolic-link output rejection.
    - No execution of downloaded content.

Exit codes:
    0 = Successful import.
    1 = Partial source failure.
    2 = Configuration, output or execution failure.

Install:
    python -m pip install defusedxml

Important:
    DNS validation reduces SSRF exposure but does not completely
    eliminate DNS rebinding. Use network-level egress restrictions
    when running this downloader with untrusted configurations.
“””

from __future__ import annotations

import argparse
import hashlib
import ipaddress
import json
import math
import os
import re
import socket
import ssl
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

from datetime import datetime, timezone
from html import unescape
from pathlib import Path
from typing import Any
from xml.etree import ElementTree as ET

try:
    from defusedxml import ElementTree as SafeET
    from defusedxml.common import DefusedXmlException
except ImportError:
    print(
        “[ERROR] Missing dependency: defusedxml\n”
        “Install it with: python -m pip install defusedxml”,
        file=sys.stderr,
    )
    raise SystemExit(2)


# —————————————————————————
# CONSTANTS
# —————————————————————————

VERSION = “2.0.0”

SCRIPT_PATH = Path(__file__).resolve()
PYTHON_ROOT = SCRIPT_PATH.parent.parent

DEFAULT_CONFIG = (
    PYTHON_ROOT
    / “config”
    / “live-source-import.json”
)

DEFAULT_OUTPUT = (
    PYTHON_ROOT
    / “assets”
    / “data”
    / “live-notifications.json”
)

USER_AGENT = f”MedOrbitsLiveNotifications/{VERSION}”

DEFAULT_TIMEOUT = 15
MAX_TIMEOUT = 120

MAX_RESPONSE_BYTES = 2 * 1024 * 1024
MAX_ITEMS_PER_SOURCE = 200
MAX_TOTAL_ITEMS = 1000

MAX_TITLE_LENGTH = 240
MAX_SUMMARY_LENGTH = 1200
MAX_URL_LENGTH = 2048
MAX_ID_LENGTH = 512
MAX_SOURCE_NAME_LENGTH = 120
MAX_CATEGORY_LENGTH = 80

MAX_REDIRECTS = 5

SUPPORTED_FORMATS = {
    “auto”,
    “json”,
    “xml”,
    “rss”,
    “atom”,
}

XML_ITEM_TAGS = {“item”, “entry”}

JSON_RECORD_KEYS = (
    “items”,
    “notifications”,
    “announcements”,
    “results”,
    “data”,
)

# DNS host labels must contain only valid ASCII hostname characters.
HOST_LABEL_PATTERN = re.compile(
    r”^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$”,
    re.IGNORECASE,
)


# —————————————————————————
# GENERAL HELPERS
# —————————————————————————

def utc_now() -> str:
    “””Return an ISO 8601 UTC timestamp.”””
    return datetime.now(timezone.utc).isoformat(timespec=“seconds”)


def clean_text(
    value: Any,
    max_length: int = MAX_SUMMARY_LENGTH,
) -> str:
    “””
    Convert a value to bounded plain text.

    This is text cleanup, not a complete HTML sanitizer. The result
    must still be escaped by the frontend when inserted into HTML.
    “””
    if value is None:
        return “”

    text = str(value)

    text = re.sub(
        r”<(script|style)\b[^>]*>.*?</\1\s*>”,
        “ “,
        text,
        flags=re.IGNORECASE | re.DOTALL,
    )

    text = re.sub(r”<[^>]*>”, “ “, text)
    text = unescape(text)
    text = re.sub(r”\s+”, “ “, text).strip()

    return text[:max_length]


def safe_filename_parent(path: Path) -> None:
    “””Create an output parent directory.”””
    path.parent.mkdir(parents=True, exist_ok=True)


def load_json_file(path: Path) -> Any:
    “””Load a UTF-8 JSON configuration file.”””
    if path.is_symlink():
        raise ValueError(
            f”Symbolic-link configuration files are not accepted: {path}”
        )

    try:
        with path.open(
            “r”,
            encoding=“utf-8-sig”,
        ) as stream:
            return json.load(stream)

    except FileNotFoundError as exc:
        raise RuntimeError(
            f”Configuration file not found: {path}”
        ) from exc

    except json.JSONDecodeError as exc:
        raise RuntimeError(
            f”Invalid JSON in {path}: line {exc.lineno}, “
            f”column {exc.colno}: {exc.msg}”
        ) from exc


def bounded_string(
    value: Any,
    name: str,
    maximum: int,
    required: bool = False,
) -> str:
    “””Validate and normalize a bounded string.”””
    if value is None:
        value = “”

    if not isinstance(value, str):
        raise ValueError(f”{name} must be a string.”)

    value = value.strip()

    if required and not value:
        raise ValueError(f”{name} is required.”)

    if len(value) > maximum:
        raise ValueError(
            f”{name} exceeds its maximum length of {maximum}.”
        )

    if any(ord(character) < 32 for character in value):
        raise ValueError(f”{name} contains control characters.”)

    return value


# —————————————————————————
# HOSTNAME VALIDATION
# —————————————————————————

def normalize_hostname(hostname: str) -> str:
    “””
    Convert a DNS hostname into normalized ASCII IDNA form.

    IP literals are returned in canonical form, but source host
    validation separately rejects IP-literal source URLs.
    “””
    if not isinstance(hostname, str) or not hostname:
        raise ValueError(“Hostname is empty.”)

    hostname = hostname.strip().lower().rstrip(“.”)

    if not hostname:
        raise ValueError(“Hostname is empty.”)

    if “%” in hostname:
        raise ValueError(“Scoped hostnames are not permitted.”)

    try:
        address = ipaddress.ip_address(hostname)
        return address.compressed.lower()
    except ValueError:
        pass

    try:
        hostname = hostname.encode(“idna”).decode(“ascii”).lower()
    except UnicodeError as exc:
        raise ValueError(“Hostname contains invalid IDNA characters.”) from exc

    if len(hostname) > 253:
        raise ValueError(“Hostname exceeds 253 characters.”)

    labels = hostname.split(“.”)

    if len(labels) < 2:
        raise ValueError(“A fully qualified hostname is required.”)

    if any(not HOST_LABEL_PATTERN.fullmatch(label) for label in labels):
        raise ValueError(f”Invalid hostname: {hostname}”)

    return hostname


def normalize_allowed_host_rule(rule: str) -> tuple[str, str]:
    “””
    Normalize an allowed-host rule.

    Supported:
        example.com
            Exact hostname only.

        .example.com
            example.com and all its subdomains.

        *.example.com
            Subdomains only, excluding example.com itself.
    “””
    if not isinstance(rule, str):
        raise ValueError(“Allowed-host rules must be strings.”)

    rule = rule.strip().lower()

    if not rule:
        raise ValueError(“Allowed-host rule cannot be empty.”)

    if rule.startswith(“*.”):
        hostname = normalize_hostname(rule[2:])

        if hostname == “localhost”:
            raise ValueError(“Localhost cannot be allowlisted.”)

        return “subdomains”, hostname

    if rule.startswith(“.”):
        hostname = normalize_hostname(rule[1:])

        if hostname == “localhost”:
            raise ValueError(“Localhost cannot be allowlisted.”)

        return “domain-and-subdomains”, hostname

    hostname = normalize_hostname(rule)

    try:
        ipaddress.ip_address(hostname)
    except ValueError:
        pass
    else:
        raise ValueError(“IP addresses cannot be allowlisted as hostnames.”)

    if hostname in {“localhost”, “localhost.localdomain”}:
        raise ValueError(“Localhost cannot be allowlisted.”)

    if hostname.endswith(“.local”):
        raise ValueError(“Local network hostnames cannot be allowlisted.”)

    return “exact”, hostname


def hostname_is_allowed(
    hostname: str,
    allowed_hosts: list[str],
) -> bool:
    “””Check exact or explicitly configured wildcard host rules.”””
    try:
        hostname = normalize_hostname(hostname)
    except ValueError:
        return False

    for entry in allowed_hosts:
        try:
            mode, rule_host = normalize_allowed_host_rule(entry)
        except ValueError:
            continue

        if mode == “exact” and hostname == rule_host:
            return True

        if mode == “domain-and-subdomains”:
            if (
                hostname == rule_host
                or hostname.endswith(“.” + rule_host)
            ):
                return True

        if mode == “subdomains”:
            if hostname.endswith(“.” + rule_host):
                return True

    return False


def validate_allowed_hosts(values: Any) -> list[str]:
    “””Validate the complete configured hostname allowlist.”””
    if not isinstance(values, list):
        raise ValueError(“’allowed_hosts’ must be a list.”)

    normalized: list[str] = []

    for value in values:
        if not isinstance(value, str):
            raise ValueError(
                “Every allowed_hosts entry must be a string.”
            )

        value = value.strip()

        if not value:
            continue

        if value.startswith(“YOUR-“):
            continue

        mode, hostname = normalize_allowed_host_rule(value)

        if mode == “exact”:
            normalized.append(hostname)

        elif mode == “domain-and-subdomains”:
            normalized.append(“.” + hostname)

        elif mode == “subdomains”:
            normalized.append(“*.” + hostname)

    if not normalized:
        raise ValueError(
            “No valid trusted hosts are configured. “
            “Update allowed_hosts in live-source-import.json.”
        )

    return list(dict.fromkeys(normalized))


# —————————————————————————
# URL AND NETWORK SECURITY
# —————————————————————————

def validate_https_url(url: str) -> urllib.parse.SplitResult:
    “””
    Validate an HTTPS source URL.

    Rejects:
        - Non-HTTPS schemes.
        - Credentials.
        - Fragments.
        - Invalid or non-default ports.
        - Localhost.
        - Local-network hostnames.
        - IP-literal source URLs.
        - Malformed hostnames.
    “””
    if not isinstance(url, str) or not url.strip():
        raise ValueError(“Source URL is empty.”)

    if len(url) > MAX_URL_LENGTH:
        raise ValueError(“Source URL exceeds the maximum length.”)

    if any(
        character.isspace() or ord(character) < 32
        for character in url
    ):
        raise ValueError(“Source URL contains whitespace or control characters.”)

    if “\\” in url:
        raise ValueError(“Backslashes are not permitted in source URLs.”)

    try:
        parsed = urllib.parse.urlsplit(url.strip())
    except ValueError as exc:
        raise ValueError(f”Malformed source URL: {exc}”) from exc

    if parsed.scheme.lower() != “https”:
        raise ValueError(“Only HTTPS source URLs are permitted.”)

    if not parsed.netloc or not parsed.hostname:
        raise ValueError(“Source URL has no hostname.”)

    if parsed.username is not None or parsed.password is not None:
        raise ValueError(“Credentials in source URLs are not permitted.”)

    if parsed.fragment:
        raise ValueError(“URL fragments are not permitted.”)

    try:
        port = parsed.port
    except ValueError as exc:
        raise ValueError(“Source URL contains an invalid port.”) from exc

    if port not in (None, 443):
        raise ValueError(“Only HTTPS port 443 is permitted.”)

    hostname = normalize_hostname(parsed.hostname)

    if hostname in {“localhost”, “localhost.localdomain”}:
        raise ValueError(“Localhost URLs are not permitted.”)

    if hostname.endswith(“.local”):
        raise ValueError(“Local network hostnames are not permitted.”)

    try:
        ipaddress.ip_address(hostname)
    except ValueError:
        pass
    else:
        raise ValueError(“IP-literal source URLs are not permitted.”)

    return parsed


def validate_source_url(
    url: str,
    allowed_hosts: list[str],
) -> str:
    “””Validate HTTPS and enforce the configured hostname allowlist.”””
    parsed = validate_https_url(url)
    hostname = normalize_hostname(parsed.hostname)

    if not hostname_is_allowed(hostname, allowed_hosts):
        raise ValueError(
            f”Host ‘{hostname}’ is not in the configured allowed_hosts list.”
        )

    return urllib.parse.urlunsplit(parsed)


def validate_public_dns(hostname: str) -> None:
    “””
    Reject DNS responses containing non-public addresses.

    All returned addresses must be globally routable.

    This check does not eliminate DNS rebinding between resolution
    and the subsequent HTTPS connection.
    “””
    hostname = normalize_hostname(hostname)

    try:
        results = socket.getaddrinfo(
            hostname,
            443,
            type=socket.SOCK_STREAM,
        )
    except socket.gaierror as exc:
        raise ValueError(
            f”Could not resolve source hostname ‘{hostname}’.”
        ) from exc

    if not results:
        raise ValueError(
            f”No DNS addresses found for ‘{hostname}’.”
        )

    seen_addresses: set[str] = set()

    for result in results:
        address_text = result[4][0].split(“%”, 1)[0]

        try:
            address = ipaddress.ip_address(address_text)
        except ValueError as exc:
            raise ValueError(
                “DNS returned an invalid IP address.”
            ) from exc

        if not address.is_global:
            raise ValueError(
                f”Hostname ‘{hostname}’ resolves to a non-public IP address.”
            )

        seen_addresses.add(address.compressed)

    if not seen_addresses:
        raise ValueError(
            f”No usable DNS addresses found for ‘{hostname}’.”
        )


# —————————————————————————
# REDIRECT SECURITY
# —————————————————————————

class SafeRedirectHandler(urllib.request.HTTPRedirectHandler):
    “””Validate every redirect before following it.”””

    max_redirections = MAX_REDIRECTS
    max_repeats = MAX_REDIRECTS

    def __init__(self, allowed_hosts: list[str]) -> None:
        super().__init__()
        self.allowed_hosts = allowed_hosts

    def redirect_request(
        self,
        request: urllib.request.Request,
        response: Any,
        code: int,
        message: str,
        headers: Any,
        new_url: str,
    ) -> urllib.request.Request | None:
        validated_url = validate_source_url(
            new_url,
            self.allowed_hosts,
        )

        parsed = urllib.parse.urlsplit(validated_url)

        validate_public_dns(parsed.hostname)

        # The request only contains non-sensitive headers:
        # User-Agent and Accept.
        return super().redirect_request(
            request,
            response,
            code,
            message,
            headers,
            validated_url,
        )


def build_opener(
    allowed_hosts: list[str],
) -> urllib.request.OpenerDirector:
    “””Build an HTTPS-only opener with verified TLS and safe redirects.”””
    return urllib.request.build_opener(
        urllib.request.HTTPSHandler(
            context=ssl.create_default_context(),
        ),
        SafeRedirectHandler(allowed_hosts),
    )


# —————————————————————————
# DOWNLOAD
# —————————————————————————

def download_url(
    url: str,
    allowed_hosts: list[str],
    timeout: int = DEFAULT_TIMEOUT,
) -> tuple[bytes, str, str]:
    “””
    Download a bounded HTTPS response.

    Returns:
        response_bytes, final_url, content_type
    “””
    if not isinstance(timeout, int) or not 1 <= timeout <= MAX_TIMEOUT:
        raise ValueError(
            f”Timeout must be between 1 and {MAX_TIMEOUT} seconds.”
        )

    validated_url = validate_source_url(url, allowed_hosts)

    parsed = urllib.parse.urlsplit(validated_url)

    validate_public_dns(parsed.hostname)

    request = urllib.request.Request(
        validated_url,
        headers={
            “User-Agent”: USER_AGENT,
            “Accept”: (
                “application/json, application/rss+xml, “
                “application/atom+xml, application/xml, text/xml”
            ),
        },
        method=“GET”,
    )

    opener = build_opener(allowed_hosts)

    try:
        with opener.open(
            request,
            timeout=timeout,
        ) as response:

            final_url = response.geturl()

            final_validated = validate_source_url(
                final_url,
                allowed_hosts,
            )

            final_parsed = urllib.parse.urlsplit(final_validated)

            validate_public_dns(final_parsed.hostname)

            if final_parsed.scheme.lower() != “https”:
                raise ValueError(“HTTPS downgrade detected.”)

            content_length = response.headers.get(“Content-Length”)

            if content_length is not None:
                try:
                    declared_length = int(content_length)
                except ValueError as exc:
                    raise ValueError(
                        “Server returned an invalid Content-Length.”
                    ) from exc

                if declared_length < 0:
                    raise ValueError(“Negative Content-Length is invalid.”)

                if declared_length > MAX_RESPONSE_BYTES:
                    raise ValueError(
                        “Source response exceeds the maximum allowed size.”
                    )

            data = response.read(MAX_RESPONSE_BYTES + 1)

            if len(data) > MAX_RESPONSE_BYTES:
                raise ValueError(
                    “Source response exceeds the maximum allowed size.”
                )

            content_type = response.headers.get(
                “Content-Type”,
                “”,
            ).lower()

            return data, final_validated, content_type

    except urllib.error.HTTPError as exc:
        raise RuntimeError(
            f”HTTP error {exc.code} while downloading source.”
        ) from exc

    except urllib.error.URLError as exc:
        raise RuntimeError(
            “Network error while downloading source.”
        ) from exc

    except TimeoutError as exc:
        raise RuntimeError(
            “Source download timed out.”
        ) from exc


# —————————————————————————
# JSON SOURCE PARSER
# —————————————————————————

def parse_json_items(data: bytes) -> list[dict[str, Any]]:
    “””Parse common JSON feed structures.”””
    try:
        payload = json.loads(data.decode(“utf-8-sig”))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValueError(
            f”Source is not valid UTF-8 JSON: {exc}”
        ) from exc

    if isinstance(payload, list):
        records = payload

    elif isinstance(payload, dict):
        records = None

        for key in JSON_RECORD_KEYS:
            value = payload.get(key)

            if isinstance(value, list):
                records = value
                break

        if records is None:
            if any(
                key in payload
                for key in (“title”, “headline”, “message”, “summary”)
            ):
                records = [payload]
            else:
                raise ValueError(
                    “JSON feed must contain an array named “
                    “items, notifications, announcements, results or data.”
                )

    else:
        raise ValueError(“Unsupported JSON feed structure.”)

    return [
        item
        for item in records[:MAX_ITEMS_PER_SOURCE]
        if isinstance(item, dict)
    ]


# —————————————————————————
# SAFE XML SOURCE PARSER
# —————————————————————————

def xml_local_name(tag: str) -> str:
    “””Remove a namespace from an XML element name.”””
    return str(tag).rsplit(“}”, 1)[-1].lower()


def xml_child_text(
    element: ET.Element,
    names: set[str],
) -> str:
    “””Return text from the first matching descendant.”””
    for child in element.iter():
        if xml_local_name(child.tag) in names:
            text = “”.join(child.itertext()).strip()

            if text:
                return text

    return “”


def parse_xml_items(data: bytes) -> list[dict[str, Any]]:
    “””Parse RSS and Atom entries using a hardened XML parser.”””
    try:
        root = SafeET.fromstring(
            data,
            forbid_dtd=True,
            forbid_entities=True,
            forbid_external=True,
        )

    except (
        SafeET.ParseError,
        DefusedXmlException,
    ) as exc:
        raise ValueError(
            f”Invalid or unsafe RSS/Atom XML: {exc}”
        ) from exc

    items: list[dict[str, Any]] = []

    for element in root.iter():
        if xml_local_name(element.tag) not in XML_ITEM_TAGS:
            continue

        title = xml_child_text(
            element,
            {“title”},
        )

        summary = xml_child_text(
            element,
            {“description”, “summary”, “content”, “encoded”},
        )

        published = xml_child_text(
            element,
            {“pubdate”, “published”, “updated”, “date”},
        )

        item_id = xml_child_text(
            element,
            {“guid”, “id”},
        )

        link = “”

        for child in element.iter():
            if xml_local_name(child.tag) != “link”:
                continue

            href = child.attrib.get(“href”, “”).strip()
            rel = child.attrib.get(“rel”, “alternate”).lower()

            if href and rel in {“alternate”, “”}:
                link = href
                break

            if child.text and child.text.strip():
                link = child.text.strip()
                break

        items.append({
            “id”: item_id,
            “title”: title,
            “summary”: summary,
            “published”: published,
            “url”: link,
        })

        if len(items) >= MAX_ITEMS_PER_SOURCE:
            break

    return items


# —————————————————————————
# ITEM URL NORMALIZATION
# —————————————————————————

def normalize_link(
    value: Any,
    base_url: str,
) -> str:
    “””
    Resolve a feed item’s link.

    Links are not downloaded by this program. They are restricted to
    HTTP/HTTPS, without embedded credentials or local IP literals.
    “””
    if not isinstance(value, str) or not value.strip():
        return “”

    value = value.strip()

    if len(value) > MAX_URL_LENGTH:
        return “”

    if any(
        character.isspace() or ord(character) < 32
        for character in value
    ):
        return “”

    try:
        absolute = urllib.parse.urljoin(base_url, value)
        parsed = urllib.parse.urlsplit(absolute)

        if parsed.scheme.lower() not in {“http”, “https”}:
            return “”

        if not parsed.hostname:
            return “”

        if parsed.username is not None or parsed.password is not None:
            return “”

        port = parsed.port

        if parsed.scheme.lower() == “https” and port not in (None, 443):
            return “”

        if parsed.scheme.lower() == “http” and port not in (None, 80):
            return “”

        hostname = normalize_hostname(parsed.hostname)

        if hostname in {“localhost”, “localhost.localdomain”}:
            return “”

        if hostname.endswith(“.local”):
            return “”

        try:
            address = ipaddress.ip_address(hostname)
        except ValueError:
            address = None

        if address is not None and not address.is_global:
            return “”

        return urllib.parse.urlunsplit(parsed)

    except (ValueError, UnicodeError):
        return “”


# —————————————————————————
# NORMALIZATION
# —————————————————————————

def first_value(
    record: dict[str, Any],
    keys: tuple[str, ...],
) -> Any:
    “””Return the first non-empty record field.”””
    for key in keys:
        value = record.get(key)

        if value is not None and str(value).strip():
            return value

    return “”


def normalize_record(
    record: dict[str, Any],
    source: dict[str, Any],
    source_url: str,
    default_category: str,
) -> dict[str, Any] | None:
    “””Normalize a source record into the MedOrbits notification schema.”””
    title = clean_text(
        first_value(
            record,
            (“title”, “headline”, “name”, “subject”),
        ),
        MAX_TITLE_LENGTH,
    )

    summary = clean_text(
        first_value(
            record,
            (“summary”, “description”, “message”, “content”, “body”),
        ),
        MAX_SUMMARY_LENGTH,
    )

    if not title:
        title = summary[:MAX_TITLE_LENGTH]

    if not title:
        return None

    raw_id = first_value(
        record,
        (“id”, “guid”, “uuid”, “notification_id”, “slug”),
    )

    if raw_id:
        item_id = clean_text(raw_id, MAX_ID_LENGTH)

    else:
        identity = “|”.join((
            str(source.get(“name”, “”)),
            title,
            summary,
            str(
                first_value(
                    record,
                    (“published”, “date”, “created_at”),
                )
            ),
        ))

        item_id = hashlib.sha256(
            identity.encode(“utf-8”)
        ).hexdigest()[:24]

    raw_url = first_value(
        record,
        (“url”, “link”, “href”, “source_url”),
    )

    link = normalize_link(raw_url, source_url)

    category = clean_text(
        record.get(“category”) or default_category,
        MAX_CATEGORY_LENGTH,
    ).lower()

    published = clean_text(
        first_value(
            record,
            (
                “published”,
                “pubDate”,
                “date”,
                “created_at”,
                “updated”,
            ),
        ),
        100,
    )

    source_name = clean_text(
        source.get(“name”, “External source”),
        MAX_SOURCE_NAME_LENGTH,
    )

    return {
        “id”: item_id,
        “title”: title,
        “summary”: summary,
        “url”: link,
        “category”: category or “announcement”,
        “source”: source_name,
        “publishedAt”: published,
        “fetchedAt”: utc_now(),
    }


def normalize_source_records(
    records: list[dict[str, Any]],
    source: dict[str, Any],
    source_url: str,
) -> list[dict[str, Any]]:
    “””Normalize and deduplicate records from one source.”””
    default_category = str(
        source.get(“category”, “announcement”)
    )

    normalized: list[dict[str, Any]] = []
    seen: set[str] = set()

    for record in records[:MAX_ITEMS_PER_SOURCE]:
        item = normalize_record(
            record=record,
            source=source,
            source_url=source_url,
            default_category=default_category,
        )

        if item is None:
            continue

        dedupe_key = item[“id”].strip().lower()

        if not dedupe_key or dedupe_key in seen:
            continue

        seen.add(dedupe_key)
        normalized.append(item)

    return normalized


# —————————————————————————
# CONFIGURATION
# —————————————————————————

def load_config(path: Path) -> dict[str, Any]:
    “””Load and validate the live-source configuration.”””
    config = load_json_file(path)

    if not isinstance(config, dict):
        raise ValueError(“Configuration must be a JSON object.”)

    allowed_hosts = validate_allowed_hosts(
        config.get(“allowed_hosts”, [])
    )

    sources = config.get(“sources”, [])

    if not isinstance(sources, list):
        raise ValueError(“’sources’ must be a list.”)

    validated_sources: list[dict[str, Any]] = []

    for index, source in enumerate(sources, start=1):
        if not isinstance(source, dict):
            raise ValueError(
                f”Source #{index} must be a JSON object.”
            )

        enabled = source.get(“enabled”, False)

        if not isinstance(enabled, bool):
            raise ValueError(
                f”Source #{index}: ‘enabled’ must be a boolean.”
            )

        name = bounded_string(
            source.get(“name”, f”Source {index}”),
            f”Source #{index} name”,
            MAX_SOURCE_NAME_LENGTH,
            required=True,
        )

        source_format = bounded_string(
            source.get(“format”, “auto”),
            f”Source #{index} format”,
            20,
        ).lower()

        if source_format not in SUPPORTED_FORMATS:
            raise ValueError(
                f”Source #{index}: unsupported format “
                f”’{source_format}’.”
            )

        category = bounded_string(
            source.get(“category”, “announcement”),
            f”Source #{index} category”,
            MAX_CATEGORY_LENGTH,
        )

        url = source.get(“url”, “”)

        if enabled:
            if not isinstance(url, str) or not url.strip():
                raise ValueError(
                    f”Source #{index} ({name}): URL is required.”
                )

            validate_source_url(url, allowed_hosts)

        elif url and not isinstance(url, str):
            raise ValueError(
                f”Source #{index}: URL must be a string.”
            )

        validated_sources.append({
            **source,
            “name”: name,
            “enabled”: enabled,
            “format”: source_format,
            “category”: category or “announcement”,
        })

    return {
        “allowed_hosts”: allowed_hosts,
        “sources”: validated_sources,
    }


# —————————————————————————
# SOURCE FORMAT DETECTION
# —————————————————————————

def detect_source_format(
    source: dict[str, Any],
    final_url: str,
    content_type: str,
) -> str:
    “””Determine whether a source is JSON, RSS or Atom.”””
    configured = str(source.get(“format”, “auto”)).lower()

    if configured != “auto”:
        return configured

    path = urllib.parse.urlsplit(final_url).path.lower()

    if path.endswith((“.rss”, “.xml”, “.atom”)):
        return “xml”

    if (
        “xml” in content_type
        or “rss” in content_type
        or “atom” in content_type
    ):
        return “xml”

    if (
        “json” in content_type
        or “javascript” in content_type
    ):
        return “json”

    # Feed endpoints without extensions sometimes return XML
    # using a generic content type. Inspect only the bounded body.
    return “auto”


# —————————————————————————
# SOURCE FETCHING
# —————————————————————————

def fetch_source(
    source: dict[str, Any],
    allowed_hosts: list[str],
    timeout: int,
) -> list[dict[str, Any]]:
    “””Download, parse and normalize one configured feed.”””
    name = source[“name”]
    url = source.get(“url”)

    if not isinstance(url, str) or not url.strip():
        raise ValueError(f”{name}: source URL is missing.”)

    source_url = validate_source_url(
        url,
        allowed_hosts,
    )

    data, final_url, content_type = download_url(
        source_url,
        allowed_hosts,
        timeout,
    )

    format_name = detect_source_format(
        source,
        final_url,
        content_type,
    )

    if format_name == “auto”:
        stripped = data.lstrip()

        if stripped.startswith((b”{“, b”[“)):
            format_name = “json”

        elif stripped.startswith(b”<“):
            format_name = “xml”

        else:
            raise ValueError(
                f”{name}: unable to detect the feed format. “
                “Set format to json or xml in the configuration.”
            )

    if format_name == “json”:
        records = parse_json_items(data)

    elif format_name in {“xml”, “rss”, “atom”}:
        records = parse_xml_items(data)

    else:
        raise ValueError(
            f”{name}: unsupported format ‘{format_name}’.”
        )

    return normalize_source_records(
        records=records,
        source=source,
        source_url=final_url,
    )


# —————————————————————————
# FEED GENERATION
# —————————————————————————

def create_feed(
    config: dict[str, Any],
    timeout: int,
) -> tuple[dict[str, Any], list[str]]:
    “””Fetch enabled sources and construct the unified notification feed.”””
    all_items: list[dict[str, Any]] = []
    errors: list[str] = []

    seen_ids: set[str] = set()

    successful_sources = 0
    enabled_sources = 0

    for source in config[“sources”]:
        if not source.get(“enabled”, False):
            continue

        if len(all_items) >= MAX_TOTAL_ITEMS:
            break

        enabled_sources += 1
        name = source[“name”]

        try:
            records = fetch_source(
                source=source,
                allowed_hosts=config[“allowed_hosts”],
                timeout=timeout,
            )

            successful_sources += 1
            imported_count = 0

            for item in records:
                if len(all_items) >= MAX_TOTAL_ITEMS:
                    break

                item_id = item[“id”].lower()

                if item_id in seen_ids:
                    continue

                seen_ids.add(item_id)
                all_items.append(item)
                imported_count += 1

            print(
                f”[OK] {name}: imported {imported_count} “
                f”unique item(s).”,
                file=sys.stderr,
            )

        except Exception as exc:
            message = (
                f”{name}: {type(exc).__name__}: {exc}”
            )

            errors.append(message)

            print(
                f”[ERROR] {message}”,
                file=sys.stderr,
            )

    feed = {
        “metadata”: {
            “schemaVersion”: “1.0.0”,
            “dataset”: “medorbits-live-notifications”,
            “generatedAt”: utc_now(),
            “totalItems”: len(all_items),
            “enabledSources”: enabled_sources,
            “successfulSources”: successful_sources,
            “failedSources”: len(errors),
            “verificationPolicy”: (
                “Verify important announcements with the original “
                “publishing organization before acting on them.”
            ),
        },
        “notifications”: all_items,
    }

    return feed, errors


# —————————————————————————
# OUTPUT PATH SAFETY
# —————————————————————————

def prepare_output_path(path: Path) -> Path:
    “””
    Prepare an output path without following a final symbolic link.

    The parent is resolved to its real directory. The final filename
    is preserved so that an existing symbolic-link target is rejected.
    “””
    absolute = path.expanduser().absolute()

    if absolute.name in {“”, “.”, “..”}:
        raise ValueError(“Invalid output filename.”)

    parent = absolute.parent.resolve()

    output_path = parent / absolute.name

    if output_path.is_symlink():
        raise ValueError(
            f”Symbolic-link output paths are rejected: {output_path}”
        )

    return output_path


# —————————————————————————
# ATOMIC OUTPUT
# —————————————————————————

def write_json_atomic(
    output_path: Path,
    payload: dict[str, Any],
    overwrite: bool,
    config_path: Path | None = None,
) -> None:
    “””
    Atomically write JSON to the output directory.

    When overwrite is False, os.link() publishes the temporary file
    without replacing an existing destination.

    When overwrite is True, os.replace() performs atomic replacement.
    “””
    output_path = prepare_output_path(output_path)

    if config_path is not None:
        if output_path.resolve() == config_path.resolve():
            raise ValueError(
                “Output cannot overwrite the source configuration file.”
            )

    safe_filename_parent(output_path)

    output_path = prepare_output_path(output_path)

    if output_path.exists() and not overwrite:
        raise FileExistsError(
            f”Output already exists: {output_path}. “
            “Use —overwrite to replace it.”
        )

    temporary_path: Path | None = None

    try:
        with tempfile.NamedTemporaryFile(
            mode=“w”,
            encoding=“utf-8”,
            newline=“\n”,
            dir=output_path.parent,
            prefix=“.medorbits-notifications-“,
            suffix=“.tmp”,
            delete=False,
        ) as temporary:

            json.dump(
                payload,
                temporary,
                ensure_ascii=False,
                indent=2,
                allow_nan=False,
            )

            temporary.write(“\n”)
            temporary.flush()
            os.fsync(temporary.fileno())

            temporary_path = Path(temporary.name)

        # Recheck the destination immediately before publishing.
        output_path = prepare_output_path(output_path)

        if overwrite:
            os.replace(
                temporary_path,
                output_path,
            )
            temporary_path = None

        else:
            # Atomic no-overwrite publication on the same filesystem.
            os.link(
                temporary_path,
                output_path,
            )

            temporary_path.unlink()
            temporary_path = None

    finally:
        if temporary_path is not None:
            try:
                temporary_path.unlink(missing_ok=True)
            except OSError:
                pass


# —————————————————————————
# CLI
# —————————————————————————

def parse_args() -> argparse.Namespace:
    “””Parse command-line arguments.”””
    parser = argparse.ArgumentParser(
        description=(
            “Download trusted MedOrbits JSON, RSS and Atom “
            “notification feeds.”
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—config”,
        type=Path,
        default=Path(
            os.environ.get(
                “MEDORBITS_LIVE_CONFIG”,
                str(DEFAULT_CONFIG),
            )
        ),
        help=“Path to live-source-import.json.”,
    )

    parser.add_argument(
        “—output”,
        type=Path,
        default=Path(
            os.environ.get(
                “MEDORBITS_LIVE_OUTPUT”,
                str(DEFAULT_OUTPUT),
            )
        ),
        help=“Destination JSON feed path.”,
    )

    parser.add_argument(
        “—timeout”,
        type=int,
        default=DEFAULT_TIMEOUT,
        help=“Network timeout in seconds.”,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Print generated JSON without writing a file.”,
    )

    parser.add_argument(
        “—overwrite”,
        action=“store_true”,
        help=“Allow replacing an existing output file.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {VERSION}”,
    )

    return parser.parse_args()


# —————————————————————————
# MAIN
# —————————————————————————

def main() -> int:
    args = parse_args()

    if not isinstance(args.timeout, int) or not (
        1 <= args.timeout <= MAX_TIMEOUT
    ):
        print(
            f”[ERROR] Timeout must be between 1 and {MAX_TIMEOUT} seconds.”,
            file=sys.stderr,
        )
        return 2

    try:
        config_path = args.config.expanduser().resolve()

        output_path = prepare_output_path(
            args.output,
        )

        if config_path == output_path.resolve():
            raise ValueError(
                “Configuration and output paths must be different.”
            )

        config = load_config(config_path)

        enabled_sources = [
            source
            for source in config[“sources”]
            if source.get(“enabled”, False)
        ]

        if not enabled_sources:
            raise ValueError(
                “No sources are enabled. Set ‘enabled’: true for a “
                “trusted source after configuring its URL and hostname.”
            )

        feed, errors = create_feed(
            config=config,
            timeout=args.timeout,
        )

        if args.dry_run:
            print(
                json.dumps(
                    feed,
                    ensure_ascii=False,
                    indent=2,
                    allow_nan=False,
                )
            )

        else:
            write_json_atomic(
                output_path=output_path,
                payload=feed,
                overwrite=args.overwrite,
                config_path=config_path,
            )

            print(
                f”[OK] Feed saved to: {output_path}”,
                file=sys.stderr,
            )

            print(
                f”[OK] Total notifications: “
                f”{feed[‘metadata’][‘totalItems’]}”,
                file=sys.stderr,
            )

        if errors:
            print(
                f”[WARNING] {len(errors)} source(s) failed.”,
                file=sys.stderr,
            )

            return 1

        return 0

    except (
        ValueError,
        OSError,
        RuntimeError,
        TypeError,
    ) as exc:
        print(
            f”[ERROR] {exc}”,
            file=sys.stderr,
        )
        return 2


if __name__ == “__main__”:
    raise SystemExit(main())


# —————————————————————————
# USAGE
# —————————————————————————
#
# Install dependency:
#
# python -m pip install defusedxml
#
# Preview:
#
# python python/scripts/download_live_notifications.py —dry-run
#
# Download and write:
#
# python python/scripts/download_live_notifications.py
#
# Replace existing output:
#
# python python/scripts/download_live_notifications.py —overwrite
#
# Custom configuration:
#
# python python/scripts/download_live_notifications.py \
#   —config python/config/live-source-import.json
#
# Custom output:
#
# python python/scripts/download_live_notifications.py \
#   —output python/assets/data/live-notifications.json
#
# Custom timeout:
#
# python python/scripts/download_live_notifications.py —timeout 30
