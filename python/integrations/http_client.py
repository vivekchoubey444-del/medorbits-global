#!/usr/bin/env python3
“””
MEDORBITS — SECURE HTTP CLIENT
==============================

File:
    python/integrations/http_client.py

Policy:
    MO-PY-HTTP-001

Version:
    2.0.0

Purpose:
    Reusable HTTP client for MedOrbits integrations and external APIs.

Compatibility:
    Python 3.10+

Dependencies:
    Python standard library only.

Features:
    - GET, POST, PUT, PATCH and DELETE
    - JSON request and response handling
    - Query parameters and custom headers
    - Bearer-token authentication
    - Configurable request timeouts
    - Bounded retries with exponential backoff
    - HTTP and transport error normalization
    - Safe response metadata
    - Optional host allowlisting
    - HTTPS certificate verification
    - Redirect validation
    - Context-manager support
    - Maximum response-size enforcement

Security:
    - TLS certificate verification is mandatory.
    - Insecure TLS contexts are prohibited.
    - Only HTTP and HTTPS schemes are accepted.
    - URL credentials are prohibited.
    - Redirect destinations are validated.
    - Configured host allowlists apply to redirects.
    - Request headers reject CRLF injection.
    - Secrets must not be placed in URLs.
    - Non-idempotent requests are not retried by default.

Example:
    from python.integrations.http_client import HttpClient

    with HttpClient(
        base_url=“https://api.example.com”,
        timeout=10,
        retries=2,
    ) as client:
        result = client.get(“/v1/status”)
        print(result.data)
“””

from __future__ import annotations

import json
import random
import socket
import ssl
import time

from dataclasses import dataclass, field
from email.message import Message
from http.client import HTTPException
from typing import Any, Mapping
from urllib.error import HTTPError, URLError
from urllib.parse import (
    urlencode,
    urljoin,
    urlparse,
    urlunparse,
)
from urllib.request import (
    HTTPHandler,
    HTTPSHandler,
    HTTPRedirectHandler,
    Request,
    build_opener,
)


# ============================================================
# CONSTANTS
# ============================================================

DEFAULT_TIMEOUT = 10.0
DEFAULT_RETRIES = 2
DEFAULT_BACKOFF_FACTOR = 0.25
DEFAULT_MAX_BACKOFF = 5.0
DEFAULT_MAX_RESPONSE_BYTES = 10 * 1024 * 1024

DEFAULT_USER_AGENT = “MedOrbits-HTTP-Client/2.0”

ALLOWED_SCHEMES = frozenset({“http”, “https”})

SENSITIVE_HEADERS = frozenset({
    “authorization”,
    “proxy-authorization”,
    “cookie”,
    “set-cookie”,
})

# ============================================================
# EXCEPTIONS
# ============================================================


class HttpClientError(Exception):
    “””Base exception for HTTP client errors.”””


class HttpConfigurationError(HttpClientError):
    “””Raised for invalid HTTP client configuration.”””


class HttpRequestError(HttpClientError):
    “””Raised when a request fails at the transport layer.”””


class HttpTimeoutError(HttpRequestError):
    “””Raised when a request times out.”””


class HttpResponseError(HttpClientError):
    “””Raised when the server returns an unsuccessful status.”””


class HttpResponseDecodeError(HttpResponseError):
    “””Raised when a response cannot be decoded as expected.”””


# ============================================================
# RESPONSE MODEL
# ============================================================


@dataclass(frozen=True)
class HttpResponse:
    “””Normalized HTTP response.”””

    status_code: int
    data: Any
    headers: dict[str, str] = field(default_factory=dict)
    url: str = “”
    method: str = “”
    elapsed_ms: float = 0.0

    @property
    def ok(self) -> bool:
        “””Whether the response status is successful.”””

        return 200 <= self.status_code < 300

    @property
    def is_empty(self) -> bool:
        “””Whether the decoded response body is empty.”””

        return self.data is None

    def raise_for_status(self) -> None:
        “””Raise an exception for unsuccessful HTTP status codes.”””

        if not self.ok:
            raise HttpResponseError(
                f”HTTP {self.status_code} for {self.method} request”
            )

    def json(self) -> Any:
        “””Return already-decoded response data.”””

        return self.data

    def to_dict(self) -> dict[str, Any]:
        “””Return a JSON-compatible response representation.”””

        return {
            “status_code”: self.status_code,
            “ok”: self.ok,
            “data”: self.data,
            “headers”: dict(self.headers),
            “url”: self.url,
            “method”: self.method,
            “elapsed_ms”: self.elapsed_ms,
        }


