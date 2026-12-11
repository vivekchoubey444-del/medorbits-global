#!/usr/bin/env python3
“””
MEDORBITS — SECURE API CLIENT
=============================

File:
    python/integrations/api_client.py

Policy:
    MO-PY-API-001

Version:
    2.0.0

Purpose:
    Centralized API client for MedOrbits internal and external
    integrations.

Compatibility:
    Python 3.10+

Dependencies:
    Python standard library.
    Optional: python.integrations.http_client

Features:
    - GET, POST, PUT, PATCH and DELETE
    - Query parameters and JSON payloads
    - Bearer-token and API-key authentication
    - Per-request headers
    - Configurable timeout and retries
    - Response validation
    - Consistent API exceptions
    - Safe error messages
    - Optional host allowlisting
    - TLS certificate verification
    - Redirect validation
    - Response-size enforcement
    - Shared HTTP client integration
    - Secure standard-library fallback

Security:
    - TLS verification is mandatory.
    - Only HTTP and HTTPS are permitted.
    - URL credentials are prohibited.
    - Redirect destinations are validated.
    - Host allowlists apply to redirects.
    - Credentials are not forwarded across hosts.
    - Request headers reject CRLF injection.
    - Sensitive response headers are redacted.
    - Non-idempotent requests are not retried by default.
    - User-provided URLs must be treated as untrusted.

Environment:
    MEDORBITS_API_BASE_URL

Example:
    from python.integrations.api_client import APIClient

    with APIClient(
        base_url=“https://api.example.com”,
        timeout=10,
        retries=2,
    ) as client:
        response = client.get(“/v1/status”)
        print(response.data)
“””

from __future__ import annotations

import json
import os
import random
import re
import socket
import ssl
import time

from dataclasses import dataclass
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
DEFAULT_MAX_RESPONSE_BYTES = 10 * 1024 * 1024

DEFAULT_USER_AGENT = “MedOrbits-API-Client/2.0”

ALLOWED_SCHEMES = frozenset({
    “http”,
    “https”,
})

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

SENSITIVE_HEADERS = frozenset({
    “authorization”,
    “proxy-authorization”,
    “cookie”,
    “set-cookie”,
    “x-api-key”,
})

# ============================================================
# OPTIONAL SHARED HTTP CLIENT
# ============================================================

try:
    from python.integrations.http_client import (
        HttpClient as SharedHttpClient,
        HttpClientError as SharedHttpClientError,
        HttpConfigurationError as SharedHttpConfigurationError,
        HttpRequestError as SharedHttpRequestError,
        HttpResponseError as SharedHttpResponseError,
        HttpTimeoutError as SharedHttpTimeoutError,
        HttpResponseDecodeError as SharedHttpResponseDecodeError,
    )

    SHARED_HTTP_CLIENT_AVAILABLE = True

except ImportError:

    SharedHttpClient = None
    SharedHttpClientError = None
    SharedHttpConfigurationError = None
    SharedHttpRequestError = None
    SharedHttpResponseError = None
    SharedHttpTimeoutError = None
    SharedHttpResponseDecodeError = None

    SHARED_HTTP_CLIENT_AVAILABLE = False


# ============================================================
# EXCEPTIONS
# ============================================================


class APIClientError(Exception):
    “””Base exception for API client failures.”””


class APIConfigurationError(APIClientError):
    “””Raised when API client configuration is invalid.”””


class APIAuthenticationError(APIClientError):
    “””Raised when API authentication fails.”””


class APIPermissionError(APIClientError):
    “””Raised when API access is denied.”””


class APIRequestError(APIClientError):
    “””Raised when an API request fails.”””


class APIResponseError(APIClientError):
    “””Raised when an API response is unsuccessful or malformed.”””


class APITimeoutError(APIRequestError):
    “””Raised when an API request times out.”””


# ============================================================
# RESPONSE MODEL
# ============================================================


