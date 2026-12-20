#!/usr/bin/env python3
#
# MEDORBITS - Post-Deployment Verification
# ========================================
#
# Verifies:
#   1. Application availability
#   2. Health endpoint
#   3. Critical application endpoints
#   4. Response time
#   5. Optional MySQL database health
#   6. Deployment metadata
#
# Security:
#   - Uses a configured urllib opener, not urlopen().
#   - Uses certificate-verified HTTPS.
#   - Rejects cross-origin redirects.
#   - Rejects HTTPS-to-HTTP redirects.
#   - Rejects malformed URLs and embedded credentials.
#   - Restricts endpoints to application-relative paths.
#   - Rejects endpoint path traversal and encoded separators.
#   - Limits HTTP response body size.
#   - Does not include database credentials in reports.
#   - Never modifies application source files.
#   - Writes reports atomically.
#
# Python: 3.10+
#
# Usage:
#   python scripts/post-deploy.py
#   python scripts/post-deploy.py —url https://medorbits.in
#   python scripts/post-deploy.py —url https://medorbits.in —strict
#   python scripts/post-deploy.py —url https://medorbits.in —skip-database
#   python scripts/post-deploy.py —url https://medorbits.in —report deployment-report.json
#
# Environment:
#   APP_URL
#   HEALTH_ENDPOINT
#   POST_DEPLOY_ENDPOINTS
#   DEPLOYMENT_ID
#   GIT_COMMIT
#   DB_HOST
#   DB_PORT
#   DB_USER
#   DB_PASSWORD
#   DB_NAME
#
# Exit codes:
#   0 = Verification successful
#   1 = Verification failed or strict-mode warning
#   2 = Invalid configuration or execution error
#

from __future__ import annotations

import argparse
import json
import math
import os
import platform
import re
import ssl
import sys
import tempfile
import time

from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import (
    unquote,
    urljoin,
    urlsplit,
    urlunsplit,
)
from urllib.request import (
    HTTPRedirectHandler,
    HTTPSHandler,
    HTTPHandler,
    Request,
    build_opener,
)


APP_NAME = “MEDORBITS”
VERSION = “2.1.0”
POLICY_ID = “MO-DEPLOY-VERIFY-002”

DEFAULT_TIMEOUT = 15
DEFAULT_RESPONSE_LIMIT = 5.0
MAX_RESPONSE_BYTES = 1024 * 1024

DEFAULT_ENDPOINTS = [
    “/“,
    “/health”,
    “/api/health”,
]

HTTP_USER_AGENT = “MEDORBITS-PostDeployVerifier/2.1”

UNHEALTHY_STATUSES = {
    “unhealthy”,
    “error”,
    “failed”,
    “fail”,
}

MAX_METADATA_LENGTH = 200


# ============================================================
# EXCEPTIONS
# ============================================================

class VerificationError(Exception):
    “””Base exception for deployment verification.”””


class InvalidTargetError(VerificationError):
    “””Raised when an application URL or endpoint is invalid.”””


class UnsafeRedirectError(VerificationError):
    “””Raised when a redirect violates the configured policy.”””


# ============================================================
# GENERAL HELPERS
# ============================================================

def utc_now() -> datetime:
    “””Return the current UTC time using Python 3.10-compatible APIs.”””

    return datetime.now(timezone.utc)


def validate_percent_encoding(value: str, label: str) -> None:
    “””Reject malformed percent-encoding sequences.”””

    if re.search(r”%(?![0-9a-fA-F]{2})”, value):
        raise InvalidTargetError(
            f”{label} contains malformed percent encoding.”
        )


def reject_path_traversal(path: str, label: str) -> None:
    “””
    Reject dot-segment traversal, encoded separators and backslashes.

    Repeated decoding helps detect common double-encoded traversal
    attempts before the URL is passed to urllib.
    “””

    current = path

    for _ in range(3):
        validate_percent_encoding(current, label)

        if “\\” in current:
            raise InvalidTargetError(
                f”{label} must not contain backslashes.”
            )

        if re.search(r”%(?:2f|5c)”, current, re.IGNORECASE):
            raise InvalidTargetError(
                f”{label} must not contain encoded path separators.”
            )

        segments = current.split(“/“)

        if any(segment in {“.”, “..”} for segment in segments):
            raise InvalidTargetError(
                f”{label} must not contain path traversal segments.”
            )

        decoded = unquote(current)

        if decoded == current:
            break

        current = decoded

    if “\\” in current or any(
        segment in {“.”, “..”}
        for segment in current.split(“/“)
    ):
        raise InvalidTargetError(
            f”{label} contains an unsafe encoded path.”
        )


