#!/usr/bin/env python3
"""
Application : MedOrbits
File        : python/scripts/diagnostics/check_environment.py
Version     : 2.0.0
Purpose     : Application environment and runtime diagnostics.

Capabilities:
    - Inspect Python runtime and platform compatibility.
    - Validate required environment variables.
    - Detect missing or empty configuration values.
    - Check environment-specific configuration files.
    - Inspect required project directories.
    - Check directory and file permissions.
    - Verify required Python packages.
    - Detect potentially unsafe environment settings.
    - Inspect disk capacity.
    - Check timezone configuration.
    - Detect missing application resources.
    - Generate JSON, CSV and console reports.
    - Support CI-friendly exit codes.

Security:
    - Never prints environment variable values.
    - Never includes secrets in reports.
    - Does not modify environment configuration.
    - Does not install or upgrade dependencies.
    - Does not change file permissions.
    - Does not create application directories.
    - Restricts filesystem checks to configured paths.

Limitations:
    - Environment variable presence does not establish validity.
    - Package availability does not establish package security.
    - Filesystem permission checks depend on the operating system.
    - Disk capacity is measured for the filesystem containing the
      inspected path.
    - Configuration checks do not replace application startup tests.
"""

from __future__ import annotations

import argparse
import csv
import importlib.metadata
import json
import logging
import os
import platform
import shutil
import stat
import sys
import time

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional


APP_NAME = "MedOrbits"
SCRIPT_VERSION = "2.0.0"

MINIMUM_PYTHON = (3, 11)

DEFAULT_ENVIRONMENT = "development"

ENVIRONMENT_NAMES = {
    "development",
    "testing",
    "staging",
    "production",
}

REQUIRED_ENVIRONMENT_VARIABLES = {
    "production": [
        "DB_ENGINE",
        "DB_HOST",
        "DB_NAME",
        "DB_USER",
        "DB_PASSWORD",
        "SECRET_KEY",
    ],
    "staging": [
        "DB_ENGINE",
        "DB_HOST",
        "DB_NAME",
        "DB_USER",
        "DB_PASSWORD",
        "SECRET_KEY",
    ],
    "testing": [],
    "development": [],
}

OPTIONAL_ENVIRONMENT_VARIABLES = [
    "DB_PORT",
    "DATABASE_URL",
    "REDIS_URL",
    "AI_API_KEY",
    "EMAIL_HOST",
    "EMAIL_USER",
    "EMAIL_PASSWORD",
    "PAYMENT_API_KEY",
    "PAYMENT_API_SECRET",
    "CORS_ALLOWED_ORIGINS",
]

SENSITIVE_VARIABLE_PATTERNS = (
    "PASSWORD",
    "SECRET",
    "TOKEN",
    "API_KEY",
    "PRIVATE_KEY",
    "CREDENTIAL",
)

REQUIRED_DIRECTORIES = [
    "python/config",
    "python/src",
    "python/scripts",
    "python/tests",
    "python/logs",
    "python/reports",
]

OPTIONAL_DIRECTORIES = [
    "storage/uploads",
    "storage/uploads/documents",
    "storage/cache",
]

REQUIRED_FILES = [
    "python/scripts/diagnostics/check_environment.py",
]

OPTIONAL_FILES = [
    "requirements.txt",
    "pyproject.toml",
    ".env.example",
]

REQUIRED_PACKAGES = [
    "pip",
]

LOGGER = logging.getLogger("medorbits.environment.diagnostics")


# ----------------------------------------------
# Data models
# ----------------------------------------------

@dataclass
class Finding:
    category: str
    severity: str
    message: str
    details: dict[str, Any] = field(default_factory=dict)


