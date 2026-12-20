#!/usr/bin/env python3
#
# MEDORBITS - Rollback Readiness Checker
# =======================================
#
# Read-only pre-rollback safety verification.
#
# Checks:
#   1. Project structure
#   2. Application URL configuration
#   3. Current application health
#   4. Previous deployment metadata
#   5. Current Git commit
#   6. Previous known-good Git commit
#   7. Rollback manifest
#   8. Database engine configuration
#   9. Database backup availability
#  10. Migration inventory
#  11. Rollback procedure configuration
#  12. Generates a JSON report
#
# Security:
#   - Validates and normalizes application URLs.
#   - Rejects embedded URL credentials.
#   - Uses certificate-verified HTTPS.
#   - Rejects cross-origin redirects.
#   - Rejects HTTPS-to-HTTP redirects.
#   - Restricts health checks to the configured origin.
#   - Limits HTTP response body size.
#   - Does not expose database credentials.
#   - Does not execute rollback commands.
#   - Does not modify application source files.
#   - Writes reports atomically.
#
# Python: 3.10+
#
# Usage:
#   python scripts/rollback-check.py
#   python scripts/rollback-check.py —url https://medorbits.in
#   python scripts/rollback-check.py —previous-commit <git-sha>
#   python scripts/rollback-check.py —strict
#   python scripts/rollback-check.py —report rollback-report.json
#
# Environment:
#   APP_URL
#   DEPLOYMENT_ID
#   PREVIOUS_DEPLOYMENT_ID
#   CURRENT_GIT_COMMIT
#   PREVIOUS_GIT_COMMIT
#   BACKUP_PATH
#   BACKUP_TIMESTAMP
#   DATABASE_TYPE
#   ROLLBACK_COMMAND
#
# Exit codes:
#   0 = Rollback readiness checks passed
#   1 = Rollback blocked or strict-mode warning
#   2 = Execution or configuration error
#

from __future__ import annotations

import argparse
import json
import math
import os
import platform
import re
import shutil
import ssl
import subprocess
import sys
import tempfile
import time

from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import unquote, urljoin, urlsplit, urlunsplit
from urllib.request import (
    HTTPRedirectHandler,
    HTTPSHandler,
    HTTPHandler,
    Request,
    build_opener,
)


# ============================================================
# APPLICATION CONSTANTS
# ============================================================

APP_NAME = “MEDORBITS”
VERSION = “2.0.0”
POLICY_ID = “MO-ROLLBACK-READINESS-001”

ROOT = Path(__file__).resolve().parent.parent

DEFAULT_TIMEOUT = 15
MAX_TIMEOUT = 300
MAX_RESPONSE_BYTES = 1024 * 1024
MAX_COMMAND_OUTPUT = 2000
MAX_METADATA_LENGTH = 200

HTTP_USER_AGENT = “MEDORBITS-Rollback-Checker/2.0”

UNHEALTHY_STATUSES = {
    “unhealthy”,
    “failed”,
    “error”,
    “fail”,
}

ROLLBACK_METADATA_FILES = [
    “deployment/rollback.json”,
    “deployment/rollback-manifest.json”,
]

MIGRATION_DIRECTORIES = [
    “migrations”,
    “database/migrations”,
    “db/migrations”,
]

BACKUP_DIRECTORIES = [
    “backups”,
    “backup”,
    “database/backups”,
]

IGNORED_DIRS = {
    “.git”,
    “node_modules”,
    “.venv”,
    “venv”,
    “__pycache__”,
    “dist”,
    “build”,
}

BACKUP_EXTENSIONS = {
    “.sql”,
    “.dump”,
    “.backup”,
    “.gz”,
    “.zip”,
}


# ============================================================
# EXCEPTIONS
# ============================================================

class RollbackCheckError(Exception):
    “””Base exception for rollback readiness checks.”””


class InvalidTargetError(RollbackCheckError):
    “””Raised when an application URL is invalid.”””


class UnsafeRedirectError(RollbackCheckError):
    “””Raised when a redirect violates the security policy.”””


