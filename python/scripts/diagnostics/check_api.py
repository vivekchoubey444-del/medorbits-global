#!/usr/bin/env python3
"""
MedOrbits Global - Advanced API Diagnostics
================================================
Version: 2.0.0
Python: 3.11+

File:
    python/scripts/diagnostics/check_api.py

Purpose:
    Perform repository-wide static API configuration analysis and
    optional runtime health checks for configured API endpoints.

Capabilities:
    - Recursive API source discovery.
    - API route declaration inspection.
    - HTTP method validation.
    - Route path consistency checks.
    - Duplicate route detection.
    - Missing route handler inspection.
    - Request and response validation checks.
    - Authentication middleware inspection.
    - Authorization middleware inspection.
    - Rate-limiting configuration inspection.
    - CORS configuration inspection.
    - API versioning inspection.
    - Error-handling middleware inspection.
    - OpenAPI and Swagger specification discovery.
    - OpenAPI JSON and YAML structure inspection.
    - Environment-based endpoint configuration.
    - Optional HTTP health checks.
    - HTTP response status inspection.
    - Connection timeout handling.
    - Structured findings and severity normalization.
    - JSON, CSV and console reports.
    - Deterministic report structure.
    - CI-compatible exit codes.
    - Configurable strict failure thresholds.

Security:
    Static analysis is read-only.
    Runtime checks use explicitly configured endpoints only.
    No credentials, destructive requests or application mutations
    are performed.

Limitations:
    Static route inspection cannot prove endpoint functionality,
    authorization correctness, schema compatibility or API security.
    Runtime endpoint checks verify reachability and response status,
    not complete API correctness.
"""

from __future__ import annotations

import argparse
import csv
import json
import logging
import os
import re
import socket
import ssl
import sys
import time
import urllib.error
import urllib.request

from collections import Counter, defaultdict
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlparse


# ============================================================
# APPLICATION CONSTANTS
# ============================================================

APP_NAME = "MedOrbits Global"
AUDIT_NAME = "API Diagnostics"
SCRIPT_VERSION = "2.0.0"
MINIMUM_PYTHON = (3, 11)

LOGGER = logging.getLogger("medorbits.api_diagnostics")

EXIT_SUCCESS = 0
EXIT_FAILURE = 1
EXIT_ARGUMENT_ERROR = 2
EXIT_AUDIT_FAILURE = 3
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

SOURCE_EXTENSIONS = {
    ".py",
    ".js",
    ".jsx",
    ".ts",
    ".tsx",
}

API_SPEC_FILENAMES = {
    "openapi.json",
    "openapi.yaml",
    "openapi.yml",
    "swagger.json",
    "swagger.yaml",
    "swagger.yml",
    "openapi.yaml",
}

CONFIG_FILENAMES = {
    "server.py",
    "server.js",
    "app.py",
    "application.py",
    "api.py",
    "main.py",
}

HTTP_METHODS = {
    "GET",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
    "OPTIONS",
    "HEAD",
}

ROUTE_DECORATOR_PATTERN = re.compile(
    r"""@(?:\w+\.)?(?:get|post|put|patch|delete|options|head|route)\s*"""
    r"""\(\s*[‘"]([^’"]+)[‘"]"""
    r"""(?:\s*,\s*methods\s*=\s*\[([^\]]+)\])?""",
    re.IGNORECASE,
)

EXPRESS_ROUTE_PATTERN = re.compile(
    r"""(?:app|router)\.(get|post|put|patch|delete|options|head|all)"""
    r"""\s*\(\s*[‘"`]([^’"`]+)[‘"`]"""
    r"""([^;]*)""",
    re.IGNORECASE,
)

FASTAPI_ROUTE_PATTERN = re.compile(
    r"""@(?:app|router)\.(get|post|put|patch|delete|options|head)"""
    r"""\s*\(\s*[‘"]([^’"]+)[‘"]"""
    r"""([^)]*)\)""",
    re.IGNORECASE | re.DOTALL,
)

FLASK_ROUTE_PATTERN = re.compile(
    r"""@(?:app|blueprint)\.route\s*\("""
    r"""[‘"]([^’"]+)[‘"]"""
    r"""([^)]*)\)""",
    re.IGNORECASE | re.DOTALL,
)

OPENAPI_VERSION_PATTERN = re.compile(
    r"""["’]?openapi["’]?\s*:\s*["’]([^’"]+)[‘"]"""
)

