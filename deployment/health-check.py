
#!/usr/bin/env python3
“””
============================================================
MEDORBITS - DEPLOYMENT HEALTH CHECK
File: deployment/health-check.py
Version: 1.0.0

Purpose:
    - Check frontend and backend HTTP availability.
    - Validate HTTP response status codes.
    - Optionally validate JSON health responses.
    - Retry failed requests.
    - Produce machine-readable JSON reports.
    - Return meaningful exit codes for CI/CD pipelines.

Requirements:
    - Python >= 3.9
    - Python standard library only

Usage:
    python deployment/health-check.py
    python deployment/health-check.py —url http://localhost:3000/health
    python deployment/health-check.py —url http://localhost:4000/health
    python deployment/health-check.py —json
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
from urllib.parse import urlparse
from urllib.request import Request, urlopen


# ————————————————————
# Configuration
# ————————————————————

APP_NAME = “MedOrbits”
DEFAULT_TIMEOUT = 10
DEFAULT_RETRIES = 3
DEFAULT_INTERVAL = 3

DEFAULT_URLS = [
    “http://127.0.0.1:3000/health”,
    “http://127.0.0.1:4000/health”,
]

USER_AGENT = “MedOrbits-HealthCheck/1.0”


# ————————————————————
# Logging
# ————————————————————

logging.basicConfig(
    level=os.getenv(“LOG_LEVEL”, “INFO”).upper(),
    format=“%(asctime)s [%(levelname)s] %(message)s”,
    datefmt=“%Y-%m-%d %H:%M:%S”,
)

logger = logging.getLogger(“medorbits.health”)


# ————————————————————
# Data models
# ————————————————————

@dataclass
class HealthResult:
    url: str
    healthy: bool
    status_code: int | None
    response_time_ms: float
    attempts: int
    message: str
    checked_at: str
    response_data: dict[str, Any] | None = None


# ————————————————————
# Utility functions
# ————————————————————

def utc_timestamp() -> str:
    “””Return the current UTC timestamp.”””
    return datetime.now(timezone.utc).isoformat()


def validate_url(url: str) -> str:
    “””Validate an HTTP or HTTPS URL.”””

    parsed = urlparse(url)

    if parsed.scheme not in {“http”, “https”}:
        raise ValueError(“Only HTTP and HTTPS URLs are supported.”)

    if not parsed.hostname:
        raise ValueError(“URL must contain a valid hostname.”)

    if parsed.username or parsed.password:
        raise ValueError(“Credentials must not be embedded in health-check URLs.”)

    return url


def parse_json_response(body: bytes) -> dict[str, Any] | None:
    “””Parse a JSON response when possible.”””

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

    if not require_healthy_status:
        return True, “HTTP response received.”

    status = payload.get(“status”)

    if isinstance(status, str) and status.lower() in {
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

    validate_url(url)

    last_message = “Health check failed.”
    last_status: int | None = None
    last_payload: dict[str, Any] | None = None
    total_elapsed = 0.0

    for attempt in range(1, retries + 1):

        start = time.monotonic()

        request = Request(
            url,
            headers={
                “Accept”: “application/json”,
                “User-Agent”: USER_AGENT,
            },
            method=“GET”,
        )

        try:
            with urlopen(request, timeout=timeout) as response:
                status_code = response.status
                body = response.read(1024 * 1024)

            elapsed = (time.monotonic() - start) * 1000
            total_elapsed += elapsed
            last_status = status_code

            if status_code != expected_status:
                last_message = (
                    f”Unexpected HTTP status: {status_code}; “
                    f”expected {expected_status}.”
                )

            else:
                payload = parse_json_response(body)
                last_payload = payload

                if require_healthy_status and payload is None:
                    last_message = “Expected a valid JSON health response.”

                else:
                    if payload is not None:
                        valid, message = validate_health_payload(
                            payload,
                            require_healthy_status,
                        )
                    else:
                        valid, message = True, “HTTP endpoint is reachable.”

                    if valid:
                        return HealthResult(
                            url=url,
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

        except (URLError, TimeoutError, OSError) as exc:
            elapsed = (time.monotonic() - start) * 1000
            total_elapsed += elapsed

            reason = getattr(exc, “reason”, exc)
            last_message = f”Connection error: {reason}”

        except Exception as exc:
            elapsed = (time.monotonic() - start) * 1000
            total_elapsed += elapsed
            last_message = f”Unexpected check error: {type(exc).__name__}”

        if attempt < retries:
            logger.warning(
                “Health check attempt %s/%s failed for %s: %s”,
                attempt,
                retries,
                url,
                last_message,
            )
            time.sleep(interval)

    return HealthResult(
        url=url,
        healthy=False,
        status_code=last_status,
        response_time_ms=round(total_elapsed, 2),
        attempts=retries,
        message=last_message,
        checked_at=utc_timestamp(),
        response_data=last_payload,
    )


# ————————————————————
# Report generation
# ————————————————————

def build_report(results: list[HealthResult]) -> dict[str, Any]:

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

    if json_output:
        print(json.dumps(report, indent=2))
        return

    print(“\n” + “=“ * 60)
    print(“MEDORBITS DEPLOYMENT HEALTH REPORT”)
    print(“=“ * 60)

    print(f”Overall status: {report[‘overall_status’].upper()}”)

    summary = report[“summary”]

    print(
        f”Endpoints: {summary[‘healthy’]}/{summary[‘total’]} healthy”
    )

    for check in report[“checks”]:

        status = “HEALTHY” if check[“healthy”] else “UNHEALTHY”

        print(“\nEndpoint:”, check[“url”])
        print(“Status:”, status)
        print(“HTTP code:”, check[“status_code”])
        print(“Response time:”, f”{check[‘response_time_ms’]} ms”)
        print(“Attempts:”, check[“attempts”])
        print(“Message:”, check[“message”])

    print(“\n” + “=“ * 60)


# ————————————————————
# CLI
# ————————————————————

def parse_arguments() -> argparse.Namespace:

    parser = argparse.ArgumentParser(
        description=“MedOrbits deployment health checker.”
    )

    parser.add_argument(
        “—url”,
        action=“append”,
        dest=“urls”,
        help=“HTTP endpoint to check. Can be specified multiple times.”,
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
        help=“Require JSON response with status ok, healthy or up.”,
    )

    parser.add_argument(
        “—json”,
        action=“store_true”,
        help=“Print machine-readable JSON report.”,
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
        logger.error(“Expected HTTP status must be between 100 and 599.”)
        return 2

    urls = args.urls or DEFAULT_URLS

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
                url=url,
                healthy=False,
                status_code=None,
                response_time_ms=0,
                attempts=0,
                message=str(exc),
                checked_at=utc_timestamp(),
            )

        results.append(result)

    report = build_report(results)

    print_report(report, args.json)

    if args.report:
        try:
            report_path = os.path.abspath(args.report)
            report_directory = os.path.dirname(report_path)

            os.makedirs(report_directory, exist_ok=True)

            temporary_path = report_path + “.tmp”

            with open(
                temporary_path,
                “w”,
                encoding=“utf-8”,
            ) as report_file:
                json.dump(report, report_file, indent=2)
                report_file.write(“\n”)

            os.replace(temporary_path, report_path)

            logger.info(“Health report saved to %s”, report_path)

        except OSError as exc:
            logger.error(“Could not save health report: %s”, exc)
            return 2

    return 0 if report[“overall_status”] == “healthy” else 1


if __name__ == “__main__”:
    sys.exit(main())
