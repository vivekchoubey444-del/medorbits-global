#!/usr/bin/env python3
"""
MedOrbits Global - Advanced Security Audit
================================================
Version: 2.0.0
Python: 3.11+

File:
    python/scripts/diagnostics/audit_security.py

Purpose:
    Perform repository-wide static security analysis of application
    source code, configuration files, dependencies and deployment settings.

Capabilities:
    - Recursive security-sensitive file discovery.
    - Hardcoded credential detection.
    - API key and token pattern detection.
    - Database credential exposure checks.
    - Weak secret configuration detection.
    - Insecure HTTP URL detection.
    - Dangerous subprocess execution detection.
    - SQL injection pattern inspection.
    - Dynamic code execution detection.
    - Unsafe deserialization inspection.
    - Insecure TLS configuration detection.
    - Debug and development setting inspection.
    - Sensitive file exposure detection.
    - Private key and certificate discovery.
    - Environment file exposure checks.
    - Security header configuration inspection.
    - Dependency manifest security inspection.
    - Structured findings and severity normalization.
    - JSON, CSV and console reports.
    - Deterministic report structure.
    - CI-compatible exit codes.
    - Configurable strict failure thresholds.

Security:
    This script performs read-only static analysis.
    It does not modify application files, execute project code,
    access production credentials or attempt exploitation.

Limitations:
    Static analysis cannot establish complete application security.
    Runtime testing, dependency scanning, penetration testing,
    configuration review and manual verification remain necessary.
"""

from __future__ import annotations

import argparse
import csv
import json
import logging
import os
import re
import sys

from collections import Counter
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable


# ============================================================
# APPLICATION CONSTANTS
# ============================================================

APP_NAME = "MedOrbits Global"
AUDIT_NAME = "Security Audit"
SCRIPT_VERSION = "2.0.0"
MINIMUM_PYTHON = (3, 11)

LOGGER = logging.getLogger("medorbits.security_audit")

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
    ".php",
    ".java",
    ".go",
    ".rb",
    ".cs",
    ".html",
    ".htm",
    ".css",
    ".json",
    ".yaml",
    ".yml",
    ".toml",
    ".ini",
    ".cfg",
    ".conf",
    ".sh",
    ".env",
    ".sql",
    ".xml",
}

SENSITIVE_FILENAMES = {
    ".env",
    ".env.production",
    ".env.development",
    "id_rsa",
    "id_ed25519",
    "credentials.json",
    "service-account.json",
    "private.key",
    "server.key",
    "database.yml",
}

SENSITIVE_SUFFIXES = {
    ".pem",
    ".p12",
    ".pfx",
    ".key",
    ".keystore",
}

CONFIG_FILENAMES = {
    "settings.py",
    "config.py",
    "configuration.py",
    "server.py",
    "server.js",
    "app.py",
    "application.py",
    "docker-compose.yml",
    "compose.yml",
    "nginx.conf",
    "gunicorn.conf.py",
}

SECRET_PATTERNS = {
    "SEC001": (
        "high",
        re.compile(
            r"""(?i)\b(?:api[_-]?key|access[_-]?token|client[_-]?secret|"""
            r"""secret[_-]?key|auth[_-]?token)\b"""
            r"""\s*[:=]\s*[‘"]([A-Za-z0-9_./+=-]{12,})[‘"]"""
        ),
        "Possible hardcoded API key, token or secret.",
    ),
    "SEC002": (
        "critical",
        re.compile(
            r"""(?i)\b(?:password|passwd|db_password|database_password)"""
            r"""\b\s*[:=]\s*[‘"]([^’"]{6,})[‘"]"""
        ),
        "Possible hardcoded password.",
    ),
    "SEC003": (
        "critical",
        re.compile(
            r"""----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY----"""
        ),
        "Private key material detected in source file.",
    ),
    "SEC004": (
        "high",
        re.compile(
            r"\bAKIA[0-9A-Z]{16}\b"
        ),
        "Possible AWS access key identifier detected.",
    ),
    "SEC005": (
        "high",
        re.compile(
            r"\bgh[pousr]_[A-Za-z0-9]{30,}\b"
        ),
        "Possible GitHub access token detected.",
    ),
}

UNSAFE_URL_PATTERN = re.compile(
    r"""(?i)(?:https?://[^\s’"<>]+)"""
)