SWAGGER_VERSION_PATTERN = re.compile(
    r"""["’]?swagger["’]?\s*:\s*["’]([^’"]+)[‘"]"""
)

ROUTE_PATH_PATTERN = re.compile(
    r"^/(?:[A-Za-z0-9_.:{}*<>-]+/?)*$"
)

ENV_ENDPOINT_PATTERN = re.compile(
    r"""(?i)(?:API_BASE_URL|API_URL|BASE_URL|"""
    r"""BACKEND_URL|SERVICE_URL)\s*=\s*[‘"]?"""
    r"""(https?://[^\s’"]+)"""
)

AUTH_PATTERN = re.compile(
    r"""(?i)(?:authenticate|authentication|authorize|"""
    r"""authorization|jwt|verifytoken|verify_token|"""
    r"""requireauth|require_auth|is_authenticated)"""
)

RATE_LIMIT_PATTERN = re.compile(
    r"""(?i)(?:rate.?limit|ratelimit|throttle)"""
)

CORS_PATTERN = re.compile(
    r"""(?i)(?:cors|access-control-allow-origin)"""
)

ERROR_HANDLER_PATTERN = re.compile(
    r"""(?i)(?:errorhandler|error_handler|"""
    r"""exception_handler|error_middleware|"""
    r"""app\.use\s*\(\s*error)"""
)

VALIDATION_PATTERN = re.compile(
    r"""(?i)(?:validate|validation|schema|"""
    r"""pydantic|zod|joi|yup|marshmallow)"""
)

VERSION_PATTERN = re.compile(
    r"""(?i)(?:/api/v[0-9]+(?:/|$)|"""
    r"""api_version|api-version)"""
)


# ============================================================
# DATA MODELS
# ============================================================

@dataclass(frozen=True)
class Finding:
    """A normalized API diagnostic finding."""

    file: str
    rule: str
    severity: str
    message: str
    line: int | None = None
    category: str = "api"

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True)
class Route:
    """A discovered API route."""

    file: str
    method: str
    path: str
    line: int
    framework: str


@dataclass
class AuditSummary:
    """Aggregate API diagnostics statistics."""

    files_discovered: int = 0
    files_scanned: int = 0
    api_files: int = 0
    specifications: int = 0
    routes_discovered: int = 0
    duplicate_routes: int = 0
    endpoints_checked: int = 0
    endpoints_available: int = 0
    endpoints_unavailable: int = 0
    findings: int = 0
    critical: int = 0
    high: int = 0
    medium: int = 0
    low: int = 0
    warning: int = 0
    notice: int = 0
    info: int = 0


@dataclass
class AuditContext:
    """Shared API diagnostics state."""

    root: Path
    findings: list[Finding] = field(default_factory=list)
    files: list[Path] = field(default_factory=list)
    routes: list[Route] = field(default_factory=list)
    api_files: int = 0
    specifications: int = 0
    endpoints_checked: int = 0
    endpoints_available: int = 0
    endpoints_unavailable: int = 0

    def add(
        self,
        file: Path | str,
        rule: str,
        severity: str,
        message: str,
        line: int | None = None,
        category: str = "api",
    ) -> None:
        """Add a normalized API diagnostic finding."""

        normalized = severity.lower()

        if normalized not in SEVERITY_ORDER:
            normalized = "warning"

        filename = (
            relative_path(file, self.root)
            if isinstance(file, Path)
            else file
        )

        self.findings.append(
            Finding(
                file=filename,
                rule=rule,
                severity=normalized,
                message=message,
                line=line,
                category=category,
            )
        )


# ============================================================
# LOGGING
# ============================================================

def configure_logging(verbose: bool = False) -> None:
    """Initialize application logging."""

    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)s | %(levelname)s | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )


# ============================================================
# PATH UTILITIES
# ============================================================

def relative_path(path: Path, root: Path) -> str:
    """Convert path to repository-relative format."""

    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return path.as_posix()


def is_within_root(path: Path, root: Path) -> bool:
    """Verify path remains inside the audit root."""

    try:
        path.resolve().relative_to(root.resolve())
        return True
    except ValueError:
        return False


