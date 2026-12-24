#!/usr/bin/env python3
"""
MedOrbits Global - Advanced System and Repository Health Check
===============================================================
Version: 2.0.0
Python: 3.11+

File:
    python/scripts/diagnostics/check_health.py

Purpose:
    Perform read-only health checks across the MedOrbits repository
    and the local Python execution environment.

Capabilities:
    - Python runtime compatibility checks.
    - Operating system and platform information.
    - Repository structure verification.
    - Required configuration file checks.
    - Python source syntax validation.
    - JSON configuration validation.
    - Dependency manifest discovery.
    - Git repository status inspection.
    - Disk space availability checks.
    - File and directory permission checks.
    - Environment configuration checks.
    - Runtime package availability checks.
    - Health findings and severity normalization.
    - JSON, CSV, and console reports.
    - CI-compatible exit codes.
    - Configurable health thresholds.

Security:
    This script is read-only.
    It does not install packages, change permissions,
    modify environment variables, or alter repository files.

Limitations:
    This is a local diagnostic utility. It does not replace
    production monitoring, infrastructure observability,
    database connectivity tests, or application integration tests.
"""

from __future__ import annotations

import argparse
import ast
import csv
import importlib.util
import json
import logging
import os
import platform
import shutil
import subprocess
import sys
import tempfile

from collections import Counter
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


# ============================================================
# APPLICATION CONSTANTS
# ============================================================

APP_NAME = "MedOrbits Global"
CHECK_NAME = "System and Repository Health Check"
SCRIPT_VERSION = "2.0.0"

MINIMUM_PYTHON = (3, 11)

LOGGER = logging.getLogger("medorbits.health_check")

EXIT_SUCCESS = 0
EXIT_FAILURE = 1
EXIT_ARGUMENT_ERROR = 2
EXIT_HEALTH_FAILURE = 3
EXIT_TOOL_FAILURE = 4
EXIT_FILESYSTEM_ERROR = 5

SEVERITY_ORDER = {
    "critical": 0,
    "high": 1,
    "medium": 2,
    "low": 3,
    "warning": 4,
    "notice": 5,
    "info": 6,
}

SEVERITY_ALIASES = {
    "moderate": "medium",
    "informational": "info",
}

HEALTH_STATUS_ORDER = {
    "fail": 0,
    "warning": 1,
    "pass": 2,
    "skipped": 3,
}

IGNORED_DIRECTORIES = {
    ".git",
    ".hg",
    ".svn",
    ".venv",
    "venv",
    "env",
    "node_modules",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".tox",
    ".nox",
    "dist",
    "build",
    "coverage",
    ".next",
    ".nuxt",
    ".turbo",
    ".medorbits-local-agent",
    "vendor",
}

REQUIRED_DIRECTORIES = (
    "python",
    "python/scripts",
)

REQUIRED_FILES = (
    "README.md",
    ".gitignore",
)

OPTIONAL_CONFIGURATION_FILES = (
    "pyproject.toml",
    "package.json",
    "requirements.txt",
    ".python-version",
)

REQUIRED_PYTHON_MODULES = (
    "argparse",
    "ast",
    "csv",
    "json",
    "logging",
    "os",
    "pathlib",
    "platform",
    "shutil",
    "subprocess",
    "sys",
    "tempfile",
    "tomllib",
)

DEFAULT_MINIMUM_DISK_GB = 1.0
DEFAULT_MINIMUM_DISK_PERCENT = 5.0
DEFAULT_TIMEOUT = 15

MAX_SOURCE_FILE_SIZE = 10 * 1024 * 1024
MAX_JSON_FILE_SIZE = 20 * 1024 * 1024
MAX_DISCOVERED_FILES = 100_000
MAX_DIRECTORY_DEPTH = 50

DEPENDENCY_MANIFESTS = {
    "package.json",
    "package-lock.json",
    "npm-shrinkwrap.json",
    "pyproject.toml",
    "requirements.txt",
    "requirements-dev.txt",
    "requirements-test.txt",
    "requirements-prod.txt",
    "poetry.lock",
    "uv.lock",
    "Pipfile",
    "Pipfile.lock",
}

SOURCE_EXTENSIONS = {
    ".py",
}