@dataclass(frozen=True)
class APIResponse:
    “””Normalized API response.”””

    status_code: int
    data: Any
    headers: dict[str, str]
    url: str
    method: str
    elapsed_ms: float = 0.0

    @property
    def ok(self) -> bool:
        “””Whether the response status is successful.”””

        return 200 <= self.status_code < 300

    @property
    def is_empty(self) -> bool:
        “””Whether the response body is empty.”””

        return self.data is None

    def json(self) -> Any:
        “””Return decoded response data.”””

        return self.data

    def raise_for_status(self) -> None:
        “””Raise an API exception for unsuccessful status codes.”””

        if self.status_code == 401:
            raise APIAuthenticationError(
                “API authentication failed”
            )

        if self.status_code == 403:
            raise APIPermissionError(
                “API permission was denied”
            )

        if not self.ok:
            raise APIResponseError(
                f”API request failed with HTTP {self.status_code}”
            )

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
# SAFE REDIRECT HANDLER
# ============================================================


class _SafeRedirectHandler(HTTPRedirectHandler):
    “””
    Validate redirects before following them.

    Protections:
        - HTTP/HTTPS schemes only.
        - No embedded URL credentials.
        - Host allowlist enforcement.
        - No HTTPS-to-HTTP downgrade.
        - Sensitive headers removed on cross-host redirects.
    “””

    def __init__(self, client: APIClient) -> None:
        super().__init__()
        self.client = client

    def redirect_request(
        self,
        req: Request,
        fp: Any,
        code: int,
        msg: str,
        headers: Any,
        newurl: str,
    ) -> Request | None:

        absolute_url = urljoin(
            req.full_url,
            newurl,
        )

        self.client._validate_url(absolute_url)
        self.client._check_allowed_host(absolute_url)

        previous = urlparse(req.full_url)
        destination = urlparse(absolute_url)

        previous_scheme = previous.scheme.lower()
        destination_scheme = destination.scheme.lower()

        if (
            previous_scheme == “https”
            and destination_scheme != “https”
        ):
            raise APIConfigurationError(
                “HTTPS-to-HTTP redirects are prohibited”
            )

        previous_host = (
            previous.hostname or “”
        ).lower().rstrip(“.”)

        destination_host = (
            destination.hostname or “”
        ).lower().rstrip(“.”)

        redirected_request = super().redirect_request(
            req,
            fp,
            code,
            msg,
            headers,
            absolute_url,
        )

        if redirected_request is None:
            return None

        if previous_host != destination_host:

            for header in SENSITIVE_HEADERS:
                redirected_request.remove_header(header)

                redirected_request.unredirected_hdrs.pop(
                    header.lower(),
                    None,
                )

                redirected_request.unredirected_hdrs.pop(
                    header,
                    None,
                )

        return redirected_request


# ============================================================
# API CLIENT
# ============================================================