# ============================================================
# URL VALIDATION
# ============================================================

def validate_application_url(value: str) -> str:
    “””Validate and normalize the application base URL.”””

    if not isinstance(value, str) or not value.strip():
        raise InvalidTargetError(
            “Application URL must be a non-empty string.”
        )

    value = value.strip()

    if any(
        character.isspace() or ord(character) < 32
        for character in value
    ):
        raise InvalidTargetError(
            “Application URL contains whitespace or control characters.”
        )

    if “?” in value or “#” in value:
        raise InvalidTargetError(
            “Application base URL must not contain a query or fragment.”
        )

    try:
        parsed = urlsplit(value)
        hostname = parsed.hostname
        port = parsed.port

    except ValueError as exc:
        raise InvalidTargetError(
            f”Invalid application URL: {exc}”
        ) from exc

    scheme = parsed.scheme.lower()

    if scheme not in {“http”, “https”}:
        raise InvalidTargetError(
            “Application URL must use HTTP or HTTPS.”
        )

    if not parsed.netloc or not hostname:
        raise InvalidTargetError(
            “Application URL must contain a valid hostname.”
        )

    if parsed.username is not None or parsed.password is not None:
        raise InvalidTargetError(
            “Application URL must not contain embedded credentials.”
        )

    if port is not None and not 1 <= port <= 65535:
        raise InvalidTargetError(
            “Application URL contains an invalid port.”
        )

    if “%” in parsed.netloc:
        raise InvalidTargetError(
            “Application hostname must not contain percent encoding.”
        )

    try:
        hostname.encode(“idna”)
    except UnicodeError as exc:
        raise InvalidTargetError(
            “Application URL contains an invalid hostname.”
        ) from exc

    if not parsed.path.startswith(“/“) and parsed.path:
        raise InvalidTargetError(
            “Application URL contains an invalid path.”
        )

    reject_path_traversal(
        parsed.path,
        “Application URL path”,
    )

    normalized_path = parsed.path.rstrip(“/“) + “/“

    normalized = urlunsplit(
        (
            scheme,
            parsed.netloc,
            normalized_path,
            “”,
            “”,
        )
    )

    return normalized