JSON_EXTENSIONS = {
    ".json",
}

ENVIRONMENT_VARIABLES = (
    "DATABASE_URL",
    "SESSION_SECRET",
    "ADMIN_TOKEN",
    "AI_API_KEY",
)

SENSITIVE_ENVIRONMENT_NAMES = {
    "SESSION_SECRET",
    "ADMIN_TOKEN",
    "AI_API_KEY",
}


# ============================================================
# DATA MODELS
# ============================================================

@dataclass(frozen=True)
class HealthCheck:
    """Individual health-check result."""

    name: str
    status: str
    severity: str
    message: str
    category: str = "system"
    value: str | int | float | bool | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class HealthSummary:
    """Aggregate health statistics."""

    total_checks: int = 0
    passed: int = 0
    warnings: int = 0
    failed: int = 0
    skipped: int = 0

    critical: int = 0
    high: int = 0
    medium: int = 0
    low: int = 0
    notice: int = 0
    info: int = 0

    python_files: int = 0
    json_files: int = 0
    dependency_manifests: int = 0

    overall_status: str = "unknown"


@dataclass
class HealthContext:
    """Shared health-check execution state."""

    root: Path

    checks: list[HealthCheck] = field(default_factory=list)

    files: list[Path] = field(default_factory=list)
    directories: list[Path] = field(default_factory=list)

    python_files: int = 0
    json_files: int = 0
    dependency_manifests: int = 0

    git_available: bool = False
    tool_failures: int = 0

    def add(
        self,
        name: str,
        status: str,
        severity: str,
        message: str,
        category: str = "system",
        value: str | int | float | bool | None = None,
    ) -> None:
        """Register a normalized health-check result."""

        normalized_status = status.lower()

        if normalized_status not in HEALTH_STATUS_ORDER:
            normalized_status = "warning"

        normalized_severity = severity.lower()

        normalized_severity = SEVERITY_ALIASES.get(
            normalized_severity,
            normalized_severity,
        )

        if normalized_severity not in SEVERITY_ORDER:
            normalized_severity = "warning"

        self.checks.append(
            HealthCheck(
                name=name,
                status=normalized_status,
                severity=normalized_severity,
                message=message,
                category=category,
                value=value,
            )
        )


# ============================================================
# LOGGING
# ============================================================

def configure_logging(verbose: bool = False) -> None:
    """Configure application logging."""

    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)s | %(levelname)s | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )


# ============================================================
# GENERAL UTILITIES
# ============================================================

def format_bytes(value: int) -> str:
    """Convert bytes into a readable size."""

    units = (
        "B",
        "KB",
        "MB",
        "GB",
        "TB",
    )

    size = float(value)

    for unit in units:
        if size < 1024 or unit == units[-1]:
            return f"{size:.2f} {unit}"

        size /= 1024

    return f"{size:.2f} TB"


def relative_path(path: Path, root: Path) -> str:
    """Return a repository-relative path."""

    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return path.as_posix()


def is_within_root(path: Path, root: Path) -> bool:
    """Verify that a resolved path remains inside the repository."""

    try:
        path.resolve().relative_to(root.resolve())
        return True
    except (ValueError, OSError, RuntimeError):
        return False


def run_command(
    command: list[str],
    cwd: Path,
    timeout: int,
) -> subprocess.CompletedProcess[str]:
    """Execute a command without shell interpretation."""

    return subprocess.run(
        command,
        cwd=cwd,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
        check=False,
        shell=False,
    )


# ============================================================
# RUNTIME HEALTH
# ============================================================

def check_python_runtime(context: HealthContext) -> None:
    """Check Python runtime compatibility."""

    current = sys.version_info
    required = MINIMUM_PYTHON

    current_text = (
        f"{current.major}.{current.minor}.{current.micro}"
    )

    required_text = (
        f"{required[0]}.{required[1]}"
    )

    if current[:2] >= required:
        context.add(
            "python_runtime",
            "pass",
            "info",
            f"Python {current_text} satisfies the minimum requirement.",
            category="runtime",
            value=current_text,
        )
    else:
        context.add(
            "python_runtime",
            "fail",
            "critical",
            (
                f"Python {current_text} is below the required "
                f"version {required_text}."
            ),
            category="runtime",
            value=current_text,
        )


