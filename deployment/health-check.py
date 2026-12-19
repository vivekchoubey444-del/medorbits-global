#!/usr/bin/env python3
# =============================================================================
# MEDORBITS GLOBAL
# DEPLOYMENT HEALTH CHECK
# =============================================================================
#
# File:         deployment/health-check.py
# Version:      3.1.0
# Status:       Production-oriented
# Python:       >= 3.9
# Dependencies: Python standard library only
#
# PURPOSE
#   - Check frontend and backend HTTP availability.
#   - Validate HTTP response status codes.
#   - Optionally validate JSON health responses.
#   - Retry failed requests with configurable intervals.
#   - Restrict URL schemes and reject embedded credentials.
#   - Restrict unsafe redirects and HTTPS downgrades.
#   - Optionally enforce an endpoint hostname allowlist.
#   - Limit response body size.
#   - Produce machine-readable JSON reports.
#   - Save reports atomically.
#   - Return meaningful exit codes for CI/CD pipelines.
#
# DEFAULT ENDPOINTS
#   http://127.0.0.1:3000/api/health
#
# EXAMPLES
#   python deployment/health-check.py
#
#   python deployment/health-check.py \
#       —url http://localhost:3000/api/health
#
#   python deployment/health-check.py \
#       —url http://localhost:3000/api/health \
#       —url http://localhost:4000/health
#
#   python deployment/health-check.py \
#       —require-healthy-status
#
#   python deployment/health-check.py —json
#
#   python deployment/health-check.py \
#       —json \
#       —report reports/health-report.json
#
#   python deployment/health-check.py \
#       —url https://api.medorbits.in/api/health \
#       —allowed-host api.medorbits.in
#
# EXIT CODES
#   0 = All endpoints healthy
#   1 = One or more endpoints unhealthy
#   2 = Invalid configuration or execution failure
#
# =============================================================================

from __future__ import annotations

import argparse
import ipaddress
import json
import logging
import os
import re
import socket
import sys
import tempfile
import time

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import (
    HTTPRedirectHandler,
    Request,
    build_opener,
)


# =============================================================================
# 01. APPLICATION CONFIGURATION
# =============================================================================

APP_NAME = “MedOrbits”
APP_VERSION = “3.1.0”

DEFAULT_TIMEOUT = 10
DEFAULT_RETRIES = 3
DEFAULT_INTERVAL = 3

MAX_RESPONSE_BYTES = 1024 * 1024
MAX_REDIRECTS = 5
MAX_RETRIES = 20
MAX_TIMEOUT = 300

USER_AGENT = “MedOrbits-HealthCheck/3.1”

DEFAULT_URLS = [
    “http://127.0.0.1:3000/api/health”,
]

HEALTHY_STATUSES = {
    “ok”,
    “healthy”,
    “up”,
}

SAFE_RESPONSE_FIELDS = {
    “status”,
    “service”,
    “version”,
    “timestamp”,
    “uptime”,
}

LOG_NAME = “medorbits.health”


# =============================================================================
# 02. LOGGING
# =============================================================================

def configure_logging() -> logging.Logger:
    “””Configure logging on stderr.”””

    requested_level = os.getenv(
        “LOG_LEVEL”,
        “INFO”,
    ).upper()

    level = getattr(
        logging,
        requested_level,
        logging.INFO,
    )

    if not isinstance(level, int):
        level = logging.INFO

    logging.basicConfig(
        level=level,
        format=“%(asctime)s [%(levelname)s] %(message)s”,
        datefmt=“%Y-%m-%d %H:%M:%S”,
        stream=sys.stderr,
    )

    return logging.getLogger(LOG_NAME)


logger = configure_logging()


# =============================================================================
# 03. DATA MODELS
# =============================================================================

@dataclass
class HealthResult:
    “””Result of one endpoint health check.”””

    url: str
    healthy: bool
    status_code: Optional[int]
    response_time_ms: float
    attempts: int
    message: str
    checked_at: str
    response_data: Optional[Dict[str, Any]] = None


# =============================================================================
# 04. EXCEPTIONS
# =============================================================================

class HealthCheckConfigurationError(Exception):
    “””Raised when health-check configuration is invalid.”””