# ============================================================
# GENERAL HELPERS
# ============================================================

def utc_now() -> datetime:
    “””Return the current UTC time.”””

    return datetime.now(timezone.utc)


def safe_text(
    value: str | None,
    maximum_length: int = MAX_METADATA_LENGTH,
) -> str:
    “””Remove control characters and limit externally supplied text.”””

    if not value:
        return “”

    cleaned = “”.join(
        character
        for character in str(value)
        if character.isprintable()
    ).strip()

    return cleaned[:maximum_length]


def validate_percent_encoding(
    value: str,
    label: str,
) -> None:
    “””Reject malformed percent-encoding sequences.”””

    if re.search(r”%(?![0-9a-fA-F]{2})”, value):
        raise InvalidTargetError(
            f”{label} contains malformed percent encoding.”
        )


def reject_path_traversal(
    path: str,
    label: str,
) -> None:
    “””Reject path traversal, encoded separators and backslashes.”””

    current = path

    for _ in range(3):
        validate_percent_encoding(current, label)

        if “\\” in current:
            raise InvalidTargetError(
                f”{label} must not contain backslashes.”
            )

        if re.search(
            r”%(?:2f|5c)”,
            current,
            re.IGNORECASE,
        ):
            raise InvalidTargetError(
                f”{label} must not contain encoded path separators.”
            )

        if any(
            segment in {“.”, “..”}
            for segment in current.split(“/“)
        ):
            raise InvalidTargetError(
                f”{label} contains a path traversal segment.”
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
    “””
    Validate and normalize the application base URL.

    Examples accepted:
      https://medorbits.in
      https://www.medorbits.in/
      https://medorbits.in:8443
      http://localhost:3000

    Query strings, fragments and embedded credentials are rejected.
    “””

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
            “Application URL must not contain a query or fragment.”
        )

    try:
        parsed = urlsplit(value)
        hostname = parsed.hostname
        port = parsed.port

    except ValueError as exc:
        raise InvalidTargetError(
            f”Malformed application URL: {exc}”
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
            “Embedded URL credentials are not permitted.”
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

    return urlunsplit(
        (
            scheme,
            parsed.netloc,
            normalized_path,
            “”,
            “”,
        )
    )


def validate_endpoint(endpoint: str) -> str:
    “””Accept only safe application-relative endpoint paths.”””

    if not isinstance(endpoint, str) or not endpoint.strip():
        raise InvalidTargetError(
            “Health endpoint must be a non-empty string.”
        )

    endpoint = endpoint.strip()

    if any(
        character.isspace() or ord(character) < 32
        for character in endpoint
    ):
        raise InvalidTargetError(
            “Health endpoint contains whitespace or control characters.”
        )

    try:
        parsed = urlsplit(endpoint)

    except ValueError as exc:
        raise InvalidTargetError(
            f”Invalid health endpoint: {exc}”
        ) from exc

    if parsed.scheme or parsed.netloc:
        raise InvalidTargetError(
            “Absolute or external health endpoints are not permitted.”
        )

    if endpoint.startswith(“//“):
        raise InvalidTargetError(
            “Protocol-relative health endpoints are not permitted.”
        )

    if parsed.fragment:
        raise InvalidTargetError(
            “Health endpoint fragments are not permitted.”
        )

    if not parsed.path:
        raise InvalidTargetError(
            “Health endpoint must contain a path.”
        )

    reject_path_traversal(
        parsed.path,
        “Health endpoint path”,
    )

    return parsed.path.lstrip(“/“) + (
        f”?{parsed.query}” if parsed.query else “”
    )


def origin_tuple(url: str) -> tuple[str, str, int]:
    “””Return the normalized origin of a URL.”””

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
    “””Allow only redirects to the configured application origin.”””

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
            old_parts = urlsplit(request.full_url)
            new_parts = urlsplit(newurl)

            old_origin = origin_tuple(request.full_url)

            if (
                not new_parts.scheme
                or not new_parts.hostname
                or new_parts.username is not None
                or new_parts.password is not None
            ):
                raise UnsafeRedirectError(
                    “Redirect destination is invalid or contains credentials.”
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
            old_parts.scheme.lower() == “https”
            and new_parts.scheme.lower() != “https”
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
    “””Build an HTTP opener with verified TLS and controlled redirects.”””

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
    “””Read a bounded HTTP response body.”””

    raw_body = response.read(maximum_bytes + 1)

    if len(raw_body) > maximum_bytes:
        raise RollbackCheckError(
            f”HTTP response exceeded {maximum_bytes} bytes.”
        )

    return raw_body.decode(
        “utf-8”,
        errors=“replace”,
    )


# ============================================================
# ROLLBACK CHECKER
# ============================================================

class RollbackChecker:

    def __init__(
        self,
        app_url: str = “”,
        previous_commit: str = “”,
        backup_path: str = “”,
        timeout: int = DEFAULT_TIMEOUT,
        strict: bool = False,
    ) -> None:

        self.app_url = (
            validate_application_url(app_url)
            if app_url
            else “”
        )

        self.previous_commit = (
            previous_commit
            or os.getenv(“PREVIOUS_GIT_COMMIT”, “”)
        ).strip()

        self.backup_path = (
            backup_path
            or os.getenv(“BACKUP_PATH”, “”)
        ).strip()

        if timeout <= 0 or timeout > MAX_TIMEOUT:
            raise ValueError(
                f”Timeout must be between 1 and {MAX_TIMEOUT} seconds.”
            )

        self.timeout = timeout
        self.strict = strict

        self.results: list[dict[str, Any]] = []
        self.started_at = time.time()

        self.opener = (
            build_safe_opener(self.app_url)
            if self.app_url
            else None
        )

    # ———————————————————
    # RESULT MANAGEMENT
    # ———————————————————

    def add(
        self,
        name: str,
        status: str,
        message: str,
        details: dict[str, Any] | None = None,
        duration: float = 0.0,
    ) -> None:

        result: dict[str, Any] = {
            “name”: name,
            “status”: status,
            “message”: safe_text(message, 500),
            “duration_seconds”: round(
                max(0.0, duration),
                3,
            ),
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

        print(
            f”{symbol} {name}: {result[‘message’]}”
        )

    # ———————————————————
    # SUBPROCESS EXECUTION
    # ———————————————————

    def run_command(
        self,
        command: list[str],
        timeout: int = 30,
    ) -> tuple[bool, str]:

        if not command or not all(
            isinstance(item, str) and item
            for item in command
        ):
            return False, “Invalid command arguments.”

        try:
            result = subprocess.run(
                command,
                cwd=ROOT,
                capture_output=True,
                text=True,
                timeout=timeout,
                check=False,
                shell=False,
            )

            output = (
                result.stdout.strip()
                + “\n”
                + result.stderr.strip()
            ).strip()

            return (
                result.returncode == 0,
                output[-MAX_COMMAND_OUTPUT:],
            )

        except FileNotFoundError:
            return (
                False,
                f”Required command is unavailable: {command[0]}”,
            )

        except subprocess.TimeoutExpired:
            return (
                False,
                f”Command timed out after {timeout} seconds.”,
            )

        except OSError as exc:
            return (
                False,
                f”Command execution failed ({type(exc).__name__}).”,
            )

    # ———————————————————
    # PROJECT STRUCTURE
    # ———————————————————

    def check_project(self) -> None:

        package_file = ROOT / “package.json”

        if not package_file.is_file():
            self.add(
                “Project structure”,
                “FAIL”,
                “package.json is missing.”,
            )
            return

        try:
            package_data = json.loads(
                package_file.read_text(encoding=“utf-8”)
            )

            if not isinstance(package_data, dict):
                raise ValueError(
                    “package.json must contain a JSON object.”
                )

        except (OSError, json.JSONDecodeError, ValueError):
            self.add(
                “Project structure”,
                “FAIL”,
                “package.json is unreadable or invalid JSON.”,
            )
            return

        self.add(
            “Project structure”,
            “PASS”,
            “MEDORBITS project structure detected.”,
            {
                “project_root”: str(ROOT),
                “package_name”: safe_text(
                    str(package_data.get(“name”, “not-provided”))
                ),
            },
        )

    # ———————————————————
    # APPLICATION URL AND HEALTH
    # ———————————————————

    def check_application(self) -> None:

        if not self.app_url:
            self.add(
                “Application URL”,
                “WARN”,
                “APP_URL is not configured; remote health check skipped.”,
            )
            return

        parsed = urlsplit(self.app_url)

        self.add(
            “Application URL”,
            “PASS”,
            f”Application URL configured: {self.app_url}”,
            {
                “scheme”: parsed.scheme,
                “hostname”: parsed.hostname,
            },
        )

        endpoint = “health”

        try:
            safe_endpoint = validate_endpoint(endpoint)

            health_url = urljoin(
                self.app_url,
                safe_endpoint,
            )

            if origin_tuple(health_url) != origin_tuple(self.app_url):
                raise InvalidTargetError(
                    “Health endpoint resolved outside the configured origin.”
                )

        except InvalidTargetError as exc:
            self.add(
                “Current application health”,
                “FAIL”,
                str(exc),
            )
            return

        request = Request(
            health_url,
            headers={
                “User-Agent”: HTTP_USER_AGENT,
                “Accept”: “application/json”,
                “Connection”: “close”,
            },
            method=“GET”,
        )

        start = time.perf_counter()

        try:
            with self.opener.open(
                request,
                timeout=self.timeout,
            ) as response:

                elapsed = time.perf_counter() - start
                status_code = int(response.status)

                body = read_limited_response(response)

                if status_code != 200:
                    self.add(
                        “Current application health”,
                        “FAIL”,
                        f”Health endpoint returned HTTP {status_code}.”,
                        duration=elapsed,
                    )
                    return

                try:
                    payload = json.loads(body)
                except json.JSONDecodeError:
                    payload = None

                if isinstance(payload, dict):
                    health_status = str(
                        payload.get(“status”, “”)
                    ).strip().lower()

                    if health_status in UNHEALTHY_STATUSES:
                        self.add(
                            “Current application health”,
                            “FAIL”,
                            (
                                “Application reports unhealthy status: “
                                f”{health_status}.”
                            ),
                            duration=elapsed,
                        )
                        return

                self.add(
                    “Current application health”,
                    “PASS”,
                    f”HTTP 200; response time {elapsed:.3f}s.”,
                    {
                        “endpoint”: “/health”,
                        “http_status”: status_code,
                        “response_type”: (
                            “json”
                            if isinstance(payload, dict)
                            else “non-json”
                        ),
                    },
                    elapsed,
                )

        except HTTPError as exc:
            elapsed = time.perf_counter() - start
            status_code = exc.code
            exc.close()

            self.add(
                “Current application health”,
                “FAIL”,
                f”Health endpoint returned HTTP {status_code}.”,
                duration=elapsed,
            )

        except (
            URLError,
            TimeoutError,
            OSError,
            RollbackCheckError,
        ) as exc:

            elapsed = time.perf_counter() - start

            if isinstance(exc, URLError):
                reason = exc.reason
                if isinstance(reason, (str, OSError, TimeoutError)):
                    message = str(reason)
                else:
                    message = “Network request failed.”
            else:
                message = str(exc)

            self.add(
                “Current application health”,
                “FAIL”,
                f”Health check failed: {message[:250]}”,
                duration=elapsed,
            )

    # ———————————————————
    # DEPLOYMENT METADATA
    # ———————————————————

    def check_deployment_metadata(self) -> None:

        current_id = safe_text(
            os.getenv(“DEPLOYMENT_ID”)
        )

        previous_id = safe_text(
            os.getenv(“PREVIOUS_DEPLOYMENT_ID”)
        )

        if current_id and previous_id:

            if current_id == previous_id:
                self.add(
                    “Deployment metadata”,
                    “FAIL”,
                    “Current and previous deployment IDs are identical.”,
                )
            else:
                self.add(
                    “Deployment metadata”,
                    “PASS”,
                    “Current and previous deployment IDs are distinct.”,
                    {
                        “current_deployment_id”: current_id,
                        “previous_deployment_id”: previous_id,
                    },
                )

        elif previous_id:
            self.add(
                “Deployment metadata”,
                “PASS”,
                “Previous deployment ID is configured.”,
                {
                    “previous_deployment_id”: previous_id,
                },
            )

        else:
            self.add(
                “Deployment metadata”,
                “WARN”,
                “PREVIOUS_DEPLOYMENT_ID is not configured.”,
            )

        backup_timestamp = safe_text(
            os.getenv(“BACKUP_TIMESTAMP”)
        )

        if backup_timestamp:
            try:
                parsed_timestamp = datetime.fromisoformat(
                    backup_timestamp.replace(“Z”, “+00:00”)
                )

                if parsed_timestamp.tzinfo is None:
                    raise ValueError(
                        “Backup timestamp must include a timezone.”
                    )

                self.add(
                    “Backup timestamp metadata”,
                    “PASS”,
                    “Backup timestamp is configured and valid.”,
                    {
                        “backup_timestamp”: parsed_timestamp.isoformat(),
                    },
                )

            except ValueError:
                self.add(
                    “Backup timestamp metadata”,
                    “FAIL”,
                    “BACKUP_TIMESTAMP must be a valid ISO 8601 timestamp with timezone.”,
                )
        else:
            self.add(
                “Backup timestamp metadata”,
                “WARN”,
                “BACKUP_TIMESTAMP is not configured.”,
            )

    # ———————————————————
    # GIT ROLLBACK REFERENCE
    # ———————————————————

    def check_git(self) -> None:

        if not shutil.which(“git”):
            self.add(
                “Git rollback reference”,
                “SKIP”,
                “Git executable is not installed or not available in PATH.”,
            )
            return

        success, current_output = self.run_command(
            [
                “git”,
                “rev-parse”,
                “—verify”,
                “HEAD”,
            ]
        )

        if not success:
            self.add(
                “Current Git commit”,
                “WARN”,
                “Could not identify the current Git commit.”,
            )
            return

        current_commit = current_output.strip().splitlines()[0]

        if not re.fullmatch(
            r”[0-9a-fA-F]{40,64}”,
            current_commit,
        ):
            self.add(
                “Current Git commit”,
                “FAIL”,
                “Git returned an invalid current commit reference.”,
            )
            return

        configured_current = safe_text(
            os.getenv(“CURRENT_GIT_COMMIT”)
        )

        self.add(
            “Current Git commit”,
            “PASS”,
            current_commit[:12],
            {
                “commit”: current_commit,
            },
        )

        if configured_current:
            if not re.fullmatch(
                r”[0-9a-fA-F]{7,64}”,
                configured_current,
            ):
                self.add(
                    “Configured current Git commit”,
                    “FAIL”,
                    “CURRENT_GIT_COMMIT is not a valid hexadecimal Git SHA.”,
                )
            elif not current_commit.lower().startswith(
                configured_current.lower()
            ):
                self.add(
                    “Configured current Git commit”,
                    “WARN”,
                    “CURRENT_GIT_COMMIT does not match the checked-out HEAD.”,
                )
            else:
                self.add(
                    “Configured current Git commit”,
                    “PASS”,
                    “CURRENT_GIT_COMMIT matches the checked-out HEAD.”,
                )

        if not self.previous_commit:
            self.add(
                “Previous Git commit”,
                “WARN”,
                “PREVIOUS_GIT_COMMIT is not configured.”,
            )
            return

        if not re.fullmatch(
            r”[0-9a-fA-F]{7,64}”,
            self.previous_commit,
        ):
            self.add(
                “Previous Git commit”,
                “FAIL”,
                “Previous commit must be a valid hexadecimal Git SHA.”,
            )
            return

        success, _ = self.run_command(
            [
                “git”,
                “cat-file”,
                “-e”,
                f”{self.previous_commit}^{{commit}}”,
            ]
        )

        if success:
            self.add(
                “Previous Git commit”,
                “PASS”,
                f”Rollback commit exists: {self.previous_commit[:12]}”,
            )
        else:
            self.add(
                “Previous Git commit”,
                “FAIL”,
                “Previous commit was not found in the local Git repository.”,
            )

    # ———————————————————
    # ROLLBACK MANIFEST
    # ———————————————————

    def check_rollback_metadata(self) -> None:

        found = False

        for relative_path in ROLLBACK_METADATA_FILES:
            path = ROOT / relative_path

            if not path.is_file() or path.is_symlink():
                continue

            found = True

            try:
                metadata = json.loads(
                    path.read_text(encoding=“utf-8”)
                )

                if not isinstance(metadata, dict):
                    raise ValueError(
                        “Rollback metadata must be a JSON object.”
                    )

                required_fields = [
                    “previous_release”,
                    “database_compatibility”,
                ]

                missing = [
                    field
                    for field in required_fields
                    if field not in metadata
                ]

                if missing:
                    self.add(
                        “Rollback metadata”,
                        “WARN”,
                        f”{relative_path} is missing required review fields.”,
                        {
                            “missing_fields”: missing,
                        },
                    )
                else:
                    self.add(
                        “Rollback metadata”,
                        “PASS”,
                        f”Valid rollback metadata found in {relative_path}.”,
                    )

            except (
                json.JSONDecodeError,
                OSError,
                ValueError,
            ):
                self.add(
                    “Rollback metadata”,
                    “FAIL”,
                    f”Rollback metadata is invalid or unreadable: {relative_path}.”,
                )

        if not found:
            self.add(
                “Rollback metadata”,
                “WARN”,
                “No rollback manifest found.”,
            )

    # ———————————————————
    # DATABASE TYPE
    # ———————————————————

    def check_database_type(self) -> None:

        database_type = (
            os.getenv(“DATABASE_TYPE”, “”)
            .strip()
            .lower()
        )

        supported = {
            “mysql”,
            “postgresql”,
            “postgres”,
        }

        if database_type in supported:
            self.add(
                “Database configuration”,
                “PASS”,
                f”Database type configured: {database_type}.”,
            )

        elif database_type:
            self.add(
                “Database configuration”,
                “WARN”,
                “DATABASE_TYPE is not a recognized supported value.”,
            )

        else:
            self.add(
                “Database configuration”,
                “WARN”,
                “DATABASE_TYPE is not configured.”,
            )

    # ———————————————————
    # DATABASE BACKUP
    # ———————————————————

    def check_database_backup(self) -> None:

        if self.backup_path:
            path = Path(
                self.backup_path
            ).expanduser()

            if not path.is_absolute():
                path = ROOT / path

            try:
                if path.is_symlink():
                    self.add(
                        “Database backup”,
                        “FAIL”,
                        “Configured backup path must not be a symbolic link.”,
                    )
                    return

                if not path.exists():
                    self.add(
                        “Database backup”,
                        “FAIL”,
                        “Configured backup path does not exist.”,
                        {
                            “path”: str(path),
                        },
                    )
                    return

                if not path.is_file():
                    self.add(
                        “Database backup”,
                        “FAIL”,
                        “Configured backup path is not a regular file.”,
                        {
                            “path”: str(path),
                        },
                    )
                    return

                stat = path.stat()

                if stat.st_size <= 0:
                    self.add(
                        “Database backup”,
                        “FAIL”,
                        “Configured backup file is empty.”,
                        {
                            “path”: str(path),
                        },
                    )
                    return

                self.add(
                    “Database backup”,
                    “PASS”,
                    “Configured backup file exists and is non-empty.”,
                    {
                        “path”: str(path.resolve()),
                        “size_bytes”: stat.st_size,
                        “modified_at”: datetime.fromtimestamp(
                            stat.st_mtime,
                            timezone.utc,
                        ).isoformat(),
                    },
                )

            except OSError:
                self.add(
                    “Database backup”,
                    “FAIL”,
                    “Configured backup file could not be inspected.”,
                )

            return

        discovered: list[Path] = []

        for directory_name in BACKUP_DIRECTORIES:
            directory = ROOT / directory_name

            if not directory.is_dir() or directory.is_symlink():
                continue

            try:
                for path in directory.rglob(“*”):

                    if any(
                        part in IGNORED_DIRS
                        for part in path.parts
                    ):
                        continue

                    if path.is_symlink():
                        continue

                    if (
                        path.is_file()
                        and path.suffix.lower() in BACKUP_EXTENSIONS
                        and path.stat().st_size > 0
                    ):
                        discovered.append(path)

            except OSError:
                continue

        if discovered:
            newest = max(
                discovered,
                key=lambda item: item.stat().st_mtime,
            )

            self.add(
                “Database backup”,
                “WARN”,
                (
                    “A backup file was found, but its integrity “
                    “and restorability were not verified.”
                ),
                {
                    “file”: str(newest.relative_to(ROOT)),
                    “size_bytes”: newest.stat().st_size,
                    “modified_at”: datetime.fromtimestamp(
                        newest.stat().st_mtime,
                        timezone.utc,
                    ).isoformat(),
                },
            )

        else:
            self.add(
                “Database backup”,
                “FAIL”,
                “No database backup file was found or configured.”,
            )

    # ———————————————————
    # DATABASE MIGRATIONS
    # ———————————————————

    def check_migrations(self) -> None:

        directories = [
            ROOT / item
            for item in MIGRATION_DIRECTORIES
            if (ROOT / item).is_dir()
            and not (ROOT / item).is_symlink()
        ]

        if not directories:
            self.add(
                “Database migrations”,
                “WARN”,
                “No recognized migration directory found.”,
            )
            return

        migration_files: list[Path] = []

        for directory in directories:
            try:
                for path in directory.rglob(“*”):

                    if any(
                        part in IGNORED_DIRS
                        for part in path.parts
                    ):
                        continue

                    if path.is_symlink():
                        continue

                    if (
                        path.is_file()
                        and path.suffix.lower()
                        in {
                            “.sql”,
                            “.js”,
                            “.cjs”,
                            “.mjs”,
                            “.py”,
                        }
                    ):
                        migration_files.append(path)

            except OSError:
                continue

        if migration_files:
            self.add(
                “Database migrations”,
                “WARN”,
                (
                    f”Found {len(migration_files)} migration file(s). “
                    “Rollback compatibility requires manual verification.”
                ),
                {
                    “directories”: [
                        str(path.relative_to(ROOT))
                        for path in directories
                    ],
                    “migration_file_count”: len(migration_files),
                },
            )

        else:
            self.add(
                “Database migrations”,
                “WARN”,
                (
                    “Migration directories exist but contain no “
                    “recognized migration files.”
                ),
            )

    # ———————————————————
    # ROLLBACK PROCEDURE
    # ———————————————————

    def check_rollback_command(self) -> None:

        command = os.getenv(
            “ROLLBACK_COMMAND”,
            “”,
        ).strip()

        if not command:
            self.add(
                “Rollback procedure”,
                “WARN”,
                (
                    “ROLLBACK_COMMAND is not configured. “
                    “No rollback command will be executed.”
                ),
            )
            return

        self.add(
            “Rollback procedure”,
            “WARN”,
            (
                “A rollback command is configured but has not “
                “been executed or tested.”
            ),
        )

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

        blocked = (
            failed > 0
            or (self.strict and warnings > 0)
        )

        if blocked:
            overall_status = “BLOCKED”
        elif warnings:
            overall_status = “READY_WITH_WARNINGS”
        else:
            overall_status = “READY”

        return {
            “application”: APP_NAME,
            “version”: VERSION,
            “policy”: POLICY_ID,
            “verification”: “rollback-readiness”,
            “project_root”: str(ROOT),
            “target”: self.app_url or “not-configured”,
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
            “rollback_ready”: not blocked,
            “overall_status”: overall_status,
            “strict_mode”: self.strict,
            “execution_performed”: False,
            “results”: self.results,
        }

    # ———————————————————
    # RUNNER
    # ———————————————————

    def run(self) -> dict[str, Any]:

        print(“\n” + “=“ * 65)
        print(f”{APP_NAME} — ROLLBACK READINESS CHECK”)
        print(“=“ * 65)
        print(f”Version: {VERSION}”)
        print(f”Project: {ROOT}”)
        print(“Mode: READ-ONLY — no rollback will be executed.\n”)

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


# ============================================================
# CLI
# ============================================================

def parse_args() -> argparse.Namespace:

    parser = argparse.ArgumentParser(
        description=(
            “MEDORBITS rollback-readiness verification.”
        )
    )

    parser.add_argument(
        “—url”,
        default=os.getenv(“APP_URL”, “”),
        help=“Current application base URL.”,
    )

    parser.add_argument(
        “—previous-commit”,
        default=“”,
        help=“Previous known-good Git commit SHA.”,
    )

    parser.add_argument(
        “—backup”,
        default=“”,
        help=“Path to the database backup file.”,
    )

    parser.add_argument(
        “—timeout”,
        type=int,
        default=DEFAULT_TIMEOUT,
        help=“Health-check timeout in seconds.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Treat warnings as rollback-blocking issues.”,
    )

    parser.add_argument(
        “—report”,
        type=Path,
        default=Path(“rollback-check-report.json”),
        help=“Output JSON report path.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {VERSION}”,
    )

    return parser.parse_args()


# ============================================================
# ATOMIC REPORT WRITER
# ============================================================

def write_report(
    report_path: Path,
    report: dict[str, Any],
) -> Path:
    “””Write the report using an atomic replacement.”””

    destination = report_path.expanduser()

    if not destination.is_absolute():
        destination = ROOT / destination

    parent = destination.parent
    parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    if destination.is_symlink():
        raise OSError(
            “Report destination must not be a symbolic link.”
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

    if args.timeout <= 0 or args.timeout > MAX_TIMEOUT:
        print(
            f”[ERROR] Timeout must be between 1 and {MAX_TIMEOUT} seconds.”,
            file=sys.stderr,
        )
        return 2

    if args.url:
        try:
            args.url = validate_application_url(
                args.url
            )
        except InvalidTargetError as exc:
            print(
                f”[ERROR] Invalid application URL: {exc}”,
                file=sys.stderr,
            )
            return 2

    try:
        checker = RollbackChecker(
            app_url=args.url,
            previous_commit=args.previous_commit,
            backup_path=args.backup,
            timeout=args.timeout,
            strict=args.strict,
        )

        report = checker.run()

        saved_path = write_report(
            args.report,
            report,
        )

        print(
            f”\nReport saved: {saved_path}”
        )

        summary = report[“summary”]

        print(“\n” + “=“ * 65)
        print(“ROLLBACK READINESS SUMMARY”)
        print(“=“ * 65)
        print(f”Passed:       {summary[‘passed’]}”)
        print(f”Failed:       {summary[‘failed’]}”)
        print(f”Warnings:     {summary[‘warnings’]}”)
        print(f”Skipped:      {summary[‘skipped’]}”)
        print(f”Rollback:     {report[‘overall_status’]}”)
        print(“=“ * 65)

        if not report[“rollback_ready”]:
            print(
                “\nRollback readiness blocked. Resolve the reported issues.”
            )
            return 1

        print(
            “\nReadiness checks completed. “
            “This does not prove that a rollback or database restore will succeed.”
        )

        return 0

    except KeyboardInterrupt:
        print(
            “\n[ERROR] Check interrupted.”,
            file=sys.stderr,
        )
        return 2

    except (OSError, ValueError, RollbackCheckError) as exc:
        print(
            f”\n[ERROR] {type(exc).__name__}: {exc}”,
            file=sys.stderr,
        )
        return 2

    except Exception as exc:
        print(
            (
                “\n[ERROR] Unexpected execution error “
                f”({type(exc).__name__}).”
            ),
            file=sys.stderr,
        )
        return 2


if __name__ == “__main__”:
    raise SystemExit(main())