def check_python_executable(context: HealthContext) -> None:
    """Check whether the active Python executable exists."""

    executable = Path(sys.executable)

    if executable.is_file():
        context.add(
            "python_executable",
            "pass",
            "info",
            "Active Python executable is available.",
            category="runtime",
            value=str(executable),
        )
    else:
        context.add(
            "python_executable",
            "fail",
            "high",
            "Active Python executable could not be located.",
            category="runtime",
            value=str(executable),
        )


def check_python_modules(context: HealthContext) -> None:
    """Check availability of required standard-library modules."""

    for module_name in REQUIRED_PYTHON_MODULES:
        try:
            available = importlib.util.find_spec(module_name) is not None

        except (ImportError, ValueError, ModuleNotFoundError):
            available = False

        if available:
            context.add(
                f"python_module:{module_name}",
                "pass",
                "info",
                f"Python module {module_name} is available.",
                category="runtime",
            )
        else:
            context.add(
                f"python_module:{module_name}",
                "fail",
                "high",
                f"Required Python module {module_name} is unavailable.",
                category="runtime",
            )


def check_platform(context: HealthContext) -> None:
    """Collect operating system and architecture information."""

    context.add(
        "operating_system",
        "pass",
        "info",
        f"Operating system: {platform.system()}",
        category="runtime",
        value=platform.system(),
    )

    context.add(
        "platform_release",
        "pass",
        "info",
        f"Platform release: {platform.release()}",
        category="runtime",
        value=platform.release(),
    )

    context.add(
        "architecture",
        "pass",
        "info",
        f"Architecture: {platform.machine()}",
        category="runtime",
        value=platform.machine(),
    )


# ============================================================
# REPOSITORY DISCOVERY
# ============================================================

def discover_repository(
    root: Path,
) -> tuple[list[Path], list[Path]]:
    """Discover repository files and directories safely."""

    files: list[Path] = []
    directories: list[Path] = []

    for current, directory_names, filenames in os.walk(
        root,
        followlinks=False,
    ):
        current_path = Path(current)

        try:
            depth = len(current_path.relative_to(root).parts)
        except ValueError:
            continue

        if depth >= MAX_DIRECTORY_DEPTH:
            directory_names[:] = []
            continue

        retained = []

        for name in sorted(directory_names):
            path = current_path / name

            if name in IGNORED_DIRECTORIES:
                continue

            if path.is_symlink():
                continue

            if not is_within_root(path, root):
                continue

            retained.append(name)
            directories.append(path)

        directory_names[:] = retained

        for filename in sorted(filenames):
            path = current_path / filename

            if path.is_symlink():
                continue

            if not path.is_file():
                continue

            if not is_within_root(path, root):
                continue

            files.append(path)

            if len(files) >= MAX_DISCOVERED_FILES:
                LOGGER.warning(
                    "Maximum file discovery limit reached."
                )

                return (
                    sorted(files),
                    sorted(directories),
                )

    return sorted(files), sorted(directories)


def check_repository_discovery(
    context: HealthContext,
) -> None:
    """Populate repository inventory."""

    try:
        (
            context.files,
            context.directories,
        ) = discover_repository(context.root)

    except OSError as exc:
        context.add(
            "repository_discovery",
            "fail",
            "critical",
            f"Repository discovery failed: {exc}",
            category="repository",
        )
        return

    context.add(
        "repository_discovery",
        "pass",
        "info",
        (
            f"Discovered {len(context.files)} files and "
            f"{len(context.directories)} directories."
        ),
        category="repository",
        value=len(context.files),
    )


# ============================================================
# DIRECTORY AND FILE HEALTH
# ============================================================

def check_required_directories(
    context: HealthContext,
) -> None:
    """Check required repository directories."""

    for relative in REQUIRED_DIRECTORIES:
        path = context.root / relative

        if path.is_dir():
            context.add(
                f"directory:{relative}",
                "pass",
                "info",
                f"Required directory exists: {relative}",
                category="structure",
            )
        else:
            context.add(
                f"directory:{relative}",
                "fail",
                "high",
                f"Required directory is missing: {relative}",
                category="structure",
            )


