#!/usr/bin/env python3
“””
MedOrbits Global — API Health & Endpoint Checker
=================================================

Features:
- Check multiple API endpoints.
- Support GET, HEAD, POST, PUT, PATCH and DELETE.
- Validate HTTP status codes.
- Validate JSON response bodies and required fields.
- Measure response time.
- Detect connection failures and timeouts.
- Configure authentication through environment variables.
- Export JSON and CSV reports.
- CI-friendly exit codes.
- Optional API configuration file.

Python: 3.9+
Dependencies: Python standard library only.

Examples:
    python src/python/scripts/check_api.py \
        —base-url https://medorbits.in

    python src/python/scripts/check_api.py \
        —config config/api-health.json

    python src/python/scripts/check_api.py \
        —base-url http://localhost:3000 \
        —endpoint /health \
        —endpoint /api/health

    python src/python/scripts/check_api.py \
        —base-url http://localhost:3000 \
        —endpoint /health \
        —timeout 15

    python src/python/scripts/check_api.py \
        —config config/api-health.json \
        —format json \
        —output reports/api-health.json

Configuration example:
{
    “base_url”: “http://localhost:3000”,
    “timeout”: 10,
    “endpoints”: [
        {
            “name”: “Application health”,
            “path”: “/health”,
            “method”: “GET”,
            “expected_status”: [200],
            “expect_json”: true,
            “required_fields”: [“status”]
        },
        {
            “name”: “API health”,
            “path”: “/api/health”,
            “method”: “GET”,
            “expected_status”: [200]
        }
    ]
}
“””

from __future__ import annotations

import argparse
import csv
import json
import logging
import os
import re
import socket
import ssl
import sys
import time

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional, Sequence
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlsplit
from urllib.request import (
    HTTPRedirectHandler,
    HTTPSHandler,
    Request,
    build_opener,
)


APP_NAME = “MedOrbits API Checker”
VERSION = “1.0.0”

DEFAULT_TIMEOUT = 10
DEFAULT_EXPECTED_STATUS = (200,)
DEFAULT_USER_AGENT = “MedOrbits-API-Health-Checker/1.0”

ALLOWED_METHODS = {
    “GET”,
    “HEAD”,
    “POST”,
    “PUT”,
    “PATCH”,
    “DELETE”,
}

LOGGER = logging.getLogger(“medorbits.api_checker”)


@dataclass
class Endpoint:
    “””API endpoint configuration.”””

    name: str
    url: str
    method: str = “GET”
    expected_status: tuple[int, ...] = DEFAULT_EXPECTED_STATUS
    timeout: int = DEFAULT_TIMEOUT
    expect_json: bool = False
    required_fields: tuple[str, ...] = ()
    headers: Optional[dict[str, str]] = None
    body: Optional[Any] = None
    auth_token_env: Optional[str] = None
    max_response_bytes: int = 2 * 1024 * 1024


@dataclass
class CheckResult:
    “””Result of a single endpoint check.”””

    name: str
    url: str
    method: str
    success: bool
    status_code: Optional[int]
    response_time_ms: Optional[float]
    expected_status: list[int]
    response_bytes: Optional[int]
    content_type: Optional[str]
    json_valid: Optional[bool]
    missing_fields: list[str]
    error: Optional[str]
    checked_at: str


class NoRedirectHandler(HTTPRedirectHandler):
    “””Prevent automatic redirects from hiding endpoint behavior.”””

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


def configure_logging(verbose: bool = False) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format=“%(asctime)s | %(levelname)s | %(message)s”,
        datefmt=“%Y-%m-%d %H:%M:%S”,
    )


def validate_url(url: str) -> str:
    “””Validate an HTTP or HTTPS URL.”””

    if not isinstance(url, str) or not url.strip():
        raise ValueError(“URL cannot be empty.”)

    parsed = urlsplit(url.strip())

    if parsed.scheme not in {“http”, “https”}:
        raise ValueError(“Only HTTP and HTTPS URLs are supported.”)

    if not parsed.hostname:
        raise ValueError(“URL must contain a valid hostname.”)

    if parsed.username or parsed.password:
        raise ValueError(“Credentials must not be embedded in URLs.”)

    try:
        _ = parsed.port
    except ValueError as exc:
        raise ValueError(“URL contains an invalid port.”) from exc

    if parsed.fragment:
        raise ValueError(“URL fragments are not valid API endpoint targets.”)

    return url.strip()


