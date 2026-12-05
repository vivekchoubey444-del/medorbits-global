
#!/usr/bin/env python3
"""
MEDORBITS -- Post-Deployment Verification
---------------------------
Checks:
  1. Application availability
  2. Health endpoint
  3. Critical application endpoints
  4. Response time
  5. Optional database health
  6. Deployment metadata

Usage:
  python scripts/post-deploy.py
  python scripts/post-deploy.py --url https://medorbits.in
  python scripts/post-deploy.py --url https://medorbits.in --strict
  python scripts/post-deploy.py --url https://medorbits.in --skip-database
  python scripts/post-deploy.py --url https://medorbits.in --report deployment-report.json

Environment:
  APP_URL
  HEALTH_ENDPOINT
  POST_DEPLOY_ENDPOINTS
  DEPLOYMENT_ID
  GIT_COMMIT
  DB_HOST
  DB_PORT
  DB_USER
  DB_PASSWORD
  DB_NAME
"""

from __future__ import annotations

import argparse
import json
import os
import platform
import socket
import sys
import time

from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlparse
from urllib.request import Request, urlopen


APP_NAME = "MEDORBITS"
DEFAULT_TIMEOUT = 15
DEFAULT_RESPONSE_LIMIT = 5.0

DEFAULT_ENDPOINTS = [
    "/",
    "/health",
    "/api/health",
]


