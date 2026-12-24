#!/usr/bin/env python3
“””
MedOrbits Global
Link Validator
==============

Path:
    python/scripts/validators/link_validator.py

Purpose:
    Validate URLs and link references before they are published,
    stored, indexed, or used in MedOrbits Global workflows.

Supported link categories:
    HTTP / HTTPS
    FTP / FTPS
    Email / mailto
    Telephone / tel
    SMS
    WhatsApp
    Internal application routes
    API endpoints
    Document and media URLs
    Social media URLs
    Educational and institutional portals

Features:
    - URL syntax validation
    - URL normalization
    - Scheme and hostname checks
    - DNS resolution
    - HTTP and HTTPS availability checks
    - Redirect validation
    - SSL certificate validation
    - Suspicious URL detection
    - Private-network and localhost protection
    - Optional internal route validation
    - Batch link validation
    - JSON and CSV reports
    - Configurable timeout and retry limits
    - Optional HTTP status validation
    - Safe error reporting

Runtime:
    Python 3.12+

Dependencies:
    Python standard library only.

Security:
    - No credential submission.
    - No form submission.
    - No JavaScript execution.
    - No automatic downloads.
    - No automatic modification of source links.
“””

from __future__ import annotations

import argparse
import csv
import hashlib
import ipaddress
import json
import logging
import re
import socket
import ssl
import time

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from typing import Any, Iterable
from urllib.error import HTTPError, URLError
from urllib.parse import (
    parse_qs,
    quote,
    unquote,
    urlsplit,
    urlunsplit,
)
from urllib.request import (
    HTTPRedirectHandler,
    Request,
    build_opener,
)


APP_NAME = “MedOrbits Global”
SCRIPT_NAME = “link_validator”
SCRIPT_VERSION = “2.0.0”

LOGGER_NAME = “medorbits.validators.link_validator”

DEFAULT_TIMEOUT = 12
DEFAULT_MAX_LINKS = 10_000
DEFAULT_MAX_REDIRECTS = 5
DEFAULT_RETRIES = 1

SUPPORTED_SCHEMES = {
    “http”,
    “https”,
    “ftp”,
    “ftps”,
    “mailto”,
    “tel”,
    “sms”,
    “whatsapp”,
}

WEB_SCHEMES = {
    “http”,
    “https”,
}

ACTION_SCHEMES = {
    “mailto”,
    “tel”,
    “sms”,
    “whatsapp”,
}

FTP_SCHEMES = {
    “ftp”,
    “ftps”,
}