def normalize_endpoint_url(base_url: str, path: str) -> str:
    “””Resolve an endpoint path against its base URL.”””

    if not path:
        raise ValueError(“Endpoint path cannot be empty.”)

    if urlsplit(path).scheme:
        return validate_url(path)

    if not path.startswith(“/“):
        path = “/“ + path

    base = validate_url(base_url)

    return validate_url(urljoin(base.rstrip(“/“) + “/“, path.lstrip(“/“)))


def validate_status_codes(values: Any) -> tuple[int, ...]:
    “””Validate expected HTTP status codes.”””

    if isinstance(values, int):
        values = [values]

    if not isinstance(values, list):
        raise ValueError(“expected_status must be an integer or list.”)

    if not values:
        raise ValueError(“At least one expected status code is required.”)

    codes = []

    for code in values:
        if isinstance(code, bool) or not isinstance(code, int):
            raise ValueError(“HTTP status codes must be integers.”)

        if not 100 <= code <= 599:
            raise ValueError(f”Invalid HTTP status code: {code}”)

        codes.append(code)

    return tuple(dict.fromkeys(codes))


def load_config(path: Path) -> dict:
    “””Load and validate JSON API configuration.”””

    if not path.is_file():
        raise ValueError(f”Configuration file not found: {path}”)

    try:
        with path.open(“r”, encoding=“utf-8”) as handle:
            config = json.load(handle)
    except json.JSONDecodeError as exc:
        raise ValueError(
            f”Invalid JSON configuration: {exc}”
        ) from exc

    if not isinstance(config, dict):
        raise ValueError(“Configuration root must be a JSON object.”)

    endpoints = config.get(“endpoints”)

    if not isinstance(endpoints, list) or not endpoints:
        raise ValueError(“Configuration must contain a non-empty endpoints list.”)

    return config


def parse_endpoint(
    item: dict,
    base_url: str,
    default_timeout: int,
    default_headers: Optional[dict[str, str]] = None,
) -> Endpoint:
    “””Convert a configuration object into an Endpoint.”””

    if not isinstance(item, dict):
        raise ValueError(“Each endpoint must be a JSON object.”)

    name = item.get(“name”) or item.get(“path”)

    if not isinstance(name, str) or not name.strip():
        raise ValueError(“Each endpoint requires a name or path.”)

    path = item.get(“path”)

    if not isinstance(path, str):
        raise ValueError(f”Endpoint ‘{name}’ requires a path.”)

    method = str(item.get(“method”, “GET”)).upper()

    if method not in ALLOWED_METHODS:
        raise ValueError(f”Unsupported HTTP method: {method}”)

    timeout = item.get(“timeout”, default_timeout)

    if isinstance(timeout, bool) or not isinstance(timeout, int) or timeout < 1:
        raise ValueError(f”Invalid timeout for endpoint ‘{name}’.”)

    required_fields = item.get(“required_fields”, [])

    if not isinstance(required_fields, list) or not all(
        isinstance(field, str) and field
        for field in required_fields
    ):
        raise ValueError(
            f”required_fields must be a list of non-empty strings: {name}”
        )

    headers = dict(default_headers or {})

    endpoint_headers = item.get(“headers”, {})

    if not isinstance(endpoint_headers, dict):
        raise ValueError(f”headers must be an object: {name}”)

    for key, value in endpoint_headers.items():
        if not isinstance(key, str) or not isinstance(value, str):
            raise ValueError(f”Invalid header in endpoint: {name}”)
        headers[key] = value

    expected_status = validate_status_codes(
        item.get(“expected_status”, [200])
    )

    max_response_bytes = item.get(
        “max_response_bytes”,
        2 * 1024 * 1024,
    )

    if (
        isinstance(max_response_bytes, bool)
        or not isinstance(max_response_bytes, int)
        or max_response_bytes < 1
    ):
        raise ValueError(f”Invalid response size limit: {name}”)

    expect_json = item.get(“expect_json”, False)

    if not isinstance(expect_json, bool):
        raise ValueError(f”expect_json must be boolean: {name}”)

    body = item.get(“body”)

    return Endpoint(
        name=name.strip(),
        url=normalize_endpoint_url(base_url, path),
        method=method,
        expected_status=expected_status,
        timeout=timeout,
        expect_json=expect_json,
        required_fields=tuple(required_fields),
        headers=headers,
        body=body,
        auth_token_env=item.get(“auth_token_env”),
        max_response_bytes=max_response_bytes,
    )


