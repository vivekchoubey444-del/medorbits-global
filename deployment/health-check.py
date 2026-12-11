#!/usr/bin/env python3
“””
============================================================
MEDORBITS - DEPLOYMENT HEALTH CHECK
File: deployment/health-check.py
Version: 2.0.0

Purpose:
    - Check frontend and backend HTTP availability.
    - Validate HTTP response status codes.
    - Optionally validate JSON health responses.
    - Retry failed requests with configurable intervals.
    - Restrict URL schemes and unsafe redirects.
    - Produce machine-readable JSON reports.
    - Return meaningful exit codes for CI/CD pipelines.

Requirements:
    Python >= 3.9
    Python standard library only

Usage:
    python deployment/health-check.py
    python deployment/health-check.py —url http://localhost:3000/health
    python deployment/health-check.py —url http://localhost:4000/health
    python deployment/health-check.py —json

Exit codes:
    0 = All endpoints healthy
    1 = One or more endpoints unhealthy
    2 = Invalid configuration or execution failure
============================================================
“””

from __future__ import annotations

import argparse
import json
import logging
import os
import sys
import time

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import (
    HTTPRedirectHandler,
    Request,
    build_opener,
)


# ————————————————————
# Configuration
# ————————————————————

APP_NAME = “MedOrbits”
DEFAULT_TIMEOUT = 10
DEFAULT_RETRIES = 3
DEFAULT_INTERVAL = 3
MAX_RESPONSE_BYTES = 1024 * 1024
MAX_REDIRECTS = 10

DEFAULT_URLS = [
    “http://127.0.0.1:3000/health”,
    “http://127.0.0.1:4000/health”,
]

USER_AGENT = “MedOrbits-HealthCheck/2.0”


# ————————————————————
# Logging
# ————————————————————

def configure_logging() -> logging.Logger:
    “””Configure logging without allowing an invalid LOG_LEVEL to crash.”””

    requested_level = os.getenv(“LOG_LEVEL”, “INFO”).upper()
    level = getattr(logging, requested_level, logging.INFO)

    if not isinstance(level, int):
        level = logging.INFO

    logging.basicConfig(
        level=level,
        format=“%(asctime)s [%(levelname)s] %(message)s”,
        datefmt=“%Y-%m-%d %H:%M:%S”,
    )

    return logging.getLogger(“medorbits.health”)


logger = configure_logging()


# ————————————————————
# Data models
# ————————————————————

@dataclass
class HealthResult:
    “””Result of one endpoint health check.”””

    url: str
    healthy: bool
    status_code: int | None
    response_time_ms: float
    attempts: int
    message: str
    checked_at: str
    response_data: dict[str, Any] | None = None


# ————————————————————
# Redirect and URL security
# ————————————————————

def validate_url(url: str) -> str:
    “””Validate an absolute HTTP(S) URL without embedded credentials.”””

    if not isinstance(url, str) or not url.strip():
        raise ValueError(“URL must be a non-empty string.”)

    candidate = url.strip()

    try:
        parsed = urlsplit(candidate)
        hostname = parsed.hostname
        # Accessing .port validates malformed port values.
        port = parsed.port
    except ValueError as exc:
        raise ValueError(f”Invalid URL: {exc}”) from exc

    if parsed.scheme.lower() not in {“http”, “https”}:
        raise ValueError(“Only HTTP and HTTPS URLs are supported.”)

    if not hostname:
        raise ValueError(“URL must contain a valid hostname.”)

    if parsed.username is not None or parsed.password is not None:
        raise ValueError(
            “Credentials must not be embedded in health-check URLs.”
        )

    if any(ord(character) < 32 for character in candidate):
        raise ValueError(“URL must not contain control characters.”)

    if port is not None and not 1 <= port <= 65535:
        raise ValueError(“URL port must be between 1 and 65535.”)

    return candidate


class SafeRedirectHandler(HTTPRedirectHandler):
    “””
    Allow HTTP(S) redirects but reject HTTPS downgrade and non-HTTP targets.

    This prevents a health-check request from being redirected to an
    unsupported scheme or from HTTPS to plaintext HTTP.
    “””

    max_redirections = MAX_REDIRECTS
    max_repeats = MAX_REDIRECTS

    def redirect_request(
        self,
        request: Request,
        response: Any,
        code: int,
        message: str,
        headers: Any,
        new_url: str,
    ) -> Request | None:
        try:
            old_url = validate_url(request.full_url)
            target_url = validate_url(new_url)
            old_scheme = urlsplit(old_url).scheme.lower()
            new_scheme = urlsplit(target_url).scheme.lower()
        except ValueError as exc:
            raise URLError(f”Rejected unsafe redirect: {exc}”) from exc

        if old_scheme == “https” and new_scheme != “https”:
            raise URLError(“Rejected HTTPS-to-HTTP redirect.”)

        return super().redirect_request(
            request,
            response,
            code,
            message,
            headers,
            target_url,
        )