VALID_EMAIL_PATTERN = re.compile(
    r”^[A-Za-z0-9.!#$%&’*+/=?^_`{|}~-]+@“
    r”[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?”
    r”(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$”
)

PHONE_PATTERN = re.compile(
    r”^\+?[0-9][0-9().\-\s]{5,24}$”
)

CONTROL_CHARACTER_PATTERN = re.compile(
    r”[\x00-\x1f\x7f]”
)

SUSPICIOUS_PATTERNS = {
    “IP_ADDRESS_HOST”: re.compile(
        r”^\d{1,3}(?:\.\d{1,3}){3}$”
    ),
    “URL_SHORTENER”: re.compile(
        r”^(bit\.ly|tinyurl\.com|t\.co|”
        r”is\.gd|cutt\.ly|rb\.gy)$”,
        re.IGNORECASE,
    ),
    “PUNYCODE_DOMAIN”: re.compile(
        r”(^|\.)xn—“,
        re.IGNORECASE,
    ),
}

DEFAULT_BLOCKED_HOSTS = {
    “localhost”,
    “localhost.localdomain”,
    “metadata.google.internal”,
}

DEFAULT_BLOCKED_IPS = {
    “169.254.169.254”,
    “100.100.100.200”,
}

# ———————————————————————
# Exceptions
# ———————————————————————


class LinkValidationError(Exception):
    “””Base link-validation exception.”””


class LinkConfigurationError(LinkValidationError):
    “””Invalid validator configuration.”””


class LinkNetworkError(LinkValidationError):
    “””Network validation failure.”””


# ———————————————————————
# Models
# ———————————————————————


@dataclass(slots=True)
class ValidationIssue:
    code: str
    message: str
    severity: str = “error”


@dataclass(slots=True)
class LinkValidationResult:
    original_url: str
    normalized_url: str | None
    scheme: str
    hostname: str | None
    link_type: str
    valid: bool
    status: str
    validation_level: str
    http_status: int | None
    final_url: str | None
    redirect_count: int
    ssl_valid: bool | None
    response_time_ms: float | None
    resolved_addresses: list[str]
    issues: list[ValidationIssue]
    validated_at: str

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


# ———————————————————————
# Redirect handler
# ———————————————————————


class LimitedRedirectHandler(HTTPRedirectHandler):
    “””Restrict redirect count and preserve redirect handling.”””

    def __init__(self, max_redirects: int) -> None:
        super().__init__()
        self.max_redirects = max_redirects
        self.redirect_count = 0

    def redirect_request(
        self,
        req: Request,
        fp: Any,
        code: int,
        msg: str,
        headers: Any,
        newurl: str,
    ) -> Request | None:

        self.redirect_count += 1

        if self.redirect_count > self.max_redirects:
            raise HTTPError(
                req.full_url,
                code,
                “Maximum redirect count exceeded.”,
                headers,
                fp,
            )

        return super().redirect_request(
            req,
            fp,
            code,
            msg,
            headers,
            newurl,
        )


# ———————————————————————
# Validator
# ———————————————————————


class LinkValidator:
    “””Validate web links and other link references.”””

    def __init__(
        self,
        *,
        timeout: int = DEFAULT_TIMEOUT,
        max_redirects: int = DEFAULT_MAX_REDIRECTS,
        retries: int = DEFAULT_RETRIES,
        verify_ssl: bool = True,
        check_dns: bool = True,
        check_http: bool = True,
        allow_private_networks: bool = False,
        allow_insecure_http: bool = True,
        user_agent: str = (
            “MedOrbits-LinkValidator/2.0 “
            “(Document and Link Integrity Checker)”
        ),
        strict: bool = False,
    ) -> None:

        if timeout <= 0:
            raise LinkConfigurationError(
                “Timeout must be greater than zero.”
            )

        if max_redirects < 0:
            raise LinkConfigurationError(
                “Maximum redirects cannot be negative.”
            )

        if retries < 0:
            raise LinkConfigurationError(
                “Retry count cannot be negative.”
            )

        self.timeout = timeout
        self.max_redirects = max_redirects
        self.retries = retries
        self.verify_ssl = verify_ssl
        self.check_dns = check_dns
        self.check_http = check_http
        self.allow_private_networks = allow_private_networks
        self.allow_insecure_http = allow_insecure_http
        self.user_agent = user_agent
        self.strict = strict

    @staticmethod
    def _timestamp() -> str:
        return datetime.now(timezone.utc).isoformat()

    @staticmethod
    def _issue(
        issues: list[ValidationIssue],
        code: str,
        message: str,
        severity: str = “error”,
    ) -> None:

        issues.append(
            ValidationIssue(
                code=code,
                message=message,
                severity=severity,
            )
        )

    # ——————————————————————
    # Normalization
    # ——————————————————————

    def normalize(self, value: str) -> str:
        “””Normalize a URL without silently inventing its scheme.”””

        if not isinstance(value, str):
            raise LinkConfigurationError(
                “Link must be a string.”
            )

        value = value.strip()

        if not value:
            raise LinkConfigurationError(
                “Link cannot be empty.”
            )

        if CONTROL_CHARACTER_PATTERN.search(value):
            raise LinkConfigurationError(
                “Link contains control characters.”
            )

        if len(value) > 16_384:
            raise LinkConfigurationError(
                “Link exceeds the maximum permitted length.”
            )

        try:
            parsed = urlsplit(value)
        except ValueError as exc:
            raise LinkConfigurationError(
                f”Unable to parse link: {exc}”
            ) from exc

        if not parsed.scheme:
            raise LinkConfigurationError(
                “Link does not contain an explicit scheme.”
            )

        scheme = parsed.scheme.lower()

        if scheme not in SUPPORTED_SCHEMES:
            raise LinkConfigurationError(
                f”Unsupported link scheme: {scheme}”
            )

        if scheme in WEB_SCHEMES | FTP_SCHEMES:
            if not parsed.hostname:
                raise LinkConfigurationError(
                    “Web or FTP link must contain a hostname.”
                )

            if parsed.username or parsed.password:
                raise LinkConfigurationError(
                    “Embedded username/password credentials are not allowed.”
                )

            hostname = parsed.hostname.encode(
                “idna”
            ).decode(“ascii”).lower()

            try:
                port = parsed.port
            except ValueError as exc:
                raise LinkConfigurationError(
                    f”Invalid URL port: {exc}”
                ) from exc

            if not hostname:
                raise LinkConfigurationError(
                    “Hostname cannot be empty.”
                )

            if any(
                character.isspace()
                for character in hostname
            ):
                raise LinkConfigurationError(
                    “Hostname contains whitespace.”
                )

            if len(hostname) > 253:
                raise LinkConfigurationError(
                    “Hostname exceeds DNS length restrictions.”
                )

            if hostname.endswith(“.”):
                hostname = hostname[:-1]

            if port is not None:
                netloc = f”{hostname}:{port}”
            else:
                netloc = hostname

            path = quote(
                unquote(parsed.path),
                safe=“/%:@!$&’()*+,;=-._~”,
            )

            normalized = urlunsplit(
                (
                    scheme,
                    netloc,
                    path or “/“,
                    parsed.query,
                    parsed.fragment,
                )
            )

            return normalized

        if scheme == “mailto”:
            address = parsed.path.strip()

            if not VALID_EMAIL_PATTERN.fullmatch(address):
                raise LinkConfigurationError(
                    “Invalid email address in mailto link.”
                )

            return urlunsplit(
                (
                    “mailto”,
                    “”,
                    address,
                    parsed.query,
                    “”,
                )
            )

        if scheme == “tel”:
            number = parsed.path.strip()

            if not PHONE_PATTERN.fullmatch(number):
                raise LinkConfigurationError(
                    “Invalid telephone number.”
                )

            return f”tel:{number}”

        if scheme == “sms”:
            number = parsed.path.strip()

            if not PHONE_PATTERN.fullmatch(number):
                raise LinkConfigurationError(
                    “Invalid SMS telephone number.”
                )

            return f”sms:{number}”

        if scheme == “whatsapp”:
            number = parsed.path.strip()

            if not PHONE_PATTERN.fullmatch(number):
                raise LinkConfigurationError(
                    “Invalid WhatsApp telephone number.”
                )

            return f”whatsapp:{number}”

        raise LinkConfigurationError(
            “Unable to normalize link.”
        )

    # ——————————————————————
    # Classification
    # ——————————————————————

    @staticmethod
    def classify(url: str) -> str:

        parsed = urlsplit(url)
        scheme = parsed.scheme.lower()

        if scheme in WEB_SCHEMES:
            hostname = (parsed.hostname or “”).lower()

            if hostname.startswith(“api.”):
                return “api”

            social_domains = (
                “facebook.com”,
                “instagram.com”,
                “youtube.com”,
                “youtu.be”,
                “linkedin.com”,
                “x.com”,
                “twitter.com”,
                “t.me”,
                “telegram.me”,
                “wa.me”,
            )

            if any(
                hostname == domain
                or hostname.endswith(“.” + domain)
                for domain in social_domains
            ):
                return “social”

            suffixes = (
                “.pdf”,
                “.doc”,
                “.docx”,
                “.xls”,
                “.xlsx”,
                “.ppt”,
                “.pptx”,
                “.jpg”,
                “.jpeg”,
                “.png”,
                “.gif”,
                “.webp”,
                “.zip”,
            )

            if parsed.path.lower().endswith(suffixes):
                return “document_or_media”

            return “web”

        if scheme in FTP_SCHEMES:
            return “ftp”

        if scheme == “mailto”:
            return “email”

        if scheme == “tel”:
            return “telephone”

        if scheme == “sms”:
            return “sms”

        if scheme == “whatsapp”:
            return “whatsapp”

        return “unknown”

    # ——————————————————————
    # Suspicious URL checks
    # ——————————————————————

    def _check_suspicious(
        self,
        parsed: Any,
        issues: list[ValidationIssue],
    ) -> None:

        hostname = (parsed.hostname or “”).lower()

        if not hostname:
            return

        if SUSPICIOUS_PATTERNS[
            “IP_ADDRESS_HOST”
        ].fullmatch(hostname):

            self._issue(
                issues,
                “IP_ADDRESS_HOST”,
                “Link uses a direct IP address instead of a domain.”,
                “warning”,
            )

        if SUSPICIOUS_PATTERNS[
            “URL_SHORTENER”
        ].fullmatch(hostname):

            self._issue(
                issues,
                “URL_SHORTENER_DETECTED”,
                “Link uses a URL-shortening service.”,
                “warning”,
            )

        if SUSPICIOUS_PATTERNS[
            “PUNYCODE_DOMAIN”
        ].search(hostname):

            self._issue(
                issues,
                “PUNYCODE_DOMAIN”,
                “Internationalized punycode hostname detected.”,
                “warning”,
            )

        if “@“ in parsed.netloc:
            self._issue(
                issues,
                “URL_AT_SYMBOL”,
                “Potentially deceptive URL authority component.”,
                “error”,
            )

    # ——————————————————————
    # Network protection
    # ——————————————————————

    def _resolve_hostname(
        self,
        hostname: str,
        issues: list[ValidationIssue],
    ) -> list[str]:

        if hostname.lower() in DEFAULT_BLOCKED_HOSTS:
            self._issue(
                issues,
                “BLOCKED_HOST”,
                “Localhost or metadata hostname is blocked.”,
            )
            return []

        try:
            direct_ip = ipaddress.ip_address(hostname)
            addresses = [str(direct_ip)]

        except ValueError:
            if not self.check_dns:
                return []

            try:
                records = socket.getaddrinfo(
                    hostname,
                    None,
                    type=socket.SOCK_STREAM,
                )

                addresses = sorted({
                    str(record[4][0])
                    for record in records
                })

            except socket.gaierror as exc:
                self._issue(
                    issues,
                    “DNS_RESOLUTION_FAILED”,
                    f”DNS lookup failed: {exc}”,
                )
                return []

        for address in addresses:
            ip = ipaddress.ip_address(address)

            if address in DEFAULT_BLOCKED_IPS:
                self._issue(
                    issues,
                    “BLOCKED_IP_ADDRESS”,
                    “Cloud metadata IP address is blocked.”,
                )
                return []

            if (
                not self.allow_private_networks
                and (
                    ip.is_private
                    or ip.is_loopback
                    or ip.is_link_local
                    or ip.is_reserved
                    or ip.is_unspecified
                )
            ):
                self._issue(
                    issues,
                    “PRIVATE_NETWORK_ADDRESS”,
                    f”Private or restricted IP address blocked: {address}”,
                )
                return []

        return addresses

    # ——————————————————————
    # SSL certificate check
    # ——————————————————————

    def _check_ssl(
        self,
        hostname: str,
        port: int,
        issues: list[ValidationIssue],
    ) -> bool:

        if not self.verify_ssl:
            return True

        try:
            context = ssl.create_default_context()

            with socket.create_connection(
                (hostname, port),
                timeout=self.timeout,
            ) as connection:

                with context.wrap_socket(
                    connection,
                    server_hostname=hostname,
                ) as secure_connection:

                    secure_connection.getpeercert()

            return True

        except (
            OSError,
            ssl.SSLError,
            ssl.CertificateError,
        ) as exc:

            self._issue(
                issues,
                “SSL_CERTIFICATE_ERROR”,
                f”TLS certificate or connection validation failed: {exc}”,
            )

            return False

    # ——————————————————————
    # HTTP validation
    # ——————————————————————

    def _check_http(
        self,
        url: str,
        issues: list[ValidationIssue],
    ) -> tuple[int | None, str | None, int, float | None, bool | None]:

        parsed = urlsplit(url)
        hostname = parsed.hostname or “”
        port = parsed.port or (
            443 if parsed.scheme == “https” else 80
        )

        ssl_valid: bool | None = None

        if parsed.scheme == “https”:
            ssl_valid = self._check_ssl(
                hostname,
                port,
                issues,
            )

            if not ssl_valid:
                return None, None, 0, None, False

        redirect_handler = LimitedRedirectHandler(
            self.max_redirects
        )

        opener = build_opener(redirect_handler)

        request = Request(
            url,
            headers={
                “User-Agent”: self.user_agent,
                “Accept”: “*/*”,
                “Range”: “bytes=0-0”,
            },
            method=“GET”,
        )

        started = time.perf_counter()

        for attempt in range(self.retries + 1):
            try:
                with opener.open(
                    request,
                    timeout=self.timeout,
                ) as response:

                    elapsed = (
                        time.perf_counter() - started
                    ) * 1000

                    status = response.status
                    final_url = response.geturl()

                    response.read(1)

                    if status >= 400:
                        self._issue(
                            issues,
                            “HTTP_ERROR”,
                            f”HTTP response status: {status}”,
                        )

                    return (
                        status,
                        final_url,
                        redirect_handler.redirect_count,
                        elapsed,
                        ssl_valid,
                    )

            except HTTPError as exc:
                elapsed = (
                    time.perf_counter() - started
                ) * 1000

                self._issue(
                    issues,
                    “HTTP_ERROR”,
                    f”HTTP status {exc.code}: {exc.reason}”,
                )

                return (
                    exc.code,
                    exc.geturl(),
                    redirect_handler.redirect_count,
                    elapsed,
                    ssl_valid,
                )

            except (URLError, TimeoutError, OSError) as exc:
                if attempt < self.retries:
                    time.sleep(min(0.5 * (attempt + 1), 2))
                    continue

                self._issue(
                    issues,
                    “HTTP_CONNECTION_FAILED”,
                    str(exc),
                )

                elapsed = (
                    time.perf_counter() - started
                ) * 1000

                return (
                    None,
                    None,
                    redirect_handler.redirect_count,
                    elapsed,
                    ssl_valid,
                )

        return None, None, 0, None, ssl_valid

    # ——————————————————————
    # Public validation
    # ——————————————————————

    def validate(self, value: str) -> LinkValidationResult:

        issues: list[ValidationIssue] = []

        normalized: str | None = None
        scheme = “”
        hostname: str | None = None

        link_type = “unknown”
        http_status: int | None = None
        final_url: str | None = None

        redirect_count = 0
        ssl_valid: bool | None = None
        response_time_ms: float | None = None

        resolved_addresses: list[str] = []
        validation_level = “syntax”

        try:
            normalized = self.normalize(value)
            parsed = urlsplit(normalized)

            scheme = parsed.scheme.lower()
            hostname = parsed.hostname

            link_type = self.classify(normalized)

            self._check_suspicious(
                parsed,
                issues,
            )

            if scheme in ACTION_SCHEMES:
                validation_level = “syntax”

                self._issue(
                    issues,
                    “ACTION_LINK_NOT_EXECUTED”,
                    “Action link syntax validated; no message, call, “
                    “or email was initiated.”,
                    “info”,
                )

            elif scheme in FTP_SCHEMES:
                validation_level = “syntax”

                self._issue(
                    issues,
                    “FTP_NOT_CONNECTED”,
                    “FTP/FTPS link syntax validated; server login “
                    “and file access were not attempted.”,
                    “warning”,
                )

            elif scheme in WEB_SCHEMES:

                if (
                    scheme == “http”
                    and not self.allow_insecure_http
                ):
                    self._issue(
                        issues,
                        “INSECURE_HTTP_BLOCKED”,
                        “Non-HTTPS links are not allowed.”,
                    )

                if hostname:
                    resolved_addresses = self._resolve_hostname(
                        hostname,
                        issues,
                    )

                blocked = any(
                    issue.severity == “error”
                    for issue in issues
                )

                if (
                    self.check_http
                    and not blocked
                    and not (
                        scheme == “http”
                        and not self.allow_insecure_http
                    )
                ):
                    (
                        http_status,
                        final_url,
                        redirect_count,
                        response_time_ms,
                        ssl_valid,
                    ) = self._check_http(
                        normalized,
                        issues,
                    )

                    validation_level = “network”

                elif not self.check_http:
                    validation_level = “dns”

            valid = not any(
                issue.severity == “error”
                for issue in issues
            )

        except LinkConfigurationError as exc:
            self._issue(
                issues,
                “INVALID_LINK”,
                str(exc),
            )
            valid = False

        return LinkValidationResult(
            original_url=value,
            normalized_url=normalized,
            scheme=scheme,
            hostname=hostname,
            link_type=link_type,
            valid=valid,
            status=“VALID” if valid else “INVALID”,
            validation_level=validation_level,
            http_status=http_status,
            final_url=final_url,
            redirect_count=redirect_count,
            ssl_valid=ssl_valid,
            response_time_ms=response_time_ms,
            resolved_addresses=resolved_addresses,
            issues=issues,
            validated_at=self._timestamp(),
        )


# ———————————————————————
# Input loading
# ———————————————————————

def load_links(
    source: Path,
    *,
    max_links: int,
) -> list[str]:

    if not source.is_file():
        raise LinkConfigurationError(
            f”Input file does not exist: {source}”
        )

    if source.is_symlink():
        raise LinkConfigurationError(
            “Symbolic-link input files are not accepted.”
        )

    if source.stat().st_size > 50 * 1024 * 1024:
        raise LinkConfigurationError(
            “Input link file exceeds 50 MB.”
        )

    links: list[str] = []

    suffix = source.suffix.lower()

    try:
        if suffix == “.json”:
            with source.open(
                “r”,
                encoding=“utf-8-sig”,
            ) as file:
                payload = json.load(file)

            if isinstance(payload, list):
                links = [
                    item if isinstance(item, str)
                    else item.get(“url”, “”)
                    for item in payload
                    if isinstance(item, str)
                    or (
                        isinstance(item, dict)
                        and isinstance(item.get(“url”), str)
                    )
                ]

            elif isinstance(payload, dict):
                records = payload.get(“links”, [])

                if not isinstance(records, list):
                    raise LinkConfigurationError(
                        “JSON ‘links’ property must be an array.”
                    )

                links = [
                    item if isinstance(item, str)
                    else item.get(“url”, “”)
                    for item in records
                    if isinstance(item, str)
                    or (
                        isinstance(item, dict)
                        and isinstance(item.get(“url”), str)
                    )
                ]

            else:
                raise LinkConfigurationError(
                    “Unsupported JSON link structure.”
                )

        elif suffix in {“.csv”, “.tsv”}:
            delimiter = “\t” if suffix == “.tsv” else “,”

            with source.open(
                “r”,
                encoding=“utf-8-sig”,
                newline=“”,
            ) as file:

                reader = csv.DictReader(
                    file,
                    delimiter=delimiter,
                )

                if not reader.fieldnames:
                    raise LinkConfigurationError(
                        “CSV file requires a header row.”
                    )

                url_column = next(
                    (
                        name
                        for name in reader.fieldnames
                        if name and name.strip().lower()
                        in {“url”, “link”, “href”, “website”}
                    ),
                    None,
                )

                if not url_column:
                    raise LinkConfigurationError(
                        “CSV requires a URL, link, href, or website column.”
                    )

                links = [
                    row[url_column]
                    for row in reader
                    if row.get(url_column)
                ]

        else:
            with source.open(
                “r”,
                encoding=“utf-8-sig”,
            ) as file:
                links = [
                    line.strip()
                    for line in file
                    if line.strip()
                    and not line.lstrip().startswith(“#”)
                ]

    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise LinkConfigurationError(
            f”Unable to load link input: {exc}”
        ) from exc

    if len(links) > max_links:
        raise LinkConfigurationError(
            f”Link count exceeds configured limit: {max_links}”
        )

    return links


# ———————————————————————
# Reports
# ———————————————————————

def _atomic_write(
    destination: Path,
    content: str,
) -> None:

    destination = destination.expanduser().absolute()

    if destination.is_symlink():
        raise LinkConfigurationError(
            “Report destination cannot be a symbolic link.”
        )

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    temporary = destination.with_name(
        f”.{destination.name}.{hashlib.sha256(
            str(time.time_ns()).encode()
        ).hexdigest()[:12]}.tmp”
    )

    try:
        with temporary.open(
            “x”,
            encoding=“utf-8”,
            newline=“”,
        ) as file:
            file.write(content)
            file.flush()

        temporary.replace(destination)

    except Exception:
        temporary.unlink(missing_ok=True)
        raise


def write_json_report(
    results: list[LinkValidationResult],
    output_path: Path,
) -> None:

    report = {
        “application”: APP_NAME,
        “script”: SCRIPT_NAME,
        “version”: SCRIPT_VERSION,
        “generated_at”: datetime.now(timezone.utc).isoformat(),
        “summary”: {
            “total”: len(results),
            “valid”: sum(item.valid for item in results),
            “invalid”: sum(not item.valid for item in results),
        },
        “links”: [
            item.to_dict()
            for item in results
        ],
    }

    _atomic_write(
        output_path,
        json.dumps(
            report,
            indent=2,
            ensure_ascii=False,
        ) + “\n”,
    )


def write_csv_report(
    results: list[LinkValidationResult],
    output_path: Path,
) -> None:

    fields = [
        “original_url”,
        “normalized_url”,
        “scheme”,
        “hostname”,
        “link_type”,
        “valid”,
        “status”,
        “validation_level”,
        “http_status”,
        “final_url”,
        “redirect_count”,
        “ssl_valid”,
        “response_time_ms”,
        “resolved_addresses”,
        “issue_codes”,
        “issue_messages”,
        “validated_at”,
    ]

    buffer = io.StringIO(newline=“”)

    writer = csv.DictWriter(
        buffer,
        fieldnames=fields,
    )

    writer.writeheader()

    for result in results:
        writer.writerow({
            “original_url”: result.original_url,
            “normalized_url”: result.normalized_url,
            “scheme”: result.scheme,
            “hostname”: result.hostname,
            “link_type”: result.link_type,
            “valid”: result.valid,
            “status”: result.status,
            “validation_level”: result.validation_level,
            “http_status”: result.http_status,
            “final_url”: result.final_url,
            “redirect_count”: result.redirect_count,
            “ssl_valid”: result.ssl_valid,
            “response_time_ms”: result.response_time_ms,
            “resolved_addresses”: “; “.join(
                result.resolved_addresses
            ),
            “issue_codes”: “; “.join(
                issue.code for issue in result.issues
            ),
            “issue_messages”: “; “.join(
                issue.message for issue in result.issues
            ),
            “validated_at”: result.validated_at,
        })

    _atomic_write(
        output_path,
        buffer.getvalue(),
    )


# ———————————————————————
# Logging
# ———————————————————————

def configure_logging(verbose: bool) -> None:

    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format=(
            “%(asctime)s | %(levelname)s | “
            “%(name)s | %(message)s”
        ),
    )


# ———————————————————————
# CLI
# ———————————————————————

def build_argument_parser() -> argparse.ArgumentParser:

    parser = argparse.ArgumentParser(
        prog=SCRIPT_NAME,
        description=(
            “MedOrbits Global broad link and URL validation utility.”
        ),
    )

    parser.add_argument(
        “—url”,
        help=“Validate one URL.”,
    )

    parser.add_argument(
        “—source”,
        help=“Load links from TXT, CSV, TSV, or JSON.”,
    )

    parser.add_argument(
        “—timeout”,
        type=int,
        default=DEFAULT_TIMEOUT,
    )

    parser.add_argument(
        “—max-redirects”,
        type=int,
        default=DEFAULT_MAX_REDIRECTS,
    )

    parser.add_argument(
        “—retries”,
        type=int,
        default=DEFAULT_RETRIES,
    )

    parser.add_argument(
        “—max-links”,
        type=int,
        default=DEFAULT_MAX_LINKS,
    )

    parser.add_argument(
        “—no-dns”,
        action=“store_true”,
        help=“Disable DNS lookup.”,
    )

    parser.add_argument(
        “—no-http”,
        action=“store_true”,
        help=“Perform syntax and DNS checks only.”,
    )

    parser.add_argument(
        “—no-ssl-verification”,
        action=“store_true”,
        help=“Disable TLS certificate verification.”,
    )

    parser.add_argument(
        “—block-http”,
        action=“store_true”,
        help=“Reject insecure HTTP links.”,
    )

    parser.add_argument(
        “—allow-private-networks”,
        action=“store_true”,
        help=“Allow private and local network addresses.”,
    )

    parser.add_argument(
        “—report”,
        help=“Optional report path.”,
    )

    parser.add_argument(
        “—report-format”,
        choices=(“json”, “csv”),
        default=“json”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
    )

    parser.add_argument(
        “—verbose”,
        action=“store_true”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”{APP_NAME} {SCRIPT_VERSION}”,
    )

    return parser


def main(argv: list[str] | None = None) -> int:

    parser = build_argument_parser()
    args = parser.parse_args(argv)

    configure_logging(args.verbose)

    logger = logging.getLogger(LOGGER_NAME)

    try:
        if bool(args.url) == bool(args.source):
            raise LinkConfigurationError(
                “Provide exactly one of —url or —source.”
            )

        if args.max_links <= 0:
            raise LinkConfigurationError(
                “—max-links must be greater than zero.”
            )

        validator = LinkValidator(
            timeout=args.timeout,
            max_redirects=args.max_redirects,
            retries=args.retries,
            verify_ssl=not args.no_ssl_verification,
            check_dns=not args.no_dns,
            check_http=not args.no_http,
            allow_private_networks=args.allow_private_networks,
            allow_insecure_http=not args.block_http,
            strict=args.strict,
        )

        if args.url:
            links = [args.url]
        else:
            links = load_links(
                Path(args.source).expanduser().absolute(),
                max_links=args.max_links,
            )

        results: list[LinkValidationResult] = []

        for link in links:
            result = validator.validate(link)
            results.append(result)

            logger.log(
                logging.INFO if result.valid else logging.ERROR,
                “%s | %s | %s | HTTP=%s”,
                result.status,
                result.link_type,
                result.original_url,
                result.http_status,
            )

            if args.verbose:
                for issue in result.issues:
                    logger.debug(
                        “%s | %s | %s”,
                        issue.severity.upper(),
                        issue.code,
                        issue.message,
                    )

        valid_count = sum(item.valid for item in results)
        invalid_count = len(results) - valid_count

        logger.info(
            “Completed: total=%s valid=%s invalid=%s”,
            len(results),
            valid_count,
            invalid_count,
        )

        if args.report:
            report_path = Path(args.report).expanduser().absolute()

            if args.report_format == “json”:
                write_json_report(
                    results,
                    report_path,
                )
            else:
                write_csv_report(
                    results,
                    report_path,
                )

            logger.info(
                “Report saved: %s”,
                report_path,
            )

        return 0 if invalid_count == 0 else 1

    except LinkConfigurationError as exc:
        logger.error(“Configuration error: %s”, exc)
        return 2

    except LinkValidationError as exc:
        logger.error(“Link validation error: %s”, exc)
        return 1

    except KeyboardInterrupt:
        logger.warning(“Validation interrupted.”)
        return 130

    except OSError as exc:
        logger.exception(“Operating-system error: %s”, exc)
        return 2

    except Exception:
        logger.exception(“Unexpected link validation failure.”)
        return 2


if __name__ == “__main__”:
    raise SystemExit(main())