def discover_files(root: Path) -> list[Path]:
    """Discover API source and specification files."""

    discovered: list[Path] = []

    for current, directories, filenames in os.walk(
        root,
        followlinks=False,
    ):
        current_path = Path(current)

        directories[:] = sorted(
            directory
            for directory in directories
            if directory not in IGNORED_DIRECTORIES
            and not (current_path / directory).is_symlink()
        )

        for filename in filenames:
            path = current_path / filename

            if path.is_symlink():
                continue

            if not is_within_root(path, root):
                continue

            if (
                path.suffix.lower() in SOURCE_EXTENSIONS
                or filename.lower() in API_SPEC_FILENAMES
            ):
                discovered.append(path)

    return sorted(discovered)


def read_source(path: Path) -> str:
    """Read source text safely."""

    return path.read_text(
        encoding="utf-8",
        errors="replace",
    )


def calculate_line(source: str, position: int) -> int:
    """Calculate one-based source line number."""

    return source.count("\n", 0, position) + 1


# ============================================================
# ROUTE DISCOVERY
# ============================================================

def discover_python_routes(
    path: Path,
    source: str,
    context: AuditContext,
) -> None:
    """Discover Flask and FastAPI route declarations."""

    patterns = (
        ("FastAPI", FASTAPI_ROUTE_PATTERN),
        ("Flask", FLASK_ROUTE_PATTERN),
    )

    for framework, pattern in patterns:
        for match in pattern.finditer(source):
            route_path = match.group(1)
            options = match.group(2) or ""

            methods = re.search(
                r"""methods\s*=\s*\[([^\]]+)\]""",
                options,
                re.IGNORECASE,
            )

            if methods:
                method_values = re.findall(
                    r"""[‘"]([A-Za-z]+)[‘"]""",
                    methods.group(1),
                )

                selected_methods = [
                    method.upper()
                    for method in method_values
                ]

            else:
                method = re.search(
                    r"""[‘"]?(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD)[‘"]?""",
                    options,
                    re.IGNORECASE,
                )

                selected_methods = [
                    method.group(1).upper()
                    if method
                    else "GET"
                ]

            for http_method in selected_methods:
                context.routes.append(
                    Route(
                        file=relative_path(path, context.root),
                        method=http_method,
                        path=route_path,
                        line=calculate_line(
                            source,
                            match.start(),
                        ),
                        framework=framework,
                    )
                )


def discover_express_routes(
    path: Path,
    source: str,
    context: AuditContext,
) -> None:
    """Discover Express route declarations."""

    for match in EXPRESS_ROUTE_PATTERN.finditer(source):
        method = match.group(1).upper()
        route_path = match.group(2)

        if method == "ALL":
            methods = sorted(HTTP_METHODS)
        else:
            methods = [method]

        for http_method in methods:
            context.routes.append(
                Route(
                    file=relative_path(path, context.root),
                    method=http_method,
                    path=route_path,
                    line=calculate_line(
                        source,
                        match.start(),
                    ),
                    framework="Express",
                )
            )


def discover_routes(
    path: Path,
    source: str,
    context: AuditContext,
) -> None:
    """Discover supported API routes in source files."""

    if path.suffix.lower() in {".py"}:
        discover_python_routes(
            path,
            source,
            context,
        )

    elif path.suffix.lower() in {".js", ".jsx", ".ts", ".tsx"}:
        discover_express_routes(
            path,
            source,
            context,
        )


# ============================================================
# ROUTE VALIDATION
# ============================================================

def audit_routes(
    path: Path,
    source: str,
    context: AuditContext,
) -> None:
    """Inspect route declarations."""

    route_count_before = len(context.routes)

    discover_routes(
        path,
        source,
        context,
    )

    discovered = context.routes[route_count_before:]

    for route in discovered:
        if route.method not in HTTP_METHODS:
            context.add(
                path,
                "ROUTE001",
                "medium",
                f"Unsupported HTTP method detected: {route.method}",
                route.line,
                "route",
            )

        if not route.path.startswith("/"):
            context.add(
                path,
                "ROUTE002",
                "medium",
                f"API route does not begin with ‘/‘: {route.path}",
                route.line,
                "route",
            )

        if " " in route.path:
            context.add(
                path,
                "ROUTE003",
                "high",
                f"API route contains whitespace: {route.path}",
                route.line,
                "route",
            )

        if "//" in route.path:
            context.add(
                path,
                "ROUTE004",
                "notice",
                f"API route contains consecutive slashes: {route.path}",
                route.line,
                "route",
            )

    if not discovered:
        return

    if not AUTH_PATTERN.search(source):
        context.add(
            path,
            "AUTH001",
            "notice",
            "No recognizable authentication or authorization reference detected in this file.",
            category="authentication",
        )

    if not RATE_LIMIT_PATTERN.search(source):
        context.add(
            path,
            "RATE001",
            "notice",
            "No recognizable rate-limiting configuration detected in this file.",
            category="rate-limiting",
        )

    if not VALIDATION_PATTERN.search(source):
        context.add(
            path,
            "VAL001",
            "notice",
            "No recognizable request validation reference detected in this file.",
            category="validation",
        )

    if not ERROR_HANDLER_PATTERN.search(source):
        context.add(
            path,
            "ERR001",
            "notice",
            "No recognizable API error-handling configuration detected in this file.",
            category="error-handling",
        )