def create_http_opener():
    “””Create an opener with the restricted redirect policy.”””

    return build_opener(SafeRedirectHandler())


# ————————————————————
# Utility functions
# ————————————————————

def utc_timestamp() -> str:
    “””Return the current UTC timestamp.”””

    return datetime.now(timezone.utc).isoformat()


def parse_json_response(body: bytes) -> dict[str, Any] | None:
    “””Parse a JSON object response; return None for invalid/non-object JSON.”””

    try:
        decoded = json.loads(body.decode(“utf-8”))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return None

    if isinstance(decoded, dict):
        return decoded

    return None


def validate_health_payload(
    payload: dict[str, Any],
    require_healthy_status: bool,
) -> tuple[bool, str]:
    “””Validate the application’s JSON health status when requested.”””

    if not require_healthy_status:
        return True, “HTTP response received.”

    status = payload.get(“status”)

    if isinstance(status, str) and status.strip().lower() in {
        “ok”,
        “healthy”,
        “up”,
    }:
        return True, “Application reports healthy status.”

    return False, “JSON response does not report a healthy status.”


# ————————————————————
# HTTP health check
# ————————————————————

def check_endpoint(
    url: str,
    timeout: int,
    retries: int,
    interval: int,
    expected_status: int,
    require_healthy_status: bool,
) -> HealthResult:
    “””Check one endpoint, retrying failures up to the configured limit.”””

    validated_url = validate_url(url)
    opener = create_http_opener()

    last_message = “Health check failed.”
    last_status: int | None = None
    last_payload: dict[str, Any] | None = None
    total_elapsed = 0.0
    attempts_made = 0

    for attempt in range(1, retries + 1):
        attempts_made = attempt
        start = time.monotonic()

        request = Request(
            validated_url,
            headers={
                “Accept”: “application/json”,
                “User-Agent”: USER_AGENT,
            },
            method=“GET”,
        )

        try:
            with opener.open(request, timeout=timeout) as response:
                status_code = response.status
                body = response.read(MAX_RESPONSE_BYTES + 1)

            elapsed = (time.monotonic() - start) * 1000
            total_elapsed += elapsed
            last_status = status_code

            if len(body) > MAX_RESPONSE_BYTES:
                last_message = (
                    f”Response exceeds the {MAX_RESPONSE_BYTES}-byte limit.”
                )
                last_payload = None

            elif status_code != expected_status:
                last_message = (
                    f”Unexpected HTTP status: {status_code}; “
                    f”expected {expected_status}.”
                )

            else:
                payload = parse_json_response(body)
                last_payload = payload

                if require_healthy_status and payload is None:
                    last_message = (
                        “Expected a valid JSON object health response.”
                    )
                else:
                    if payload is not None:
                        valid, message = validate_health_payload(
                            payload,
                            require_healthy_status,
                        )
                    else:
                        valid = True
                        message = “HTTP endpoint is reachable.”

                    if valid:
                        return HealthResult(
                            url=validated_url,
                            healthy=True,
                            status_code=status_code,
                            response_time_ms=round(elapsed, 2),
                            attempts=attempt,
                            message=message,
                            checked_at=utc_timestamp(),
                            response_data=payload,
                        )

                    last_message = message

        except HTTPError as exc:
            elapsed = (time.monotonic() - start) * 1000
            total_elapsed += elapsed
            last_status = exc.code
            last_message = f”HTTP error: {exc.code}”
            try:
                exc.close()
            except OSError:
                pass

        except (URLError, TimeoutError, OSError) as exc:
            elapsed = (time.monotonic() - start) * 1000
            total_elapsed += elapsed
            reason = getattr(exc, “reason”, exc)
            last_message = f”Connection error: {reason}”

        except Exception as exc:
            elapsed = (time.monotonic() - start) * 1000
            total_elapsed += elapsed
            last_message = (
                f”Unexpected check error: {type(exc).__name__}”
            )
            logger.debug(
                “Unexpected endpoint check exception.”,
                exc_info=True,
            )

        if attempt < retries:
            logger.warning(
                “Health check attempt %s/%s failed for %s: %s”,
                attempt,
                retries,
                validated_url,
                last_message,
            )
            time.sleep(interval)

    return HealthResult(
        url=validated_url,
        healthy=False,
        status_code=last_status,
        response_time_ms=round(total_elapsed, 2),
        attempts=attempts_made,
        message=last_message,
        checked_at=utc_timestamp(),
        response_data=last_payload,
    )