def validate_endpoint(endpoint: str) -> str:
    “””Accept only safe application-relative endpoint paths.”””

    if not isinstance(endpoint, str) or not endpoint.strip():
        raise InvalidTargetError(
            “Endpoint must be a non-empty string.”
        )

    endpoint = endpoint.strip()

    if any(
        character.isspace() or ord(character) < 32
        for character in endpoint
    ):
        raise InvalidTargetError(
            “Endpoint contains whitespace or control characters.”
        )

    try:
        parsed = urlsplit(endpoint)

    except ValueError as exc:
        raise InvalidTargetError(
            f”Invalid endpoint: {exc}”
        ) from exc

    if parsed.scheme or parsed.netloc:
        raise InvalidTargetError(
            “Absolute URLs and external endpoint hosts are not permitted.”
        )

    if endpoint.startswith(“//“):
        raise InvalidTargetError(
            “Protocol-relative endpoints are not permitted.”
        )

    if parsed.fragment:
        raise InvalidTargetError(
            “Endpoint fragments are not permitted.”
        )

    if not parsed.path:
        raise InvalidTargetError(
            “Endpoint must contain a path.”
        )

    reject_path_traversal(
        parsed.path,
        “Endpoint path”,
    )

    # Return a relative path so urljoin keeps the configured base path.
    return parsed.path.lstrip(“/“) + (
        f”?{parsed.query}” if parsed.query else “”
    )


def origin_tuple(url: str) -> tuple[str, str, int]:
    “””Return normalized scheme, hostname and effective port.”””

    try:
        parsed = urlsplit(url)
        scheme = parsed.scheme.lower()
        hostname = (parsed.hostname or “”).lower()
        port = parsed.port

    except ValueError as exc:
        raise InvalidTargetError(
            “URL contains an invalid origin or port.”
        ) from exc

    effective_port = port or (
        443 if scheme == “https” else 80
    )

    return scheme, hostname, effective_port


# ============================================================
# SAFE REDIRECT HANDLER
# ============================================================

class SameOriginRedirectHandler(HTTPRedirectHandler):
    “””
    Restrict redirects to the configured application origin.

    This prevents a health check from silently following a redirect
    to an unrelated host or service.
    “””

    def __init__(self, base_url: str) -> None:
        super().__init__()
        self.allowed_origin = origin_tuple(base_url)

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
            old_url = urlsplit(request.full_url)
            new_url_parts = urlsplit(newurl)

            old_origin = origin_tuple(request.full_url)

            if (
                not new_url_parts.scheme
                or not new_url_parts.hostname
                or new_url_parts.username is not None
                or new_url_parts.password is not None
            ):
                raise UnsafeRedirectError(
                    “Redirect URL is invalid or contains credentials.”
                )

            new_origin = origin_tuple(newurl)

        except (ValueError, InvalidTargetError) as exc:
            raise URLError(
                f”Invalid redirect destination: {exc}”
            ) from exc

        if new_origin != self.allowed_origin:
            raise URLError(
                “Cross-origin redirects are not permitted.”
            )

        if (
            old_url.scheme.lower() == “https”
            and new_url_parts.scheme.lower() != “https”
        ):
            raise URLError(
                “HTTPS-to-HTTP redirects are not permitted.”
            )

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

        # Defensive credential removal if the origin ever differs.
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


# ============================================================
# HTTP TRANSPORT
# ============================================================

def build_safe_opener(base_url: str):
    “””Build an opener with verified TLS and controlled redirects.”””

    return build_opener(
        HTTPHandler(),
        HTTPSHandler(
            context=ssl.create_default_context()
        ),
        SameOriginRedirectHandler(base_url),
    )


def read_limited_response(
    response: Any,
    maximum_bytes: int = MAX_RESPONSE_BYTES,
) -> str:
    “””Read a bounded response body and decode it safely.”””

    raw_body = response.read(maximum_bytes + 1)

    if len(raw_body) > maximum_bytes:
        raise VerificationError(
            f”Response exceeded the {maximum_bytes}-byte limit.”
        )

    return raw_body.decode(
        “utf-8”,
        errors=“replace”,
    )


# ============================================================
# POST-DEPLOY VERIFIER
# ============================================================

class PostDeployVerifier:

    def __init__(
        self,
        base_url: str,
        timeout: int = DEFAULT_TIMEOUT,
        strict: bool = False,
        skip_database: bool = False,
    ) -> None:

        self.base_url = validate_application_url(
            base_url
        )

        if timeout <= 0:
            raise ValueError(
                “Timeout must be greater than zero.”
            )

        if timeout > 300:
            raise ValueError(
                “Timeout cannot exceed 300 seconds.”
            )

        self.timeout = timeout
        self.strict = strict
        self.skip_database = skip_database

        self.results: list[dict[str, Any]] = []
        self.started_at = time.time()

        self.opener = build_safe_opener(
            self.base_url
        )

    # ———————————————————
    # RESULTS
    # ———————————————————

    def add_result(
        self,
        name: str,
        status: str,
        message: str,
        duration: float = 0.0,
        details: dict[str, Any] | None = None,
    ) -> None:

        result: dict[str, Any] = {
            “name”: name,
            “status”: status,
            “message”: message,
            “duration_seconds”: round(duration, 3),
            “timestamp”: utc_now().isoformat(),
        }

        if details:
            result[“details”] = details

        self.results.append(result)

        symbol = {
            “PASS”: “[PASS]”,
            “FAIL”: “[FAIL]”,
            “WARN”: “[WARN]”,
            “SKIP”: “[SKIP]”,
        }.get(status, “[INFO]”)

        print(f”{symbol} {name}: {message}”)

    # ———————————————————
    # HTTP REQUEST
    # ———————————————————

    def request(
        self,
        endpoint: str,
        expected_status: tuple[int, ...] = (200,),
    ) -> tuple[bool, int | None, float, str]:

        try:
            safe_endpoint = validate_endpoint(
                endpoint
            )

            url = urljoin(
                self.base_url,
                safe_endpoint,
            )

            if origin_tuple(url) != origin_tuple(self.base_url):
                raise InvalidTargetError(
                    “Endpoint resolved outside the application origin.”
                )

        except InvalidTargetError as exc:
            return (
                False,
                None,
                0.0,
                str(exc),
            )

        http_request = Request(
            url,
            headers={
                “User-Agent”: HTTP_USER_AGENT,
                “Accept”: “application/json, text/html, */*”,
                “Connection”: “close”,
            },
            method=“GET”,
        )

        start = time.perf_counter()

        try:
            with self.opener.open(
                http_request,
                timeout=self.timeout,
            ) as response:

                elapsed = time.perf_counter() - start
                status_code = int(response.status)

                body = read_limited_response(
                    response
                )

                return (
                    status_code in expected_status,
                    status_code,
                    elapsed,
                    body,
                )

        except HTTPError as exc:
            elapsed = time.perf_counter() - start

            try:
                status_code = int(exc.code)
                reason = str(exc.reason)[:200]
            finally:
                exc.close()

            return (
                status_code in expected_status,
                status_code,
                elapsed,
                f”HTTP {status_code}: {reason}”,
            )

        except (
            URLError,
            TimeoutError,
            OSError,
            VerificationError,
        ) as exc:

            elapsed = time.perf_counter() - start

            if isinstance(exc, URLError):
                reason = exc.reason

                if isinstance(reason, (str, TimeoutError, OSError)):
                    message = str(reason)
                else:
                    message = “Network request failed.”
            else:
                message = str(exc)

            return (
                False,
                None,
                elapsed,
                message[:500],
            )

    # ———————————————————
    # CONFIGURATION
    # ———————————————————

    def check_configuration(self) -> bool:

        try:
            validate_application_url(
                self.base_url
            )

        except InvalidTargetError as exc:
            self.add_result(
                “Configuration”,
                “FAIL”,
                str(exc),
            )
            return False

        parsed = urlsplit(self.base_url)

        self.add_result(
            “Configuration”,
            “PASS”,
            f”Application URL configured: {self.base_url}”,
            details={
                “scheme”: parsed.scheme,
                “hostname”: parsed.hostname,
            },
        )

        return True

    # ———————————————————
    # HEALTH CHECK
    # ———————————————————

    def check_health(
        self,
        endpoint: str,
    ) -> bool:

        success, status_code, elapsed, body = self.request(
            endpoint
        )

        details: dict[str, Any] = {
            “http_status”: status_code,
            “endpoint”: endpoint,
        }

        if not success:
            self.add_result(
                “Application health”,
                “FAIL”,
                (
                    f”Health endpoint failed. “
                    f”HTTP status: {status_code}; {body[:250]}”
                ),
                elapsed,
                details,
            )
            return False

        try:
            payload = json.loads(body)

        except json.JSONDecodeError:
            payload = None

        if isinstance(payload, dict):
            health_status = str(
                payload.get(“status”, “”)
            ).strip().lower()

            details[“response_type”] = “json”

            if health_status:
                details[“reported_status”] = health_status

            if health_status in UNHEALTHY_STATUSES:
                self.add_result(
                    “Application health”,
                    “FAIL”,
                    (
                        “Health endpoint reports an unhealthy “
                        f”status: {health_status}”
                    ),
                    elapsed,
                    details,
                )
                return False

        else:
            details[“response_type”] = “non-json”

        self.add_result(
            “Application health”,
            “PASS”,
            f”Health endpoint returned HTTP {status_code}.”,
            elapsed,
            details,
        )

        return True

    # ———————————————————
    # CRITICAL ENDPOINTS
    # ———————————————————

    def check_endpoints(
        self,
        endpoints: list[str],
        health_endpoint: str,
    ) -> None:

        normalized_health = validate_endpoint(
            health_endpoint
        )

        for endpoint in endpoints:

            normalized_endpoint = validate_endpoint(
                endpoint
            )

            if normalized_endpoint == normalized_health:
                continue

            success, status_code, elapsed, message = self.request(
                endpoint
            )

            if success:
                self.add_result(
                    f”Endpoint {endpoint}”,
                    “PASS”,
                    f”HTTP {status_code}”,
                    elapsed,
                )

            else:
                self.add_result(
                    f”Endpoint {endpoint}”,
                    “FAIL”,
                    (
                        f”HTTP {status_code}; “
                        f”{message[:200]}”
                    ),
                    elapsed,
                )

    # ———————————————————
    # RESPONSE TIME
    # ———————————————————

    def check_response_time(
        self,
        health_endpoint: str,
        threshold: float,
    ) -> None:

        success, status_code, elapsed, _ = self.request(
            health_endpoint
        )

        if not success:
            self.add_result(
                “Response time”,
                “FAIL”,
                (
                    “Unable to measure response time because “
                    “the health check failed.”
                ),
                elapsed,
                {
                    “http_status”: status_code,
                },
            )
            return

        if elapsed <= threshold:
            self.add_result(
                “Response time”,
                “PASS”,
                (
                    f”{elapsed:.3f}s “
                    f”(threshold: {threshold:.3f}s)”
                ),
                elapsed,
            )

        else:
            self.add_result(
                “Response time”,
                “FAIL” if self.strict else “WARN”,
                (
                    f”{elapsed:.3f}s exceeds “
                    f”{threshold:.3f}s threshold.”
                ),
                elapsed,
            )

    # ———————————————————
    # DATABASE
    # ———————————————————

    def check_database(self) -> None:

        if self.skip_database:
            self.add_result(
                “Database”,
                “SKIP”,
                “Database verification disabled.”,
            )
            return

        host = os.getenv(“DB_HOST”)
        user = os.getenv(“DB_USER”)
        password = os.getenv(“DB_PASSWORD”)
        database = os.getenv(“DB_NAME”)
        port_value = os.getenv(“DB_PORT”, “3306”)

        if not all((host, user, password, database)):
            self.add_result(
                “Database”,
                “WARN”,
                (
                    “Database credentials are incomplete; “
                    “connection test skipped.”
                ),
            )
            return

        try:
            port = int(port_value)

            if not 1 <= port <= 65535:
                raise ValueError(
                    “DB_PORT must be between 1 and 65535.”
                )

        except ValueError:
            self.add_result(
                “Database”,
                “FAIL”,
                “DB_PORT must be a valid TCP port.”,
            )
            return

        connection = None
        cursor = None
        started = time.perf_counter()

        try:
            import mysql.connector

            connection = mysql.connector.connect(
                host=host,
                port=port,
                user=user,
                password=password,
                database=database,
                connection_timeout=self.timeout,
            )

            cursor = connection.cursor()
            cursor.execute(“SELECT 1”)
            row = cursor.fetchone()

            elapsed = time.perf_counter() - started

            if row and row[0] == 1:
                self.add_result(
                    “Database”,
                    “PASS”,
                    “MySQL connection and SELECT 1 succeeded.”,
                    elapsed,
                    {
                        “database_type”: “MySQL”,
                        “host”: host,
                        “port”: port,
                    },
                )

            else:
                self.add_result(
                    “Database”,
                    “FAIL”,
                    “Database returned an unexpected result.”,
                    elapsed,
                )

        except ImportError:
            self.add_result(
                “Database”,
                “WARN”,
                (
                    “mysql-connector-python is not installed; “
                    “database check skipped.”
                ),
            )

        except Exception as exc:
            # Driver exception messages can contain connection details.
            self.add_result(
                “Database”,
                “FAIL”,
                (
                    “MySQL connection failed “
                    f”({type(exc).__name__}).”
                ),
                time.perf_counter() - started,
            )

        finally:
            if cursor is not None:
                try:
                    cursor.close()
                except Exception:
                    pass

            if connection is not None:
                try:
                    connection.close()
                except Exception:
                    pass

    # ———————————————————
    # DEPLOYMENT METADATA
    # ———————————————————

    @staticmethod
    def safe_metadata_value(
        value: str | None,
    ) -> str:

        if not value:
            return “not-provided”

        cleaned = value.strip()

        cleaned = “”.join(
            character
            for character in cleaned
            if character.isprintable()
        )

        return cleaned[:MAX_METADATA_LENGTH] or “not-provided”

    def check_deployment_metadata(self) -> None:

        deployment_id = self.safe_metadata_value(
            os.getenv(“DEPLOYMENT_ID”)
        )

        git_commit = self.safe_metadata_value(
            os.getenv(“GIT_COMMIT”)
        )

        self.add_result(
            “Deployment metadata”,
            “PASS”,
            “Deployment metadata collected.”,
            details={
                “deployment_id”: deployment_id,
                “git_commit”: git_commit,
                “python_version”: platform.python_version(),
                “platform”: platform.platform(),
                “application”: APP_NAME,
                “version”: VERSION,
                “policy”: POLICY_ID,
            },
        )

    # ———————————————————
    # VERIFICATION RUNNER
    # ———————————————————

    def run(
        self,
        endpoints: list[str],
        health_endpoint: str,
        response_threshold: float,
    ) -> dict[str, Any]:

        print(“\n” + “=“ * 60)
        print(
            f”{APP_NAME} — POST-DEPLOYMENT VERIFICATION”
        )
        print(“=“ * 60)
        print(f”Version: {VERSION}”)
        print(f”Target:  {self.base_url}\n”)

        if not self.check_configuration():
            return self.build_report()

        health_ok = self.check_health(
            health_endpoint
        )

        if health_ok:
            self.check_endpoints(
                endpoints,
                health_endpoint,
            )

            self.check_response_time(
                health_endpoint,
                response_threshold,
            )

        else:
            self.add_result(
                “Endpoint verification”,
                “SKIP”,
                “Skipped because the health check failed.”,
            )

            self.add_result(
                “Response time”,
                “SKIP”,
                “Skipped because the health check failed.”,
            )

        self.check_database()
        self.check_deployment_metadata()

        return self.build_report()

    # ———————————————————
    # REPORT
    # ———————————————————

    def build_report(self) -> dict[str, Any]:

        passed = sum(
            item[“status”] == “PASS”
            for item in self.results
        )

        failed = sum(
            item[“status”] == “FAIL”
            for item in self.results
        )

        warnings = sum(
            item[“status”] == “WARN”
            for item in self.results
        )

        skipped = sum(
            item[“status”] == “SKIP”
            for item in self.results
        )

        if failed:
            overall_status = “FAILED”

        elif warnings:
            overall_status = “WARNING”

        else:
            overall_status = “SUCCESS”

        return {
            “application”: APP_NAME,
            “version”: VERSION,
            “policy”: POLICY_ID,
            “verification”: “post-deployment”,
            “target”: self.base_url,
            “started_at”: datetime.fromtimestamp(
                self.started_at,
                timezone.utc,
            ).isoformat(),
            “completed_at”: utc_now().isoformat(),
            “duration_seconds”: round(
                time.time() - self.started_at,
                3,
            ),
            “summary”: {
                “total”: len(self.results),
                “passed”: passed,
                “failed”: failed,
                “warnings”: warnings,
                “skipped”: skipped,
            },
            “overall_status”: overall_status,
            “results”: self.results,
        }


# ============================================================
# CLI
# ============================================================

def parse_args() -> argparse.Namespace:

    parser = argparse.ArgumentParser(
        description=(
            “MEDORBITS post-deployment verification.”
        )
    )

    parser.add_argument(
        “—url”,
        default=os.getenv(“APP_URL”, “”),
        help=“Application base URL.”,
    )

    parser.add_argument(
        “—health-endpoint”,
        default=os.getenv(
            “HEALTH_ENDPOINT”,
            “/health”,
        ),
        help=“Health endpoint path.”,
    )

    parser.add_argument(
        “—timeout”,
        type=int,
        default=DEFAULT_TIMEOUT,
        help=“HTTP and database timeout in seconds.”,
    )

    parser.add_argument(
        “—response-threshold”,
        type=float,
        default=DEFAULT_RESPONSE_LIMIT,
        help=“Maximum acceptable health response time in seconds.”,
    )

    parser.add_argument(
        “—endpoints”,
        default=os.getenv(
            “POST_DEPLOY_ENDPOINTS”,
            “,”.join(DEFAULT_ENDPOINTS),
        ),
        help=“Comma-separated endpoints to verify.”,
    )

    parser.add_argument(
        “—report”,
        type=Path,
        default=Path(“deployment-report.json”),
        help=“Output JSON report path.”,
    )

    parser.add_argument(
        “—skip-database”,
        action=“store_true”,
        help=“Skip database connectivity verification.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Treat warnings as failures.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {VERSION}”,
    )

    return parser.parse_args()


# ============================================================
# REPORT WRITER
# ============================================================

def write_report(
    report_path: Path,
    report: dict[str, Any],
) -> Path:
    “””Write the JSON report atomically.”””

    destination = report_path.expanduser()
    parent = destination.parent

    parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    temporary_path: Path | None = None

    try:
        with tempfile.NamedTemporaryFile(
            mode=“w”,
            encoding=“utf-8”,
            newline=“\n”,
            prefix=f”.{destination.name}.”,
            suffix=“.tmp”,
            dir=parent,
            delete=False,
        ) as temporary_file:

            temporary_path = Path(
                temporary_file.name
            )

            json.dump(
                report,
                temporary_file,
                indent=2,
                ensure_ascii=False,
            )

            temporary_file.write(“\n”)
            temporary_file.flush()
            os.fsync(temporary_file.fileno())

        os.replace(
            temporary_path,
            destination,
        )

        return destination.resolve()

    except Exception:
        if temporary_path is not None:
            try:
                temporary_path.unlink(missing_ok=True)
            except OSError:
                pass

        raise


# ============================================================
# MAIN
# ============================================================

def main() -> int:

    args = parse_args()

    if not args.url:
        print(
            “[ERROR] Missing application URL. “
            “Set APP_URL or provide —url.”,
            file=sys.stderr,
        )
        return 2

    if args.timeout <= 0 or args.timeout > 300:
        print(
            “[ERROR] Timeout must be between 1 and 300 seconds.”,
            file=sys.stderr,
        )
        return 2

    if (
        not math.isfinite(args.response_threshold)
        or args.response_threshold <= 0
        or args.response_threshold > 3600
    ):
        print(
            “[ERROR] Response threshold must be greater than zero “
            “and no more than 3600 seconds.”,
            file=sys.stderr,
        )
        return 2

    try:
        base_url = validate_application_url(
            args.url
        )

        health_endpoint = validate_endpoint(
            args.health_endpoint
        )

        endpoints = [
            item.strip()
            for item in args.endpoints.split(“,”)
            if item.strip()
        ]

        # Validate every configured endpoint before making requests.
        for endpoint in endpoints:
            validate_endpoint(endpoint)

        verifier = PostDeployVerifier(
            base_url=base_url,
            timeout=args.timeout,
            strict=args.strict,
            skip_database=args.skip_database,
        )

        report = verifier.run(
            endpoints=endpoints,
            health_endpoint=health_endpoint,
            response_threshold=args.response_threshold,
        )

    except (ValueError, VerificationError) as exc:
        print(
            f”[ERROR] Invalid configuration: {exc}”,
            file=sys.stderr,
        )
        return 2

    except Exception as exc:
        print(
            (
                “[ERROR] Verification could not start “
                f”({type(exc).__name__}).”
            ),
            file=sys.stderr,
        )
        return 2

    try:
        saved_path = write_report(
            args.report,
            report,
        )

        print(
            f”\nReport saved: {saved_path}”
        )

    except OSError as exc:
        print(
            f”[ERROR] Could not save report: {exc}”,
            file=sys.stderr,
        )
        return 2

    summary = report[“summary”]

    print(“\n” + “=“ * 60)
    print(“POST-DEPLOYMENT SUMMARY”)
    print(“=“ * 60)

    print(f”Passed:   {summary[‘passed’]}”)
    print(f”Failed:   {summary[‘failed’]}”)
    print(f”Warnings: {summary[‘warnings’]}”)
    print(f”Skipped:  {summary[‘skipped’]}”)
    print(f”Status:   {report[‘overall_status’]}”)

    print(“=“ * 60)

    if report[“overall_status”] == “FAILED”:
        return 1

    if (
        args.strict
        and report[“overall_status”] == “WARNING”
    ):
        return 1

    return 0


if __name__ == “__main__”:
    raise SystemExit(main())


# ============================================================
# USAGE
# ============================================================
#
# Run using APP_URL:
# python scripts/post-deploy.py
#
# Specify application URL:
# python scripts/post-deploy.py —url https://medorbits.in
#
# Strict verification:
# python scripts/post-deploy.py \
#   —url https://medorbits.in \
#   —strict
#
# Skip database verification:
# python scripts/post-deploy.py \
#   —url https://medorbits.in \
#   —skip-database
#
# Custom report:
# python scripts/post-deploy.py \
#   —url https://medorbits.in \
#   —report reports/deployment-report.json
#
# Custom endpoints:
# python scripts/post-deploy.py \
#   —url https://medorbits.in \
#   —endpoints “/,/health,/api/health,/api/courses”
#
# Custom health endpoint:
# python scripts/post-deploy.py \
#   —url https://medorbits.in \
#   —health-endpoint /api/health
#
# Important:
# - Configure APP_URL with the intended deployment target.
# - HTTP is supported for local development; HTTPS is recommended
#   for production.
# - Redirects must remain on the same origin.
# - The health endpoint should return HTTP 200 when healthy.
# - A JSON response may include {“status”: “healthy”}.
# - Database verification requires mysql-connector-python.
# - This script checks deployment availability; it does not perform
#   database migrations or modify deployment configuration.