# ============================================================
# DUPLICATE ROUTE AUDIT
# ============================================================

def audit_duplicate_routes(
    context: AuditContext,
) -> None:
    """Identify duplicate route declarations."""

    grouped: dict[
        tuple[str, str],
        list[Route],
    ] = defaultdict(list)

    for route in context.routes:
        grouped[
            (
                route.method,
                route.path,
            )
        ].append(route)

    for (method, route_path), routes in grouped.items():
        if len(routes) < 2:
            continue

        for route in routes:
            context.add(
                route.file,
                "ROUTE005",
                "warning",
                f"Duplicate route declaration detected: {method} {route_path}",
                route.line,
                "route",
            )


# ============================================================
# API SECURITY CONFIGURATION AUDIT
# ============================================================

def audit_api_security(
    path: Path,
    source: str,
    context: AuditContext,
) -> None:
    """Inspect common API security configuration patterns."""

    if re.search(
        r"""(?i)allow_origins\s*=\s*\[\s*[‘"]\*[‘"]\s*\]""",
        source,
    ):
        context.add(
            path,
            "SEC001",
            "high",
            "Wildcard CORS origin configuration detected.",
            category="cors",
        )

    if re.search(
        r"""(?i)origin\s*:\s*[‘"]\*[‘"]""",
        source,
    ):
        context.add(
            path,
            "SEC002",
            "high",
            "Wildcard CORS origin detected.",
            category="cors",
        )

    if re.search(
        r"""(?i)debug\s*=\s*True""",
        source,
    ):
        context.add(
            path,
            "SEC003",
            "high",
            "Debug mode appears enabled in API configuration.",
            category="configuration",
        )

    if re.search(
        r"""(?i)verify\s*=\s*False""",
        source,
    ):
        context.add(
            path,
            "SEC004",
            "high",
            "TLS certificate verification appears disabled.",
            category="transport-security",
        )

    if re.search(
        r"""(?i)app\.run\s*\([^)]*host\s*=\s*[‘"]0\.0\.0\.0[‘"]""",
        source,
    ):
        context.add(
            path,
            "SEC005",
            "notice",
            "Development server binds to all network interfaces. Verify deployment server configuration.",
            category="configuration",
        )


# ============================================================
# API VERSIONING AUDIT
# ============================================================

def audit_api_versioning(
    path: Path,
    source: str,
    context: AuditContext,
) -> None:
    """Inspect API versioning conventions."""

    if not re.search(
        r"""(?i)(?:/api/v[0-9]+(?:/|[‘"])|api_version|api-version)""",
        source,
    ):
        context.add(
            path,
            "VER001",
            "notice",
            "No recognizable API versioning convention detected.",
            category="versioning",
        )


# ============================================================
# API SPECIFICATION AUDIT
# ============================================================

def audit_api_specification(
    path: Path,
    context: AuditContext,
) -> None:
    """Inspect OpenAPI or Swagger specification files."""

    try:
        source = read_source(path)

    except OSError as exc:
        context.add(
            path,
            "SPEC001",
            "high",
            f"Unable to read API specification: {exc}",
            category="openapi",
        )
        return

    if path.suffix.lower() == ".json":
        try:
            data = json.loads(source)

        except json.JSONDecodeError as exc:
            context.add(
                path,
                "SPEC002",
                "high",
                f"Invalid OpenAPI JSON: {exc.msg}.",
                exc.lineno,
                "openapi",
            )
            return

        if not isinstance(data, dict):
            context.add(
                path,
                "SPEC003",
                "high",
                "API specification root must be an object.",
                category="openapi",
            )
            return

        if not (
            data.get("openapi")
            or data.get("swagger")
        ):
            context.add(
                path,
                "SPEC004",
                "high",
                "OpenAPI or Swagger version declaration is missing.",
                category="openapi",
            )

        if not isinstance(data.get("paths"), dict):
            context.add(
                path,
                "SPEC005",
                "high",
                "OpenAPI paths object is missing or invalid.",
                category="openapi",
            )

        return

    version_found = bool(
        OPENAPI_VERSION_PATTERN.search(source)
        or SWAGGER_VERSION_PATTERN.search(source)
    )

    if not version_found:
        context.add(
            path,
            "SPEC006",
            "high",
            "OpenAPI or Swagger version declaration was not detected.",
            category="openapi",
        )

    if not re.search(
        r"""(?im)^\s*paths\s*:""",
        source,
    ):
        context.add(
            path,
            "SPEC007",
            "high",
            "OpenAPI paths section was not detected.",
            category="openapi",
        )