class APIClient:
    “””
    Secure client for JSON APIs.

    Uses the shared MedOrbits HttpClient when available.
    Otherwise, uses a TLS-verified urllib opener.
    “””

    IDEMPOTENT_METHODS = IDEMPOTENT_METHODS
    RETRYABLE_STATUSES = RETRYABLE_STATUSES

    def __init__(
        self,
        base_url: str | None = None,
        *,
        timeout: float = DEFAULT_TIMEOUT,
        retries: int = DEFAULT_RETRIES,
        headers: Mapping[str, str] | None = None,
        bearer_token: str | None = None,
        api_key: str | None = None,
        api_key_header: str = “X-API-Key”,
        allowed_hosts: set[str] | None = None,
        max_response_bytes: int = DEFAULT_MAX_RESPONSE_BYTES,
    ) -> None:

        # -—————————————————
        # Configuration validation
        # -—————————————————

        if timeout <= 0:
            raise APIConfigurationError(
                “timeout must be greater than zero”
            )

        if retries < 0:
            raise APIConfigurationError(
                “retries cannot be negative”
            )

        if max_response_bytes <= 0:
            raise APIConfigurationError(
                “max_response_bytes must be positive”
            )

        if not isinstance(api_key_header, str):
            raise APIConfigurationError(
                “api_key_header must be a string”
            )

        self.base_url = self._validate_base_url(
            base_url or os.environ.get(
                “MEDORBITS_API_BASE_URL”
            )
        )

        self.timeout = float(timeout)
        self.retries = int(retries)
        self.max_response_bytes = int(max_response_bytes)

        self._closed = False

        # -—————————————————
        # Request headers
        # -—————————————————

        self.headers: dict[str, str] = {
            “Accept”: “application/json”,
            “User-Agent”: DEFAULT_USER_AGENT,
        }

        if headers:

            for name, value in headers.items():

                self._validate_header(name, value)
                self.headers[name] = value

        if bearer_token:

            if not isinstance(bearer_token, str):
                raise APIConfigurationError(
                    “bearer_token must be a string”
                )

            self._validate_header(
                “Authorization”,
                f”Bearer {bearer_token}”,
            )

            self.headers[“Authorization”] = (
                f”Bearer {bearer_token}”
            )

        if api_key:

            self._validate_header(
                api_key_header,
                api_key,
            )

            self.headers[api_key_header] = api_key

        # -—————————————————
        # Host allowlist
        # -—————————————————

        self.allowed_hosts: set[str] | None = None

        if allowed_hosts is not None:

            normalized_hosts = set()

            for host in allowed_hosts:

                if (
                    not isinstance(host, str)
                    or not host.strip()
                ):
                    raise APIConfigurationError(
                        “allowed_hosts must contain valid hostnames”
                    )

                normalized_hosts.add(
                    host.lower().rstrip(“.”)
                )

            if not normalized_hosts:
                raise APIConfigurationError(
                    “allowed_hosts cannot be empty”
                )

            self.allowed_hosts = normalized_hosts

        if self.base_url:
            self._check_allowed_host(self.base_url)

        # -—————————————————
        # Secure standard-library transport
        # -—————————————————

        self._ssl_context = ssl.create_default_context()

        self._opener = build_opener(
            HTTPHandler(),
            HTTPSHandler(
                context=self._ssl_context
            ),
            _SafeRedirectHandler(self),
        )

        # -—————————————————
        # Shared HTTP client
        # -—————————————————

        self._shared_client = None

        if SHARED_HTTP_CLIENT_AVAILABLE:

            try:

                self._shared_client = SharedHttpClient(
                    base_url=self.base_url,
                    timeout=self.timeout,
                    retries=self.retries,
                    headers=self.headers,
                    allowed_hosts=self.allowed_hosts,
                    max_response_bytes=self.max_response_bytes,
                )

            except Exception as exc:

                raise APIConfigurationError(
                    “Failed to initialize the shared HTTP client”
                ) from exc

    # ========================================================
    # VALIDATION
    # ========================================================

    @staticmethod
    def _validate_header(
        name: str,
        value: str,
    ) -> None:
        “””Validate headers and reject CRLF injection.”””

        if not isinstance(name, str) or not name.strip():
            raise APIConfigurationError(
                “Header name must not be empty”
            )

        if not isinstance(value, str):
            raise APIConfigurationError(
                f”Header {name!r} value must be a string”
            )

        if any(
            character in name + value
            for character in “\r\n”
        ):
            raise APIConfigurationError(
                “Header names and values cannot contain newlines”
            )

    @staticmethod
    def _validate_base_url(
        url: str | None,
    ) -> str | None:
        “””Validate and normalize the API base URL.”””

        if url is None:
            return None

        APIClient._validate_url(url)

        parsed = urlparse(url)

        if parsed.query or parsed.fragment:
            raise APIConfigurationError(
                “base_url cannot contain a query or fragment”
            )

        return url.rstrip(“/“) + “/“

    @staticmethod
    def _validate_url(url: str) -> None:
        “””Validate an absolute HTTP or HTTPS URL.”””

        if not isinstance(url, str) or not url.strip():
            raise APIConfigurationError(
                “URL must not be empty”
            )

        parsed = urlparse(url)

        if parsed.scheme.lower() not in ALLOWED_SCHEMES:
            raise APIConfigurationError(
                “Only HTTP and HTTPS URLs are supported”
            )

        if not parsed.hostname:
            raise APIConfigurationError(
                “URL must contain a hostname”
            )

        if parsed.username or parsed.password:
            raise APIConfigurationError(
                “Credentials in URLs are not allowed”
            )

        if any(character.isspace() for character in url):
            raise APIConfigurationError(
                “URL cannot contain unescaped whitespace”
            )

        try:

            port = parsed.port

            if port is not None and not 1 <= port <= 65535:
                raise APIConfigurationError(
                    “URL contains an invalid port”
                )

        except ValueError as exc:

            raise APIConfigurationError(
                “URL contains an invalid port”
            ) from exc

    def _check_allowed_host(self, url: str) -> None:
        “””Enforce the configured host allowlist.”””

        if self.allowed_hosts is None:
            return

        hostname = (
            urlparse(url).hostname or “”
        ).lower().rstrip(“.”)

        if hostname not in self.allowed_hosts:
            raise APIConfigurationError(
                “Endpoint host is not in the configured allowlist”
            )

    def _resolve_url(self, endpoint: str) -> str:
        “””Resolve and validate an API endpoint.”””

        if (
            not isinstance(endpoint, str)
            or not endpoint.strip()
        ):
            raise APIConfigurationError(
                “Endpoint must not be empty”
            )

        parsed = urlparse(endpoint)

        if self.base_url:

            if parsed.scheme or parsed.netloc:
                raise APIConfigurationError(
                    “Absolute endpoint URLs are not allowed “
                    “when base_url is configured”
                )

            url = urljoin(
                self.base_url,
                endpoint.lstrip(“/“),
            )

        else:
            url = endpoint

        self._validate_url(url)
        self._check_allowed_host(url)

        return url

    # ========================================================
    # REQUEST HELPERS
    # ========================================================

    @staticmethod
    def _encode_json(data: Any) -> bytes:
        “””Serialize JSON safely.”””

        try:

            return json.dumps(
                data,
                ensure_ascii=False,
                allow_nan=False,
                separators=(“,”, “:”),
            ).encode(“utf-8”)

        except (TypeError, ValueError) as exc:

            raise APIConfigurationError(
                “Request body cannot be encoded as JSON”
            ) from exc

    @staticmethod
    def _safe_headers(headers: Any) -> dict[str, str]:
        “””Redact sensitive response headers.”””

        if headers is None:
            return {}

        result = {}

        for name, value in headers.items():

            key = str(name)

            if key.lower() in SENSITIVE_HEADERS:
                result[key] = “[REDACTED]”
            else:
                result[key] = str(value)

        return result

    @staticmethod
    def _is_timeout_error(exc: BaseException) -> bool:

        if isinstance(exc, (TimeoutError, socket.timeout)):
            return True

        if isinstance(exc, URLError):

            return APIClient._is_timeout_error(
                exc.reason
            )

        return False

    @staticmethod
    def _map_http_status(status: int) -> APIClientError:

        if status == 401:
            return APIAuthenticationError(
                “API authentication failed”
            )

        if status == 403:
            return APIPermissionError(
                “API permission was denied”
            )

        return APIResponseError(
            f”API request failed with HTTP {status}”
        )

    @staticmethod
    def _extract_status(message: str) -> int | None:
        “””Extract an HTTP status from a shared-client error.”””

        match = re.search(
            r”\b(?:status\s+|HTTP\s+)(\d{3})\b”,
            message,
            re.IGNORECASE,
        )

        if match:
            return int(match.group(1))

        return None

    def _retry_delay(self, attempt: int) -> float:
        “””Return bounded exponential backoff with jitter.”””

        base_delay = min(
            5.0,
            0.25 * (2 ** attempt),
        )

        return min(
            5.0,
            base_delay + random.uniform(
                0,
                min(0.1, base_delay * 0.1),
            ),
        )

    # ========================================================
    # MAIN REQUEST METHOD
    # ========================================================

    def request(
        self,
        method: str,
        endpoint: str,
        *,
        params: Mapping[str, Any] | None = None,
        headers: Mapping[str, str] | None = None,
        json_body: Any = None,
        data: bytes | str | None = None,
        timeout: float | None = None,
        retries: int | None = None,
        retry_non_idempotent: bool = False,
        expected_json: bool = True,
    ) -> APIResponse:
        “””Execute an API request.”””

        if self._closed:
            raise APIRequestError(
                “API client is closed”
            )

        if not isinstance(method, str) or not method.strip():
            raise APIConfigurationError(
                “HTTP method must not be empty”
            )

        method = method.strip().upper()

        request_timeout = (
            self.timeout if timeout is None else timeout
        )

        retry_count = (
            self.retries if retries is None else retries
        )

        if request_timeout <= 0 or retry_count < 0:
            raise APIConfigurationError(
                “Invalid timeout or retry count”
            )

        if not isinstance(retry_non_idempotent, bool):
            raise APIConfigurationError(
                “retry_non_idempotent must be a boolean”
            )

        if not isinstance(expected_json, bool):
            raise APIConfigurationError(
                “expected_json must be a boolean”
            )

        if json_body is not None and data is not None:
            raise APIConfigurationError(
                “Use either json_body or data, not both”
            )

        url = self._resolve_url(endpoint)

        # -—————————————————
        # Query parameters
        # -—————————————————

        if params:

            parsed = urlparse(url)

            query = urlencode(
                params,
                doseq=True,
            )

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

            for name, value in headers.items():

                self._validate_header(name, value)
                request_headers[name] = value

        # -—————————————————
        # Request body
        # -—————————————————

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
                raise APIConfigurationError(
                    “data must be a string or bytes”
                )

        # -—————————————————
        # Shared HTTP client
        # -—————————————————

        if self._shared_client is not None:

            return self._request_with_shared_client(
                method,
                endpoint,
                params=params,
                headers=headers,
                json_body=json_body,
                data=data,
                timeout=float(request_timeout),
                retries=retry_count,
                retry_non_idempotent=retry_non_idempotent,
                expected_json=expected_json,
            )

        # -—————————————————
        # Secure standard-library fallback
        # -—————————————————

        return self._request_with_urllib(
            method,
            url,
            request_headers,
            body,
            timeout=float(request_timeout),
            retries=retry_count,
            retry_non_idempotent=retry_non_idempotent,
            expected_json=expected_json,
        )

    # ========================================================
    # SHARED HTTP CLIENT
    # ========================================================

    def _request_with_shared_client(
        self,
        method: str,
        endpoint: str,
        **kwargs: Any,
    ) -> APIResponse:

        try:

            response = self._shared_client.request(
                method,
                endpoint,
                **kwargs,
            )

        except SharedHttpTimeoutError as exc:

            raise APITimeoutError(
                “API request timed out”
            ) from exc

        except SharedHttpResponseDecodeError as exc:

            raise APIResponseError(
                “API returned an invalid response body”
            ) from exc

        except SharedHttpResponseError as exc:

            status = self._extract_status(str(exc))

            if status is not None:
                raise self._map_http_status(status) from exc

            raise APIResponseError(
                “API request returned an unsuccessful response”
            ) from exc

        except SharedHttpRequestError as exc:

            raise APIRequestError(
                “API transport request failed”
            ) from exc

        except SharedHttpConfigurationError as exc:

            raise APIConfigurationError(
                “API request configuration is invalid”
            ) from exc

        except SharedHttpClientError as exc:

            raise APIRequestError(
                “Shared HTTP client failed”
            ) from exc

        return APIResponse(
            status_code=response.status_code,
            data=response.data,
            headers=dict(response.headers),
            url=response.url,
            method=response.method,
            elapsed_ms=response.elapsed_ms,
        )

    # ========================================================
    # STANDARD-LIBRARY FALLBACK
    # ========================================================

    def _request_with_urllib(
        self,
        method: str,
        url: str,
        headers: dict[str, str],
        body: bytes | None,
        *,
        timeout: float,
        retries: int,
        retry_non_idempotent: bool,
        expected_json: bool,
    ) -> APIResponse:
        “””
        Execute requests using a TLS-verified urllib opener.

        Uses opener.open rather than urlopen so that the
        configured redirect and TLS handlers are enforced.
        “””

        can_retry = (
            method in self.IDEMPOTENT_METHODS
            or retry_non_idempotent
        )

        attempts = (
            retries + 1
            if can_retry
            else 1
        )

        last_error: BaseException | None = None

        for attempt in range(attempts):

            started = time.monotonic()

            request = Request(
                url,
                data=body,
                headers=headers,
                method=method,
            )

            try:

                with self._opener.open(
                    request,
                    timeout=timeout,
                ) as response:

                    status = response.getcode()

                    response_headers = self._safe_headers(
                        response.headers
                    )

                    raw = response.read(
                        self.max_response_bytes + 1
                    )

                    final_url = response.geturl()

                # Validate the final URL as an additional safeguard.
                self._validate_url(final_url)
                self._check_allowed_host(final_url)

                if len(raw) > self.max_response_bytes:
                    raise APIResponseError(
                        “API response exceeds the configured size limit”
                    )

                if not 200 <= status < 300:
                    raise self._map_http_status(status)

                if not raw:

                    parsed_data: Any = None

                elif expected_json:

                    try:

                        parsed_data = json.loads(
                            raw.decode(“utf-8”)
                        )

                    except (
                        UnicodeDecodeError,
                        json.JSONDecodeError,
                    ) as exc:

                        raise APIResponseError(
                            “API response is not valid UTF-8 JSON”
                        ) from exc

                else:

                    parsed_data = raw

                return APIResponse(
                    status_code=status,
                    data=parsed_data,
                    headers=response_headers,
                    url=final_url,
                    method=method,
                    elapsed_ms=round(
                        (time.monotonic() - started) * 1000,
                        2,
                    ),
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

                    delay = self._retry_delay(attempt)

                    if retry_after:

                        try:
                            delay = min(
                                5.0,
                                max(delay, float(retry_after)),
                            )
                        except (ValueError, OverflowError):
                            pass

                    time.sleep(delay)
                    continue

                raise self._map_http_status(exc.code) from exc

            except APIClientError:
                raise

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

                    raise APITimeoutError(
                        “API request timed out”
                    ) from exc

                raise APIRequestError(
                    f”API transport failed: {type(exc).__name__}”
                ) from exc

        raise APIRequestError(
            “API request failed after all retry attempts”
        ) from last_error

    # ========================================================
    # HTTP METHODS
    # ========================================================

    def get(
        self,
        endpoint: str,
        **kwargs: Any,
    ) -> APIResponse:

        return self.request(
            “GET”,
            endpoint,
            **kwargs,
        )

    def post(
        self,
        endpoint: str,
        **kwargs: Any,
    ) -> APIResponse:

        return self.request(
            “POST”,
            endpoint,
            **kwargs,
        )

    def put(
        self,
        endpoint: str,
        **kwargs: Any,
    ) -> APIResponse:

        return self.request(
            “PUT”,
            endpoint,
            **kwargs,
        )

    def patch(
        self,
        endpoint: str,
        **kwargs: Any,
    ) -> APIResponse:

        return self.request(
            “PATCH”,
            endpoint,
            **kwargs,
        )

    def delete(
        self,
        endpoint: str,
        **kwargs: Any,
    ) -> APIResponse:

        return self.request(
            “DELETE”,
            endpoint,
            **kwargs,
        )

    def head(
        self,
        endpoint: str,
        **kwargs: Any,
    ) -> APIResponse:

        return self.request(
            “HEAD”,
            endpoint,
            expected_json=False,
            **kwargs,
        )

    def options(
        self,
        endpoint: str,
        **kwargs: Any,
    ) -> APIResponse:

        return self.request(
            “OPTIONS”,
            endpoint,
            expected_json=False,
            **kwargs,
        )

    # ========================================================
    # LIFECYCLE
    # ========================================================

    def close(self) -> None:
        “””Close the API client.”””

        if self._closed:
            return

        self._closed = True

        if self._shared_client is not None:
            self._shared_client.close()

    def __enter__(self) -> APIClient:

        if self._closed:
            raise APIRequestError(
                “API client is closed”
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


def create_api_client(**kwargs: Any) -> APIClient:
    “””Create a configured MedOrbits API client.”””

    return APIClient(**kwargs)


# ============================================================
# PUBLIC API
# ============================================================


__all__ = [
    “APIClient”,
    “APIResponse”,
    “APIClientError”,
    “APIConfigurationError”,
    “APIAuthenticationError”,
    “APIPermissionError”,
    “APIRequestError”,
    “APIResponseError”,
    “APITimeoutError”,
    “create_api_client”,
    “SHARED_HTTP_CLIENT_AVAILABLE”,
]