# =============================================================================
# 05. TIME UTILITIES
# =============================================================================

def utc_timestamp() -> str:
    “””Return an ISO 8601 UTC timestamp.”””

    return datetime.now(timezone.utc).isoformat()


# =============================================================================
# 06. HOSTNAME UTILITIES
# =============================================================================

def normalize_hostname(hostname: str) -> str:
    “””Normalize a hostname for comparisons.”””

    return hostname.rstrip(“.”).lower()


def validate_hostname(hostname: str) -> str:
    “””
    Validate an allowlist hostname.

    Supports DNS names and IP addresses.
    Does not accept URL schemes, ports or paths.
    “””

    if not isinstance(hostname, str):
        raise ValueError(“Hostname must be a string.”)

    candidate = hostname.strip()

    if not candidate:
        raise ValueError(“Hostname cannot be empty.”)

    if any(
        character.isspace() or ord(character) < 32
        for character in candidate
    ):
        raise ValueError(“Hostname contains invalid characters.”)

    if any(character in candidate for character in “/\\@?#”):
        raise ValueError(“Hostname must not contain URL components.”)

    candidate = normalize_hostname(candidate)

    if candidate.startswith(“[“) and candidate.endswith(“]”):
        candidate = candidate[1:-1]

    try:
        return str(ipaddress.ip_address(candidate))

    except ValueError:
        pass

    if len(candidate) > 253:
        raise ValueError(“Hostname exceeds the permitted length.”)

    labels = candidate.split(“.”)

    for label in labels:

        if not label or len(label) > 63:
            raise ValueError(“Invalid hostname label.”)

        if label.startswith(“-“) or label.endswith(“-“):
            raise ValueError(“Invalid hostname label.”)

        if not re.fullmatch(
            r”[a-zA-Z0-9-]+”,
            label,
        ):
            raise ValueError(“Invalid hostname characters.”)

    return candidate


# =============================================================================
# 07. URL VALIDATION
# =============================================================================

def validate_url(
    url: str,
    allowed_hosts: Optional[List[str]] = None,
) -> str:
    “””
    Validate an absolute HTTP(S) URL.

    Rejects:
      - Empty URLs.
      - Unsupported schemes.
      - Missing hostnames.
      - Embedded credentials.
      - Invalid ports.
      - URL control characters.
      - URL whitespace.
      - Fragments.
      - Hosts outside an optional allowlist.
    “””

    if not isinstance(url, str) or not url.strip():
        raise ValueError(“URL must be a non-empty string.”)

    candidate = url.strip()

    if any(character.isspace() for character in candidate):
        raise ValueError(“URL must not contain whitespace.”)

    if any(ord(character) < 32 for character in candidate):
        raise ValueError(“URL must not contain control characters.”)

    try:
        parsed = urlsplit(candidate)

        scheme = parsed.scheme.lower()
        hostname = parsed.hostname
        port = parsed.port

    except ValueError as exc:
        raise ValueError(“Invalid URL structure.”) from exc

    if scheme not in {“http”, “https”}:
        raise ValueError(“Only HTTP and HTTPS URLs are supported.”)

    if not hostname:
        raise ValueError(“URL must contain a valid hostname.”)

    if parsed.username is not None or parsed.password is not None:
        raise ValueError(
            “Credentials must not be embedded in health-check URLs.”
        )

    if parsed.fragment:
        raise ValueError(“URL fragments are not permitted.”)

    if port is not None and not 1 <= port <= 65535:
        raise ValueError(“URL port must be between 1 and 65535.”)

    normalized_hostname = normalize_hostname(hostname)

    if allowed_hosts:

        normalized_allowlist = {
            validate_hostname(host)
            for host in allowed_hosts
        }

        if normalized_hostname not in normalized_allowlist:
            raise ValueError(
                “URL hostname is not present in the configured allowlist.”
            )

    return candidate


# =============================================================================
# 08. SAFE REDIRECT HANDLER
# =============================================================================

class SafeRedirectHandler(HTTPRedirectHandler):
    “””
    Restrict redirects.

    Rules:
      - Only HTTP and HTTPS targets.
      - No HTTPS-to-HTTP downgrade.
      - No redirects to a different hostname.
      - Optional hostname allowlist applies to redirect targets.
      - urllib’s redirect count is limited.
    “””

    max_redirections = MAX_REDIRECTS
    max_repeats = MAX_REDIRECTS

    def __init__(
        self,
        allowed_hosts: Optional[List[str]] = None,
    ) -> None:

        super().__init__()

        self.allowed_hosts = allowed_hosts

    def redirect_request(
        self,
        request: Request,
        response: Any,
        code: int,
        message: str,
        headers: Any,
        new_url: str,
    ) -> Optional[Request]:

        try:

            old_url = validate_url(
                request.full_url,
                self.allowed_hosts,
            )

            target_url = validate_url(
                new_url,
                self.allowed_hosts,
            )

            old_parsed = urlsplit(old_url)
            new_parsed = urlsplit(target_url)

        except ValueError as exc:

            raise URLError(
                “Rejected unsafe redirect.”
            ) from exc

        old_scheme = old_parsed.scheme.lower()
        new_scheme = new_parsed.scheme.lower()

        old_hostname = normalize_hostname(
            old_parsed.hostname or “”
        )

        new_hostname = normalize_hostname(
            new_parsed.hostname or “”
        )

        if old_scheme == “https” and new_scheme != “https”:
            raise URLError(
                “Rejected HTTPS-to-HTTP redirect.”
            )

        if old_hostname != new_hostname:
            raise URLError(
                “Rejected cross-host redirect.”
            )

        return super().redirect_request(
            request,
            response,
            code,
            message,
            headers,
            target_url,
        )


# =============================================================================
# 09. HTTP OPENER
# =============================================================================

def create_http_opener(
    allowed_hosts: Optional[List[str]] = None,
):
    “””Create an HTTP opener with restricted redirects.”””

    return build_opener(
        SafeRedirectHandler(allowed_hosts)
    )


# =============================================================================
# 10. JSON RESPONSE UTILITIES
# =============================================================================

def parse_json_response(
    body: bytes,
) -> Optional[Dict[str, Any]]:
    “””
    Parse a JSON object response.

    Arrays, scalar JSON values, invalid JSON and invalid UTF-8
    return None.
    “””

    try:

        decoded = json.loads(
            body.decode(“utf-8”)
        )

    except (
        UnicodeDecodeError,
        json.JSONDecodeError,
    ):

        return None

    if isinstance(decoded, dict):
        return decoded

    return None


def sanitize_response_data(
    payload: Optional[Dict[str, Any]],
) -> Optional[Dict[str, Any]]:
    “””
    Keep only operationally useful response fields.

    Avoids copying arbitrary health endpoint response content
    into CI logs and persisted reports.
    “””

    if payload is None:
        return None

    sanitized = {}

    for field in SAFE_RESPONSE_FIELDS:

        value = payload.get(field)

        if isinstance(value, (str, int, float, bool)):
            sanitized[field] = value

    return sanitized or None


def validate_health_payload(
    payload: Dict[str, Any],
) -> Tuple[bool, str]:
    “””Validate an application JSON health status.”””

    status = payload.get(“status”)

    if not isinstance(status, str):
        return (
            False,
            “JSON health response does not contain a string status.”,
        )

    if status.strip().lower() in HEALTHY_STATUSES:
        return (
            True,
            “Application reports healthy status.”,
        )

    return (
        False,
        “Application JSON response reports an unhealthy status.”,
    )


# =============================================================================
# 11. HTTP RESPONSE READING
# =============================================================================

def read_limited_response(response: Any) -> bytes:
    “””
    Read a bounded response body.

    Reads one byte beyond the configured limit to detect oversized
    responses without downloading the entire body.
    “””

    body = response.read(
        MAX_RESPONSE_BYTES + 1
    )

    if len(body) > MAX_RESPONSE_BYTES:
        raise ValueError(
            “Response exceeds the configured size limit.”
        )

    return body


# =============================================================================
# 12. ENDPOINT HEALTH CHECK
# =============================================================================

def check_endpoint(
    url: str,
    timeout: int,
    retries: int,
    interval: int,
    expected_status: int,
    require_healthy_status: bool,
    allowed_hosts: Optional[List[str]] = None,
) -> HealthResult:
    “””
    Check one endpoint with configurable retries.

    response_time_ms represents cumulative elapsed time across
    all attempts, including failed attempts.
    “””

    validated_url = validate_url(
        url,
        allowed_hosts,
    )

    opener = create_http_opener(
        allowed_hosts,
    )

    last_message = “Health check failed.”
    last_status = None
    last_payload = None

    total_elapsed = 0.0
    attempts_made = 0

    checked_at = utc_timestamp()

    for attempt in range(1, retries + 1):

        attempts_made = attempt

        start = time.monotonic()

        request = Request(
            validated_url,
            headers={
                “Accept”: “application/json”,
                “User-Agent”: USER_AGENT,
                “Cache-Control”: “no-cache”,
            },
            method=“GET”,
        )

        try:

            with opener.open(
                request,
                timeout=timeout,
            ) as response:

                status_code = response.status
                body = read_limited_response(response)

            elapsed = (
                time.monotonic() - start
            ) * 1000

            total_elapsed += elapsed

            last_status = status_code

            if status_code != expected_status:

                last_message = (
                    f”Unexpected HTTP status: {status_code}; “
                    f”expected {expected_status}.”
                )

                last_payload = None

            else:

                payload = parse_json_response(body)

                last_payload = sanitize_response_data(
                    payload
                )

                if require_healthy_status:

                    if payload is None:

                        last_message = (
                            “Expected a valid JSON object health response.”
                        )

                    else:

                        valid, message = validate_health_payload(
                            payload
                        )

                        if valid:

                            return HealthResult(
                                url=validated_url,
                                healthy=True,
                                status_code=status_code,
                                response_time_ms=round(
                                    total_elapsed,
                                    2,
                                ),
                                attempts=attempt,
                                message=message,
                                checked_at=checked_at,
                                response_data=last_payload,
                            )

                        last_message = message

                else:

                    return HealthResult(
                        url=validated_url,
                        healthy=True,
                        status_code=status_code,
                        response_time_ms=round(
                            total_elapsed,
                            2,
                        ),
                        attempts=attempt,
                        message=“HTTP endpoint is reachable.”,
                        checked_at=checked_at,
                        response_data=last_payload,
                    )

        except HTTPError as exc:

            elapsed = (
                time.monotonic() - start
            ) * 1000

            total_elapsed += elapsed

            last_status = exc.code

            last_message = f”HTTP error: {exc.code}.”

            try:
                exc.close()
            except OSError:
                pass

        except URLError as exc:

            elapsed = (
                time.monotonic() - start
            ) * 1000

            total_elapsed += elapsed

            reason = getattr(
                exc,
                “reason”,
                “connection failed”,
            )

            last_message = (
                f”Connection error: {type(reason).__name__}.”
            )

        except (
            TimeoutError,
            OSError,
        ) as exc:

            elapsed = (
                time.monotonic() - start
            ) * 1000

            total_elapsed += elapsed

            last_message = (
                f”Request error: {type(exc).__name__}.”
            )

        except ValueError as exc:

            elapsed = (
                time.monotonic() - start
            ) * 1000

            total_elapsed += elapsed

            last_message = str(exc)

        except Exception as exc:

            elapsed = (
                time.monotonic() - start
            ) * 1000

            total_elapsed += elapsed

            last_message = (
                f”Unexpected check error: {type(exc).__name__}.”
            )

            logger.debug(
                “Unexpected endpoint check exception.”,
                exc_info=True,
            )

        if attempt < retries:

            logger.warning(
                “Health check attempt %s/%s failed: %s”,
                attempt,
                retries,
                last_message,
            )

            time.sleep(interval)

    return HealthResult(
        url=validated_url,
        healthy=False,
        status_code=last_status,
        response_time_ms=round(
            total_elapsed,
            2,
        ),
        attempts=attempts_made,
        message=last_message,
        checked_at=checked_at,
        response_data=last_payload,
    )


# =============================================================================
# 13. REPORT GENERATION
# =============================================================================

def build_report(
    results: List[HealthResult],
) -> Dict[str, Any]:
    “””Build a machine-readable health summary.”””

    healthy_count = sum(
        1 for result in results
        if result.healthy
    )

    total_count = len(results)

    overall_status = (
        “healthy”
        if total_count > 0 and healthy_count == total_count
        else “unhealthy”
    )

    return {
        “application”: APP_NAME,
        “version”: APP_VERSION,
        “timestamp”: utc_timestamp(),
        “overall_status”: overall_status,
        “summary”: {
            “total”: total_count,
            “healthy”: healthy_count,
            “unhealthy”: total_count - healthy_count,
        },
        “checks”: [
            asdict(result)
            for result in results
        ],
    }


# =============================================================================
# 14. HUMAN-READABLE REPORT
# =============================================================================

def print_human_report(
    report: Dict[str, Any],
) -> None:
    “””Print a readable health-check summary.”””

    print()
    print(“=“ * 68)
    print(“MEDORBITS DEPLOYMENT HEALTH REPORT”)
    print(“=“ * 68)

    print(
        “Overall status:”,
        report[“overall_status”].upper(),
    )

    summary = report[“summary”]

    print(
        “Endpoints:”,
        f’{summary[“healthy”]}/{summary[“total”]} healthy’,
    )

    for check in report[“checks”]:

        status = (
            “HEALTHY”
            if check[“healthy”]
            else “UNHEALTHY”
        )

        print()
        print(“Endpoint:”, check[“url”])
        print(“Status:”, status)
        print(“HTTP code:”, check[“status_code”])

        print(
            “Total response time:”,
            f’{check[“response_time_ms”]} ms’,
        )

        print(“Attempts:”, check[“attempts”])
        print(“Message:”, check[“message”])

    print()
    print(“=“ * 68)


# =============================================================================
# 15. JSON REPORT
# =============================================================================

def print_json_report(
    report: Dict[str, Any],
) -> None:
    “””Print machine-readable JSON to stdout.”””

    print(
        json.dumps(
            report,
            indent=2,
            ensure_ascii=False,
        )
    )


# =============================================================================
# 16. ATOMIC REPORT STORAGE
# =============================================================================

def save_report(
    report: Dict[str, Any],
    report_path: str,
) -> None:
    “””
    Save JSON atomically.

    The temporary file is created in the destination directory,
    ensuring os.replace operates on the same filesystem.
    “””

    absolute_path = os.path.abspath(
        report_path
    )

    directory = os.path.dirname(
        absolute_path
    )

    os.makedirs(
        directory,
        exist_ok=True,
    )

    temporary_path = None

    try:

        file_descriptor, temporary_path = tempfile.mkstemp(
            prefix=“.medorbits-health-“,
            suffix=“.tmp”,
            dir=directory,
            text=True,
        )

        with os.fdopen(
            file_descriptor,
            “w”,
            encoding=“utf-8”,
        ) as report_file:

            json.dump(
                report,
                report_file,
                indent=2,
                ensure_ascii=False,
            )

            report_file.write(“\n”)
            report_file.flush()

            os.fsync(
                report_file.fileno()
            )

        os.replace(
            temporary_path,
            absolute_path,
        )

        temporary_path = None

    finally:

        if (
            temporary_path is not None
            and os.path.exists(temporary_path)
        ):

            try:
                os.unlink(temporary_path)

            except OSError:
                logger.warning(
                    “Could not remove temporary report file.”
                )


# =============================================================================
# 17. CLI ARGUMENTS
# =============================================================================

def parse_arguments() -> argparse.Namespace:
    “””Parse command-line arguments.”””

    parser = argparse.ArgumentParser(
        description=(
            “MedOrbits production deployment health checker.”
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—url”,
        action=“append”,
        dest=“urls”,
        metavar=“URL”,
        help=“Endpoint URL. Can be supplied multiple times.”,
    )

    parser.add_argument(
        “—timeout”,
        type=int,
        default=DEFAULT_TIMEOUT,
        help=“Request timeout in seconds.”,
    )

    parser.add_argument(
        “—retries”,
        type=int,
        default=DEFAULT_RETRIES,
        help=“Maximum attempts per endpoint.”,
    )

    parser.add_argument(
        “—interval”,
        type=int,
        default=DEFAULT_INTERVAL,
        help=“Delay between retry attempts in seconds.”,
    )

    parser.add_argument(
        “—expect-status”,
        type=int,
        default=200,
        help=“Expected HTTP response status.”,
    )

    parser.add_argument(
        “—require-healthy-status”,
        action=“store_true”,
        help=“Require JSON status to be ok, healthy or up.”,
    )

    parser.add_argument(
        “—allowed-host”,
        action=“append”,
        dest=“allowed_hosts”,
        metavar=“HOST”,
        help=(
            “Allowed hostname. Can be supplied multiple times. “
            “Also applies to redirect targets.”
        ),
    )

    parser.add_argument(
        “—json”,
        action=“store_true”,
        help=“Print a machine-readable JSON report.”,
    )

    parser.add_argument(
        “—report”,
        metavar=“PATH”,
        help=“Optional JSON report output path.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {APP_VERSION}”,
    )

    return parser.parse_args()


# =============================================================================
# 18. CONFIGURATION VALIDATION
# =============================================================================

def validate_arguments(
    args: argparse.Namespace,
) -> List[str]:
    “””Validate CLI arguments before network requests.”””

    if not 1 <= args.timeout <= MAX_TIMEOUT:
        raise HealthCheckConfigurationError(
            f”Timeout must be between 1 and {MAX_TIMEOUT} seconds.”
        )

    if not 1 <= args.retries <= MAX_RETRIES:
        raise HealthCheckConfigurationError(
            f”Retries must be between 1 and {MAX_RETRIES}.”
        )

    if not 0 <= args.interval <= 300:
        raise HealthCheckConfigurationError(
            “Retry interval must be between 0 and 300 seconds.”
        )

    if not 100 <= args.expect_status <= 599:
        raise HealthCheckConfigurationError(
            “Expected HTTP status must be between 100 and 599.”
        )

    urls = (
        args.urls
        if args.urls is not None
        else DEFAULT_URLS
    )

    if not urls:
        raise HealthCheckConfigurationError(
            “At least one endpoint URL must be provided.”
        )

    if args.report is not None and not args.report.strip():
        raise HealthCheckConfigurationError(
            “Report path must not be empty.”
        )

    allowed_hosts = args.allowed_hosts or None

    if allowed_hosts:

        for host in allowed_hosts:

            try:
                validate_hostname(host)

            except ValueError as exc:
                raise HealthCheckConfigurationError(
                    f”Invalid allowed hostname: {exc}”
                ) from exc

    # Validate every endpoint before performing network operations.
    for url in urls:

        try:

            validate_url(
                url,
                allowed_hosts,
            )

        except ValueError as exc:

            raise HealthCheckConfigurationError(
                f”Invalid endpoint configuration: {exc}”
            ) from exc

    return urls


# =============================================================================
# 19. APPLICATION ENTRYPOINT
# =============================================================================

def main() -> int:
    “””Run the deployment health-check application.”””

    try:

        args = parse_arguments()

        urls = validate_arguments(args)

    except HealthCheckConfigurationError as exc:

        logger.error(
            “Configuration error: %s”,
            exc,
        )

        return 2

    allowed_hosts = args.allowed_hosts or None

    results = []

    for url in urls:

        result = check_endpoint(
            url=url,
            timeout=args.timeout,
            retries=args.retries,
            interval=args.interval,
            expected_status=args.expect_status,
            require_healthy_status=args.require_healthy_status,
            allowed_hosts=allowed_hosts,
        )

        results.append(result)

    report = build_report(results)

    if args.json:
        print_json_report(report)

    else:
        print_human_report(report)

    if args.report:

        try:

            save_report(
                report,
                args.report,
            )

            logger.info(
                “Health report saved to %s”,
                os.path.abspath(args.report),
            )

        except OSError as exc:

            logger.error(
                “Could not save health report: %s”,
                exc,
            )

            return 2

    if report[“overall_status”] == “healthy”:

        logger.info(
            “All %s endpoint checks passed.”,
            len(results),
        )

        return 0

    logger.error(
        “%s endpoint check(s) failed.”,
        report[“summary”][“unhealthy”],
    )

    return 1


# =============================================================================
# 20. SCRIPT EXECUTION
# =============================================================================

if __name__ == “__main__”:
    sys.exit(main())


# =============================================================================
# END OF FILE
# MEDORBITS DEPLOYMENT HEALTH CHECK
# =============================================================================