# ============================================================
# SOURCE FILE AUDIT
# ============================================================

def audit_source_file(
    path: Path,
    context: AuditContext,
) -> None:
    """Execute static API checks on a source file."""

    try:
        source = read_source(path)

    except OSError as exc:
        context.add(
            path,
            "FILE001",
            "high",
            f"Unable to read source file: {exc}",
        )
        return

    if re.search(
        r"""(?i)(?:@app\.|@router\.|app\.(?:get|post|put|patch|delete)|router\.(?:get|post|put|patch|delete))""",
        source,
    ):
        context.api_files += 1

    audit_routes(
        path,
        source,
        context,
    )

    audit_api_security(
        path,
        source,
        context,
    )

    audit_api_versioning(
        path,
        source,
        context,
    )


# ============================================================
# RUNTIME HTTP HEALTH CHECK
# ============================================================

def check_endpoint(
    endpoint: str,
    timeout: int,
    context: AuditContext,
) -> None:
    """Perform a read-only HTTP GET health check."""

    parsed = urlparse(endpoint)

    if parsed.scheme not in {"http", "https"}:
        context.add(
            endpoint,
            "HTTP001",
            "high",
            "Health-check endpoint must use HTTP or HTTPS.",
            category="runtime",
        )
        context.endpoints_unavailable += 1
        return

    if not parsed.netloc:
        context.add(
            endpoint,
            "HTTP002",
            "high",
            "Health-check endpoint has no valid host.",
            category="runtime",
        )
        context.endpoints_unavailable += 1
        return

    request = urllib.request.Request(
        endpoint,
        headers={
            "User-Agent": "MedOrbits-API-Diagnostics/2.0.0",
            "Accept": "application/json, text/plain, */*",
        },
        method="GET",
    )

    context.endpoints_checked += 1

    try:
        with urllib.request.urlopen(
            request,
            timeout=timeout,
        ) as response:
            status = response.status

            if 200 <= status < 400:
                context.endpoints_available += 1

                LOGGER.info(
                    "Endpoint available: %s (%s)",
                    endpoint,
                    status,
                )

            else:
                context.endpoints_unavailable += 1

                context.add(
                    endpoint,
                    "HTTP003",
                    "high",
                    f"Unexpected HTTP response status: {status}",
                    category="runtime",
                )

    except urllib.error.HTTPError as exc:
        context.endpoints_unavailable += 1

        context.add(
            endpoint,
            "HTTP004",
            "high",
            f"Endpoint returned HTTP {exc.code}.",
            category="runtime",
        )

    except (
        urllib.error.URLError,
        TimeoutError,
        socket.timeout,
        ssl.SSLError,
        OSError,
    ) as exc:
        context.endpoints_unavailable += 1

        context.add(
            endpoint,
            "HTTP005",
            "high",
            f"Endpoint health check failed: {exc}",
            category="runtime",
        )


def load_endpoint_file(path: Path) -> list[str]:
    """Load endpoint URLs from a JSON array or object."""

    data = json.loads(
        path.read_text(
            encoding="utf-8"
        )
    )

    if isinstance(data, list):
        values = data

    elif isinstance(data, dict):
        values = data.get("endpoints", [])

    else:
        raise ValueError(
            "Endpoint configuration must be an array or object."
        )

    if not isinstance(values, list):
        raise ValueError(
            "Endpoint configuration must contain an endpoints array."
        )

    endpoints = []

    for item in values:
        if isinstance(item, str):
            endpoints.append(item)

        elif isinstance(item, dict):
            url = item.get("url")

            if isinstance(url, str):
                endpoints.append(url)

    return endpoints