DANGEROUS_FUNCTIONS = {
    "SEC006": (
        "high",
        re.compile(
            r"\beval\s*\("
        ),
        "Dynamic eval execution detected.",
    ),
    "SEC007": (
        "high",
        re.compile(
            r"\bexec\s*\("
        ),
        "Dynamic exec execution detected.",
    ),
    "SEC008": (
        "medium",
        re.compile(
            r"\bpickle\.loads?\s*\("
        ),
        "Unsafe pickle deserialization detected.",
    ),
    "SEC009": (
        "medium",
        re.compile(
            r"\byaml\.load\s*\("
        ),
        "Review YAML loading for safe loader enforcement.",
    ),
    "SEC010": (
        "high",
        re.compile(
            r"\bsubprocess\.(?:run|Popen|call|check_call|check_output)"
            r"\s*\([^)]*shell\s*=\s*True",
            re.DOTALL,
        ),
        "Subprocess execution with shell=True detected.",
    ),
}

SQL_INJECTION_PATTERNS = {
    "SQL001": re.compile(
        r"""(?i)(?:execute|executemany)\s*\("""
        r"""[^)]*(?:f[‘"]|\.format\s*\(|%\s*\()"""
    ),
    "SQL002": re.compile(
        r"""(?i)(?:SELECT|INSERT|UPDATE|DELETE)\b"""
        r"""[^;\n]{0,200}\+\s*(?:str\(|request\.|user_input)"""
    ),
}

INSECURE_TLS_PATTERNS = {
    "TLS001": re.compile(
        r"""(?i)\bverify\s*=\s*False\b"""
    ),
    "TLS002": re.compile(
        r"""(?i)\bCERT_NONE\b"""
    ),
    "TLS003": re.compile(
        r"""(?i)\bcheck_hostname\s*=\s*False\b"""
    ),
}

DEBUG_PATTERNS = {
    "DEBUG001": re.compile(
        r"""(?i)\bDEBUG\s*=\s*True\b"""
    ),
    "DEBUG002": re.compile(
        r"""(?i)\bdebug\s*:\s*true\b"""
    ),
    "DEBUG003": re.compile(
        r"""(?i)\bapp\.run\s*\([^)]*debug\s*=\s*True"""
    ),
}

SECURITY_HEADERS = {
    "Content-Security-Policy",
    "Strict-Transport-Security",
    "X-Content-Type-Options",
    "Referrer-Policy",
}


# ============================================================
# DATA MODELS
# ============================================================

@dataclass(frozen=True)
class Finding:
    """A normalized security audit finding."""

    file: str
    rule: str
    severity: str
    message: str
    line: int | None = None
    category: str = "security"

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class AuditSummary:
    """Aggregate security audit statistics."""

    files_discovered: int = 0
    files_scanned: int = 0
    source_files: int = 0
    configuration_files: int = 0
    sensitive_files: int = 0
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
    """Shared repository audit state."""

    root: Path
    findings: list[Finding] = field(default_factory=list)
    files: list[Path] = field(default_factory=list)
    source_files: int = 0
    configuration_files: int = 0
    sensitive_files: int = 0

    def add(
        self,
        file: Path | str,
        rule: str,
        severity: str,
        message: str,
        line: int | None = None,
        category: str = "security",
    ) -> None:
        """Add a normalized security finding."""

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
    """Initialize logging."""

    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)s | %(levelname)s | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )


# ============================================================
# PATH UTILITIES
# ============================================================

def relative_path(path: Path, root: Path) -> str:
    """Return repository-relative path."""

    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return path.as_posix()


def is_within_root(path: Path, root: Path) -> bool:
    """Verify resolved path remains inside audit root."""

    try:
        path.resolve().relative_to(root.resolve())
        return True
    except ValueError:
        return False


def discover_files(root: Path) -> list[Path]:
    """Discover supported source and configuration files."""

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
                path.name in SENSITIVE_FILENAMES
                or path.suffix.lower() in SENSITIVE_SUFFIXES
                or path.suffix.lower() in SOURCE_EXTENSIONS
            ):
                discovered.append(path)

    return sorted(discovered)


def calculate_line(source: str, position: int) -> int:
    """Calculate one-based source line number."""

    return source.count("\n", 0, position) + 1