class PostDeployVerifier:
    def __init__(
        self,
        base_url: str,
        timeout: int = DEFAULT_TIMEOUT,
        strict: bool = False,
        skip_database: bool = False,
    ) -> None:
        self.base_url = base_url.rstrip("/") + "/"
        self.timeout = timeout
        self.strict = strict
        self.skip_database = skip_database

        self.results: list[dict[str, Any]] = []
        self.started_at = time.time()

    def add_result(
        self,
        name: str,
        status: str,
        message: str,
        duration: float = 0.0,
        details: dict[str, Any] | None = None,
    ) -> None:
        result = {
            "name": name,
            "status": status,
            "message": message,
            "duration_seconds": round(duration, 3),
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }

        if details:
            result["details"] = details

        self.results.append(result)

        symbol = {
            "PASS": "[PASS]",
            "FAIL": "[FAIL]",
            "WARN": "[WARN]",
            "SKIP": "[SKIP]",
        }.get(status, "[INFO]")

        print(f"{symbol} {name}: {message}")

    def request(
        self,
        endpoint: str,
        expected_status: tuple[int, ...] = (200,),
    ) -> tuple[bool, int | None, float, str]:
        url = urljoin(self.base_url, endpoint.lstrip("/"))

        request = Request(
            url,
            headers={
                "User-Agent": "MEDORBITS-PostDeployVerifier/1.0",
                "Accept": "application/json, text/html, */*",
            },
            method="GET",
        )

        start = time.perf_counter()

        try:
            with urlopen(request, timeout=self.timeout) as response:
                elapsed = time.perf_counter() - start
                status_code = response.status

                # Read a small amount to verify the server returns a body.
                body = response.read(4096).decode(
                    "utf-8",
                    errors="replace",
                )

                success = status_code in expected_status

                return (
                    success,
                    status_code,
                    elapsed,
                    body,
                )

        except HTTPError as error:
            elapsed = time.perf_counter() - start

            return (
                error.code in expected_status,
                error.code,
                elapsed,
                str(error),
            )

        except (URLError, TimeoutError, socket.timeout, OSError) as error:
            elapsed = time.perf_counter() - start

            return (
                False,
                None,
                elapsed,
                str(error),
            )

    def check_configuration(self) -> None:
        parsed = urlparse(self.base_url)

        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            self.add_result(
                "Configuration",
                "FAIL",
                "APP_URL must be a valid HTTP or HTTPS URL.",
            )
            return

        self.add_result(
            "Configuration",
            "PASS",
            f"Application URL configured: {self.base_url}",
        )

    def check_health(self, endpoint: str) -> None:
        success, status_code, elapsed, body = self.request(endpoint)

        if not success:
            self.add_result(
                "Application health",
                "FAIL",
                f"Health endpoint failed. HTTP status: {status_code}; {body[:250]}",
                elapsed,
            )
            return

        details: dict[str, Any] = {
            "http_status": status_code,
            "endpoint": endpoint,
        }

        try:
            payload = json.loads(body)

            if isinstance(payload, dict):
                details["response"] = payload

                health_status = str(
                    payload.get("status", "")
                ).lower()

                if health_status in ("unhealthy", "error", "failed", "fail"):
                    self.add_result(
                        "Application health",
                        "FAIL",
                        f"Health endpoint reports status: {health_status}",
                        elapsed,
                        details,
                    )
                    return

        except (json.JSONDecodeError, TypeError):
            # Some applications return plain text or HTML from /health.
            details["response_type"] = "non-json"

        self.add_result(
            "Application health",
            "PASS",
            f"Health endpoint returned HTTP {status_code}.",
            elapsed,
            details,
        )

    def check_endpoints(self, endpoints: list[str]) -> None:
        for endpoint in endpoints:
            if endpoint == os.getenv("HEALTH_ENDPOINT", "/health"):
                continue

            success, status_code, elapsed, body = self.request(endpoint)

            if success:
                self.add_result(
                    f"Endpoint {endpoint}",
                    "PASS",
                    f"HTTP {status_code}",
                    elapsed,
                )
            else:
                self.add_result(
                    f"Endpoint {endpoint}",
                    "FAIL",
                    f"HTTP {status_code}; {body[:200]}",
                    elapsed,
                )

    def check_response_time(self, threshold: float) -> None:
        success, status_code, elapsed, _ = self.request(
            os.getenv("HEALTH_ENDPOINT", "/health")
        )

        if not success:
            self.add_result(
                "Response time",
                "FAIL",
                "Unable to measure response time because health check failed.",
                elapsed,
            )
            return

        if elapsed <= threshold:
            self.add_result(
                "Response time",
                "PASS",
                f"{elapsed:.3f}s (threshold: {threshold:.3f}s)",
                elapsed,
            )
        else:
            self.add_result(
                "Response time",
                "WARN" if not self.strict else "FAIL",
                f"{elapsed:.3f}s exceeds {threshold:.3f}s threshold.",
                elapsed,
            )

    def check_database(self) -> None:
        if self.skip_database:
            self.add_result(
                "Database",
                "SKIP",
                "Database verification disabled.",
            )
            return

        host = os.getenv("DB_HOST")
        user = os.getenv("DB_USER")
        password = os.getenv("DB_PASSWORD")
        database = os.getenv("DB_NAME")
        port = os.getenv("DB_PORT", "3306")

        if not all((host, user, password, database)):
            self.add_result(
                "Database",
                "WARN",
                "Database credentials are incomplete; connection test skipped.",
            )
            return

        try:
            import mysql.connector

            connection = mysql.connector.connect(
                host=host,
                port=int(port),
                user=user,
                password=password,
                database=database,
                connection_timeout=self.timeout,
            )

            try:
                cursor = connection.cursor()
                cursor.execute("SELECT 1")
                row = cursor.fetchone()
                cursor.close()

                if row and row[0] == 1:
                    self.add_result(
                        "Database",
                        "PASS",
                        "MySQL connection and SELECT 1 succeeded.",
                    )
                else:
                    self.add_result(
                        "Database",
                        "FAIL",
                        "Database returned an unexpected result.",
                    )
            finally:
                connection.close()

        except ImportError:
            self.add_result(
                "Database",
                "WARN",
                "mysql-connector-python is not installed; database check skipped.",
            )

        except Exception as error:
            self.add_result(
                "Database",
                "FAIL",
                f"MySQL connection failed: {error}",
            )

    def check_deployment_metadata(self) -> None:
        deployment_id = os.getenv("DEPLOYMENT_ID", "not-provided")
        git_commit = os.getenv("GIT_COMMIT", "not-provided")

        self.add_result(
            "Deployment metadata",
            "PASS",
            "Deployment metadata collected.",
            details={
                "deployment_id": deployment_id,
                "git_commit": git_commit,
                "python_version": platform.python_version(),
                "platform": platform.platform(),
            },
        )

    def run(
        self,
        endpoints: list[str],
        health_endpoint: str,
        response_threshold: float,
    ) -> dict[str, Any]:
        print("\n" + "=" * 60)
        print(f"{APP_NAME} -- POST-DEPLOYMENT VERIFICATION")
        print("=" * 60)
        print(f"Target: {self.base_url}\n")

        self.check_configuration()

        if any(item["status"] == "FAIL" for item in self.results):
            return self.build_report()

        self.check_health(health_endpoint)
        self.check_endpoints(endpoints)
        self.check_response_time(response_threshold)
        self.check_database()
        self.check_deployment_metadata()

        return self.build_report()

    def build_report(self) -> dict[str, Any]:
        passed = sum(r["status"] == "PASS" for r in self.results)
        failed = sum(r["status"] == "FAIL" for r in self.results)
        warnings = sum(r["status"] == "WARN" for r in self.results)
        skipped = sum(r["status"] == "SKIP" for r in self.results)

        report = {
            "application": APP_NAME,
            "verification": "post-deployment",
            "target": self.base_url,
            "started_at": datetime.fromtimestamp(
                self.started_at,
                timezone.utc,
            ).isoformat(),
            "completed_at": datetime.now(timezone.utc).isoformat(),
            "duration_seconds": round(time.time() - self.started_at, 3),
            "summary": {
                "total": len(self.results),
                "passed": passed,
                "failed": failed,
                "warnings": warnings,
                "skipped": skipped,
            },
            "overall_status": (
                "FAILED" if failed else
                "WARNING" if warnings else
                "SUCCESS"
            ),
            "results": self.results,
        }

        return report


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="MEDORBITS post-deployment verification."
    )

    parser.add_argument(
        "--url",
        default=os.getenv("APP_URL", ""),
        help="Application base URL.",
    )

    parser.add_argument(
        "--health-endpoint",
        default=os.getenv("HEALTH_ENDPOINT", "/health"),
        help="Health endpoint path.",
    )

    parser.add_argument(
        "--timeout",
        type=int,
        default=DEFAULT_TIMEOUT,
        help="HTTP and database timeout in seconds.",
    )

    parser.add_argument(
        "--response-threshold",
        type=float,
        default=DEFAULT_RESPONSE_LIMIT,
        help="Maximum acceptable health response time in seconds.",
    )

    parser.add_argument(
        "--endpoints",
        default=os.getenv(
            "POST_DEPLOY_ENDPOINTS",
            ",".join(DEFAULT_ENDPOINTS),
        ),
        help="Comma-separated endpoints to verify.",
    )

    parser.add_argument(
        "--report",
        default="deployment-report.json",
        help="Output JSON report path.",
    )

    parser.add_argument(
        "--skip-database",
        action="store_true",
        help="Skip database connectivity verification.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Treat response-time warnings as failures.",
    )

    return parser.parse_args()


