#!/usr/bin/env python3
"""
Application : MedOrbits
File        : python/scripts/diagnostics/check_runtime.py
Version     : 2.0.0
Purpose     : Application runtime and operational health diagnostics.

Capabilities:
    - Inspect Python runtime compatibility.
    - Inspect operating system and platform information.
    - Check process ID and execution context.
    - Measure process uptime.
    - Inspect CPU and memory utilization.
    - Inspect system disk capacity.
    - Check configured application directories.
    - Inspect running process resource consumption.
    - Detect missing runtime dependencies.
    - Check configured service endpoints.
    - Check application runtime configuration.
    - Detect debug mode in production.
    - Generate JSON, CSV and console reports.
    - Support CI-friendly exit codes.

Security:
    - Does not terminate or restart processes.
    - Does not modify runtime configuration.
    - Does not expose environment variable values.
    - Uses read-only process and system inspection.
    - Performs HTTP GET checks only when explicitly configured.
    - Does not send credentials to service endpoints.
    - Does not execute application commands.

Limitations:
    - CPU and memory measurements depend on operating system support.
    - Process uptime is measured from the current Python process.
    - HTTP endpoint checks do not establish complete application health.
    - Resource measurements are snapshots.
    - Optional process metrics require psutil.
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
import sys
import time
import urllib.error
import urllib.request

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional


APP_NAME = "MedOrbits"
SCRIPT_VERSION = "2.0.0"

MINIMUM_PYTHON = (3, 11)

DEFAULT_HTTP_TIMEOUT = 10
DEFAULT_DISK_WARNING_PERCENT = 10.0
DEFAULT_MEMORY_WARNING_PERCENT = 90.0
DEFAULT_CPU_WARNING_PERCENT = 90.0

DEFAULT_RUNTIME_DIRECTORIES = [
    "python",
    "python/src",
    "python/logs",
    "python/reports",
    "storage",
]

DEFAULT_REQUIRED_PACKAGES = [
    "pip",
]

LOGGER = logging.getLogger("medorbits.runtime.diagnostics")

PROCESS_START_TIME = time.time()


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
class RuntimeResult:
    application: str = APP_NAME
    version: str = SCRIPT_VERSION
    checked_at: str = ""
    python_version: str = ""
    python_executable: str = ""
    operating_system: str = ""
    architecture: str = ""
    hostname: str = ""
    process_id: int = 0
    uptime_seconds: float = 0.0
    cpu_percent: Optional[float] = None
    memory_percent: Optional[float] = None
    memory_available_bytes: Optional[int] = None
    disk_free_bytes: Optional[int] = None
    environment: str = "unknown"
    directories: dict[str, Any] = field(default_factory=dict)
    packages: dict[str, Any] = field(default_factory=dict)
    endpoints: dict[str, Any] = field(default_factory=dict)
    findings: list[Finding] = field(default_factory=list)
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


def format_bytes(value: Optional[int]) -> str:
    if value is None:
        return "Unavailable"

    size = float(value)

    for unit in ("B", "KB", "MB", "GB", "TB"):
        if size < 1024:
            return f"{size:.2f} {unit}"

        size /= 1024

    return f"{size:.2f} PB"


def get_environment() -> str:
    return (
        os.getenv("APP_ENV")
        or os.getenv("ENVIRONMENT")
        or os.getenv("NODE_ENV")
        or "development"
    ).strip().lower()


# ----------------------------------------------
# Python runtime diagnostics
# ----------------------------------------------

def check_python_runtime(result: RuntimeResult) -> None:
    version = sys.version_info

    result.python_version = platform.python_version()
    result.python_executable = sys.executable

    if (version.major, version.minor) < MINIMUM_PYTHON:
        result.add(
            "runtime",
            "ERROR",
            "Python version is below the supported minimum.",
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
            "No active Python virtual environment detected.",
        )
    else:
        result.add(
            "runtime",
            "INFO",
            "Python virtual environment detected.",
        )


# ----------------------------------------------
# Operating system diagnostics
# ----------------------------------------------

def check_operating_system(result: RuntimeResult) -> None:

    result.operating_system = platform.platform()
    result.architecture = platform.machine()
    result.hostname = platform.node()

    result.add(
        "system",
        "INFO",
        "Operating system information collected.",
        {
            "system": platform.system(),
            "release": platform.release(),
            "architecture": result.architecture,
            "hostname": result.hostname,
        },
    )


# ----------------------------------------------
# Process diagnostics
# ----------------------------------------------

def check_process(result: RuntimeResult) -> None:

    result.process_id = os.getpid()

    result.uptime_seconds = round(
        time.time() - PROCESS_START_TIME,
        2,
    )

    result.add(
        "process",
        "INFO",
        "Runtime process information collected.",
        {
            "pid": result.process_id,
            "uptime_seconds": result.uptime_seconds,
        },
    )


def check_process_resources(
    result: RuntimeResult,
    cpu_warning_percent: float,
    memory_warning_percent: float,
) -> None:

    try:
        import psutil

    except ImportError:
        result.add(
            "resources",
            "WARNING",
            "psutil is unavailable; detailed process metrics were skipped.",
        )
        return

    try:
        process = psutil.Process(os.getpid())

        result.cpu_percent = round(
            psutil.cpu_percent(interval=0.2),
            2,
        )

        memory = psutil.virtual_memory()

        result.memory_percent = round(
            memory.percent,
            2,
        )

        result.memory_available_bytes = int(
            memory.available
        )

        process_memory = process.memory_info()

        result.add(
            "resources",
            "INFO",
            "Process resource metrics collected.",
            {
                "cpu_percent": result.cpu_percent,
                "system_memory_percent": result.memory_percent,
                "available_memory": format_bytes(
                    result.memory_available_bytes
                ),
                "process_rss": format_bytes(
                    process_memory.rss
                ),
                "process_vms": format_bytes(
                    process_memory.vms
                ),
                "process_threads": process.num_threads(),
            },
        )

        if result.cpu_percent > cpu_warning_percent:
            result.add(
                "resources",
                "WARNING",
                "CPU utilization exceeds the configured threshold.",
                {
                    "cpu_percent": result.cpu_percent,
                    "threshold": cpu_warning_percent,
                },
            )

        if result.memory_percent > memory_warning_percent:
            result.add(
                "resources",
                "WARNING",
                "System memory utilization exceeds the configured threshold.",
                {
                    "memory_percent": result.memory_percent,
                    "threshold": memory_warning_percent,
                },
            )

    except Exception as exc:
        result.add(
            "resources",
            "WARNING",
            "Could not collect detailed process metrics.",
            {"error": str(exc)},
        )


# ----------------------------------------------
# Disk diagnostics
# ----------------------------------------------

def check_disk(
    root: Path,
    warning_threshold_percent: float,
    result: RuntimeResult,
) -> None:

    try:
        usage = shutil.disk_usage(root)

        result.disk_free_bytes = int(usage.free)

        free_percent = round(
            (usage.free / usage.total) * 100,
            2,
        )

        result.add(
            "disk",
            "INFO",
            "Disk capacity inspected.",
            {
                "total": format_bytes(usage.total),
                "used": format_bytes(usage.used),
                "free": format_bytes(usage.free),
                "free_percent": free_percent,
            },
        )

        if free_percent < warning_threshold_percent:
            result.add(
                "disk",
                "WARNING",
                "Disk free space is below the configured threshold.",
                {
                    "free_percent": free_percent,
                    "threshold": warning_threshold_percent,
                },
            )

    except OSError as exc:
        result.add(
            "disk",
            "ERROR",
            "Could not inspect disk capacity.",
            {"error": str(exc)},
        )


# ----------------------------------------------
# Runtime directory checks
# ----------------------------------------------

def check_runtime_directories(
    root: Path,
    directories: list[str],
    result: RuntimeResult,
) -> None:

    for relative_path in directories:
        path = resolve_path(
            relative_path,
            root,
        )

        exists = path.is_dir()

        result.directories[relative_path] = {
            "exists": exists,
            "readable": (
                os.access(path, os.R_OK)
                if exists else False
            ),
            "writable": (
                os.access(path, os.W_OK)
                if exists else False
            ),
        }

        if not exists:
            result.add(
                "filesystem",
                "WARNING",
                "Runtime directory is missing.",
                {"path": relative_path},
            )

        elif not os.access(path, os.R_OK):
            result.add(
                "filesystem",
                "ERROR",
                "Runtime directory is not readable.",
                {"path": relative_path},
            )

        else:
            result.add(
                "filesystem",
                "INFO",
                "Runtime directory is available.",
                {"path": relative_path},
            )


# ----------------------------------------------
# Dependency checks
# ----------------------------------------------

def check_dependencies(
    required_packages: list[str],
    result: RuntimeResult,
) -> None:

    for package in required_packages:
        try:
            version = importlib.metadata.version(package)

            result.packages[package] = {
                "installed": True,
                "version": version,
            }

            result.add(
                "dependencies",
                "INFO",
                f"Required package is installed: {package}",
                {"version": version},
            )

        except importlib.metadata.PackageNotFoundError:
            result.packages[package] = {
                "installed": False,
                "version": None,
            }

            result.add(
                "dependencies",
                "ERROR",
                f"Required package is missing: {package}",
            )


# ----------------------------------------------
# Environment security checks
# ----------------------------------------------

def check_runtime_environment(result: RuntimeResult) -> None:

    environment = get_environment()

    result.environment = environment

    supported = {
        "development",
        "testing",
        "staging",
        "production",
    }

    if environment not in supported:
        result.add(
            "configuration",
            "WARNING",
            "Unrecognized application environment.",
            {"environment": environment},
        )

    else:
        result.add(
            "configuration",
            "INFO",
            "Application environment identified.",
            {"environment": environment},
        )

    debug = os.getenv(
        "DEBUG",
        "",
    ).strip().lower()

    if environment == "production" and debug in {
        "1",
        "true",
        "yes",
        "on",
    }:
        result.add(
            "security",
            "ERROR",
            "Debug mode is enabled in production.",
        )

    elif environment == "production":
        result.add(
            "security",
            "INFO",
            "Production debug mode is not enabled.",
        )


# ----------------------------------------------
# HTTP endpoint checks
# ----------------------------------------------

def check_endpoint(
    url: str,
    timeout: int,
    result: RuntimeResult,
) -> None:

    if not url.startswith(("http://", "https://")):
        result.add(
            "endpoints",
            "ERROR",
            "Invalid HTTP endpoint scheme.",
            {"endpoint": url},
        )
        return

    request = urllib.request.Request(
        url,
        method="GET",
        headers={
            "User-Agent": "MedOrbits-Runtime-Diagnostics/2.0.0",
            "Accept": "application/json, text/plain, */*",
        },
    )

    started = time.perf_counter()

    try:
        with urllib.request.urlopen(
            request,
            timeout=timeout,
        ) as response:

            elapsed = round(
                (time.perf_counter() - started) * 1000,
                2,
            )

            status = response.status

            result.endpoints[url] = {
                "available": 200 <= status < 400,
                "status_code": status,
                "latency_ms": elapsed,
            }

            if 200 <= status < 400:
                result.add(
                    "endpoints",
                    "INFO",
                    "Endpoint responded successfully.",
                    {
                        "endpoint": url,
                        "status_code": status,
                        "latency_ms": elapsed,
                    },
                )
            else:
                result.add(
                    "endpoints",
                    "WARNING",
                    "Endpoint returned a non-success status.",
                    {
                        "endpoint": url,
                        "status_code": status,
                    },
                )

    except urllib.error.HTTPError as exc:
        result.endpoints[url] = {
            "available": False,
            "status_code": exc.code,
            "error": str(exc.reason),
        }

        result.add(
            "endpoints",
            "WARNING",
            "Endpoint returned an HTTP error.",
            {
                "endpoint": url,
                "status_code": exc.code,
            },
        )

    except (
        urllib.error.URLError,
        TimeoutError,
        OSError,
    ) as exc:

        result.endpoints[url] = {
            "available": False,
            "error": str(exc),
        }

        result.add(
            "endpoints",
            "ERROR",
            "Endpoint connection failed.",
            {
                "endpoint": url,
                "error": str(exc),
            },
        )


def check_configured_endpoints(
    endpoints: list[str],
    timeout: int,
    result: RuntimeResult,
) -> None:

    for endpoint in endpoints:
        check_endpoint(
            url=endpoint,
            timeout=timeout,
            result=result,
        )


# ----------------------------------------------
# Diagnostic orchestration
# ----------------------------------------------

def run_diagnostics(
    root: Path,
    directories: list[str],
    endpoints: list[str],
    timeout: int,
    disk_warning_percent: float,
    cpu_warning_percent: float,
    memory_warning_percent: float,
) -> RuntimeResult:

    result = RuntimeResult(
        checked_at=utc_now(),
    )

    check_python_runtime(result)

    check_operating_system(result)

    check_process(result)

    check_runtime_environment(result)

    check_process_resources(
        result,
        cpu_warning_percent,
        memory_warning_percent,
    )

    check_disk(
        root,
        disk_warning_percent,
        result,
    )

    check_runtime_directories(
        root,
        directories,
        result,
    )

    check_dependencies(
        DEFAULT_REQUIRED_PACKAGES,
        result,
    )

    check_configured_endpoints(
        endpoints,
        timeout,
        result,
    )

    return result


# ----------------------------------------------
# Report utilities
# ----------------------------------------------

def result_to_dict(
    result: RuntimeResult,
) -> dict[str, Any]:
    return asdict(result)


def summarize_result(
    result: RuntimeResult,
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
# Console report
# ----------------------------------------------

def print_console_report(
    result: RuntimeResult,
) -> None:

    print()
    print("=" * 76)
    print(f"{APP_NAME} RUNTIME DIAGNOSTICS")
    print("=" * 76)

    print(f"Version          : {result.version}")
    print(f"Checked at       : {result.checked_at}")
    print(f"Environment      : {result.environment}")
    print(f"Python           : {result.python_version}")
    print(f"Operating system : {result.operating_system}")
    print(f"Architecture     : {result.architecture}")
    print(f"Hostname         : {result.hostname}")
    print(f"Process ID       : {result.process_id}")
    print(f"Process uptime   : {result.uptime_seconds} seconds")
    print(f"CPU utilization  : {result.cpu_percent}")
    print(f"Memory utilization: {result.memory_percent}")
    print(
        f"Available memory : "
        f"{format_bytes(result.memory_available_bytes)}"
    )
    print(
        f"Available disk   : "
        f"{format_bytes(result.disk_free_bytes)}"
    )

    print("-" * 76)
    print("FINDINGS")
    print("-" * 76)

    if not result.findings:
        print("No findings recorded.")

    for finding in result.findings:
        print(
            f"[{finding.severity}] "
            f"{finding.category}: "
            f"{finding.message}"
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

    print("-" * 76)
    print("SUMMARY")

    for severity, count in summarize_result(result).items():
        print(f"{severity:<10}: {count}")

    print("=" * 76)


# ----------------------------------------------
# JSON report
# ----------------------------------------------

def write_json_report(
    result: RuntimeResult,
    output_path: Path,
) -> None:

    output_path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    payload = {
        "application": APP_NAME,
        "script": "check_runtime.py",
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
# CSV report
# ----------------------------------------------

def write_csv_report(
    result: RuntimeResult,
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
    result: RuntimeResult,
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
            "MedOrbits application runtime diagnostics."
        )
    )

    parser.add_argument(
        "--path",
        default=".",
        help="Application project root directory.",
    )

    parser.add_argument(
        "--directory",
        action="append",
        help="Additional runtime directory to inspect.",
    )

    parser.add_argument(
        "--endpoint",
        action="append",
        help="HTTP endpoint to check. May be specified multiple times.",
    )

    parser.add_argument(
        "--timeout",
        type=int,
        default=DEFAULT_HTTP_TIMEOUT,
        help="HTTP endpoint timeout in seconds.",
    )

    parser.add_argument(
        "--disk-warning-percent",
        type=float,
        default=DEFAULT_DISK_WARNING_PERCENT,
        help="Minimum free disk percentage before warning.",
    )

    parser.add_argument(
        "--cpu-warning-percent",
        type=float,
        default=DEFAULT_CPU_WARNING_PERCENT,
        help="CPU utilization warning threshold.",
    )

    parser.add_argument(
        "--memory-warning-percent",
        type=float,
        default=DEFAULT_MEMORY_WARNING_PERCENT,
        help="Memory utilization warning threshold.",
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

    root = Path(args.path).resolve()

    if not root.exists() or not root.is_dir():
        LOGGER.error(
            "Application root does not exist or is not a directory."
        )
        return 2

    if not 1 <= args.timeout <= 120:
        LOGGER.error(
            "HTTP timeout must be between 1 and 120 seconds."
        )
        return 2

    thresholds = [
        args.disk_warning_percent,
        args.cpu_warning_percent,
        args.memory_warning_percent,
    ]

    if any(
        value <= 0 or value > 100
        for value in thresholds
    ):
        LOGGER.error(
            "Resource warning thresholds must be greater than 0 and at most 100."
        )
        return 2

    directories = (
        DEFAULT_RUNTIME_DIRECTORIES
        + (args.directory or [])
    )

    endpoints = args.endpoint or []

    result = run_diagnostics(
        root=root,
        directories=directories,
        endpoints=endpoints,
        timeout=args.timeout,
        disk_warning_percent=args.disk_warning_percent,
        cpu_warning_percent=args.cpu_warning_percent,
        memory_warning_percent=args.memory_warning_percent,
    )

    if args.format in {"console", "all"}:
        print_console_report(result)

    if args.format == "json":
        output = (
            Path(args.output).resolve()
            if args.output
            else root / "python/reports/runtime/runtime-diagnostics.json"
        )

        write_json_report(
            result,
            output,
        )

    elif args.format == "csv":
        output = (
            Path(args.output).resolve()
            if args.output
            else root / "python/reports/runtime/runtime-diagnostics.csv"
        )

        write_csv_report(
            result,
            output,
        )

    elif args.format == "all":
        report_directory = (
            root / "python/reports/runtime"
        )

        write_json_report(
            result,
            report_directory / "runtime-diagnostics.json",
        )

        write_csv_report(
            result,
            report_directory / "runtime-diagnostics.csv",
        )

    return evaluate_exit_code(
        result,
        strict=args.strict,
    )


if __name__ == "__main__":
    sys.exit(main())