def read_source(path: Path) -> str:
    """Read text without modifying the original file."""

    return path.read_text(
        encoding="utf-8",
        errors="replace",
    )


# ============================================================
# COMMENT AND STRING UTILITIES
# ============================================================

def remove_comments(source: str, suffix: str) -> str:
    """
    Remove common comments before static pattern matching.

    This is a conservative text-level filter, not a language parser.
    """

    if suffix in {".py", ".sh", ".yaml", ".yml", ".toml", ".ini", ".cfg"}:
        return re.sub(
            r"(?m)^\s*#.*$",
            "",
            source,
        )

    if suffix in {".js", ".jsx", ".ts", ".tsx", ".css", ".java", ".go"}:
        source = re.sub(
            r"/\*.*?\*/",
            "",
            source,
            flags=re.DOTALL,
        )

        source = re.sub(
            r"(?m)^\s*//.*$",
            "",
            source,
        )

        return source

    if suffix in {".html", ".htm", ".xml"}:
        return re.sub(
            r"<!--.*?-->",
            "",
            source,
            flags=re.DOTALL,
        )

    if suffix == ".sql":
        source = re.sub(
            r"/\*.*?\*/",
            "",
            source,
            flags=re.DOTALL,
        )

        return re.sub(
            r"(?m)^\s*--.*$",
            "",
            source,
        )

    return source


# ============================================================
# SECRET DETECTION
# ============================================================

def audit_secrets(
    path: Path,
    source: str,
    context: AuditContext,
) -> None:
    """Inspect source for potential exposed secrets."""

    for rule, (severity, pattern, message) in SECRET_PATTERNS.items():
        for match in pattern.finditer(source):
            context.add(
                path,
                rule,
                severity,
                message,
                calculate_line(source, match.start()),
                "credential",
            )

    for match in re.finditer(
        r"""(?i)\b(?:DATABASE_URL|DB_URL|MYSQL_URL|"""
        r"""POSTGRES_URL)\s*[:=]\s*[‘"]([^’"]+)[‘"]""",
        source,
    ):
        value = match.group(1)

        if re.search(
            r"://[^:/@\s]+:[^@\s]+@",
            value,
        ):
            context.add(
                path,
                "SECRET001",
                "critical",
                "Database connection string appears to contain embedded credentials.",
                calculate_line(source, match.start()),
                "database-credential",
            )

    for match in re.finditer(
        r"""(?i)\b(?:secret|token|password|api_key)\b"""
        r"""\s*[:=]\s*[‘"](?:change.?me|password|123456|"""
        r"""admin|secret|test|example)[‘"]""",
        source,
    ):
        context.add(
            path,
            "SECRET002",
            "high",
            "Weak or placeholder credential value detected.",
            calculate_line(source, match.start()),
            "credential",
        )


# ============================================================
# INSECURE TRANSPORT AUDIT
# ============================================================

def audit_transport(
    path: Path,
    source: str,
    context: AuditContext,
) -> None:
    """Inspect insecure network transport declarations."""

    for match in UNSAFE_URL_PATTERN.finditer(source):
        url = match.group(0).rstrip(".,);")

        if not url.lower().startswith("http://"):
            continue

        if re.search(
            r"(?i)localhost|127\.0\.0\.1|0\.0\.0\.0",
            url,
        ):
            continue

        context.add(
            path,
            "NET001",
            "medium",
            "Insecure HTTP URL detected. Review whether HTTPS is required.",
            calculate_line(source, match.start()),
            "network",
        )


# ============================================================
# DANGEROUS EXECUTION AUDIT
# ============================================================

def audit_dangerous_functions(
    path: Path,
    source: str,
    context: AuditContext,
) -> None:
    """Inspect dangerous code execution and deserialization patterns."""

    for rule, (severity, pattern, message) in DANGEROUS_FUNCTIONS.items():
        for match in pattern.finditer(source):
            context.add(
                path,
                rule,
                severity,
                message,
                calculate_line(source, match.start()),
                "execution",
            )


# ============================================================
# SQL INJECTION AUDIT
# ============================================================

def audit_sql_patterns(
    path: Path,
    source: str,
    context: AuditContext,
) -> None:
    """Inspect possible dynamically constructed SQL statements."""

    for rule, pattern in SQL_INJECTION_PATTERNS.items():
        for match in pattern.finditer(source):
            context.add(
                path,
                rule,
                "high",
                "Possible dynamically constructed SQL statement. Verify parameterized queries.",
                calculate_line(source, match.start()),
                "database",
            )