def main() -> int:
    args = parse_args()

    if not args.url:
        print(
            "[ERROR] Missing application URL. "
            "Set APP_URL or provide --url.",
            file=sys.stderr,
        )
        return 2

    if args.timeout <= 0 or args.response_threshold <= 0:
        print(
            "[ERROR] Timeout and response threshold must be positive.",
            file=sys.stderr,
        )
        return 2

    endpoints = [
        item.strip()
        for item in args.endpoints.split(",")
        if item.strip()
    ]

    verifier = PostDeployVerifier(
        base_url=args.url,
        timeout=args.timeout,
        strict=args.strict,
        skip_database=args.skip_database,
    )

    report = verifier.run(
        endpoints=endpoints,
        health_endpoint=args.health_endpoint,
        response_threshold=args.response_threshold,
    )

    report_path = Path(args.report)

    try:
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(
            json.dumps(report, indent=2),
            encoding="utf-8",
        )

        print(f"\nReport saved: {report_path.resolve()}")

    except OSError as error:
        print(
            f"[ERROR] Could not save report: {error}",
            file=sys.stderr,
        )
        return 2

    summary = report["summary"]

    print("\n" + "=" * 60)
    print("POST-DEPLOYMENT SUMMARY")
    print("=" * 60)
    print(f"Passed:   {summary['passed']}")
    print(f"Failed:   {summary['failed']}")
    print(f"Warnings: {summary['warnings']}")
    print(f"Skipped:  {summary['skipped']}")
    print(f"Status:   {report['overall_status']}")
    print("=" * 60)

    if report["overall_status"] == "FAILED":
        return 1

    if args.strict and report["overall_status"] == "WARNING":
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
