
#!/usr/bin/env python3
"""
============================================================
MEDORBITS -- Production Health Check
============================================================

Checks:
1. Application HTTP availability
2. Health endpoint response
3. Response time
4. Database connectivity (MySQL)
5. Required environment variables
6. JSON health response validation
7. Optional deployment readiness checks

Usage:
    python deployment/health-check.py
    python deployment/health-check.py --url http://localhost:10000
    python deployment/health-check.py --skip-database
    python deployment/health-check.py --strict

Environment:
    APP_URL
    HEALTH_ENDPOINT
    DB_HOST
    DB_PORT
    DB_NAME
    DB_USER
    DB_PASSWORD
============================================================
"""

from __future__ import annotations

import argparse
import json
import os
import socket
import sys
import time

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


# ============================================================
# CONFIGURATION
# ============================================================

APP_NAME = "MEDORBITS"

DEFAULT_URL = os.getenv(
    "APP_URL",
    "http://localhost:10000"
)

DEFAULT_ENDPOINT = os.getenv(
    "HEALTH_ENDPOINT",
    "/health"
)

DEFAULT_TIMEOUT = 10

MAX_RESPONSE_TIME = 5000  # milliseconds

REQUIRED_ENV = [
    "NODE_ENV",
    "SESSION_SECRET",
    "JWT_SECRET",
]


# ============================================================
# RESULT MODEL
# ============================================================

@dataclass
class CheckResult:
    name: str
    status: str
    message: str
    duration_ms: float = 0.0

    def to_dict(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "status": self.status,
            "message": self.message,
            "duration_ms": round(self.duration_ms, 2),
        }


# ============================================================
# HEALTH CHECK ENGINE
# ============================================================