# ============================================================
# REDIRECT SECURITY
# ============================================================


class _SafeRedirectHandler(HTTPRedirectHandler):
    “””
    Validate redirect destinations before following redirects.

    Redirects must:
        - Use HTTP or HTTPS.
        - Contain a valid hostname.
        - Contain no embedded credentials.
        - Respect the configured host allowlist.
    “””

    def __init__(self, client: HttpClient) -> None:
        super().__init__()
        self.client = client

    def redirect_request(
        self,
        req: Request,
        fp: Any,
        code: int,
        msg: str,
        headers: Message,
        newurl: str,
    ) -> Request | None:

        absolute_url = urljoin(req.full_url, newurl)

        self.client._validate_url(absolute_url)
        self.client._check_allowed_host(absolute_url)

        previous_scheme = urlparse(req.full_url).scheme.lower()
        next_scheme = urlparse(absolute_url).scheme.lower()

        # HTTPS must never downgrade to HTTP.
        if previous_scheme == “https” and next_scheme != “https”:
            raise HttpConfigurationError(
                “HTTPS-to-HTTP redirects are prohibited”
            )

        return super().redirect_request(
            req,
            fp,
            code,
            msg,
            headers,
            absolute_url,
        )


# ============================================================
# HTTP CLIENT
# ============================================================


