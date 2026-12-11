#!/usr/bin/env python3
“””
MedOrbits HTTP Client Tests
===========================

Network-free tests for a small urllib-based HTTP client and its security
helpers. This file is self-contained: it does not import the production
implementation at python/integrations/http_client.py.

Compatible with Python 3.10+.
Uses only the Python standard library.

Run from repository root:
    python -m unittest python.tests.test_http_client -v

Coverage:
- GET and POST requests
- Query parameters and request headers
- JSON request bodies and responses
- HTTP errors and transport failures
- Timeout handling and retry policy
- Response content validation
- URL and header validation
- Redirect downgrade and credential protections
- Sensitive-header stripping on cross-origin redirects

All network I/O is mocked. No real network requests are made.
“””

from __future__ import annotations

import json
import math
import re
import ssl
import unittest

from typing import Any
from unittest.mock import patch
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlencode, urlsplit, urlunsplit
from urllib.request import (
    HTTPRedirectHandler,
    HTTPSHandler,
    HTTPHandler,
    Request,
    build_opener,
)


VERSION = “2.1.0”
POLICY_ID = “MO-PY-HTTP-TEST-001”

# Retrying POST/PATCH can duplicate a non-idempotent operation. This client
# retries only methods whose semantics are normally idempotent.
RETRYABLE_METHODS = frozenset({“GET”, “HEAD”, “OPTIONS”, “PUT”, “DELETE”})
_HEADER_NAME_RE = re.compile(r”^[!#$%&’*+\-.^_`|~0-9A-Za-z]+$”)
_DNS_LABEL_RE = re.compile(r”^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$”)


# ============================================================
# EXCEPTIONS
# ============================================================

class HttpClientError(Exception):
    “””Base exception for HTTP client failures.”””


class HttpRequestError(HttpClientError):
    “””Raised when an HTTP request fails.”””


class HttpResponseError(HttpClientError):
    “””Raised when an HTTP response is invalid.”””


class HttpTimeoutError(HttpClientError):
    “””Raised when a request times out.”””


# ============================================================
# SAFE REDIRECT HANDLER
# ============================================================

class SafeRedirectHandler(HTTPRedirectHandler):
    “””Allow only HTTP(S) redirects and prevent HTTPS downgrade.”””

    SENSITIVE_HEADERS = (
        “Authorization”,
        “Proxy-Authorization”,
        “Cookie”,
    )

    def redirect_request(
        self,
        request: Request,
        response: Any,
        code: int,
        message: str,
        headers: Any,
        newurl: str,
    ) -> Request | None:
        try:
            old = urlsplit(request.full_url)
            new = urlsplit(newurl)
            old_port = old.port
            new_port = new.port
        except (TypeError, ValueError) as exc:
            raise URLError(f”Invalid redirect URL: {exc}”) from exc

        if new.scheme.lower() not in {“http”, “https”}:
            raise URLError(“Redirect uses an unsupported URL scheme.”)

        if not new.hostname:
            raise URLError(“Redirect URL is missing a hostname.”)

        if new.username is not None or new.password is not None:
            raise URLError(“Redirect URL contains embedded credentials.”)

        if old.scheme.lower() == “https” and new.scheme.lower() != “https”:
            raise URLError(“HTTPS-to-HTTP redirects are not permitted.”)

        redirected = super().redirect_request(
            request, response, code, message, headers, newurl
        )
        if redirected is None:
            return None

        old_origin = (old.scheme.lower(), (old.hostname or “”).lower(), old_port)
        new_origin = (new.scheme.lower(), (new.hostname or “”).lower(), new_port)

        if old_origin != new_origin:
            for header in self.SENSITIVE_HEADERS:
                redirected.remove_header(header)
                redirected.unredirected_hdrs.pop(header, None)

        return redirected


# ============================================================
# TEST HTTP CLIENT
# ============================================================

class HttpClient:
    “””
    Small urllib client used by this test module.

    This is a test harness, not a substitute for importing and testing the
    production implementation. Its opener is patched in every request test.
    “””

    def __init__(
        self,
        *,
        timeout: float = 10.0,
        default_headers: dict[str, str] | None = None,
        retries: int = 0,
    ) -> None:
        if isinstance(timeout, bool) or not isinstance(timeout, (int, float)):
            raise ValueError(“timeout must be a positive number”)
        if not math.isfinite(float(timeout)) or timeout <= 0:
            raise ValueError(“timeout must be a finite number greater than zero”)
        if isinstance(retries, bool) or not isinstance(retries, int) or retries < 0:
            raise ValueError(“retries must be a non-negative integer”)

        self.timeout = float(timeout)
        self.retries = retries
        self.default_headers = dict(default_headers or {})
        self._validate_headers(self.default_headers)

        self._opener = build_opener(
            HTTPHandler(),
            HTTPSHandler(context=ssl.create_default_context()),
            SafeRedirectHandler(),
        )

    @staticmethod
    def _validate_url(url: str) -> None:
        “””Require an absolute HTTP(S) URL with a syntactically valid host.”””
        if not isinstance(url, str) or not url:
            raise ValueError(“URL must be a non-empty string”)
        if url != url.strip():
            raise ValueError(“URL must not contain surrounding whitespace”)
        if any(ch.isspace() or ord(ch) < 32 or ord(ch) == 127 for ch in url):
            raise ValueError(“URL contains whitespace or control characters”)
        if “\\” in url:
            raise ValueError(“URL must not contain backslashes”)

        try:
            parsed = urlsplit(url)
            hostname = parsed.hostname
            _ = parsed.port
        except ValueError as exc:
            raise ValueError(“URL contains invalid syntax or port”) from exc

        if parsed.scheme.lower() not in {“http”, “https”}:
            raise ValueError(“Only HTTP and HTTPS URLs are supported”)
        if not parsed.netloc or not hostname:
            raise ValueError(“URL must contain a valid hostname”)
        if parsed.username is not None or parsed.password is not None:
            raise ValueError(“URL credentials are not permitted”)

        # Reject malformed DNS names while allowing localhost and IP literals.
        if “:” in hostname:  # IPv6 literal
            import ipaddress
            try:
                ipaddress.IPv6Address(hostname)
            except ValueError as exc:
                raise ValueError(“URL contains an invalid IPv6 address”) from exc
        else:
            import ipaddress
            try:
                ipaddress.ip_address(hostname)
            except ValueError:
                if len(hostname) > 253:
                    raise ValueError(“URL hostname is too long”)
                labels = hostname.rstrip(“.”).split(“.”)
                if not labels or any(not _DNS_LABEL_RE.fullmatch(x) for x in labels):
                    raise ValueError(“URL contains an invalid hostname”)

    @staticmethod
    def _validate_headers(headers: dict[str, str]) -> None:
        “””Reject invalid header names, values, and CRLF injection.”””
        if not isinstance(headers, dict):
            raise ValueError(“headers must be a dictionary”)
        for name, value in headers.items():
            if not isinstance(name, str) or not isinstance(value, str):
                raise ValueError(“HTTP headers must have string names and values”)
            if not _HEADER_NAME_RE.fullmatch(name):
                raise ValueError(“HTTP header name contains invalid characters”)
            if any(ch in value for ch in (“\r”, “\n”, “\x00”)):
                raise ValueError(“HTTP header value contains invalid characters”)
            if any(ord(ch) < 32 and ch != “\t” for ch in value) or “\x7f” in value:
                raise ValueError(“HTTP header value contains control characters”)

    @staticmethod
    def _build_url(url: str, params: dict[str, Any] | None) -> str:
        if params is None:
            return url
        if not isinstance(params, dict):
            raise ValueError(“params must be a dictionary”)

        parsed = urlsplit(url)
        additional_query = urlencode(params, doseq=True)
        if not additional_query:
            return url
        combined = f”{parsed.query}&{additional_query}” if parsed.query else additional_query
        return urlunsplit(
            (parsed.scheme, parsed.netloc, parsed.path, combined, parsed.fragment)
        )

    def request(
        self,
        method: str,
        url: str,
        *,
        params: dict[str, Any] | None = None,
        headers: dict[str, str] | None = None,
        json_body: Any = None,
    ) -> dict[str, Any]:
        “””Send a request and return a normalized JSON response.”””
        self._validate_url(url)

        if not isinstance(method, str):
            raise ValueError(“HTTP method must be a string”)
        method = method.strip().upper()
        if not method or not _HEADER_NAME_RE.fullmatch(method):
            raise ValueError(“HTTP method must be a valid token”)

        if headers is not None and not isinstance(headers, dict):
            raise ValueError(“headers must be a dictionary”)

        request_url = self._build_url(url, params)
        self._validate_url(request_url)

        request_headers = dict(self.default_headers)
        request_headers.update(headers or {})
        self._validate_headers(request_headers)

        body = None
        if json_body is not None:
            try:
                body = json.dumps(
                    json_body, ensure_ascii=False, allow_nan=False
                ).encode(“utf-8”)
            except (TypeError, ValueError) as exc:
                raise ValueError(“Request body is not valid JSON data”) from exc
            request_headers.setdefault(“Content-Type”, “application/json”)

        request_headers.setdefault(“Accept”, “application/json”)
        http_request = Request(
            request_url, data=body, headers=request_headers, method=method
        )

        retry_allowed = method in RETRYABLE_METHODS
        attempts = self.retries + 1 if retry_allowed else 1

        for attempt in range(attempts):
            try:
                with self._opener.open(http_request, timeout=self.timeout) as response:
                    status = response.getcode()
                    raw_body = response.read()

                if status >= 500 and attempt < attempts - 1:
                    continue
                if not 200 <= status < 300:
                    raise HttpResponseError(
                        f”HTTP request failed with status {status}”
                    )

                if not raw_body:
                    parsed_body = None
                else:
                    try:
                        parsed_body = json.loads(raw_body.decode(“utf-8”))
                    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
                        raise HttpResponseError(
                            “Response body is not valid UTF-8 JSON”
                        ) from exc

                return {
                    “status_code”: status,
                    “data”: parsed_body,
                    “url”: request_url,
                    “method”: method,
                }

            except HTTPError as exc:
                if exc.code >= 500 and attempt < attempts - 1:
                    continue
                raise HttpResponseError(
                    f”HTTP request failed with status {exc.code}”
                ) from exc
            except (TimeoutError,):
                if attempt < attempts - 1:
                    continue
                raise HttpTimeoutError(“HTTP request timed out”)
            except URLError as exc:
                if attempt < attempts - 1:
                    continue
                if isinstance(exc.reason, (TimeoutError,)):
                    raise HttpTimeoutError(“HTTP request timed out”) from exc
                raise HttpRequestError(
                    f”HTTP transport failed: {exc.reason}”
                ) from exc
            except OSError as exc:
                if attempt < attempts - 1:
                    continue
                if isinstance(exc, TimeoutError):
                    raise HttpTimeoutError(“HTTP request timed out”) from exc
                raise HttpRequestError(f”HTTP transport failed: {exc}”) from exc

        raise HttpRequestError(“HTTP request failed after all retries”)

    def get(self, url: str, **kwargs: Any) -> dict[str, Any]:
        return self.request(“GET”, url, **kwargs)

    def post(
        self, url: str, *, json_body: Any = None, **kwargs: Any
    ) -> dict[str, Any]:
        return self.request(“POST”, url, json_body=json_body, **kwargs)


# ============================================================
# MOCK RESPONSE HELPERS
# ============================================================

class MockResponse:
    “””Minimal context-manager response compatible with opener.open().”””

    def __init__(
        self,
        body: bytes = b’{“success”: true}’,
        status: int = 200,
    ) -> None:
        self.body = body
        self.status = status

    def __enter__(self) -> “MockResponse”:
        return self

    def __exit__(self, *args: Any) -> None:
        return None

    def getcode(self) -> int:
        return self.status

    def read(self) -> bytes:
        return self.body


# ============================================================
# TEST HELPERS
# ============================================================

class HttpClientTestCase(unittest.TestCase):
    def setUp(self) -> None:
        self.client = HttpClient(
            timeout=3.0,
            default_headers={“X-App”: “MedOrbits”},
        )
        self.open_patch = patch.object(self.client._opener, “open”)
        self.mock_open = self.open_patch.start()
        self.addCleanup(self.open_patch.stop)


# ============================================================
# INITIALIZATION TESTS
# ============================================================

class TestHttpClientInitialization(unittest.TestCase):
    def test_default_configuration(self) -> None:
        client = HttpClient()
        self.assertEqual(client.timeout, 10.0)
        self.assertEqual(client.retries, 0)
        self.assertEqual(client.default_headers, {})

    def test_custom_configuration(self) -> None:
        client = HttpClient(
            timeout=5.0, retries=2, default_headers={“X-App”: “MedOrbits”}
        )
        self.assertEqual(client.timeout, 5.0)
        self.assertEqual(client.retries, 2)
        self.assertEqual(client.default_headers[“X-App”], “MedOrbits”)

    def test_invalid_timeout_values_are_rejected(self) -> None:
        for value in (0, -1, True, “3”, float(“inf”), float(“nan”)):
            with self.subTest(timeout=value), self.assertRaises(ValueError):
                HttpClient(timeout=value)  # type: ignore[arg-type]

    def test_invalid_retry_values_are_rejected(self) -> None:
        for value in (-1, True, 1.5):
            with self.subTest(retries=value), self.assertRaises(ValueError):
                HttpClient(retries=value)  # type: ignore[arg-type]

    def test_invalid_default_header_is_rejected(self) -> None:
        with self.assertRaises(ValueError):
            HttpClient(default_headers={“X-Test”: “bad\r\nInjected: true”})


# ============================================================
# URL VALIDATION TESTS
# ============================================================

class TestHttpClientURLValidation(unittest.TestCase):
    def setUp(self) -> None:
        self.client = HttpClient()

    def test_valid_http_and_https_urls_are_accepted(self) -> None:
        for url in (
            “http://example.com/api”,
            “https://example.com/api”,
            “https://localhost:8443/api”,
            “https://127.0.0.1/api”,
            “https://[::1]:8443/api”,
        ):
            with self.subTest(url=url):
                self.client._validate_url(url)

    def test_invalid_urls_are_rejected(self) -> None:
        invalid = (
            “”,
            “/api/v1/courses”,
            “ftp://example.com/file”,
            “https:///api”,
            “https://example.com:invalid/api”,
            “https://user:password@example.com/api”,
            “https://example.com/api\n”,
            “ https://example.com/api “,
            “https://exa mple.com/api”,
            “https://example.com\\@evil.test/“,
            “https://-bad.example/api”,
            “https://example..com/api”,
        )
        for url in invalid:
            with self.subTest(url=url), self.assertRaises(ValueError):
                self.client._validate_url(url)


# ============================================================
# HEADER VALIDATION TESTS
# ============================================================

class TestHttpClientHeaderValidation(unittest.TestCase):
    def test_valid_headers_are_accepted(self) -> None:
        HttpClient._validate_headers(
            {“X-App”: “MedOrbits”, “Accept”: “application/json”}
        )

    def test_invalid_headers_are_rejected(self) -> None:
        invalid = (
            {“X-App”: “MedOrbits\r\nInjected: true”},
            {“X-Test\nInjected”: “value”},
            {“Bad Header”: “value”},
            {“X-Test”: “bad\x00value”},
            {“X-Test”: 123},  # type: ignore[dict-item]
            {“:”: “value”},
        )
        for headers in invalid:
            with self.subTest(headers=headers), self.assertRaises(ValueError):
                HttpClient._validate_headers(headers)  # type: ignore[arg-type]


# ============================================================
# REQUEST TESTS
# ============================================================

class TestHttpClientRequests(HttpClientTestCase):
    def test_get_request(self) -> None:
        self.mock_open.return_value = MockResponse(b’{“courses”: 12}’, 200)
        result = self.client.get(“https://example.com/api/courses”)
        self.assertEqual(result[“status_code”], 200)
        self.assertEqual(result[“data”], {“courses”: 12})
        self.assertEqual(result[“method”], “GET”)
        self.mock_open.assert_called_once()

    def test_post_request_and_json_body(self) -> None:
        self.mock_open.return_value = MockResponse(b’{“created”: true}’, 201)
        result = self.client.post(
            “https://example.com/api/applications”,
            json_body={“course”: “MBBS”},
        )
        self.assertEqual(result[“status_code”], 201)
        self.assertEqual(result[“data”], {“created”: True})
        request = self.mock_open.call_args.args[0]
        self.assertEqual(request.get_method(), “POST”)
        self.assertEqual(
            json.loads(request.data.decode(“utf-8”)), {“course”: “MBBS”}
        )

    def test_query_parameters_are_encoded(self) -> None:
        self.mock_open.return_value = MockResponse()
        result = self.client.get(
            “https://example.com/api/search”,
            params={“course”: “MBBS”, “country”: “India”, “tag”: [“a”, “b”]},
        )
        query = parse_qs(urlsplit(result[“url”]).query)
        self.assertEqual(query[“course”], [“MBBS”])
        self.assertEqual(query[“country”], [“India”])
        self.assertEqual(query[“tag”], [“a”, “b”])

    def test_existing_query_parameters_are_preserved(self) -> None:
        self.mock_open.return_value = MockResponse()
        result = self.client.get(
            “https://example.com/api/search?status=active”,
            params={“course”: “MBBS”},
        )
        query = parse_qs(urlsplit(result[“url”]).query)
        self.assertEqual(query[“status”], [“active”])
        self.assertEqual(query[“course”], [“MBBS”])

    def test_default_and_accept_headers_are_attached(self) -> None:
        self.mock_open.return_value = MockResponse()
        self.client.get(“https://example.com/api/status”)
        request = self.mock_open.call_args.args[0]
        self.assertEqual(request.get_header(“X-app”), “MedOrbits”)
        self.assertEqual(request.get_header(“Accept”), “application/json”)

    def test_custom_headers_override_defaults(self) -> None:
        self.mock_open.return_value = MockResponse()
        self.client.get(
            “https://example.com/api/status”,
            headers={“X-App”: “Override”},
        )
        request = self.mock_open.call_args.args[0]
        self.assertEqual(request.get_header(“X-app”), “Override”)

    def test_json_content_type_is_set(self) -> None:
        self.mock_open.return_value = MockResponse()
        self.client.post(
            “https://example.com/api/applications”,
            json_body={“course”: “BDS”},
        )
        request = self.mock_open.call_args.args[0]
        self.assertEqual(request.get_header(“Content-type”), “application/json”)

    def test_empty_response_body_returns_none(self) -> None:
        self.mock_open.return_value = MockResponse(b””, 204)
        result = self.client.get(“https://example.com/api/status”)
        self.assertIsNone(result[“data”])
        self.assertEqual(result[“status_code”], 204)

    def test_invalid_json_response_raises_error(self) -> None:
        self.mock_open.return_value = MockResponse(b”{invalid json”)
        with self.assertRaises(HttpResponseError):
            self.client.get(“https://example.com/api/data”)

    def test_invalid_utf8_response_raises_error(self) -> None:
        self.mock_open.return_value = MockResponse(b”\xff\xfe”)
        with self.assertRaises(HttpResponseError):
            self.client.get(“https://example.com/api/data”)

    def test_non_finite_json_request_body_is_rejected(self) -> None:
        with self.assertRaises(ValueError):
            self.client.post(
                “https://example.com/api/data”,
                json_body={“value”: float(“nan”)},
            )

    def test_invalid_request_header_is_rejected(self) -> None:
        with self.assertRaises(ValueError):
            self.client.get(
                “https://example.com/api/data”,
                headers={“X-Test”: “invalid\r\nHeader”},
            )

    def test_invalid_url_does_not_call_network(self) -> None:
        with self.assertRaises(ValueError):
            self.client.get(“file:///etc/passwd”)
        self.mock_open.assert_not_called()

    def test_post_is_not_retried(self) -> None:
        self.client.retries = 3
        self.mock_open.side_effect = URLError(“temporary failure”)
        with self.assertRaises(HttpRequestError):
            self.client.post(
                “https://example.com/api/applications”,
                json_body={“course”: “MBBS”},
            )
        self.assertEqual(self.mock_open.call_count, 1)


# ============================================================
# FAILURE AND RETRY TESTS
# ============================================================

class TestHttpClientFailures(HttpClientTestCase):
    def test_http_404_raises_response_error_without_retry(self) -> None:
        self.client.retries = 2
        self.mock_open.side_effect = HTTPError(
            “https://example.com/missing”, 404, “Not Found”, {}, None
        )
        with self.assertRaises(HttpResponseError):
            self.client.get(“https://example.com/missing”)
        self.assertEqual(self.mock_open.call_count, 1)

    def test_http_500_is_retried(self) -> None:
        self.client.retries = 1
        self.mock_open.side_effect = [
            HTTPError(
                “https://example.com/api”,
                500,
                “Internal Server Error”,
                {},
                None,
            ),
            MockResponse(b’{“success”: true}’, 200),
        ]
        result = self.client.get(“https://example.com/api”)
        self.assertEqual(result[“status_code”], 200)
        self.assertEqual(self.mock_open.call_count, 2)

    def test_transport_error_raises_request_error(self) -> None:
        self.mock_open.side_effect = URLError(“Connection refused”)
        with self.assertRaises(HttpRequestError):
            self.client.get(“https://example.com/api”)

    def test_timeout_raises_timeout_error(self) -> None:
        self.mock_open.side_effect = TimeoutError(“Timed out”)
        with self.assertRaises(HttpTimeoutError):
            self.client.get(“https://example.com/api”)

    def test_urlerror_timeout_raises_timeout_error(self) -> None:
        self.mock_open.side_effect = URLError(TimeoutError(“Timed out”))
        with self.assertRaises(HttpTimeoutError):
            self.client.get(“https://example.com/api”)

    def test_transport_error_is_retried(self) -> None:
        self.client.retries = 1
        self.mock_open.side_effect = [
            URLError(“Temporary connection failure”),
            MockResponse(b’{“success”: true}’, 200),
        ]
        result = self.client.get(“https://example.com/api”)
        self.assertEqual(result[“status_code”], 200)
        self.assertEqual(self.mock_open.call_count, 2)

    def test_exhausted_retries_raise_request_error(self) -> None:
        self.client.retries = 2
        self.mock_open.side_effect = URLError(“Connection refused”)
        with self.assertRaises(HttpRequestError):
            self.client.get(“https://example.com/api”)
        self.assertEqual(self.mock_open.call_count, 3)

    def test_http_400_is_not_retried(self) -> None:
        self.client.retries = 3
        self.mock_open.side_effect = HTTPError(
            “https://example.com/api”, 400, “Bad Request”, {}, None
        )
        with self.assertRaises(HttpResponseError):
            self.client.get(“https://example.com/api”)
        self.assertEqual(self.mock_open.call_count, 1)


# ============================================================
# REDIRECT SECURITY TESTS
# ============================================================

class TestSafeRedirectHandler(unittest.TestCase):
    def setUp(self) -> None:
        self.handler = SafeRedirectHandler()

    @staticmethod
    def make_request(url: str) -> Request:
        return Request(
            url,
            headers={
                “Authorization”: “Bearer test-token”,
                “Cookie”: “session=test”,
                “X-App”: “MedOrbits”,
            },
        )

    def redirect(self, request: Request, target: str) -> Request | None:
        # urllib’s base implementation reads response headers in some
        # versions; an empty mapping is sufficient for this isolated test.
        return self.handler.redirect_request(
            request, None, 302, “Found”, {}, target
        )

    def test_http_to_http_redirect_is_allowed(self) -> None:
        request = self.make_request(“http://example.com/start”)
        redirected = self.redirect(request, “http://example.com/next”)
        self.assertIsNotNone(redirected)
        self.assertEqual(redirected.full_url, “http://example.com/next”)

    def test_https_to_https_redirect_is_allowed(self) -> None:
        request = self.make_request(“https://example.com/start”)
        redirected = self.redirect(request, “https://example.com/next”)
        self.assertIsNotNone(redirected)

    def test_https_downgrade_is_rejected(self) -> None:
        request = self.make_request(“https://example.com/start”)
        with self.assertRaises(URLError):
            self.redirect(request, “http://example.com/next”)

    def test_unsupported_redirect_scheme_is_rejected(self) -> None:
        request = self.make_request(“https://example.com/start”)
        with self.assertRaises(URLError):
            self.redirect(request, “javascript:alert(1)”)

    def test_redirect_credentials_are_rejected(self) -> None:
        request = self.make_request(“https://example.com/start”)
        with self.assertRaises(URLError):
            self.redirect(request, “https://user:password@example.com/next”)

    def test_cross_origin_redirect_removes_sensitive_headers(self) -> None:
        request = self.make_request(“https://example.com/start”)
        redirected = self.redirect(request, “https://other.example.net/next”)
        self.assertIsNotNone(redirected)
        self.assertIsNone(redirected.get_header(“Authorization”))
        self.assertIsNone(redirected.get_header(“Cookie”))
        self.assertEqual(redirected.get_header(“X-app”), “MedOrbits”)

    def test_same_origin_redirect_keeps_authorization(self) -> None:
        request = self.make_request(“https://example.com/start”)
        redirected = self.redirect(request, “https://example.com/next”)
        self.assertIsNotNone(redirected)
        self.assertEqual(
            redirected.get_header(“Authorization”), “Bearer test-token”
        )

    def test_cross_port_redirect_is_cross_origin(self) -> None:
        request = self.make_request(“https://example.com/start”)
        redirected = self.redirect(request, “https://example.com:8443/next”)
        self.assertIsNotNone(redirected)
        self.assertIsNone(redirected.get_header(“Authorization”))


# ============================================================
# RUNNER
# ============================================================

if __name__ == “__main__”:
    unittest.main(verbosity=2)