def check_required_files(
    context: HealthContext,
) -> None:
    """Check required repository files."""

    for relative in REQUIRED_FILES:
        path = context.root / relative

        if path.is_file():
            context.add(
                f"file:{relative}",
                "pass",
                "info",
                f"Required file exists: {relative}",
                category="structure",
            )
        else:
            context.add(
                f"file:{relative}",
                "warning",
                "warning",
                f"Recommended repository file is missing: {relative}",
                category="structure",
            )


def check_file_access(
    context: HealthContext,
) -> None:
    """Check file readability and empty files."""

    for path in context.files:
        try:
            stat = path.stat()

        except OSError as exc:
            context.add(
                f"file_access:{relative_path(path, context.root)}",
                "fail",
                "high",
                f"Unable to inspect file metadata: {exc}",
                category="filesystem",
            )
            continue

        if not os.access(path, os.R_OK):
            context.add(
                f"file_readable:{relative_path(path, context.root)}",
                "warning",
                "medium",
                "File is not readable by the current process.",
                category="filesystem",
            )

        if stat.st_size == 0 and path.name not in {
            ".gitkeep",
            ".gitignore",
            ".npmignore",
            ".dockerignore",
        }:
            context.add(
                f"empty_file:{relative_path(path, context.root)}",
                "notice",
                "notice",
                "Empty repository file detected.",
                category="filesystem",
            )


# ============================================================
# DISK SPACE HEALTH
# ============================================================

def check_disk_space(
    context: HealthContext,
    minimum_gb: float,
    minimum_percent: float,
) -> None:
    """Check free disk space for the repository filesystem."""

    try:
        usage = shutil.disk_usage(context.root)

    except OSError as exc:
        context.add(
            "disk_space",
            "warning",
            "medium",
            f"Unable to determine disk space: {exc}",
            category="filesystem",
        )
        return

    free_gb = usage.free / (1024 ** 3)

    free_percent = (
        usage.free / usage.total * 100
        if usage.total
        else 0.0
    )

    value = {
        "free_gb": round(free_gb, 2),
        "free_percent": round(free_percent, 2),
        "total_gb": round(usage.total / (1024 ** 3), 2),
    }

    if free_gb < minimum_gb or free_percent < minimum_percent:
        context.add(
            "disk_space",
            "warning",
            "high",
            (
                f"Low disk space: {free_gb:.2f} GB "
                f"({free_percent:.2f}%) available."
            ),
            category="filesystem",
            value=json.dumps(value),
        )
    else:
        context.add(
            "disk_space",
            "pass",
            "info",
            (
                f"Disk space is sufficient: {free_gb:.2f} GB "
                f"({free_percent:.2f}%) available."
            ),
            category="filesystem",
            value=json.dumps(value),
        )


# ============================================================
# TEMPORARY DIRECTORY HEALTH
# ============================================================

def check_temporary_directory(context: HealthContext) -> None:
    """Check whether the system temporary directory is writable."""

    temporary_directory = Path(tempfile.gettempdir())

    if not temporary_directory.is_dir():
        context.add(
            "temporary_directory",
            "fail",
            "high",
            "System temporary directory does not exist.",
            category="filesystem",
        )
        return

    if not os.access(temporary_directory, os.W_OK):
        context.add(
            "temporary_directory",
            "warning",
            "medium",
            "System temporary directory is not writable.",
            category="filesystem",
        )
        return

    context.add(
        "temporary_directory",
        "pass",
        "info",
        "System temporary directory is writable.",
        category="filesystem",
        value=str(temporary_directory),
    )


# ============================================================
# PYTHON SOURCE HEALTH
# ============================================================