def prepare_headers(endpoint: Endpoint) -> dict[str, str]:
    “””Prepare headers and resolve optional bearer-token environment variable.”””

    headers = dict(endpoint.headers or {})

    headers.setdefault(“User-Agent”, DEFAULT_USER_AGENT)
    headers.setdefault(“Accept”, “application/json, */*”)

    if endpoint.auth_token_env:
        token = os.environ.get(endpoint.auth_token_env)

        if not token:
            raise ValueError(
                f”Required environment variable is missing: “
                f”{endpoint.auth_token_env}”
            )

        headers[“Authorization”] = f”Bearer {token}”

    return headers


def build_request(endpoint: Endpoint) -> Request:
    “””Build an HTTP request.”””

    headers = prepare_headers(endpoint)

    body_bytes = None

    if endpoint.body is not None:
        body_bytes = json.dumps(
            endpoint.body,
            ensure_ascii=False,
        ).encode(“utf-8”)

        headers.setdefault(“Content-Type”, “application/json”)

    return Request(
        endpoint.url,
        data=body_bytes,
        headers=headers,
        method=endpoint.method,
    )


def extract_missing_fields(
    payload: Any,
    required_fields: Sequence[str],
) -> list[str]:
    “””Check required top-level or dotted JSON fields.”””

    missing = []

    for field in required_fields:
        current = payload

        for segment in field.split(“.”):
            if isinstance(current, dict) and segment in current:
                current = current[segment]
            else:
                current = None
                break

        if current is None:
            missing.append(field)

    return missing


def make_opener():
    “””Build a request opener with normal TLS certificate validation.”””

    context = ssl.create_default_context()

    return build_opener(
        NoRedirectHandler(),
        HTTPSHandler(context=context),
    )


def check_endpoint(
    endpoint: Endpoint,
    opener=None,
) -> CheckResult:
    “””Execute a single endpoint check.”””

    checked_at = datetime.now(timezone.utc).isoformat()

    status_code = None
    response_time_ms = None
    response_bytes = None
    content_type = None
    json_valid = None
    missing_fields: list[str] = []
    error = None

    try:
        request = build_request(endpoint)

        client = opener or make_opener()

        start = time.perf_counter()

        try:
            response = client.open(
                request,
                timeout=endpoint.timeout,
            )
        except HTTPError as exc:
            # HTTPError is also a response; preserve its status and body.
            response = exc

        response_time_ms = round(
            (time.perf_counter() - start) * 1000,
            2,
        )

        with response:
            status_code = response.getcode()
            content_type = response.headers.get(“Content-Type”)

            body = response.read(endpoint.max_response_bytes + 1)

        if len(body) > endpoint.max_response_bytes:
            raise ValueError(
                f”Response exceeds configured limit of “
                f”{endpoint.max_response_bytes} bytes.”
            )

        response_bytes = len(body)

        if status_code not in endpoint.expected_status:
            error = (
                f”Unexpected HTTP status {status_code}; “
                f”expected {list(endpoint.expected_status)}.”
            )

        if endpoint.method != “HEAD” and (
            endpoint.expect_json or endpoint.required_fields
        ):
            try:
                payload = json.loads(body.decode(“utf-8”))
                json_valid = True

                missing_fields = extract_missing_fields(
                    payload,
                    endpoint.required_fields,
                )

                if missing_fields and error is None:
                    error = (
                        “Missing required JSON fields: “
                        + “, “.join(missing_fields)
                    )

            except (UnicodeDecodeError, json.JSONDecodeError):
                json_valid = False

                if error is None:
                    error = “Response is not valid UTF-8 JSON.”

    except HTTPError as exc:
        status_code = exc.code
        error = f”HTTP error: {exc.code} {exc.reason}”

    except (URLError, TimeoutError, socket.timeout) as exc:
        reason = getattr(exc, “reason”, exc)
        error = f”Connection error: {reason}”

    except (ValueError, OSError, ssl.SSLError) as exc:
        error = str(exc)

    except Exception as exc:
        LOGGER.exception(“Unexpected endpoint check failure: %s”, endpoint.name)
        error = f”Unexpected error: {type(exc).__name__}: {exc}”

    success = (
        error is None
        and status_code in endpoint.expected_status
        and not missing_fields
        and json_valid is not False
    )

    return CheckResult(
        name=endpoint.name,
        url=endpoint.url,
        method=endpoint.method,
        success=success,
        status_code=status_code,
        response_time_ms=response_time_ms,
        expected_status=list(endpoint.expected_status),
        response_bytes=response_bytes,
        content_type=content_type,
        json_valid=json_valid,
        missing_fields=missing_fields,
        error=error,
        checked_at=checked_at,
    )


def export_json(
    results: Sequence[CheckResult],
    output: Path,
) -> None:
    “””Write JSON report atomically.”””

    report = {
        “application”: APP_NAME,
        “version”: VERSION,
        “generated_at”: datetime.now(timezone.utc).isoformat(),
        “total”: len(results),
        “passed”: sum(result.success for result in results),
        “failed”: sum(not result.success for result in results),
        “results”: [asdict(result) for result in results],
    }

    write_atomic(
        output,
        json.dumps(report, indent=2, ensure_ascii=False) + “\n”,
    )


def export_csv(
    results: Sequence[CheckResult],
    output: Path,
) -> None:
    “””Write CSV report atomically.”””

    fields = [
        “name”,
        “url”,
        “method”,
        “success”,
        “status_code”,
        “response_time_ms”,
        “expected_status”,
        “response_bytes”,
        “content_type”,
        “json_valid”,
        “missing_fields”,
        “error”,
        “checked_at”,
    ]

    output.parent.mkdir(parents=True, exist_ok=True)

    temporary = output.with_name(output.name + “.tmp”)

    try:
        with temporary.open(
            “w”,
            newline=“”,
            encoding=“utf-8”,
        ) as handle:
            writer = csv.DictWriter(handle, fieldnames=fields)
            writer.writeheader()

            for result in results:
                row = asdict(result)
                row[“expected_status”] = json.dumps(
                    row[“expected_status”]
                )
                row[“missing_fields”] = json.dumps(
                    row[“missing_fields”]
                )
                writer.writerow(row)

        os.replace(temporary, output)

    finally:
        temporary.unlink(missing_ok=True)


def write_atomic(path: Path, content: str) -> None:
    “””Write a text report using an atomic replacement.”””

    path.parent.mkdir(parents=True, exist_ok=True)

    temporary = path.with_name(path.name + “.tmp”)

    try:
        with temporary.open(“w”, encoding=“utf-8”) as handle:
            handle.write(content)

        os.replace(temporary, path)

    finally:
        temporary.unlink(missing_ok=True)


def print_results(results: Sequence[CheckResult]) -> None:
    “””Print a readable endpoint report.”””

    print(“\n” + “=“ * 76)
    print(f”{APP_NAME} v{VERSION}”)
    print(“=“ * 76)

    for result in results:
        status = “PASS” if result.success else “FAIL”

        response_time = (
            f”{result.response_time_ms:.2f} ms”
            if result.response_time_ms is not None
            else “N/A”
        )

        http_status = (
            str(result.status_code)
            if result.status_code is not None
            else “N/A”
        )

        print(f”\n[{status}] {result.name}”)
        print(f”  Method:       {result.method}”)
        print(f”  URL:          {result.url}”)
        print(f”  HTTP status:  {http_status}”)
        print(f”  Response:     {response_time}”)

        if result.json_valid is not None:
            print(f”  JSON valid:   {result.json_valid}”)

        if result.missing_fields:
            print(
                “  Missing:      “
                + “, “.join(result.missing_fields)
            )

        if result.error:
            print(f”  Error:        {result.error}”)

    passed = sum(result.success for result in results)
    failed = len(results) - passed

    print(“\n” + “-“ * 76)
    print(f”Total: {len(results)} | Passed: {passed} | Failed: {failed}”)
    print(“-“ * 76)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=“Check MedOrbits API endpoint availability and health.”,
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—config”,
        type=Path,
        help=“Path to JSON endpoint configuration.”,
    )

    parser.add_argument(
        “—base-url”,
        help=“Base API URL.”,
    )

    parser.add_argument(
        “—endpoint”,
        action=“append”,
        dest=“endpoints”,
        help=“Endpoint path. Can be supplied multiple times.”,
    )

    parser.add_argument(
        “—timeout”,
        type=int,
        default=DEFAULT_TIMEOUT,
        help=“Request timeout in seconds.”,
    )

    parser.add_argument(
        “—format”,
        choices=(“console”, “json”, “csv”),
        default=“console”,
        help=“Report output format.”,
    )

    parser.add_argument(
        “—output”,
        type=Path,
        help=“Report output path for JSON or CSV.”,
    )

    parser.add_argument(
        “—verbose”,
        action=“store_true”,
        help=“Enable debug logging.”,
    )

    return parser


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    configure_logging(args.verbose)

    try:
        if args.timeout < 1:
            raise ValueError(“—timeout must be at least 1 second.”)

        if args.config:
            config = load_config(args.config)

            base_url = args.base_url or config.get(“base_url”)

            if not isinstance(base_url, str) or not base_url.strip():
                raise ValueError(
                    “Provide base_url in configuration or —base-url.”
                )

            default_timeout = config.get(“timeout”, args.timeout)

            if (
                isinstance(default_timeout, bool)
                or not isinstance(default_timeout, int)
                or default_timeout < 1
            ):
                raise ValueError(“Configuration timeout must be positive.”)

            configured_endpoints = config[“endpoints”]

        else:
            base_url = args.base_url

            if not base_url:
                raise ValueError(
                    “Provide —base-url or —config.”
                )

            paths = args.endpoints or [“/health”]

            configured_endpoints = [
                {“name”: path, “path”: path}
                for path in paths
            ]

            default_timeout = args.timeout

        validate_url(base_url)

        default_headers = {}

        if args.config:
            configured_headers = config.get(“headers”, {})

            if not isinstance(configured_headers, dict):
                raise ValueError(“Configuration headers must be an object.”)

            for key, value in configured_headers.items():
                if not isinstance(key, str) or not isinstance(value, str):
                    raise ValueError(“Invalid default header configuration.”)
                default_headers[key] = value

        endpoints = [
            parse_endpoint(
                item=item,
                base_url=base_url,
                default_timeout=default_timeout,
                default_headers=default_headers,
            )
            for item in configured_endpoints
        ]

        if not endpoints:
            raise ValueError(“No endpoints were configured.”)

        LOGGER.info(“Checking %d API endpoint(s).”, len(endpoints))

        opener = make_opener()

        results = [
            check_endpoint(endpoint, opener=opener)
            for endpoint in endpoints
        ]

        print_results(results)

        if args.output:
            if args.format == “json”:
                export_json(results, args.output)
            elif args.format == “csv”:
                export_csv(results, args.output)
            else:
                raise ValueError(
                    “—output requires —format json or —format csv.”
                )

            LOGGER.info(“Report saved: %s”, args.output)

        elif args.format != “console”:
            raise ValueError(
                “—format json or csv requires —output.”
            )

        return 0 if all(result.success for result in results) else 1

    except (ValueError, OSError) as exc:
        LOGGER.error(“%s”, exc)
        return 2

    except KeyboardInterrupt:
        LOGGER.warning(“API checks interrupted.”)
        return 130


if __name__ == “__main__”:
    sys.exit(main())