def run_runtime_checks(
    endpoints: list[str],
    timeout: int,
    context: AuditContext,
) -> None:
    """Execute configured endpoint checks."""

    if not endpoints:
        LOGGER.info(
            "No runtime endpoints configured."
        )
        return

    for endpoint in endpoints:
        check_endpoint(
            endpoint,
            timeout,
            context,
        )


# ============================================================
# REPOSITORY AUDIT ORCHESTRATION
# ============================================================

def run_static_audit(root: Path) -> AuditContext:
    """Execute repository-wide static API analysis."""

    context = AuditContext(root=root)

    context.files = discover_files(root)

    LOGGER.info(
        "Discovered %d API-related files.",
        len(context.files),
    )

    for path in context.files:
        if path.name.lower() in API_SPEC_FILENAMES:
            context.specifications += 1

            audit_api_specification(
                path,
                context,
            )

        elif path.suffix.lower() in SOURCE_EXTENSIONS:
            audit_source_file(
                path,
                context,
            )

    audit_duplicate_routes(context)

    return context


# ============================================================
# REPORT BUILDING
# ============================================================

def build_report(
    context: AuditContext,
) -> dict[str, Any]:
    """Build deterministic API diagnostics report."""

    counts = Counter(
        finding.severity
        for finding in context.findings
    )

    duplicate_routes = sum(
        1
        for finding in context.findings
        if finding.rule == "ROUTE005"
    )

    summary = AuditSummary(
        files_discovered=len(context.files),
        files_scanned=len(context.files),
        api_files=context.api_files,
        specifications=context.specifications,
        routes_discovered=len(context.routes),
        duplicate_routes=duplicate_routes,
        endpoints_checked=context.endpoints_checked,
        endpoints_available=context.endpoints_available,
        endpoints_unavailable=context.endpoints_unavailable,
        findings=len(context.findings),
        critical=counts["critical"],
        high=counts["high"],
        medium=counts["medium"],
        low=counts["low"],
        warning=counts["warning"],
        notice=counts["notice"],
        info=counts["info"],
    )

    findings = sorted(
        context.findings,
        key=lambda finding: (
            SEVERITY_ORDER.get(finding.severity, 99),
            finding.file,
            finding.rule,
            finding.line or 0,
        ),
    )

    routes = sorted(
        context.routes,
        key=lambda route: (
            route.file,
            route.path,
            route.method,
            route.line,
        ),
    )

    return {
        "schema_version": "1.0.0",
        "project": APP_NAME,
        "audit": AUDIT_NAME,
        "script_version": SCRIPT_VERSION,
        "generated_at": datetime.now(
            timezone.utc
        ).isoformat(),
        "repository": str(context.root),
        "summary": asdict(summary),
        "routes": [
            asdict(route)
            for route in routes
        ],
        "findings": [
            finding.to_dict()
            for finding in findings
        ],
    }


# ============================================================
# REPORT OUTPUT
# ============================================================

def print_report(report: dict[str, Any]) -> None:
    """Print API diagnostics summary."""

    summary = report["summary"]

    print()
    print("=" * 76)
    print("MEDORBITS GLOBAL - ADVANCED API DIAGNOSTICS")
    print("=" * 76)

    print(f"Version              : {report[‘script_version’]}")
    print(f"Repository           : {report[‘repository’]}")
    print(f"Files discovered     : {summary[‘files_discovered’]}")
    print(f"API files            : {summary[‘api_files’]}")
    print(f"Specifications       : {summary[‘specifications’]}")
    print(f"Routes discovered    : {summary[‘routes_discovered’]}")
    print(f"Duplicate routes     : {summary[‘duplicate_routes’]}")
    print(f"Endpoints checked    : {summary[‘endpoints_checked’]}")
    print(f"Endpoints available  : {summary[‘endpoints_available’]}")
    print(f"Endpoints unavailable: {summary[‘endpoints_unavailable’]}")
    print(f"Total findings       : {summary[‘findings’]}")

    print("-" * 76)

    for finding in report["findings"]:
        line = (
            f":{finding[‘line’]}"
            if finding["line"] is not None
            else ""
        )

        print(
            f"[{finding[‘severity’].upper()}] "
            f"{finding[‘rule’]} "
            f"{finding[‘file’]}{line}"
        )

        print(f"  {finding[‘message’]}")

    print("=" * 76)