@dataclass
class EnvironmentResult:
    application: str = APP_NAME
    version: str = SCRIPT_VERSION
    environment: str = "unknown"
    checked_at: str = ""
    python_version: str = ""
    platform: str = ""
    executable: str = ""
    findings: list[Finding] = field(default_factory=list)
    environment_variables: dict[str, Any] = field(default_factory=dict)
    directories: dict[str, Any] = field(default_factory=dict)
    files: dict[str, Any] = field(default_factory=dict)
    packages: dict[str, Any] = field(default_factory=dict)
    disk: dict[str, Any] = field(default_factory=dict)
    error: Optional[str] = None

    def add(
        self,
        category: str,
        severity: str,
        message: str,
        details: Optional[dict[str, Any]] = None,
    ) -> None:
        self.findings.append(
            Finding(
                category=category,
                severity=severity,
                message=message,
                details=details or {},
            )
        )


# ----------------------------------------------
# Logging
# ----------------------------------------------

def configure_logging(verbose: bool = False) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)s | %(levelname)s | %(message)s",
    )


# ----------------------------------------------
# General utilities
# ----------------------------------------------

def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def project_root() -> Path:
    return Path(__file__).resolve().parents[3]


def resolve_path(path: str, root: Path) -> Path:
    candidate = Path(path)

    if candidate.is_absolute():
        return candidate

    return root / candidate


def safe_relative_path(path: Path, root: Path) -> str:
    try:
        return str(path.resolve().relative_to(root.resolve()))
    except ValueError:
        return "[outside project root]"


def is_sensitive_variable(name: str) -> bool:
    normalized = name.upper()

    return any(
        pattern in normalized
        for pattern in SENSITIVE_VARIABLE_PATTERNS
    )


def format_bytes(value: int) -> str:
    size = float(value)

    for unit in ("B", "KB", "MB", "GB", "TB"):
        if size < 1024:
            return f"{size:.2f} {unit}"

        size /= 1024

    return f"{size:.2f} PB"


# ----------------------------------------------
# Runtime diagnostics
# ----------------------------------------------

def check_python_runtime(result: EnvironmentResult) -> None:
    version = sys.version_info

    result.python_version = platform.python_version()
    result.platform = platform.platform()
    result.executable = sys.executable

    if (version.major, version.minor) < MINIMUM_PYTHON:
        result.add(
            "runtime",
            "ERROR",
            "Python runtime does not meet the minimum version.",
            {
                "installed": platform.python_version(),
                "minimum": ".".join(
                    map(str, MINIMUM_PYTHON)
                ),
            },
        )
    else:
        result.add(
            "runtime",
            "INFO",
            "Python runtime version is supported.",
            {
                "installed": platform.python_version(),
                "minimum": ".".join(
                    map(str, MINIMUM_PYTHON)
                ),
            },
        )

    if sys.prefix == sys.base_prefix:
        result.add(
            "runtime",
            "WARNING",
            "Python virtual environment does not appear to be active.",
        )
    else:
        result.add(
            "runtime",
            "INFO",
            "Python virtual environment appears to be active.",
        )

    if hasattr(sys, "gettotalrefcount"):
        result.add(
            "runtime",
            "WARNING",
            "Python debug build detected.",
        )


# ----------------------------------------------
# Environment identification
# ----------------------------------------------

def detect_environment(args: argparse.Namespace) -> str:
    value = (
        args.environment
        or os.getenv("APP_ENV")
        or os.getenv("ENVIRONMENT")
        or os.getenv("NODE_ENV")
        or DEFAULT_ENVIRONMENT
    )

    return value.strip().lower()


def check_environment_name(
    environment: str,
    result: EnvironmentResult,
) -> None:

    result.environment = environment

    if environment not in ENVIRONMENT_NAMES:
        result.add(
            "configuration",
            "ERROR",
            "Unknown application environment.",
            {
                "environment": environment,
                "supported": sorted(ENVIRONMENT_NAMES),
            },
        )
        return

    result.add(
        "configuration",
        "INFO",
        "Application environment identified.",
        {"environment": environment},
    )


# ----------------------------------------------
# Environment variable diagnostics
# ----------------------------------------------