# ————————————————————
# Report generation
# ————————————————————

def build_report(results: list[HealthResult]) -> dict[str, Any]:
    “””Build a machine-readable summary of all endpoint checks.”””

    healthy_count = sum(result.healthy for result in results)
    total_count = len(results)

    return {
        “application”: APP_NAME,
        “timestamp”: utc_timestamp(),
        “overall_status”: (
            “healthy”
            if total_count > 0 and healthy_count == total_count
            else “unhealthy”
        ),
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


def print_report(
    report: dict[str, Any],
    json_output: bool,
) -> None:
    “””Print the health report as JSON or human-readable text.”””

    if json_output:
        print(
            json.dumps(
                report,
                indent=2,
                ensure_ascii=False,
            )
        )
        return

    print(“\n” + “=“ * 60)
    print(“MEDORBITS DEPLOYMENT HEALTH REPORT”)
    print(“=“ * 60)

    print(
        f”Overall status: {report[‘overall_status’].upper()}”
    )

    summary = report[“summary”]

    print(
        f”Endpoints: {summary[‘healthy’]}/{summary[‘total’]} healthy”
    )

    for check in report[“checks”]:
        status = “HEALTHY” if check[“healthy”] else “UNHEALTHY”

        print(“\nEndpoint:”, check[“url”])
        print(“Status:”, status)
        print(“HTTP code:”, check[“status_code”])
        print(
            “Response time:”,
            f”{check[‘response_time_ms’]} ms”,
        )
        print(“Attempts:”, check[“attempts”])
        print(“Message:”, check[“message”])

    print(“\n” + “=“ * 60)


def save_report(
    report: dict[str, Any],
    report_path: str,
) -> None:
    “””Atomically save a JSON report in the requested location.”””

    absolute_path = os.path.abspath(report_path)
    directory = os.path.dirname(absolute_path)

    os.makedirs(directory, exist_ok=True)

    temporary_path = absolute_path + “.tmp”

    try:
        with open(
            temporary_path,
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
            os.fsync(report_file.fileno())

        os.replace(temporary_path, absolute_path)

    except OSError:
        try:
            if os.path.exists(temporary_path):
                os.unlink(temporary_path)
        except OSError:
            logger.exception(
                “Could not remove temporary report file: %s”,
                temporary_path,
            )
        raise


# ————————————————————
# CLI
# ————————————————————

def parse_arguments() -> argparse.Namespace:
    “””Parse command-line arguments.”””

    parser = argparse.ArgumentParser(
        description=“MedOrbits deployment health checker.”
    )

    parser.add_argument(
        “—url”,
        action=“append”,
        dest=“urls”,
        help=(
            “HTTP endpoint to check. Can be specified multiple times.”
        ),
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
        help=“Number of attempts per endpoint.”,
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
        help=(
            “Require JSON response with status ok, healthy, or up.”
        ),
    )

    parser.add_argument(
        “—json”,
        action=“store_true”,
        help=“Print a machine-readable JSON report.”,
    )

    parser.add_argument(
        “—report”,
        help=“Optional JSON report output path.”,
    )

    return parser.parse_args()


# ————————————————————
# Main
# ————————————————————

def main() -> int:
    “””Application entrypoint.”””

    args = parse_arguments()

    if args.timeout <= 0:
        logger.error(“Timeout must be greater than zero.”)
        return 2

    if args.retries < 1:
        logger.error(“Retries must be at least one.”)
        return 2

    if args.interval < 0:
        logger.error(“Interval cannot be negative.”)
        return 2

    if not 100 <= args.expect_status <= 599:
        logger.error(
            “Expected HTTP status must be between 100 and 599.”
        )
        return 2

    urls = args.urls if args.urls is not None else DEFAULT_URLS

    if not urls:
        logger.error(“At least one endpoint URL must be provided.”)
        return 2

    results: list[HealthResult] = []

    for url in urls:
        try:
            result = check_endpoint(
                url=url,
                timeout=args.timeout,
                retries=args.retries,
                interval=args.interval,
                expected_status=args.expect_status,
                require_healthy_status=args.require_healthy_status,
            )

        except ValueError as exc:
            result = HealthResult(
                url=str(url),
                healthy=False,
                status_code=None,
                response_time_ms=0.0,
                attempts=0,
                message=str(exc),
                checked_at=utc_timestamp(),
            )

        results.append(result)

    report = build_report(results)
    print_report(report, args.json)

    if args.report:
        try:
            save_report(report, args.report)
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

    return 0 if report[“overall_status”] == “healthy” else 1


if __name__ == “__main__”:
    sys.exit(main())