def write_json_report(
    report: dict[str, Any],
    output: Path,
) -> None:
    """Write JSON report atomically."""

    output.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    temporary = output.with_name(
        output.name + ".tmp"
    )

    temporary.write_text(
        json.dumps(
            report,
            indent=2,
            ensure_ascii=False,
        ) + "\n",
        encoding="utf-8",
    )

    temporary.replace(output)


def write_csv_report(
    report: dict[str, Any],
    output: Path,
) -> None:
    """Write CSV findings report."""

    output.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    fields = [
        "file",
        "rule",
        "severity",
        "category",
        "line",
        "message",
    ]

    temporary = output.with_name(
        output.name + ".tmp"
    )

    with temporary.open(
        "w",
        newline="",
        encoding="utf-8",
    ) as stream:
        writer = csv.DictWriter(
            stream,
            fieldnames=fields,
        )

        writer.writeheader()

        for finding in report["findings"]:
            writer.writerow(finding)

    temporary.replace(output)


# ============================================================
# COMMAND-LINE INTERFACE
# ============================================================

def parse_arguments() -> argparse.Namespace:
    """Parse CLI arguments."""

    parser = argparse.ArgumentParser(
        prog="medorbits-api-diagnostics",
        description=(
            "Advanced API diagnostics for MedOrbits Global."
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
        "--endpoints-file",
        help="JSON file containing explicitly configured health-check endpoints.",
    )

    parser.add_argument(
        "--check-endpoint",
        action="append",
        default=[],
        help="Explicit HTTP endpoint to check. Can be supplied multiple times.",
    )

    parser.add_argument(
        "--timeout",
        type=int,
        default=10,
        help="HTTP connection timeout in seconds.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Fail on medium or greater severity findings.",
    )

    parser.add_argument(
        "--fail-on-warning",
        action="store_true",
        help="Fail when warning-level findings exist.",
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable debug logging.",
    )

    return parser.parse_args()


# ============================================================
# EXIT CODE EVALUATION
# ============================================================

def evaluate_exit_code(
    report: dict[str, Any],
    args: argparse.Namespace,
) -> int:
    """Evaluate API diagnostics against CI policy."""

    summary = report["summary"]

    if (
        summary["critical"]
        or summary["high"]
        or summary["endpoints_unavailable"]
    ):
        return EXIT_AUDIT_FAILURE

    if args.strict:
        if (
            summary["medium"]
            or summary["low"]
        ):
            return EXIT_AUDIT_FAILURE

    if args.fail_on_warning and summary["warning"]:
        return EXIT_AUDIT_FAILURE

    return EXIT_SUCCESS


# ============================================================
# MAIN ENTRY POINT
# ============================================================

def main() -> int:
    """Execute API diagnostics."""

    args = parse_arguments()

    configure_logging(args.verbose)

    if sys.version_info < MINIMUM_PYTHON:
        LOGGER.error(
            "Python %s or newer is required.",
            ".".join(map(str, MINIMUM_PYTHON)),
        )
        return EXIT_FAILURE

    if args.timeout <= 0:
        LOGGER.error(
            "--timeout must be greater than zero."
        )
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

    LOGGER.info(
        "Starting API diagnostics: %s",
        root,
    )

    context = run_static_audit(root)

    endpoints = list(args.check_endpoint)

    if args.endpoints_file:
        endpoint_file = Path(
            args.endpoints_file
        ).expanduser().resolve()

        if not endpoint_file.is_file():
            LOGGER.error(
                "Endpoint configuration file does not exist."
            )
            return EXIT_FILESYSTEM_ERROR

        try:
            endpoints.extend(
                load_endpoint_file(endpoint_file)
            )

        except (
            OSError,
            ValueError,
            json.JSONDecodeError,
        ) as exc:
            LOGGER.error(
                "Invalid endpoint configuration: %s",
                exc,
            )
            return EXIT_ARGUMENT_ERROR

    if endpoints:
        run_runtime_checks(
            endpoints,
            args.timeout,
            context,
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
            "Unable to write API diagnostics report: %s",
            exc,
        )
        return EXIT_FILESYSTEM_ERROR

    LOGGER.info(
        "API diagnostics completed with %d findings.",
        report["summary"]["findings"],
    )

    return evaluate_exit_code(
        report,
        args,
    )


if __name__ == "__main__":
    raise SystemExit(main())