def check_environment_variables(
    environment: str,
    result: EnvironmentResult,
) -> None:

    required = REQUIRED_ENVIRONMENT_VARIABLES.get(
        environment,
        [],
    )

    for name in required:
        value = os.getenv(name)

        present = bool(value and value.strip())

        result.environment_variables[name] = {
            "required": True,
            "present": present,
            "sensitive": is_sensitive_variable(name),
        }

        if not present:
            result.add(
                "environment",
                "ERROR",
                f"Required environment variable is missing: {name}",
            )
        else:
            result.add(
                "environment",
                "INFO",
                f"Required environment variable is present: {name}",
            )

    for name in OPTIONAL_ENVIRONMENT_VARIABLES:
        value = os.getenv(name)

        result.environment_variables[name] = {
            "required": False,
            "present": bool(value and value.strip()),
            "sensitive": is_sensitive_variable(name),
        }

    if environment == "production":
        debug_value = os.getenv(
            "DEBUG",
            "",
        ).strip().lower()

        if debug_value in {"1", "true", "yes", "on"}:
            result.add(
                "security",
                "ERROR",
                "Debug mode appears enabled in production.",
                {"variable": "DEBUG"},
            )

        else:
            result.add(
                "security",
                "INFO",
                "No enabled production DEBUG setting detected.",
            )

    secret_key = os.getenv("SECRET_KEY", "")

    if secret_key and secret_key.strip():
        if len(secret_key) < 32:
            result.add(
                "security",
                "WARNING",
                "SECRET_KEY is shorter than the recommended minimum.",
            )

        common_values = {
            "secret",
            "changeme",
            "change-me",
            "password",
            "development",
            "your-secret-key",
        }

        if secret_key.strip().lower() in common_values:
            result.add(
                "security",
                "ERROR",
                "SECRET_KEY appears to use a placeholder value.",
            )


# ----------------------------------------------
# Filesystem diagnostics
# ----------------------------------------------

def check_directory(
    directory: str,
    root: Path,
    result: EnvironmentResult,
    required: bool,
) -> None:

    path = resolve_path(directory, root)
    relative = safe_relative_path(path, root)

    exists = path.is_dir()

    information = {
        "path": relative,
        "exists": exists,
        "required": required,
        "readable": False,
        "writable": False,
    }

    if exists:
        information["readable"] = os.access(
            path,
            os.R_OK,
        )

        information["writable"] = os.access(
            path,
            os.W_OK,
        )

        if not information["readable"]:
            result.add(
                "filesystem",
                "ERROR",
                f"Directory is not readable: {relative}",
            )

        elif required and not information["writable"]:
            result.add(
                "filesystem",
                "WARNING",
                f"Required directory is not writable: {relative}",
            )

        else:
            result.add(
                "filesystem",
                "INFO",
                f"Directory is available: {relative}",
            )

    elif required:
        result.add(
            "filesystem",
            "ERROR",
            f"Required directory is missing: {relative}",
        )

    else:
        result.add(
            "filesystem",
            "WARNING",
            f"Optional directory is missing: {relative}",
        )

    result.directories[directory] = information


def check_file(
    filename: str,
    root: Path,
    result: EnvironmentResult,
    required: bool,
) -> None:

    path = resolve_path(filename, root)
    relative = safe_relative_path(path, root)

    exists = path.is_file()

    information = {
        "path": relative,
        "exists": exists,
        "required": required,
        "readable": False,
    }

    if exists:
        information["readable"] = os.access(
            path,
            os.R_OK,
        )

        if information["readable"]:
            result.add(
                "filesystem",
                "INFO",
                f"File is available: {relative}",
            )
        else:
            result.add(
                "filesystem",
                "ERROR",
                f"File is not readable: {relative}",
            )

    elif required:
        result.add(
            "filesystem",
            "ERROR",
            f"Required file is missing: {relative}",
        )

    else:
        result.add(
            "filesystem",
            "INFO",
            f"Optional file is not present: {relative}",
        )

    result.files[filename] = information


# ----------------------------------------------
# Filesystem permission diagnostics
# ----------------------------------------------