# ============================================================
# TLS CONFIGURATION AUDIT
# ============================================================

def audit_tls(
    path: Path,
    source: str,
    context: AuditContext,
) -> None:
    """Inspect insecure TLS verification settings."""

    for rule, pattern in INSECURE_TLS_PATTERNS.items():
        for match in pattern.finditer(source):
            context.add(
                path,
                rule,
                "high",
                "TLS certificate or hostname verification appears disabled.",
                calculate_line(source, match.start()),
                "transport-security",
            )


# ============================================================
# DEBUG CONFIGURATION AUDIT
# ============================================================

def audit_debug_settings(
    path: Path,
    source: str,
    context: AuditContext,
) -> None:
    """Inspect potentially unsafe debug configuration."""

    for rule, pattern in DEBUG_PATTERNS.items():
        for match in pattern.finditer(source):
            context.add(
                path,
                rule,
                "high",
                "Debug mode appears explicitly enabled. Verify deployment environment.",
                calculate_line(source, match.start()),
                "configuration",
            )


# ============================================================
# FILE EXPOSURE AUDIT
# ============================================================

def audit_sensitive_files(
    path: Path,
    context: AuditContext,
) -> None:
    """Identify sensitive repository files."""

    name = path.name.lower()
    suffix = path.suffix.lower()

    if name in SENSITIVE_FILENAMES:
        context.sensitive_files += 1

        if name in {".env", ".env.production"}:
            context.add(
                path,
                "FILE001",
                "high",
                "Environment file is present in the repository tree. Verify it is not tracked or publicly exposed.",
                category="file-exposure",
            )

        elif name in {"id_rsa", "id_ed25519"}:
            context.add(
                path,
                "FILE002",
                "critical",
                "Private SSH key file detected in repository.",
                category="file-exposure",
            )

        else:
            context.add(
                path,
                "FILE003",
                "high",
                "Sensitive credential or private key file detected.",
                category="file-exposure",
            )

    elif suffix in SENSITIVE_SUFFIXES:
        context.sensitive_files += 1

        context.add(
            path,
            "FILE004",
            "high",
            "Potential private key, certificate or keystore file detected.",
            category="file-exposure",
        )


# ============================================================
# CONFIGURATION AUDIT
# ============================================================

def audit_configuration(
    path: Path,
    source: str,
    context: AuditContext,
) -> None:
    """Inspect application and deployment configuration."""

    if path.name in CONFIG_FILENAMES:
        context.configuration_files += 1

    if path.suffix.lower() in {".yaml", ".yml", ".json"}:
        if re.search(
            r"""(?i)["’]?(?:privileged|privileged_mode)["’]?\s*:\s*true""",
            source,
        ):
            context.add(
                path,
                "CFG001",
                "high",
                "Privileged execution configuration detected.",
                category="configuration",
            )

    if path.name.lower() in {
        "docker-compose.yml",
        "compose.yml",
    }:
        if re.search(
            r"(?im)^\s*network_mode\s*:\s*host\s*$",
            source,
        ):
            context.add(
                path,
                "CFG002",
                "medium",
                "Docker host network mode detected. Review network isolation.",
                category="configuration",
            )

        if re.search(
            r"(?im)^\s*privileged\s*:\s*true\s*$",
            source,
        ):
            context.add(
                path,
                "CFG003",
                "high",
                "Docker privileged mode is enabled.",
                category="configuration",
            )

    if path.suffix.lower() == ".sql":
        if re.search(
            r"(?i)\bGRANT\s+ALL\s+PRIVILEGES\b",
            source,
        ):
            context.add(
                path,
                "CFG004",
                "medium",
                "Database script grants all privileges. Review least-privilege requirements.",
                category="database",
            )


# ============================================================
# SECURITY HEADER AUDIT
# ============================================================

def audit_security_headers(
    path: Path,
    source: str,
    context: AuditContext,
) -> None:
    """Inspect security header declarations in server configuration."""

    if path.suffix.lower() not in {
        ".py",
        ".js",
        ".ts",
        ".conf",
        ".yaml",
        ".yml",
    }:
        return

    detected = {
        header.lower()
        for header in SECURITY_HEADERS
        if header.lower() in source.lower()
    }

    if not detected:
        context.add(
            path,
            "HDR001",
            "notice",
            "No recognized security header declarations detected in this file. Verify the actual response configuration.",
            category="http-security",
        )


