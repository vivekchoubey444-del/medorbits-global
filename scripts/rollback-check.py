
#!/usr/bin/env python3
"""
MEDORBITS -- Rollback Readiness Checker
--------------------------
Pre-rollback safety verification.

Checks:
  1. Application availability
  2. Current deployment health
  3. Previous release metadata
  4. Git rollback reference
  5. Previous release existence
  6. Database backup availability
  7. Migration rollback configuration
  8. Environment configuration
  9. Rollback compatibility
 10. Generates JSON report

Usage:
  python scripts/rollback-check.py
  python scripts/rollback-check.py --url https://medorbits.in
  python scripts/rollback-check.py --previous-commit <git-sha>
  python scripts/rollback-check.py --strict
  python scripts/rollback-check.py --report rollback-report.json

Environment variables:
  APP_URL
  DEPLOYMENT_ID
  PREVIOUS_DEPLOYMENT_ID
  CURRENT_GIT_COMMIT
  PREVIOUS_GIT_COMMIT
  BACKUP_PATH
  BACKUP_TIMESTAMP
  DATABASE_TYPE
  ROLLBACK_COMMAND

Exit codes:
  0 = Rollback readiness checks passed
  1 = Rollback blocked or warnings in strict mode
  2 = Execution or configuration error
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import time

from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from urllib.request import Request, urlopen


APP_NAME = "MEDORBITS"
ROOT = Path(__file__).resolve().parent.parent

DEFAULT_TIMEOUT = 15

ROLLBACK_METADATA_FILES = [
    "deployment/rollback.json",
    "deployment/rollback-manifest.json",
]

MIGRATION_DIRECTORIES = [
    "migrations",
    "database/migrations",
    "db/migrations",
]

BACKUP_DIRECTORIES = [
    "backups",
    "backup",
    "database/backups",
]

IGNORED_DIRS = {
    ".git",
    "node_modules",
    ".venv",
    "venv",
    "__pycache__",
    "dist",
    "build",
}


class RollbackChecker:
    def __init__(
        self,
        app_url: str = "",
        previous_commit: str = "",
        backup_path: str = "",
        timeout: int = DEFAULT_TIMEOUT,
        strict: bool = False,
    ) -> None:
        self.app_url = app_url.rstrip("/")
        self.previous_commit = (
            previous_commit
            or os.getenv("PREVIOUS_GIT_COMMIT", "")
        )
        self.backup_path = (
            backup_path
            or os.getenv("BACKUP_PATH", "")
        )
        self.timeout = timeout
        self.strict = strict

        self.results: list[dict[str, Any]] = []
        self.started_at = time.time()

    def add(
        self,
        name: str,
        status: str,
        message: str,
        details: dict[str, Any] | None = None,
    ) -> None:
        result: dict[str, Any] = {
            "name": name,
            "status": status,
            "message": message,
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

    def run_command(
        self,
        command: list[str],
        timeout: int = 30,
    ) -> tuple[bool, str]:
        try:
            result = subprocess.run(
                command,
                cwd=ROOT,
                capture_output=True,
                text=True,
                timeout=timeout,
                check=False,
            )

            output = (
                result.stdout.strip()
                + "\n"
                + result.stderr.strip()
            ).strip()

            return result.returncode == 0, output[-4000:]

        except FileNotFoundError:
            return False, f"Command not found: {command[0]}"

        except subprocess.TimeoutExpired:
            return False, f"Command timed out after {timeout} seconds."

        except OSError as error:
            return False, str(error)

    def check_project(self) -> None:
        if not (ROOT / "package.json").is_file():
            self.add(
                "Project structure",
                "FAIL",
                "package.json is missing.",
            )
            return

        self.add(
            "Project structure",
            "PASS",
            f"MEDORBITS project detected at {ROOT}.",
        )

    def check_application(self) -> None:
        if not self.app_url:
            self.add(
                "Application URL",
                "WARN",
                "APP_URL is not configured; remote health check skipped.",
            )
            return

        parsed = urlparse(self.app_url)

        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            self.add(
                "Application URL",
                "FAIL",
                "APP_URL is not a valid HTTP or HTTPS URL.",
            )
            return

        self.add(
            "Application URL",
            "PASS",
            f"Application URL configured: {self.app_url}",
        )

        url = f"{self.app_url}/health"

        request = Request(
            url,
            headers={
                "User-Agent": "MEDORBITS-Rollback-Checker/1.0",
                "Accept": "application/json",
            },
        )

        start = time.perf_counter()

        try:
            with urlopen(request, timeout=self.timeout) as response:
                elapsed = time.perf_counter() - start
                body = response.read(4096).decode(
                    "utf-8",
                    errors="replace",
                )

                if response.status != 200:
                    self.add(
                        "Current application health",
                        "FAIL",
                        f"Health endpoint returned HTTP {response.status}.",
                        {"response": body[:500]},
                    )
                    return

                try:
                    payload = json.loads(body)

                    if isinstance(payload, dict):
                        status = str(
                            payload.get("status", "")
                        ).lower()

                        if status in (
                            "unhealthy",
                            "failed",
                            "error",
                            "fail",
                        ):
                            self.add(
                                "Current application health",
                                "FAIL",
                                f"Application reports status: {status}.",
                                {"response": payload},
                            )
                            return

                except json.JSONDecodeError:
                    pass

                self.add(
                    "Current application health",
                    "PASS",
                    f"HTTP 200; response time {elapsed:.3f}s.",
                )

        except (HTTPError, URLError, TimeoutError, OSError) as error:
            self.add(
                "Current application health",
                "FAIL",
                f"Health check failed: {error}",
            )

    def check_deployment_metadata(self) -> None:
        current_id = os.getenv(
            "DEPLOYMENT_ID",
            "",
        )

        previous_id = os.getenv(
            "PREVIOUS_DEPLOYMENT_ID",
            "",
        )

        if current_id and previous_id:
            if current_id == previous_id:
                self.add(
                    "Deployment metadata",
                    "FAIL",
                    "Current and previous deployment IDs are identical.",
                )
            else:
                self.add(
                    "Deployment metadata",
                    "PASS",
                    "Current and previous deployment IDs are distinct.",
                    {
                        "current_deployment_id": current_id,
                        "previous_deployment_id": previous_id,
                    },
                )
        elif previous_id:
            self.add(
                "Deployment metadata",
                "PASS",
                "Previous deployment ID is configured.",
                {"previous_deployment_id": previous_id},
            )
        else:
            self.add(
                "Deployment metadata",
                "WARN",
                "PREVIOUS_DEPLOYMENT_ID is not configured.",
            )

    def check_git(self) -> None:
        if not shutil.which("git"):
            self.add(
                "Git rollback reference",
                "SKIP",
                "Git is not installed.",
            )
            return

        success, current = self.run_command(
            ["git", "rev-parse", "HEAD"]
        )

        if not success:
            self.add(
                "Current Git commit",
                "WARN",
                "Could not identify the current commit.",
            )
            return

        self.add(
            "Current Git commit",
            "PASS",
            current[:12],
        )

        if not self.previous_commit:
            self.add(
                "Previous Git commit",
                "WARN",
                "PREVIOUS_GIT_COMMIT is not configured.",
            )
            return

        if not re.fullmatch(
            r"(?:[0-9a-fA-F]{7,40})",
            self.previous_commit,
        ):
            self.add(
                "Previous Git commit",
                "FAIL",
                "Previous commit must be a valid hexadecimal Git SHA.",
            )
            return

        success, output = self.run_command(
            [
                "git",
                "cat-file",
                "-e",
                f"{self.previous_commit}^{{commit}}",
            ]
        )

        if success:
            self.add(
                "Previous Git commit",
                "PASS",
                f"Rollback commit exists: {self.previous_commit[:12]}",
            )
        else:
            self.add(
                "Previous Git commit",
                "FAIL",
                "Previous commit was not found in the local Git repository.",
                {"output": output},
            )

    def check_rollback_metadata(self) -> None:
        found = False

        for relative_path in ROLLBACK_METADATA_FILES:
            path = ROOT / relative_path

            if not path.is_file():
                continue

            found = True

            try:
                metadata = json.loads(
                    path.read_text(encoding="utf-8")
                )

                if not isinstance(metadata, dict):
                    raise ValueError(
                        "Rollback metadata must be a JSON object."
                    )

                required = [
                    "previous_release",
                    "database_compatibility",
                ]

                missing = [
                    field
                    for field in required
                    if field not in metadata
                ]

                if missing:
                    self.add(
                        "Rollback metadata",
                        "WARN",
                        f"{relative_path} is missing recommended fields.",
                        {"missing": missing},
                    )
                else:
                    self.add(
                        "Rollback metadata",
                        "PASS",
                        f"Valid rollback metadata found in {relative_path}.",
                    )

            except (json.JSONDecodeError, OSError, ValueError) as error:
                self.add(
                    "Rollback metadata",
                    "FAIL",
                    f"Invalid rollback metadata: {error}",
                )

        if not found:
            self.add(
                "Rollback metadata",
                "WARN",
                "No rollback manifest found.",
            )

    def check_database_backup(self) -> None:
        if self.backup_path:
            path = Path(self.backup_path).expanduser()

            if not path.is_absolute():
                path = ROOT / path

            if not path.exists():
                self.add(
                    "Database backup",
                    "FAIL",
                    "Configured backup path does not exist.",
                    {"path": str(path)},
                )
                return

            if not path.is_file() or path.stat().st_size == 0:
                self.add(
                    "Database backup",
                    "FAIL",
                    "Backup path is not a non-empty regular file.",
                    {"path": str(path)},
                )
                return

            self.add(
                "Database backup",
                "PASS",
                "Configured backup file exists and is non-empty.",
                {
                    "path": str(path),
                    "size_bytes": path.stat().st_size,
                    "modified_at": datetime.fromtimestamp(
                        path.stat().st_mtime,
                        timezone.utc,
                    ).isoformat(),
                },
            )
            return

        discovered = []

        for directory_name in BACKUP_DIRECTORIES:
            directory = ROOT / directory_name

            if not directory.is_dir():
                continue

            for path in directory.rglob("*"):
                if (
                    path.is_file()
                    and path.suffix.lower() in {
                        ".sql",
                        ".dump",
                        ".backup",
                        ".gz",
                        ".zip",
                    }
                    and path.stat().st_size > 0
                ):
                    discovered.append(path)

        if discovered:
            newest = max(
                discovered,
                key=lambda item: item.stat().st_mtime,
            )

            self.add(
                "Database backup",
                "WARN",
                "A backup file was found, but its integrity and restorability were not verified.",
                {
                    "file": str(newest.relative_to(ROOT)),
                    "size_bytes": newest.stat().st_size,
                },
            )
        else:
            self.add(
                "Database backup",
                "FAIL",
                "No database backup file was found or configured.",
            )

    def check_migrations(self) -> None:
        directories = [
            ROOT / item
            for item in MIGRATION_DIRECTORIES
            if (ROOT / item).is_dir()
        ]

        if not directories:
            self.add(
                "Database migrations",
                "WARN",
                "No recognized migration directory found.",
            )
            return

        migration_files = []

        for directory in directories:
            for path in directory.rglob("*"):
                if (
                    path.is_file()
                    and path.suffix.lower() in {
                        ".sql",
                        ".js",
                        ".cjs",
                        ".mjs",
                        ".py",
                    }
                ):
                    migration_files.append(path)

        if migration_files:
            self.add(
                "Database migrations",
                "WARN",
                f"Found {len(migration_files)} migration file(s). "
                "Their rollback compatibility requires manual verification.",
                {
                    "directories": [
                        str(path.relative_to(ROOT))
                        for path in directories
                    ],
                },
            )
        else:
            self.add(
                "Database migrations",
                "WARN",
                "Migration directory exists but contains no recognized migration files.",
            )

    def check_rollback_command(self) -> None:
        command = os.getenv("ROLLBACK_COMMAND", "").strip()

        if not command:
            self.add(
                "Rollback procedure",
                "WARN",
                "ROLLBACK_COMMAND is not configured. No rollback command will be executed.",
            )
            return

        self.add(
            "Rollback procedure",
            "WARN",
            "A rollback command is configured but has not been executed or tested.",
        )

    def check_database_type(self) -> None:
        database_type = os.getenv(
            "DATABASE_TYPE",
            "",
        ).strip().lower()

        if database_type in ("mysql", "postgresql", "postgres"):
            self.add(
                "Database configuration",
                "PASS",
                f"Database type configured: {database_type}.",
            )
        elif database_type:
            self.add(
                "Database configuration",
                "WARN",
                f"Unrecognized DATABASE_TYPE: {database_type}.",
            )
        else:
            self.add(
                "Database configuration",
                "WARN",
                "DATABASE_TYPE is not set; database engine is not assumed.",
            )

    def build_report(self) -> dict[str, Any]:
        passed = sum(
            item["status"] == "PASS"
            for item in self.results
        )

        failed = sum(
            item["status"] == "FAIL"
            for item in self.results
        )

        warnings = sum(
            item["status"] == "WARN"
            for item in self.results
        )

        skipped = sum(
            item["status"] == "SKIP"
            for item in self.results
        )

        blocked = failed > 0 or (
            self.strict and warnings > 0
        )

        return {
            "application": APP_NAME,
            "verification": "rollback-readiness",
            "project_root": str(ROOT),
            "started_at": datetime.fromtimestamp(
                self.started_at,
                timezone.utc,
            ).isoformat(),
            "completed_at": datetime.now(timezone.utc).isoformat(),
            "duration_seconds": round(
                time.time() - self.started_at,
                3,
            ),
            "summary": {
                "total": len(self.results),
                "passed": passed,
                "failed": failed,
                "warnings": warnings,
                "skipped": skipped,
            },
            "rollback_ready": not blocked,
            "overall_status": (
                "BLOCKED" if blocked else
                "READY_WITH_WARNINGS" if warnings else
                "READY"
            ),
            "strict_mode": self.strict,
            "execution_performed": False,
            "results": self.results,
        }

    def run(self) -> dict[str, Any]:
        print("\n" + "=" * 65)
        print(f"{APP_NAME} -- ROLLBACK READINESS CHECK")
        print("=" * 65)
        print(f"Project: {ROOT}")
        print("Mode: READ-ONLY -- no rollback will be executed.\n")

        self.check_project()
        self.check_application()
        self.check_deployment_metadata()
        self.check_git()
        self.check_rollback_metadata()
        self.check_database_type()
        self.check_database_backup()
        self.check_migrations()
        self.check_rollback_command()

        return self.build_report()


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="MEDORBITS rollback-readiness verification."
    )

    parser.add_argument(
        "--url",
        default=os.getenv("APP_URL", ""),
        help="Current application URL.",
    )

    parser.add_argument(
        "--previous-commit",
        default="",
        help="Previous known-good Git commit SHA.",
    )

    parser.add_argument(
        "--backup",
        default="",
        help="Path to the database backup file.",
    )

    parser.add_argument(
        "--timeout",
        type=int,
        default=DEFAULT_TIMEOUT,
        help="Health-check timeout in seconds.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Treat warnings as rollback-blocking issues.",
    )

    parser.add_argument(
        "--report",
        default="rollback-check-report.json",
        help="Output report file.",
    )

    return parser.parse_args()


def main() -> int:
    args = parse_args()

    if args.timeout <= 0:
        print(
            "[ERROR] Timeout must be greater than zero.",
            file=sys.stderr,
        )
        return 2

    checker = RollbackChecker(
        app_url=args.url,
        previous_commit=args.previous_commit,
        backup_path=args.backup,
        timeout=args.timeout,
        strict=args.strict,
    )

    try:
        report = checker.run()

        report_path = Path(args.report)

        if not report_path.is_absolute():
            report_path = ROOT / report_path

        report_path.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        report_path.write_text(
            json.dumps(report, indent=2),
            encoding="utf-8",
        )

        print(f"\nReport saved: {report_path}")

        summary = report["summary"]

        print("\n" + "=" * 65)
        print("ROLLBACK READINESS SUMMARY")
        print("=" * 65)
        print(f"Passed:       {summary['passed']}")
        print(f"Failed:       {summary['failed']}")
        print(f"Warnings:     {summary['warnings']}")
        print(f"Skipped:      {summary['skipped']}")
        print(f"Rollback:     {report['overall_status']}")
        print("=" * 65)

        if not report["rollback_ready"]:
            print("\nRollback readiness blocked. Resolve reported issues.")
            return 1

        print(
            "\nReadiness checks passed. "
            "This does not prove that a rollback or database restore will succeed."
        )
        return 0

    except KeyboardInterrupt:
        print("\n[ERROR] Check interrupted.", file=sys.stderr)
        return 2

    except Exception as error:
        print(
            f"\n[ERROR] Unexpected error: {error}",
            file=sys.stderr,
        )
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