def check_sensitive_file_permissions(
    root: Path,
    result: EnvironmentResult,
) -> None:

    candidates = [
        root / ".env",
        root / ".env.production",
        root / "python/config/secrets.json",
    ]

    for path in candidates:
        if not path.is_file():
            continue

        try:
            mode = stat.S_IMODE(path.stat().st_mode)

            information = {
                "path": safe_relative_path(path, root),
                "mode": oct(mode),
            }

            if os.name == "posix":
                group_access = bool(
                    mode & (stat.S_IRGRP | stat.S_IWGRP)
                )

                other_access = bool(
                    mode & (
                        stat.S_IROTH
                        | stat.S_IWOTH
                        | stat.S_IXOTH
                    )
                )

                if group_access or other_access:
                    result.add(
                        "security",
                        "WARNING",
                        "Sensitive configuration file has broad permissions.",
                        information,
                    )
                else:
                    result.add(
                        "security",
                        "INFO",
                        "Sensitive configuration file permissions are restrictive.",
                        information,
                    )

        except OSError as exc:
            result.add(
                "filesystem",
                "WARNING",
                "Could not inspect sensitive file permissions.",
                {
                    "path": safe_relative_path(path, root),
                    "error": str(exc),
                },
            )


# ----------------------------------------------
# Python dependency diagnostics
# ----------------------------------------------

def normalize_package_name(name: str) -> str:
    return name.lower().replace("_", "-").replace(".", "-")


def check_packages(result: EnvironmentResult) -> None:

    installed = {}

    try:
        for distribution in importlib.metadata.distributions():
            name = distribution.metadata.get("Name")

            if not name:
                continue

            installed[normalize_package_name(name)] = (
                distribution.version
            )

    except Exception as exc:
        result.add(
            "dependencies",
            "ERROR",
            "Could not enumerate installed Python packages.",
            {"error": str(exc)},
        )
        return

    for package in REQUIRED_PACKAGES:
        normalized = normalize_package_name(package)

        version = installed.get(normalized)

        result.packages[package] = {
            "installed": version is not None,
            "version": version,
            "required": True,
        }

        if version is None:
            result.add(
                "dependencies",
                "ERROR",
                f"Required Python package is missing: {package}",
            )
        else:
            result.add(
                "dependencies",
                "INFO",
                f"Required Python package is installed: {package}",
                {"version": version},
            )


# ----------------------------------------------
# Dependency manifest diagnostics
# ----------------------------------------------

def check_dependency_manifests(
    root: Path,
    result: EnvironmentResult,
) -> None:

    manifests = [
        "requirements.txt",
        "requirements-dev.txt",
        "pyproject.toml",
        "Pipfile",
        "poetry.lock",
        "uv.lock",
    ]

    found = []

    for manifest in manifests:
        path = root / manifest

        if path.is_file():
            found.append(manifest)

    if not found:
        result.add(
            "dependencies",
            "WARNING",
            "No recognized Python dependency manifest was found.",
        )
    else:
        result.add(
            "dependencies",
            "INFO",
            "Python dependency manifest files detected.",
            {"files": found},
        )


# ----------------------------------------------
# Disk diagnostics
# ----------------------------------------------

def check_disk_capacity(
    root: Path,
    warning_threshold_percent: float,
    result: EnvironmentResult,
) -> None:

    try:
        usage = shutil.disk_usage(root)

        used_percent = round(
            (usage.used / usage.total) * 100,
            2,
        )

        free_percent = round(
            (usage.free / usage.total) * 100,
            2,
        )

        result.disk = {
            "total_bytes": usage.total,
            "used_bytes": usage.used,
            "free_bytes": usage.free,
            "total": format_bytes(usage.total),
            "used": format_bytes(usage.used),
            "free": format_bytes(usage.free),
            "used_percent": used_percent,
            "free_percent": free_percent,
        }

        if free_percent < warning_threshold_percent:
            result.add(
                "disk",
                "WARNING",
                "Available disk capacity is below the configured threshold.",
                {
                    "free_percent": free_percent,
                    "threshold_percent": warning_threshold_percent,
                },
            )
        else:
            result.add(
                "disk",
                "INFO",
                "Available disk capacity is within the configured threshold.",
                {"free_percent": free_percent},
            )

    except OSError as exc:
        result.add(
            "disk",
            "WARNING",
            "Could not inspect disk capacity.",
            {"error": str(exc)},
        )