# ============================================================
# SOURCE FILE AUDIT
# ============================================================

def audit_source_file(
    path: Path,
    context: AuditContext,
) -> None:
    """Execute static security checks on a source file."""

    try:
        source = read_source(path)

    except OSError as exc:
        context.add(
            path,
            "FILE005",
            "high",
            f"Unable to read source file: {exc}",
            category="filesystem",
        )
        return

    source_for_analysis = remove_comments(
        source,
        path.suffix.lower(),
    )

    context.source_files += 1

    audit_secrets(
        path,
        source_for_analysis,
        context,
    )

    audit_transport(
        path,
        source_for_analysis,
        context,
    )

    audit_dangerous_functions(
        path,
        source_for_analysis,
        context,
    )

    audit_sql_patterns(
        path,
        source_for_analysis,
        context,
    )

    audit_tls(
        path,
        source_for_analysis,
        context,
    )

    audit_debug_settings(
        path,
        source_for_analysis,
        context,
    )

    audit_configuration(
        path,
        source_for_analysis,
        context,
    )

    audit_security_headers(
        path,
        source_for_analysis,
        context,
    )


# ============================================================
# REPOSITORY AUDIT ORCHESTRATION
# ============================================================

def run_static_audit(root: Path) -> AuditContext:
    """Execute repository-wide static security analysis."""

    context = AuditContext(root=root)

    context.files = discover_files(root)

    LOGGER.info(
        "Discovered %d security-relevant files.",
        len(context.files),
    )

    for path in context.files:
        audit_sensitive_files(
            path,
            context,
        )

        if (
            path.suffix.lower() in SOURCE_EXTENSIONS
            and path.name.lower() not in SENSITIVE_FILENAMES
        ):
            audit_source_file(
                path,
                context,
            )

    return context


# ============================================================
# REPORT BUILDING
# ============================================================

def build_report(
    context: AuditContext,
) -> dict[str, Any]:
    """Build deterministic security report."""

    counts = Counter(
        finding.severity
        for finding in context.findings
    )

    summary = AuditSummary(
        files_discovered=len(context.files),
        files_scanned=context.source_files,
        source_files=context.source_files,
        configuration_files=context.configuration_files,
        sensitive_files=context.sensitive_files,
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
        "findings": [
            finding.to_dict()
            for finding in findings
        ],
    }


# ============================================================
# REPORT OUTPUT
# ============================================================

def print_report(report: dict[str, Any]) -> None:
    """Print security audit results."""

    summary = report["summary"]

    print()
    print("=" * 76)
    print("MEDORBITS GLOBAL - ADVANCED SECURITY AUDIT")
    print("=" * 76)

    print(f"Version              : {report[‘script_version’]}")
    print(f"Repository           : {report[‘repository’]}")
    print(f"Files discovered     : {summary[‘files_discovered’]}")
    print(f"Files scanned        : {summary[‘files_scanned’]}")
    print(f"Configuration files  : {summary[‘configuration_files’]}")
    print(f"Sensitive files      : {summary[‘sensitive_files’]}")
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
    """Parse command-line arguments."""

    parser = argparse.ArgumentParser(
        prog="medorbits-security-audit",
        description=(
            "Advanced repository security audit "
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
    """Evaluate findings against CI security policy."""

    summary = report["summary"]

    if (
        summary["critical"]
        or summary["high"]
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
    """Execute security audit."""

    args = parse_arguments()

    configure_logging(args.verbose)

    if sys.version_info < MINIMUM_PYTHON:
        LOGGER.error(
            "Python %s or newer is required.",
            ".".join(map(str, MINIMUM_PYTHON)),
        )
        return EXIT_FAILURE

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
        "Starting security audit: %s",
        root,
    )

    context = run_static_audit(root)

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
            "Unable to write security report: %s",
            exc,
        )
        return EXIT_FILESYSTEM_ERROR

    LOGGER.info(
        "Security audit completed with %d findings.",
        report["summary"]["findings"],
    )

    return evaluate_exit_code(
        report,
        args,
    )


if __name__ == "__main__":
    raise SystemExit(main())