def check_python_sources(context: HealthContext) -> None:
    """Validate Python source files using AST parsing."""

    for path in context.files:
        if path.suffix.lower() != ".py":
            continue

        context.python_files += 1

        try:
            if path.stat().st_size > MAX_SOURCE_FILE_SIZE:
                context.add(
                    f"python_source:{relative_path(path, context.root)}",
                    "warning",
                    "medium",
                    "Python source exceeds the configured inspection size.",
                    category="syntax",
                )
                continue

            source = path.read_text(
                encoding="utf-8-sig",
            )

        except (OSError, UnicodeError) as exc:
            context.add(
                f"python_source:{relative_path(path, context.root)}",
                "fail",
                "high",
                f"Unable to read Python source: {exc}",
                category="syntax",
            )
            continue

        try:
            ast.parse(
                source,
                filename=str(path),
            )

        except SyntaxError as exc:
            context.add(
                f"python_source:{relative_path(path, context.root)}",
                "fail",
                "high",
                f"Python syntax error: {exc.msg}",
                category="syntax",
                value=exc.lineno,
            )
        else:
            context.add(
                f"python_source:{relative_path(path, context.root)}",
                "pass",
                "info",
                "Python source syntax is valid.",
                category="syntax",
            )


# ============================================================
# JSON CONFIGURATION HEALTH
# ============================================================

def check_json_files(context: HealthContext) -> None:
    """Validate repository JSON files."""

    def reject_duplicate_keys(
        pairs: list[tuple[str, Any]],
    ) -> dict[str, Any]:
        result: dict[str, Any] = {}

        for key, value in pairs:
            if key in result:
                raise ValueError(
                    f"Duplicate JSON key: {key}"
                )

            result[key] = value

        return result

    def reject_constant(value: str) -> None:
        raise ValueError(
            f"Invalid JSON constant: {value}"
        )

    for path in context.files:
        if path.suffix.lower() not in JSON_EXTENSIONS:
            continue

        context.json_files += 1

        try:
            if path.stat().st_size > MAX_JSON_FILE_SIZE:
                context.add(
                    f"json_file:{relative_path(path, context.root)}",
                    "warning",
                    "medium",
                    "JSON file exceeds the configured inspection size.",
                    category="configuration",
                )
                continue

            with path.open(
                "r",
                encoding="utf-8-sig",
            ) as stream:
                json.load(
                    stream,
                    object_pairs_hook=reject_duplicate_keys,
                    parse_constant=reject_constant,
                )

        except json.JSONDecodeError as exc:
            context.add(
                f"json_file:{relative_path(path, context.root)}",
                "fail",
                "high",
                f"JSON syntax error: {exc.msg}",
                category="configuration",
                value=exc.lineno,
            )

        except (OSError, UnicodeError, ValueError) as exc:
            context.add(
                f"json_file:{relative_path(path, context.root)}",
                "fail",
                "high",
                f"Unable to validate JSON: {exc}",
                category="configuration",
            )

        else:
            context.add(
                f"json_file:{relative_path(path, context.root)}",
                "pass",
                "info",
                "JSON syntax is valid.",
                category="configuration",
            )


# ============================================================
# DEPENDENCY MANIFEST HEALTH
# ============================================================

def check_dependency_manifests(
    context: HealthContext,
) -> None:
    """Discover dependency manifests and lockfiles."""

    manifests = [
        path
        for path in context.files
        if path.name in DEPENDENCY_MANIFESTS
    ]

    context.dependency_manifests = len(manifests)

    if manifests:
        context.add(
            "dependency_manifests",
            "pass",
            "info",
            (
                f"Discovered {len(manifests)} dependency "
                "manifests or lockfiles."
            ),
            category="dependencies",
            value=len(manifests),
        )
    else:
        context.add(
            "dependency_manifests",
            "notice",
            "notice",
            "No supported dependency manifests were discovered.",
            category="dependencies",
        )


# ============================================================
# ENVIRONMENT CONFIGURATION HEALTH
# ============================================================

def check_environment_configuration(
    context: HealthContext,
) -> None:
    """Check environment variable presence without exposing values."""

    for variable in ENVIRONMENT_VARIABLES:
        value = os.environ.get(variable)

        if value:
            context.add(
                f"environment:{variable}",
                "pass",
                "info",
                f"Environment variable {variable} is configured.",
                category="configuration",
                value="configured",
            )
        else:
            severity = (
                "notice"
                if variable in SENSITIVE_ENVIRONMENT_NAMES
                else "info"
            )

            context.add(
                f"environment:{variable}",
                "skipped",
                severity,
                (
                    f"Environment variable {variable} is not set. "
                    "This may be expected outside its deployment context."
                ),
                category="configuration",
                value="not_configured",
            )