# ----------------------------------------------
# Timezone diagnostics
# ----------------------------------------------

def check_timezone(result: EnvironmentResult) -> None:

    timezone_name = (
        os.getenv("TZ")
        or "system default"
    )

    result.add(
        "runtime",
        "INFO",
        "Timezone configuration inspected.",
        {"timezone": timezone_name},
    )


# ----------------------------------------------
# Complete diagnostics
# ----------------------------------------------

def run_diagnostics(
    environment: str,
    root: Path,
    disk_warning_threshold: float,
) -> EnvironmentResult:

    result = EnvironmentResult(
        environment=environment,
        checked_at=utc_now(),
    )

    check_python_runtime(result)

    check_environment_name(
        environment,
        result,
    )

    check_environment_variables(
        environment,
        result,
    )

    for directory in REQUIRED_DIRECTORIES:
        check_directory(
            directory,
            root,
            result,
            required=True,
        )

    for directory in OPTIONAL_DIRECTORIES:
        check_directory(
            directory,
            root,
            result,
            required=False,
        )

    for filename in REQUIRED_FILES:
        check_file(
            filename,
            root,
            result,
            required=True,
        )

    for filename in OPTIONAL_FILES:
        check_file(
            filename,
            root,
            result,
            required=False,
        )

    check_sensitive_file_permissions(
        root,
        result,
    )

    check_packages(result)

    check_dependency_manifests(
        root,
        result,
    )

    check_disk_capacity(
        root,
        disk_warning_threshold,
        result,
    )

    check_timezone(result)

    return result


# ----------------------------------------------
# Report utilities
# ----------------------------------------------

def result_to_dict(
    result: EnvironmentResult,
) -> dict[str, Any]:
    return asdict(result)


def summarize_result(
    result: EnvironmentResult,
) -> dict[str, int]:

    summary = {
        "INFO": 0,
        "WARNING": 0,
        "ERROR": 0,
        "CRITICAL": 0,
    }

    for finding in result.findings:
        severity = finding.severity.upper()

        if severity in summary:
            summary[severity] += 1

    return summary


# ----------------------------------------------
# Console reporting
# ----------------------------------------------

def print_console_report(
    result: EnvironmentResult,
) -> None:

    print()
    print("=" * 72)
    print(f"{APP_NAME} ENVIRONMENT DIAGNOSTICS")
    print("=" * 72)

    print(f"Version      : {result.version}")
    print(f"Environment  : {result.environment}")
    print(f"Checked at   : {result.checked_at}")
    print(f"Python       : {result.python_version}")
    print(f"Platform     : {result.platform}")
    print(f"Executable   : {result.executable}")

    print("-" * 72)
    print("FINDINGS")
    print("-" * 72)

    if not result.findings:
        print("No findings recorded.")

    for finding in result.findings:
        print(
            f"[{finding.severity}] "
            f"{finding.category}: {finding.message}"
        )

        if finding.details:
            print(
                "  Details: "
                + json.dumps(
                    finding.details,
                    default=str,
                    ensure_ascii=True,
                )
            )

    print("-" * 72)
    print("SUMMARY")

    for severity, count in summarize_result(result).items():
        print(f"{severity:<10}: {count}")

    print("=" * 72)


# ----------------------------------------------
# JSON reporting
# ----------------------------------------------

def write_json_report(
    result: EnvironmentResult,
    output_path: Path,
) -> None:

    output_path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    payload = {
        "application": APP_NAME,
        "script": "check_environment.py",
        "version": SCRIPT_VERSION,
        "generated_at": utc_now(),
        "summary": summarize_result(result),
        "result": result_to_dict(result),
    }

    with output_path.open(
        "w",
        encoding="utf-8",
    ) as file:
        json.dump(
            payload,
            file,
            indent=4,
            ensure_ascii=True,
        )

    LOGGER.info(
        "JSON report written: %s",
        output_path,
    )