class MedOrbitsHealthCheck:

    def __init__(
        self,
        base_url: str,
        endpoint: str = DEFAULT_ENDPOINT,
        timeout: int = DEFAULT_TIMEOUT,
        skip_database: bool = False,
        strict: bool = False,
    ) -> None:

        self.base_url = base_url.rstrip("/")
        self.endpoint = "/" + endpoint.strip("/")
        self.timeout = timeout
        self.skip_database = skip_database
        self.strict = strict

        self.results: list[CheckResult] = []

    # --------------------------------------
    # RESULT HANDLING
    # --------------------------------------

    def add_result(
        self,
        name: str,
        status: str,
        message: str,
        duration_ms: float = 0,
    ) -> None:

        result = CheckResult(
            name=name,
            status=status,
            message=message,
            duration_ms=duration_ms,
        )

        self.results.append(result)

        symbol = {
            "PASS": "[PASS]",
            "FAIL": "[FAIL]",
            "WARN": "[WARN]",
        }.get(status, "[INFO]")

        print(
            f"{symbol} {name}: {message} "
            f"({duration_ms:.2f} ms)"
        )

    # --------------------------------------
    # ENVIRONMENT CHECK
    # --------------------------------------

    def check_environment(self) -> None:

        start = time.perf_counter()

        missing = []

        for variable in REQUIRED_ENV:

            value = os.getenv(variable)

            if not value:
                missing.append(variable)

        duration = (
            time.perf_counter() - start
        ) * 1000

        if missing:

            self.add_result(
                "Environment",
                "FAIL" if self.strict else "WARN",
                "Missing variables: " + ", ".join(missing),
                duration,
            )

        else:

            self.add_result(
                "Environment",
                "PASS",
                "Required environment variables are configured",
                duration,
            )

    # --------------------------------------
    # URL CHECK
    # --------------------------------------

    def check_url_configuration(self) -> bool:

        start = time.perf_counter()

        try:

            from urllib.parse import urlparse

            parsed = urlparse(self.base_url)

            valid = (
                parsed.scheme in ("http", "https")
                and bool(parsed.netloc)
                and not parsed.username
                and not parsed.password
            )

            if not valid:
                raise ValueError("Invalid application URL")

            duration = (
                time.perf_counter() - start
            ) * 1000

            self.add_result(
                "URL Configuration",
                "PASS",
                f"Valid application URL: {parsed.scheme}://{parsed.netloc}",
                duration,
            )

            return True

        except Exception as exc:

            duration = (
                time.perf_counter() - start
            ) * 1000

            self.add_result(
                "URL Configuration",
                "FAIL",
                str(exc),
                duration,
            )

            return False

    # --------------------------------------
    # HTTP HEALTH ENDPOINT
    # --------------------------------------

    def check_application(self) -> None:

        start = time.perf_counter()

        url = self.base_url + self.endpoint

        request = Request(
            url,
            headers={
                "Accept": "application/json",
                "User-Agent": "MEDORBITS-HealthCheck/1.0",
            },
            method="GET",
        )

        try:

            with urlopen(
                request,
                timeout=self.timeout,
            ) as response:

                status_code = response.status

                body = response.read(1024 * 1024)

                duration = (
                    time.perf_counter() - start
                ) * 1000

                if status_code != 200:

                    self.add_result(
                        "Application HTTP",
                        "FAIL",
                        f"Unexpected HTTP status: {status_code}",
                        duration,
                    )

                    return

                try:

                    payload = json.loads(
                        body.decode("utf-8")
                    )

                    if not isinstance(payload, dict):

                        raise ValueError(
                            "Health response must be a JSON object"
                        )

                except (
                    UnicodeDecodeError,
                    json.JSONDecodeError,
                    ValueError,
                ) as exc:

                    self.add_result(
                        "Application HTTP",
                        "FAIL",
                        f"Invalid health JSON: {exc}",
                        duration,
                    )

                    return

                app_status = payload.get("status")

                if app_status not in (
                    "healthy",
                    "ok",
                    "success",
                ):

                    self.add_result(
                        "Application HTTP",
                        "FAIL",
                        "Application health status is not healthy",
                        duration,
                    )

                    return

                self.add_result(
                    "Application HTTP",
                    "PASS",
                    f"HTTP {status_code}; application reports {app_status}",
                    duration,
                )

                if duration > MAX_RESPONSE_TIME:

                    self.add_result(
                        "Response Time",
                        "WARN",
                        "Application response exceeds 5 seconds",
                        duration,
                    )

                else:

                    self.add_result(
                        "Response Time",
                        "PASS",
                        "Application response time is within threshold",
                        duration,
                    )

        except HTTPError as exc:

            duration = (
                time.perf_counter() - start
            ) * 1000

            self.add_result(
                "Application HTTP",
                "FAIL",
                f"HTTP error: {exc.code}",
                duration,
            )

        except (URLError, TimeoutError, socket.timeout, OSError) as exc:

            duration = (
                time.perf_counter() - start
            ) * 1000

            self.add_result(
                "Application HTTP",
                "FAIL",
                f"Application unavailable: {exc}",
                duration,
            )

        except Exception as exc:

            duration = (
                time.perf_counter() - start
            ) * 1000

            self.add_result(
                "Application HTTP",
                "FAIL",
                f"Unexpected error: {exc}",
                duration,
            )

    # --------------------------------------
    # MYSQL DATABASE CHECK
    # --------------------------------------

    def check_database(self) -> None:

        if self.skip_database:

            self.add_result(
                "Database",
                "WARN",
                "Database check skipped",
            )

            return

        start = time.perf_counter()

        required = [
            "DB_HOST",
            "DB_NAME",
            "DB_USER",
            "DB_PASSWORD",
        ]

        missing = [
            key for key in required
            if not os.getenv(key)
        ]

        if missing:

            self.add_result(
                "Database",
                "WARN" if not self.strict else "FAIL",
                "Database configuration missing: "
                + ", ".join(missing),
            )

            return

        try:

            import mysql.connector

            connection = mysql.connector.connect(
                host=os.getenv("DB_HOST"),
                port=int(os.getenv("DB_PORT", "3306")),
                database=os.getenv("DB_NAME"),
                user=os.getenv("DB_USER"),
                password=os.getenv("DB_PASSWORD"),
                connection_timeout=self.timeout,
            )

            try:

                cursor = connection.cursor()

                try:
                    cursor.execute("SELECT 1")
                    cursor.fetchone()

                finally:
                    cursor.close()

            finally:
                connection.close()

            duration = (
                time.perf_counter() - start
            ) * 1000

            self.add_result(
                "Database",
                "PASS",
                "MySQL connection and SELECT 1 successful",
                duration,
            )

        except ImportError:

            duration = (
                time.perf_counter() - start
            ) * 1000

            self.add_result(
                "Database",
                "WARN" if not self.strict else "FAIL",
                "Install dependency: pip install mysql-connector-python",
                duration,
            )

        except Exception as exc:

            duration = (
                time.perf_counter() - start
            ) * 1000

            # Do not expose connection credentials in logs.
            self.add_result(
                "Database",
                "FAIL",
                f"Database connectivity failed: {type(exc).__name__}",
                duration,
            )

    # --------------------------------------
    # RUN ALL CHECKS
    # --------------------------------------

    def run(self) -> int:

        print("\n" + "=" * 60)
        print("MEDORBITS -- PRODUCTION HEALTH CHECK")
        print("=" * 60)

        print(f"Application : {APP_NAME}")
        print(f"Target      : {self.base_url}")
        print(f"Endpoint    : {self.endpoint}")
        print(
            "Timestamp   : "
            + datetime.now(timezone.utc).isoformat()
        )

        print("-" * 60)

        self.check_environment()

        if self.check_url_configuration():
            self.check_application()

        self.check_database()

        print("-" * 60)

        passed = sum(
            result.status == "PASS"
            for result in self.results
        )

        failed = sum(
            result.status == "FAIL"
            for result in self.results
        )

        warnings = sum(
            result.status == "WARN"
            for result in self.results
        )

        report = {
            "application": APP_NAME,
            "timestamp": datetime.now(
                timezone.utc
            ).isoformat(),
            "summary": {
                "passed": passed,
                "failed": failed,
                "warnings": warnings,
            },
            "checks": [
                result.to_dict()
                for result in self.results
            ],
        }

        report_path = os.getenv(
            "HEALTH_REPORT_PATH",
            "health-report.json",
        )

        try:

            with open(
                report_path,
                "w",
                encoding="utf-8",
            ) as file:

                json.dump(
                    report,
                    file,
                    indent=2,
                )

        except OSError:

            print(
                "[WARN] Could not write health report"
            )

        print(f"Passed  : {passed}")
        print(f"Failed  : {failed}")
        print(f"Warnings: {warnings}")

        print("=" * 60)

        if failed:

            print("MEDORBITS STATUS: UNHEALTHY")
            return 1

        print("MEDORBITS STATUS: HEALTHY")
        return 0


# ============================================================
# COMMAND LINE INTERFACE
# ============================================================

def main() -> int:

    parser = argparse.ArgumentParser(
        description="MEDORBITS production health checker"
    )

    parser.add_argument(
        "--url",
        default=DEFAULT_URL,
        help="Application base URL",
    )

    parser.add_argument(
        "--endpoint",
        default=DEFAULT_ENDPOINT,
        help="Health endpoint path",
    )

    parser.add_argument(
        "--timeout",
        type=int,
        default=DEFAULT_TIMEOUT,
        help="Request timeout in seconds",
    )

    parser.add_argument(
        "--skip-database",
        action="store_true",
        help="Skip MySQL connectivity test",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Treat missing environment configuration as failure",
    )

    args = parser.parse_args()

    if args.timeout < 1:
        parser.error("--timeout must be at least 1 second")

    checker = MedOrbitsHealthCheck(
        base_url=args.url,
        endpoint=args.endpoint,
        timeout=args.timeout,
        skip_database=args.skip_database,
        strict=args.strict,
    )

    return checker.run()


if __name__ == "__main__":
    sys.exit(main())