# ============================================================
# GIT HEALTH
# ============================================================

def check_git_repository(
    context: HealthContext,
    timeout: int,
) -> None:
    """Inspect Git availability and repository status."""

    git = shutil.which("git")

    if not git:
        context.add(
            "git_executable",
            "skipped",
            "notice",
            "Git executable is unavailable.",
            category="git",
        )
        return

    try:
        result = run_command(
            [
                git,
                "rev-parse",
                "--show-toplevel",
            ],
            context.root,
            timeout,
        )

    except subprocess.TimeoutExpired:
        context.tool_failures += 1
        context.add(
            "git_repository",
            "warning",
            "medium",
            "Git repository detection timed out.",
            category="git",
        )
        return

    except OSError as exc:
        context.tool_failures += 1
        context.add(
            "git_repository",
            "warning",
            "medium",
            f"Unable to execute Git: {exc}",
            category="git",
        )
        return

    if result.returncode != 0:
        context.add(
            "git_repository",
            "skipped",
            "notice",
            "The selected directory is not a Git working tree.",
            category="git",
        )
        return

    try:
        git_root = Path(
            result.stdout.strip()
        ).resolve(strict=True)

    except (OSError, RuntimeError):
        context.add(
            "git_repository",
            "warning",
            "medium",
            "Git returned an invalid repository root.",
            category="git",
        )
        return

    if git_root != context.root.resolve():
        context.add(
            "git_repository",
            "warning",
            "notice",
            "Selected directory is inside a Git repository, not its root.",
            category="git",
        )
    else:
        context.git_available = True

        context.add(
            "git_repository",
            "pass",
            "info",
            "Git repository is available.",
            category="git",
            value=str(git_root),
        )

    try:
        status = run_command(
            [
                git,
                "status",
                "--short",
                "--untracked-files=normal",
            ],
            context.root,
            timeout,
        )

    except (OSError, subprocess.TimeoutExpired) as exc:
        context.tool_failures += 1
        context.add(
            "git_status",
            "warning",
            "medium",
            f"Git status inspection failed: {exc}",
            category="git",
        )
        return

    if status.returncode != 0:
        context.add(
            "git_status",
            "warning",
            "medium",
            f"Git status returned code {status.returncode}.",
            category="git",
        )
        return

    changed = [
        line
        for line in status.stdout.splitlines()
        if line.strip()
    ]

    if changed:
        context.add(
            "git_status",
            "warning",
            "notice",
            f"Git working tree has {len(changed)} changed or untracked entries.",
            category="git",
            value=len(changed),
        )
    else:
        context.add(
            "git_status",
            "pass",
            "info",
            "Git working tree is clean.",
            category="git",
            value=0,
        )


# ============================================================
# HEALTH SUMMARY
# ============================================================

def determine_overall_status(
    checks: list[HealthCheck],
) -> str:
    """Determine overall health status."""

    statuses = {
        check.status
        for check in checks
    }

    if "fail" in statuses:
        return "unhealthy"

    if "warning" in statuses:
        return "degraded"

    if "pass" in statuses:
        return "healthy"

    return "unknown"


def build_report(
    context: HealthContext,
) -> dict[str, Any]:
    """Build the complete health report."""

    status_counts = Counter(
        check.status
        for check in context.checks
    )

    severity_counts = Counter(
        check.severity
        for check in context.checks
    )

    overall = determine_overall_status(context.checks)

    summary = HealthSummary(
        total_checks=len(context.checks),
        passed=status_counts["pass"],
        warnings=status_counts["warning"],
        failed=status_counts["fail"],
        skipped=status_counts["skipped"],
        critical=severity_counts["critical"],
        high=severity_counts["high"],
        medium=severity_counts["medium"],
        low=severity_counts["low"],
        notice=severity_counts["notice"],
        info=severity_counts["info"],
        python_files=context.python_files,
        json_files=context.json_files,
        dependency_manifests=context.dependency_manifests,
        overall_status=overall,
    )

    checks = sorted(
        context.checks,
        key=lambda check: (
            HEALTH_STATUS_ORDER.get(check.status, 99),
            SEVERITY_ORDER.get(check.severity, 99),
            check.category,
            check.name,
        ),
    )

    return {
        "schema_version": "1.0.0",
        "project": APP_NAME,
        "check": CHECK_NAME,
        "script_version": SCRIPT_VERSION,
        "generated_at": datetime.now(
            timezone.utc
        ).isoformat(),
        "repository": str(context.root),
        "runtime": {
            "python_version": platform.python_version(),
            "python_executable": sys.executable,
            "platform": platform.platform(),
        },
        "summary": asdict(summary),
        "checks": [
            check.to_dict()
            for check in checks
        ],
    }