# ----------------------------------------------
# CSV reporting
# ----------------------------------------------

def write_csv_report(
    result: EnvironmentResult,
    output_path: Path,
) -> None:

    output_path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    with output_path.open(
        "w",
        encoding="utf-8",
        newline="",
    ) as file:

        writer = csv.DictWriter(
            file,
            fieldnames=[
                "checked_at",
                "environment",
                "category",
                "severity",
                "message",
                "details",
            ],
        )

        writer.writeheader()

        for finding in result.findings:
            writer.writerow(
                {
                    "checked_at": result.checked_at,
                    "environment": result.environment,
                    "category": finding.category,
                    "severity": finding.severity,
                    "message": finding.message,
                    "details": json.dumps(
                        finding.details,
                        default=str,
                    ),
                }
            )

    LOGGER.info(
        "CSV report written: %s",
        output_path,
    )


# ----------------------------------------------
# Exit-code evaluation
# ----------------------------------------------

def evaluate_exit_code(
    result: EnvironmentResult,
    strict: bool = False,
) -> int:

    severities = {
        finding.severity.upper()
        for finding in result.findings
    }

    if "CRITICAL" in severities or "ERROR" in severities:
        return 2

    if strict and "WARNING" in severities:
        return 1

    return 0


# ----------------------------------------------
# Command-line interface
# ----------------------------------------------

def build_argument_parser() -> argparse.ArgumentParser:

    parser = argparse.ArgumentParser(
        description=(
            "MedOrbits environment and runtime diagnostics."
        )
    )

    parser.add_argument(
        "--environment",
        choices=sorted(ENVIRONMENT_NAMES),
        help="Application environment.",
    )

    parser.add_argument(
        "--path",
        default=".",
        help="Project root directory.",
    )

    parser.add_argument(
        "--disk-warning-percent",
        type=float,
        default=10.0,
        help="Minimum free disk percentage before warning.",
    )

    parser.add_argument(
        "--format",
        choices=["console", "json", "csv", "all"],
        default="console",
        help="Report output format.",
    )

    parser.add_argument(
        "--output",
        help="Output file path for JSON or CSV report.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Return warning exit code when warnings are detected.",
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable debug logging.",
    )

    return parser


# ----------------------------------------------
# Main entry point
# ----------------------------------------------

def main() -> int:

    parser = build_argument_parser()
    args = parser.parse_args()

    configure_logging(args.verbose)

    if not 0 < args.disk_warning_percent < 100:
        LOGGER.error(
            "Disk warning percentage must be greater than 0 and less than 100."
        )
        return 2

    root = Path(args.path).resolve()

    if not root.exists() or not root.is_dir():
        LOGGER.error(
            "Project root does not exist or is not a directory: %s",
            root,
        )
        return 2

    environment = detect_environment(args)

    result = run_diagnostics(
        environment=environment,
        root=root,
        disk_warning_threshold=args.disk_warning_percent,
    )

    if args.format in {"console", "all"}:
        print_console_report(result)

    if args.format == "json":
        output = (
            resolve_path(args.output, root)
            if args.output
            else root / "python/reports/environment/environment-diagnostics.json"
        )

        write_json_report(
            result,
            output,
        )

    elif args.format == "csv":
        output = (
            resolve_path(args.output, root)
            if args.output
            else root / "python/reports/environment/environment-diagnostics.csv"
        )

        write_csv_report(
            result,
            output,
        )

    elif args.format == "all":
        report_directory = root / "python/reports/environment"

        write_json_report(
            result,
            report_directory / "environment-diagnostics.json",
        )

        write_csv_report(
            result,
            report_directory / "environment-diagnostics.csv",
        )

    return evaluate_exit_code(
        result,
        strict=args.strict,
    )


if __name__ == "__main__":
    sys.exit(main())