class HttpClient:
    “””Secure, configurable HTTP client for MedOrbits integrations.”””

    IDEMPOTENT_METHODS = frozenset({
        “GET”,
        “HEAD”,
        “OPTIONS”,
        “PUT”,
        “DELETE”,
    })

    RETRYABLE_STATUSES = frozenset({
        408,
        429,
        500,
        502,
        503,
        504,
    })

    def __init__(
        self,
        *,
        base_url: str | None = None,
        timeout: float = DEFAULT_TIMEOUT,
        retries: int = DEFAULT_RETRIES,
        backoff_factor: float = DEFAULT_BACKOFF_FACTOR,
        max_backoff: float = DEFAULT_MAX_BACKOFF,
        headers: Mapping[str, str] | None = None,
        bearer_token: str | None = None,
        user_agent: str = DEFAULT_USER_AGENT,
        allowed_hosts: set[str] | None = None,
        max_response_bytes: int = DEFAULT_MAX_RESPONSE_BYTES,
        verify_tls: bool = True,
    ) -> None:

        # -—————————————————
        # Configuration validation
        # -—————————————————

        if timeout <= 0:
            raise HttpConfigurationError(
                “timeout must be greater than zero”
            )

        if retries < 0:
            raise HttpConfigurationError(
                “retries cannot be negative”
            )

        if backoff_factor < 0 or max_backoff < 0:
            raise HttpConfigurationError(
                “Backoff values cannot be negative”
            )

        if max_response_bytes <= 0:
            raise HttpConfigurationError(
                “max_response_bytes must be positive”
            )

        if not isinstance(user_agent, str) or not user_agent.strip():
            raise HttpConfigurationError(
                “user_agent must not be empty”
            )

        # -—————————————————
        # TLS enforcement
        # -—————————————————

        if verify_tls is not True:
            raise HttpConfigurationError(
                “TLS certificate verification cannot be disabled”
            )

        self.verify_tls = True
        self._ssl_context = ssl.create_default_context()

        # -—————————————————
        # Basic configuration
        # -—————————————————

        self.base_url = self._validate_base_url(base_url)

        self.timeout = float(timeout)
        self.retries = int(retries)
        self.backoff_factor = float(backoff_factor)
        self.max_backoff = float(max_backoff)
        self.max_response_bytes = int(max_response_bytes)

        self._closed = False

        # -—————————————————
        # Headers
        # -—————————————————

        self.headers: dict[str, str] = {
            “Accept”: “application/json”,
            “User-Agent”: user_agent,
        }

        if headers:
            for key, value in headers.items():
                self._validate_header(key, value)
                self.headers[key] = value

        if bearer_token:
            if not isinstance(bearer_token, str):
                raise HttpConfigurationError(
                    “bearer_token must be a string”
                )

            self._validate_header(
                “Authorization”,
                f”Bearer {bearer_token}”,
            )

            self.headers[“Authorization”] = (
                f”Bearer {bearer_token}”
            )

        # -—————————————————
        # Host allowlist
        # -—————————————————

        self.allowed_hosts = None

        if allowed_hosts is not None:

            normalized_hosts = set()

            for host in allowed_hosts:
                if not isinstance(host, str) or not host.strip():
                    raise HttpConfigurationError(
                        “allowed_hosts must contain valid hostnames”
                    )

                normalized_hosts.add(
                    host.lower().rstrip(“.”)
                )

            if not normalized_hosts:
                raise HttpConfigurationError(
                    “allowed_hosts cannot be empty when specified”
                )

            self.allowed_hosts = normalized_hosts

        if self.base_url:
            self._check_allowed_host(self.base_url)

        # -—————————————————
        # Secure opener
        # -—————————————————

        self._opener = build_opener(
            HTTPHandler(),
            HTTPSHandler(context=self._ssl_context),
            _SafeRedirectHandler(self),
        )

    # ========================================================
    # CONFIGURATION VALIDATION
    # ========================================================

    @staticmethod
    def _validate_base_url(
        base_url: str | None,
    ) -> str | None:

        if base_url is None:
            return None

        HttpClient._validate_url(base_url)

        parsed = urlparse(base_url)

        if parsed.query or parsed.fragment:
            raise HttpConfigurationError(
                “base_url must not contain a query or fragment”
            )

        return base_url.rstrip(“/“) + “/“

    @staticmethod
    def _validate_url(url: str) -> None:
        “””Validate an absolute HTTP or HTTPS URL.”””

        if not isinstance(url, str) or not url.strip():
            raise HttpConfigurationError(
                “URL must be a non-empty string”
            )

        parsed = urlparse(url)

        if parsed.scheme.lower() not in ALLOWED_SCHEMES:
            raise HttpConfigurationError(
                “Only HTTP and HTTPS URLs are supported”
            )

        if not parsed.hostname:
            raise HttpConfigurationError(
                “URL must contain a hostname”
            )

        if parsed.username or parsed.password:
            raise HttpConfigurationError(
                “Credentials in URLs are not permitted”
            )

        if any(character.isspace() for character in url):
            raise HttpConfigurationError(
                “URL cannot contain unescaped whitespace”
            )

        try:
            port = parsed.port

            if port is not None and not 1 <= port <= 65535:
                raise HttpConfigurationError(
                    “URL contains an invalid port”
                )

        except ValueError as exc:
            raise HttpConfigurationError(
                “URL contains an invalid port”
            ) from exc

    @staticmethod
    def _validate_header(key: str, value: str) -> None:
        “””Prevent invalid headers and CRLF injection.”””

        if not isinstance(key, str) or not key.strip():
            raise HttpConfigurationError(
                “Header name must not be empty”
            )

        if not isinstance(value, str):
            raise HttpConfigurationError(
                f”Header {key!r} value must be a string”
            )

        if any(
            character in key + value
            for character in “\r\n”
        ):
            raise HttpConfigurationError(
                “Header names and values cannot contain newlines”
            )

    def _check_allowed_host(self, url: str) -> None:
        “””Enforce the configured hostname allowlist.”””

        if self.allowed_hosts is None:
            return

        hostname = (
            urlparse(url).hostname or “”
        ).lower().rstrip(“.”)

        if hostname not in self.allowed_hosts:
            raise HttpConfigurationError(
                “Request host is not in the configured allowlist”
            )

    def _resolve_url(self, path: str) -> str:
        “””Resolve and validate a request URL.”””

        if not isinstance(path, str) or not path.strip():
            raise HttpConfigurationError(
                “Request path must not be empty”
            )

        if self.base_url:

            parsed = urlparse(path)

            if parsed.scheme or parsed.netloc:
                raise HttpConfigurationError(
                    “Absolute request URLs are not allowed “
                    “when base_url is configured”
                )

            url = urljoin(
                self.base_url,
                path.lstrip(“/“),
            )

        else:
            url = path

        self._validate_url(url)
        self._check_allowed_host(url)

        return url

    # ========================================================
    # REQUEST HELPERS
    # ========================================================

    @staticmethod
    def _encode_json(data: Any) -> bytes:
        “””Serialize JSON without non-standard numeric values.”””

        try:
            return json.dumps(
                data,
                ensure_ascii=False,
                allow_nan=False,
                separators=(“,”, “:”),
            ).encode(“utf-8”)

        except (TypeError, ValueError) as exc:
            raise HttpConfigurationError(
                “Request body cannot be encoded as JSON”
            ) from exc

    @staticmethod
    def _safe_headers(headers: Any) -> dict[str, str]:
        “””Return response headers without exposing credentials.”””

        if headers is None:
            return {}

        result = {}

        for key, value in headers.items():

            normalized_key = str(key)

            if normalized_key.lower() in SENSITIVE_HEADERS:
                result[normalized_key] = “[REDACTED]”
            else:
                result[normalized_key] = str(value)

        return result

    @staticmethod
    def _is_timeout_error(error: BaseException) -> bool:

        if isinstance(error, (TimeoutError, socket.timeout)):
            return True

        if isinstance(error, URLError):
            return HttpClient._is_timeout_error(error.reason)

        return False

    def _retry_delay(
        self,
        attempt: int,
        retry_after: str | None = None,
    ) -> float:
        “””Calculate bounded exponential backoff with jitter.”””

        delay = min(
            self.max_backoff,
            self.backoff_factor * (2 ** attempt),
        )

        if retry_after:

            try:
                delay = min(
                    self.max_backoff,
                    max(delay, float(retry_after)),
                )

            except (ValueError, OverflowError):
                pass

        jitter = random.uniform(
            0,
            min(0.1, delay * 0.1),
        )

        return min(self.max_backoff, delay + jitter)

    # ========================================================
    # REQUEST EXECUTION
    # ========================================================

    def request(
        self,
        method: str,
        path: str,
        *,
        params: Mapping[str, Any] | None = None,
        headers: Mapping[str, str] | None = None,
        json_body: Any = None,
        data: bytes | str | None = None,
        timeout: float | None = None,
        retries: int | None = None,
        retry_non_idempotent: bool = False,
        expected_json: bool = True,
    ) -> HttpResponse:
        “””Send a request and return a normalized response.”””

        if self._closed:
            raise HttpRequestError(
                “HTTP client is closed”
            )

        if not isinstance(method, str) or not method.strip():
            raise HttpConfigurationError(
                “HTTP method must not be empty”
            )

        method = method.strip().upper()

        request_timeout = (
            self.timeout if timeout is None else timeout
        )

        retry_count = (
            self.retries if retries is None else retries
        )

        if request_timeout <= 0:
            raise HttpConfigurationError(
                “timeout must be greater than zero”
            )

        if retry_count < 0:
            raise HttpConfigurationError(
                “retries cannot be negative”
            )

        if not isinstance(expected_json, bool):
            raise HttpConfigurationError(
                “expected_json must be a boolean”
            )

        url = self._resolve_url(path)

        # -—————————————————
        # Query parameters
        # -—————————————————

        if params:

            parsed = urlparse(url)
            query = urlencode(params, doseq=True)

            combined_query = (
                f”{parsed.query}&{query}”
                if parsed.query
                else query
            )

            url = urlunparse(
                parsed._replace(query=combined_query)
            )

            self._validate_url(url)

        # -—————————————————
        # Request headers
        # -—————————————————

        request_headers = dict(self.headers)

        if headers:

            for key, value in headers.items():

                self._validate_header(key, value)

                request_headers[key] = value

        # -—————————————————
        # Request body
        # -—————————————————

        if json_body is not None and data is not None:
            raise HttpConfigurationError(
                “Use either json_body or data, not both”
            )

        body: bytes | None = None

        if json_body is not None:

            body = self._encode_json(json_body)

            if not any(
                key.lower() == “content-type”
                for key in request_headers
            ):
                request_headers[“Content-Type”] = (
                    “application/json”
                )

        elif data is not None:

            if isinstance(data, str):
                body = data.encode(“utf-8”)

            elif isinstance(data, bytes):
                body = data

            else:
                raise HttpConfigurationError(
                    “data must be a string or bytes”
                )

        # -—————————————————
        # Retry policy
        # -—————————————————

        can_retry = (
            method in self.IDEMPOTENT_METHODS
            or retry_non_idempotent
        )

        attempts = (
            retry_count + 1
            if can_retry
            else 1
        )

        last_error: BaseException | None = None

        # -—————————————————
        # Request loop
        # -—————————————————

        for attempt in range(attempts):

            started = time.monotonic()

            request = Request(
                url,
                data=body,
                headers=request_headers,
                method=method,
            )

            try:

                with self._opener.open(
                    request,
                    timeout=float(request_timeout),
                ) as response:

                    status_code = response.getcode()

                    response_headers = self._safe_headers(
                        response.headers
                    )

                    raw_body = response.read(
                        self.max_response_bytes + 1
                    )

                elapsed_ms = round(
                    (time.monotonic() - started) * 1000,
                    2,
                )

                if len(raw_body) > self.max_response_bytes:
                    raise HttpResponseDecodeError(
                        “Response exceeds the configured size limit”
                    )

                if status_code in self.RETRYABLE_STATUSES:

                    if attempt < attempts - 1:

                        delay = self._retry_delay(
                            attempt,
                            response_headers.get(“Retry-After”),
                        )

                        time.sleep(delay)
                        continue

                if not 200 <= status_code < 300:
                    raise HttpResponseError(
                        f”HTTP request failed with status {status_code}”
                    )

                # ————————————————
                # Response decoding
                # ————————————————

                if not raw_body:

                    response_data = None

                elif expected_json:

                    try:

                        response_data = json.loads(
                            raw_body.decode(“utf-8”)
                        )

                    except (
                        UnicodeDecodeError,
                        json.JSONDecodeError,
                    ) as exc:

                        raise HttpResponseDecodeError(
                            “Response body is not valid UTF-8 JSON”
                        ) from exc

                else:

                    response_data = raw_body

                return HttpResponse(
                    status_code=status_code,
                    data=response_data,
                    headers=response_headers,
                    url=url,
                    method=method,
                    elapsed_ms=elapsed_ms,
                )

            except HTTPError as exc:

                last_error = exc

                if (
                    exc.code in self.RETRYABLE_STATUSES
                    and attempt < attempts - 1
                ):

                    retry_after = (
                        exc.headers.get(“Retry-After”)
                        if exc.headers
                        else None
                    )

                    time.sleep(
                        self._retry_delay(
                            attempt,
                            retry_after,
                        )
                    )

                    continue

                raise HttpResponseError(
                    f”HTTP request failed with status {exc.code}”
                ) from exc

            except (
                URLError,
                TimeoutError,
                socket.timeout,
                OSError,
                HTTPException,
            ) as exc:

                last_error = exc

                if attempt < attempts - 1:

                    time.sleep(
                        self._retry_delay(attempt)
                    )

                    continue

                if self._is_timeout_error(exc):

                    raise HttpTimeoutError(
                        “HTTP request timed out”
                    ) from exc

                raise HttpRequestError(
                    f”HTTP transport failed: {type(exc).__name__}”
                ) from exc

        if last_error is not None:

            raise HttpRequestError(
                “HTTP request failed after all retry attempts”
            ) from last_error

        raise HttpRequestError(
            “HTTP request failed”
        )

    # ========================================================
    # HTTP METHODS
    # ========================================================

    def get(self, path: str, **kwargs: Any) -> HttpResponse:
        return self.request(“GET”, path, **kwargs)

    def post(self, path: str, **kwargs: Any) -> HttpResponse:
        return self.request(“POST”, path, **kwargs)

    def put(self, path: str, **kwargs: Any) -> HttpResponse:
        return self.request(“PUT”, path, **kwargs)

    def patch(self, path: str, **kwargs: Any) -> HttpResponse:
        return self.request(“PATCH”, path, **kwargs)

    def delete(self, path: str, **kwargs: Any) -> HttpResponse:
        return self.request(“DELETE”, path, **kwargs)

    def head(self, path: str, **kwargs: Any) -> HttpResponse:

        return self.request(
            “HEAD”,
            path,
            expected_json=False,
            **kwargs,
        )

    def options(self, path: str, **kwargs: Any) -> HttpResponse:

        return self.request(
            “OPTIONS”,
            path,
            expected_json=False,
            **kwargs,
        )

    # ========================================================
    # LIFECYCLE
    # ========================================================

    def close(self) -> None:
        “””Mark the client as closed.”””

        self._closed = True

    def __enter__(self) -> HttpClient:

        if self._closed:
            raise HttpRequestError(
                “HTTP client is closed”
            )

        return self

    def __exit__(
        self,
        exc_type: Any,
        exc: Any,
        tb: Any,
    ) -> None:

        self.close()


# ============================================================
# FACTORY
# ============================================================


def create_http_client(**kwargs: Any) -> HttpClient:
    “””Create a configured secure HTTP client.”””

    return HttpClient(**kwargs)


# ============================================================
# PUBLIC API
# ============================================================


__all__ = [
    “HttpClient”,
    “HttpResponse”,
    “HttpClientError”,
    “HttpConfigurationError”,
    “HttpRequestError”,
    “HttpTimeoutError”,
    “HttpResponseError”,
    “HttpResponseDecodeError”,
    “create_http_client”,
]