# ============================================================
# CONSOLE REPORT
# ============================================================

def print_report(
    report: dict[str, Any],
) -> None:
    """Print a readable health report."""

    summary = report["summary"]

    print()
    print("=" * 78)
    print("MEDORBITS GLOBAL - SYSTEM AND REPOSITORY HEALTH")
    print("=" * 78)

    print(f"Version             : {report['script_version']}")
    print(f"Repository          : {report['repository']}")
    print(f"Python              : {report['runtime']['python_version']}")
    print(f"Platform            : {report['runtime']['platform']}")
    print(f"Overall status      : {summary['overall_status'].upper()}")

    print("-" * 78)

    print(f"Total checks        : {summary['total_checks']}")
    print(f"Passed              : {summary['passed']}")
    print(f"Warnings            : {summary['warnings']}")
    print(f"Failed              : {summary['failed']}")
    print(f"Skipped             : {summary['skipped']}")

    print("-" * 78)

    for check in report["checks"]:
        print(
            f"[{check['status'].upper()}] "
            f"[{check['severity'].upper()}] "
            f"{check['name']}"
        )

        print(f"  {check['message']}")

    print("=" * 78)


# ============================================================
# JSON REPORT OUTPUT
# ============================================================

def write_json_report(
    report: dict[str, Any],
    output: Path,
) -> None:
    """Write a JSON report atomically."""

    output.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    temporary = output.with_name(
        output.name + ".tmp"
    )

    try:
        temporary.write_text(
            json.dumps(
                report,
                indent=2,
                ensure_ascii=False,
            ) + "\n",
            encoding="utf-8",
        )

        temporary.replace(output)

    finally:
        if temporary.exists():
            temporary.unlink()


# ============================================================
# CSV REPORT OUTPUT
# ============================================================

def write_csv_report(
    report: dict[str, Any],
    output: Path,
) -> None:
    """Write health-check results to CSV."""

    output.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    fields = [
        "name",
        "status",
        "severity",
        "category",
        "message",
        "value",
    ]

    temporary = output.with_name(
        output.name + ".tmp"
    )

    try:
        with temporary.open(
            "w",
            newline="",
            encoding="utf-8",
        ) as stream:
            writer = csv.DictWriter(
                stream,
                fieldnames=fields,
                extrasaction="ignore",
            )

            writer.writeheader()

            for check in report["checks"]:
                writer.writerow(check)

        temporary.replace(output)

    finally:
        if temporary.exists():
            temporary.unlink()


# ============================================================
# COMMAND-LINE INTERFACE
# ============================================================

def parse_arguments() -> argparse.Namespace:
    """Parse command-line arguments."""

    parser = argparse.ArgumentParser(
        prog="medorbits-health-check",
        description=(
            "Advanced system and repository health diagnostics "
            "for MedOrbits Global."
        ),
    )

    parser.add_argument(
        "--path",
        default=".",
        help="Repository root directory.",
    )

    parser.add_argument(
        "--format",
        choices=("console", "json", "csv"),
        default="console",
        help="Report output format.",
    )

    parser.add_argument(
        "--output",
        help="Output report file.",
    )

    parser.add_argument(
        "--min-disk-gb",
        type=float,
        default=DEFAULT_MINIMUM_DISK_GB,
        help="Minimum available disk space in GB.",
    )

    parser.add_argument(
        "--min-disk-percent",
        type=float,
        default=DEFAULT_MINIMUM_DISK_PERCENT,
        help="Minimum available disk space percentage.",
    )

    parser.add_argument(
        "--timeout",
        type=int,
        default=DEFAULT_TIMEOUT,
        help="Git command timeout in seconds.",
    )

    parser.add_argument(
        "--skip-git",
        action="store_true",
        help="Skip Git health checks.",
    )

    parser.add_argument(
        "--skip-disk",
        action="store_true",
        help="Skip disk space checks.",
    )

    parser.add_argument(
        "--skip-environment",
        action="store_true",
        help="Skip environment variable checks.",
    )

    parser.add_argument(
        "--fail-on-warning",
        action="store_true",
        help="Return a failure exit code when warnings exist.",
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable debug logging.",
    )

    return parser.parse_args()


# ============================================================
# HEALTH ORCHESTRATION
# ============================================================

def run_health_checks(
    root: Path,
    args: argparse.Namespace,
) -> HealthContext:
    """Execute the complete health-check sequence."""

    context = HealthContext(root=root)

    LOGGER.info("Starting MedOrbits health checks.")

    check_python_runtime(context)
    check_python_executable(context)
    check_python_modules(context)
    check_platform(context)

    check_repository_discovery(context)

    check_required_directories(context)
    check_required_files(context)

    check_file_access(context)

    check_python_sources(context)
    check_json_files(context)

    check_dependency_manifests(context)

    check_temporary_directory(context)

    if not args.skip_disk:
        check_disk_space(
            context,
            args.min_disk_gb,
            args.min_disk_percent,
        )

    if not args.skip_environment:
        check_environment_configuration(context)

    if not args.skip_git:
        check_git_repository(
            context,
            args.timeout,
        )

    return context


# ============================================================
# EXIT CODE POLICY
# ============================================================

def evaluate_exit_code(
    report: dict[str, Any],
    args: argparse.Namespace,
) -> int:
    """Determine the process exit code."""

    summary = report["summary"]

    if summary["failed"] > 0:
        return EXIT_HEALTH_FAILURE

    if args.fail_on_warning and summary["warnings"] > 0:
        return EXIT_HEALTH_FAILURE

    return EXIT_SUCCESS


# ============================================================
# MAIN ENTRY POINT
# ============================================================

def main() -> int:
    """Execute the MedOrbits health check."""

    args = parse_arguments()
    configure_logging(args.verbose)

    if sys.version_info < MINIMUM_PYTHON:
        LOGGER.error(
            "Python %s or newer is required.",
            ".".join(map(str, MINIMUM_PYTHON)),
        )
        return EXIT_FAILURE

    if args.min_disk_gb < 0:
        LOGGER.error("--min-disk-gb cannot be negative.")
        return EXIT_ARGUMENT_ERROR

    if not 0 <= args.min_disk_percent <= 100:
        LOGGER.error(
            "--min-disk-percent must be between 0 and 100."
        )
        return EXIT_ARGUMENT_ERROR

    if args.timeout <= 0:
        LOGGER.error("--timeout must be greater than zero.")
        return EXIT_ARGUMENT_ERROR

    if args.format in {"json", "csv"} and not args.output:
        LOGGER.error(
            "--output is required for JSON and CSV reports."
        )
        return EXIT_ARGUMENT_ERROR

    try:
        root = Path(
            args.path
        ).expanduser().resolve(strict=True)

    except (OSError, RuntimeError) as exc:
        LOGGER.error(
            "Unable to resolve repository path: %s",
            exc,
        )
        return EXIT_FILESYSTEM_ERROR

    if not root.is_dir():
        LOGGER.error(
            "Repository path is not a directory: %s",
            root,
        )
        return EXIT_FILESYSTEM_ERROR

    context = run_health_checks(
        root,
        args,
    )

    report = build_report(context)

    try:
        if args.format == "console":
            print_report(report)

        elif args.format == "json":
            write_json_report(
                report,
                Path(args.output).expanduser(),
            )

        elif args.format == "csv":
            write_csv_report(
                report,
                Path(args.output).expanduser(),
            )

    except OSError as exc:
        LOGGER.error(
            "Unable to write health report: %s",
            exc,
        )
        return EXIT_FILESYSTEM_ERROR

    LOGGER.info(
        "Health check completed: %s",
        report["summary"]["overall_status"],
    )

    return evaluate_exit_code(
        report,
        args,
    )


if __name__ == "__main__":
    raise SystemExit(main())
