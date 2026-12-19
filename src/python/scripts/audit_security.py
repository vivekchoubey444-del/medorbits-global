#!/usr/bin/env python3
“””
MedOrbits Global — Security Audit
=================================

File:
    src/python/scripts/audit_security.py

Purpose:
    Perform static security checks across the repository.

Checks:
    - Potential hardcoded credentials and secrets.
    - Private key material.
    - Environment files accidentally tracked or exposed.
    - Insecure HTTP URLs.
    - Unsafe subprocess patterns.
    - Dangerous dynamic code execution.
    - Weak cryptographic algorithms.
    - Insecure TLS configuration.
    - Unsafe file permissions.
    - Risky CORS configuration.
    - Debug mode and insecure cookie settings.
    - SQL injection indicators.
    - Insecure random number generation.
    - Sensitive files and directories.

Reports:
    - Console
    - JSON
    - CSV

Requirements:
    Python 3.11+

Usage:
    python -m src.python.scripts.audit_security

    python -m src.python.scripts.audit_security —path .

    python -m src.python.scripts.audit_security \
        —path . \
        —format json \
        —output reports/security-audit.json

    python -m src.python.scripts.audit_security \
        —path . \
        —strict

Important:
    This is a static security audit, not a penetration test,
    malware scanner, or complete security compliance assessment.
“””

from __future__ import annotations

import argparse
import csv
import json
import logging
import os
import re
import stat
import subprocess
from collections import Counter
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator


# ============================================================
# CONSTANTS
# ============================================================

SCRIPT_VERSION = “1.0.0”

MAX_FILE_SIZE = 2_000_000

IGNORED_DIRECTORIES = {
    “.git”,
    “.venv”,
    “venv”,
    “env”,
    “node_modules”,
    “__pycache__”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “dist”,
    “build”,
    “coverage”,
    “.next”,
    “.nuxt”,
    “.medorbits-local-agent”,
    “vendor”,
}

IGNORED_SUFFIXES = {
    “.png”, “.jpg”, “.jpeg”, “.gif”, “.webp”,
    “.ico”, “.pdf”, “.zip”, “.gz”, “.tar”,
    “.woff”, “.woff2”, “.ttf”, “.otf”,
    “.mp3”, “.mp4”, “.mov”, “.avi”,
    “.sqlite”, “.db”, “.pyc”, “.class”,
    “.lock”, “.map”,
}

TEXT_SUFFIXES = {
    “.py”, “.js”, “.mjs”, “.cjs”, “.ts”, “.tsx”,
    “.jsx”, “.json”, “.yaml”, “.yml”, “.toml”,
    “.ini”, “.cfg”, “.conf”, “.env”, “.sh”,
    “.bash”, “.html”, “.htm”, “.css”, “.scss”,
    “.sql”, “.xml”, “.md”, “.txt”, “.properties”,
    “.php”, “.java”, “.go”, “.rs”, “.rb”,
    “.dockerfile”, “.tf”, “.hcl”,
}

SENSITIVE_FILENAMES = {
    “.env”,
    “.env.local”,
    “.env.production”,
    “.env.development”,
    “.env.staging”,
    “id_rsa”,
    “id_dsa”,
    “id_ed25519”,
    “id_ecdsa”,
    “credentials.json”,
    “service-account.json”,
    “secrets.json”,
    “private.key”,
    “server.key”,
}

PRIVATE_KEY_PATTERN = re.compile(
    r”——BEGIN “
    r”(?:RSA |EC |OPENSSH |DSA )?”
    r”PRIVATE KEY——“
)

SECRET_PATTERNS = {
    “SECRET001”: (
        “AWS access key”,
        re.compile(r”\bAKIA[0-9A-Z]{16}\b”),
    ),
    “SECRET002”: (
        “GitHub personal access token”,
        re.compile(
            r”\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b”
        ),
    ),
    “SECRET003”: (
        “GitLab access token”,
        re.compile(r”\bglpat-[A-Za-z0-9_-]{20,}\b”),
    ),
    “SECRET004”: (
        “Slack token”,
        re.compile(
            r”\bxox[baprs]-[A-Za-z0-9-]{10,}\b”
        ),
    ),
    “SECRET005”: (
        “Private key material”,
        PRIVATE_KEY_PATTERN,
    ),
    “SECRET006”: (
        “Potential hardcoded password or secret”,
        re.compile(
            r”””(?i)\b(?:password|passwd|secret|api[_-]?key|
            access[_-]?token|client[_-]?secret)\b”””
            r”””\s*[:=]\s*[“’][^”’\r\n]{8,}[“’]”””
            .replace(“\n”, “”)
        ),
    ),
}

RISKY_PATTERNS = [
    (
        “CODE001”,
        “high”,
        “Dynamic code execution using eval() detected.”,
        re.compile(r”\beval\s*\(“),
    ),
    (
        “CODE002”,
        “high”,
        “Dynamic execution using exec() detected.”,
        re.compile(r”\bexec\s*\(“),
    ),
    (
        “CODE003”,
        “high”,
        “Potential unsafe pickle deserialization detected.”,
        re.compile(r”\bpickle\.(?:load|loads)\s*\(“),
    ),
    (
        “CODE004”,
        “high”,
        “Potential unsafe YAML loading detected.”,
        re.compile(r”\byaml\.load\s*\(“),
    ),
    (
        “CODE005”,
        “warning”,
        “Shell execution enabled in subprocess call.”,
        re.compile(
            r”\bsubprocess\.(?:run|Popen|call|check_call|”
            r”check_output)\s*\([^)]*shell\s*=\s*True”,
            re.DOTALL,
        ),
    ),
    (
        “CODE006”,
        “high”,
        “Potential SQL query construction using string interpolation.”,
        re.compile(
            r”””(?i)(?:execute|executemany)\s*\(“””
            r”””[^)]*(?:f[“’]|\.format\s*\(|%\s*[\w(])”””
        ),
    ),
    (
        “CODE007”,
        “high”,
        “TLS certificate verification may be disabled.”,
        re.compile(
            r”\bverify\s*=\s*False\b”
        ),
    ),
    (
        “CODE008”,
        “high”,
        “Potential insecure TLS context configuration.”,
        re.compile(
            r”\bCERT_NONE\b”
        ),
    ),
    (
        “CODE009”,
        “warning”,
        “Weak cryptographic hash algorithm detected.”,
        re.compile(
            r”\b(?:md5|sha1)\s*\(“
            r”|\bhashlib\.(?:md5|sha1)\s*\(“
        ),
    ),
    (
        “CODE010”,
        “warning”,
        “Potential use of insecure random generator for security-sensitive operations.”,
        re.compile(
            r”\brandom\.(?:random|randint|choice|”
            r”randrange|choices)\s*\(“
        ),
    ),
    (
        “CODE011”,
        “high”,
        “Potential unrestricted CORS configuration.”,
        re.compile(
            r”””(?i)(?:Access-Control-Allow-Origin|”””
            r”””allow_origins)\s*[:=]\s*[“’]\*[“’]”””
        ),
    ),
    (
        “CODE012”,
        “high”,
        “Debug mode appears enabled.”,
        re.compile(
            r”””(?i)\bDEBUG\s*[:=]\s*(?:True|true|1)[“’]?\b”””
        ),
    ),
    (
        “CODE013”,
        “warning”,
        “Insecure cookie configuration detected.”,
        re.compile(
            r”””(?i)\b(?:secure|httponly)\s*[:=]\s*False\b”””
        ),
    ),
    (
        “CODE014”,
        “warning”,
        “Potentially unsafe innerHTML assignment detected.”,
        re.compile(
            r”\.innerHTML\s*=“
        ),
    ),
    (
        “CODE015”,
        “warning”,
        “Potentially unsafe document.write() usage detected.”,
        re.compile(
            r”\bdocument\.write\s*\(“
        ),
    ),
]

INSECURE_HTTP_PATTERN = re.compile(
    r”””https?://[^\s”’<>]+”””,
    re.IGNORECASE,
)

EXIT_SUCCESS = 0
EXIT_FAILURE = 1
EXIT_ARGUMENT_ERROR = 2
EXIT_AUDIT_FAILURE = 3
EXIT_FILESYSTEM_ERROR = 5

SEVERITY_ORDER = {
    “critical”: 0,
    “high”: 1,
    “medium”: 2,
    “warning”: 3,
    “low”: 4,
    “notice”: 5,
    “info”: 6,
}

logger = logging.getLogger(“medorbits.security_audit”)


# ============================================================
# DATA MODELS
# ============================================================

@dataclass(frozen=True)
class Finding:
    “””One security audit finding.”””

    file: str
    rule: str
    severity: str
    message: str
    line: int | None = None
    evidence: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class AuditStatistics:
    “””Security audit statistics.”””

    files_scanned: int = 0
    files_skipped: int = 0
    total_findings: int = 0
    critical: int = 0
    high: int = 0
    medium: int = 0
    warnings: int = 0
    notices: int = 0


# ============================================================
# LOGGING
# ============================================================

def configure_logging(verbose: bool = False) -> None:
    “””Configure logging.”””

    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format=“%(asctime)s | %(levelname)s | %(message)s”,
        datefmt=“%Y-%m-%d %H:%M:%S”,
    )


# ============================================================
# FILE DISCOVERY
# ============================================================

def is_ignored(path: Path) -> bool:
    “””Determine whether a path should be ignored.”””

    if path.suffix.lower() in IGNORED_SUFFIXES:
        return True

    return any(
        part in IGNORED_DIRECTORIES
        for part in path.parts
    )


def discover_files(root: Path) -> Iterator[Path]:
    “””Discover repository files without following symlinks.”””

    for current, directories, filenames in os.walk(
        root,
        followlinks=False,
    ):
        current_path = Path(current)

        directories[:] = [
            directory
            for directory in directories
            if (
                directory not in IGNORED_DIRECTORIES
                and not (current_path / directory).is_symlink()
            )
        ]

        for filename in filenames:
            path = current_path / filename

            if path.is_symlink():
                continue

            if is_ignored(path):
                continue

            if path.suffix.lower() not in TEXT_SUFFIXES:
                continue

            yield path


# ============================================================
# COMMON UTILITIES
# ============================================================

def relative_path(
    path: Path,
    root: Path,
) -> str:
    “””Return a repository-relative path.”””

    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return path.as_posix()


def add_finding(
    findings: list[Finding],
    file: str,
    rule: str,
    severity: str,
    message: str,
    line: int | None = None,
    evidence: str | None = None,
) -> None:
    “””Append a security finding.”””

    findings.append(
        Finding(
            file=file,
            rule=rule,
            severity=severity,
            message=message,
            line=line,
            evidence=evidence,
        )
    )


def read_file(
    path: Path,
) -> str | None:
    “””Read a bounded text file.”””

    try:
        if path.stat().st_size > MAX_FILE_SIZE:
            logger.debug(
                “Skipping oversized file: %s”,
                path,
            )

            return None

        return path.read_text(
            encoding=“utf-8”,
            errors=“replace”,
        )

    except OSError as exc:
        logger.debug(
            “Unable to read %s: %s”,
            path,
            exc,
        )

        return None


# ============================================================
# SECRET DETECTION
# ============================================================

def is_likely_placeholder(value: str) -> bool:
    “””Identify common non-secret placeholders.”””

    normalized = value.strip().lower()

    placeholders = {
        “your_api_key”,
        “your-secret”,
        “your_secret”,
        “change_me”,
        “changeme”,
        “replace_me”,
        “placeholder”,
        “example”,
        “dummy”,
        “test”,
        “none”,
        “null”,
        “undefined”,
        “xxxx”,
        “********”,
        “your_password”,
        “your_token”,
    }

    return (
        normalized in placeholders
        or normalized.startswith(“your_”)
        or normalized.startswith(“replace_”)
        or normalized.startswith(“example_”)
        or normalized.startswith(“${“)
        or normalized.startswith(“{{“)
    )


def scan_secrets(
    content: str,
    file: str,
    findings: list[Finding],
) -> None:
    “””Detect likely hardcoded secrets.”””

    for line_number, line in enumerate(
        content.splitlines(),
        start=1,
    ):

        if line.lstrip().startswith((“#”, “//“, “*”)):
            continue

        for rule, (description, pattern) in SECRET_PATTERNS.items():

            for match in pattern.finditer(line):
                matched = match.group(0)

                if is_likely_placeholder(matched):
                    continue

                if rule == “SECRET006”:
                    assignment = re.search(
                        r”””[:=]\s*[“’]([^”’]+)[“’]”””,
                        matched,
                    )

                    if assignment:
                        value = assignment.group(1)

                        if is_likely_placeholder(value):
                            continue

                        if len(value.strip()) < 8:
                            continue

                add_finding(
                    findings,
                    file,
                    rule,
                    “critical” if rule in {
                        “SECRET001”,
                        “SECRET002”,
                        “SECRET003”,
                        “SECRET004”,
                        “SECRET005”,
                    } else “high”,
                    f”Potential {description} detected. Review and rotate if exposed.”,
                    line_number,
                    “[REDACTED]”,
                )


# ============================================================
# SENSITIVE FILE CHECKS
# ============================================================

def audit_sensitive_files(
    path: Path,
    root: Path,
    findings: list[Finding],
) -> None:
    “””Check filenames and permissions for sensitive files.”””

    name = path.name.lower()

    relative = relative_path(
        path,
        root,
    )

    if (
        name in SENSITIVE_FILENAMES
        or (
            name.startswith(“.env”)
            and name not in {
                “.env.example”,
                “.env.sample”,
                “.env.template”,
            }
        )
    ):
        add_finding(
            findings,
            relative,
            “FILE001”,
            “high”,
            “Potential sensitive configuration or credential file exists in the repository.”,
        )

    if name in {
        “.env.example”,
        “.env.sample”,
        “.env.template”,
    }:
        content = read_file(path)

        if content:
            for line_number, line in enumerate(
                content.splitlines(),
                start=1,
            ):
                if not line.strip() or line.lstrip().startswith(“#”):
                    continue

                match = re.search(
                    r”””(?i)(?:password|secret|token|api[_-]?key)\s*=\s*[“’]?([^”’#\s]+)”””,
                    line,
                )

                if match:
                    value = match.group(1)

                    if not is_likely_placeholder(value):
                        add_finding(
                            findings,
                            relative,
                            “FILE002”,
                            “high”,
                            “Example environment file appears to contain a real credential.”,
                            line_number,
                            “[REDACTED]”,
                        )

    try:
        permissions = stat.S_IMODE(
            path.stat().st_mode
        )

        if permissions & stat.S_IWOTH:
            add_finding(
                findings,
                relative,
                “FILE003”,
                “high”,
                “File is writable by all users.”,
            )

        if (
            name in SENSITIVE_FILENAMES
            or name.startswith(“.env”)
        ) and permissions & stat.S_IROTH:
            add_finding(
                findings,
                relative,
                “FILE004”,
                “high”,
                “Potentially sensitive file is readable by all users.”,
            )

    except OSError:
        pass


# ============================================================
# SOURCE CODE SECURITY CHECKS
# ============================================================

def scan_risky_patterns(
    content: str,
    file: str,
    findings: list[Finding],
) -> None:
    “””Scan source code for common risky patterns.”””

    for rule, severity, message, pattern in RISKY_PATTERNS:

        for match in pattern.finditer(content):
            line_number = content.count(
                “\n”,
                0,
                match.start(),
            ) + 1

            line = content.splitlines()[
                line_number - 1
            ].strip()

            add_finding(
                findings,
                file,
                rule,
                severity,
                message,
                line_number,
                line[:100],
            )


def scan_insecure_http(
    content: str,
    file: str,
    findings: list[Finding],
) -> None:
    “””Find insecure HTTP references.”””

    for match in INSECURE_HTTP_PATTERN.finditer(content):

        url = match.group(0).rstrip(
            “.,;)]}”
        )

        if not url.lower().startswith(“http://“):
            continue

        if re.match(
            r”(?i)^http://(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:/|$)”,
            url,
        ):
            continue

        line_number = content.count(
            “\n”,
            0,
            match.start(),
        ) + 1

        add_finding(
            findings,
            file,
            “NET001”,
            “warning”,
            “Insecure HTTP URL detected. Use HTTPS where supported.”,
            line_number,
            url[:100],
        )


def scan_security_headers(
    content: str,
    file: str,
    findings: list[Finding],
) -> None:
    “””Check for selected security configuration risks.”””

    checks = [
        (
            “HDR001”,
            “warning”,
            “Content Security Policy header or policy configuration was not detected.”,
            re.compile(
                r”Content-Security-Policy|contentSecurityPolicy|”
                r”content-security-policy”,
                re.IGNORECASE,
            ),
        ),
        (
            “HDR002”,
            “warning”,
            “Strict-Transport-Security configuration was not detected.”,
            re.compile(
                r”Strict-Transport-Security|strictTransportSecurity”,
                re.IGNORECASE,
            ),
        ),
        (
            “HDR003”,
            “warning”,
            “X-Content-Type-Options configuration was not detected.”,
            re.compile(
                r”X-Content-Type-Options|nosniff”,
                re.IGNORECASE,
            ),
        ),
    ]

    suffix = Path(file).suffix.lower()

    configuration_files = {
        “.js”,
        “.mjs”,
        “.cjs”,
        “.ts”,
        “.json”,
        “.yaml”,
        “.yml”,
        “.py”,
    }

    if suffix not in configuration_files:
        return

    # Only check files that appear to configure a server,
    # framework, proxy, or security middleware.
    relevant = re.search(
        r”express|helmet|fastify|cors|security|headers|”
        r”nginx|server\s*\{|middleware”,
        content,
        re.IGNORECASE,
    )

    if not relevant:
        return

    for rule, severity, message, pattern in checks:
        if not pattern.search(content):
            add_finding(
                findings,
                file,
                rule,
                severity,
                message,
            )


# ============================================================
# ENVIRONMENT AND GIT CHECKS
# ============================================================

def check_git_tracking(
    root: Path,
    path: Path,
    findings: list[Finding],
) -> None:
    “””Check whether sensitive files are tracked by Git.”””

    git = __import__(“shutil”).which(“git”)

    if not git:
        return

    try:
        result = subprocess.run(
            [
                git,
                “-C”,
                str(root),
                “ls-files”,
                “—error-unmatch”,
                “—“,
                relative_path(path, root),
            ],
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
            shell=False,
        )

    except (
        OSError,
        subprocess.TimeoutExpired,
    ):
        return

    if result.returncode == 0:
        add_finding(
            findings,
            relative_path(path, root),
            “GIT001”,
            “high”,
            “Sensitive file is tracked by Git. Remove it from version control and rotate exposed credentials.”,
        )


# ============================================================
# FILE AUDIT
# ============================================================

def audit_file(
    path: Path,
    root: Path,
    findings: list[Finding],
) -> bool:
    “””Audit one repository file.”””

    relative = relative_path(
        path,
        root,
    )

    if path.is_symlink():
        return False

    audit_sensitive_files(
        path,
        root,
        findings,
    )

    if path.name.lower().startswith(“.env”):
        check_git_tracking(
            root,
            path,
            findings,
        )

    content = read_file(path)

    if content is None:
        return False

    scan_secrets(
        content,
        relative,
        findings,
    )

    scan_risky_patterns(
        content,
        relative,
        findings,
    )

    scan_insecure_http(
        content,
        relative,
        findings,
    )

    scan_security_headers(
        content,
        relative,
        findings,
    )

    return True


# ============================================================
# REPORTING
# ============================================================

def build_report(
    root: Path,
    files_scanned: int,
    files_skipped: int,
    findings: list[Finding],
) -> dict[str, Any]:
    “””Create a structured security report.”””

    counts = Counter(
        finding.severity
        for finding in findings
    )

    return {
        “project”: “MedOrbits Global”,
        “audit”: “Security Audit”,
        “version”: SCRIPT_VERSION,
        “generated_at”: datetime.now(
            timezone.utc
        ).isoformat(),
        “repository”: str(root),
        “summary”: {
            “files_scanned”: files_scanned,
            “files_skipped”: files_skipped,
            “total_findings”: len(findings),
            “critical”: counts[“critical”],
            “high”: counts[“high”],
            “medium”: counts[“medium”],
            “warnings”: counts[“warning”],
            “low”: counts[“low”],
            “notices”: counts[“notice”],
        },
        “findings”: [
            finding.to_dict()
            for finding in sorted(
                findings,
                key=lambda item: (
                    SEVERITY_ORDER.get(
                        item.severity,
                        99,
                    ),
                    item.file,
                    item.rule,
                    item.line or 0,
                ),
            )
        ],
    }


def print_report(
    report: dict[str, Any],
) -> None:
    “””Print audit results.”””

    summary = report[“summary”]

    print(“\n” + “=“ * 76)
    print(“MEDORBITS GLOBAL — SECURITY AUDIT”)
    print(“=“ * 76)

    print(
        f”Files scanned : {summary[‘files_scanned’]}”
    )

    print(
        f”Files skipped : {summary[‘files_skipped’]}”
    )

    print(
        f”Total findings: {summary[‘total_findings’]}”
    )

    print(
        f”Critical      : {summary[‘critical’]}”
    )

    print(
        f”High          : {summary[‘high’]}”
    )

    print(
        f”Medium        : {summary[‘medium’]}”
    )

    print(
        f”Warnings      : {summary[‘warnings’]}”
    )

    print(
        f”Notices       : {summary[‘notices’]}”
    )

    print(“-“ * 76)

    for item in report[“findings”]:

        location = item[“file”]

        if item[“line”] is not None:
            location += f”:{item[‘line’]}”

        print(
            f”[{item[‘severity’].upper()}] “
            f”{item[‘rule’]} {location}”
        )

        print(
            f”  {item[‘message’]}”
        )

        if item[“evidence”]:
            print(
                f”  Evidence: {item[‘evidence’]}”
            )

    print(“=“ * 76)


def write_json_report(
    report: dict[str, Any],
    output: Path,
) -> None:
    “””Write JSON report.”””

    output.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    output.write_text(
        json.dumps(
            report,
            indent=2,
            ensure_ascii=False,
        ) + “\n”,
        encoding=“utf-8”,
    )


def write_csv_report(
    report: dict[str, Any],
    output: Path,
) -> None:
    “””Write CSV findings report.”””

    output.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    fields = [
        “file”,
        “rule”,
        “severity”,
        “message”,
        “line”,
        “evidence”,
    ]

    with output.open(
        “w”,
        newline=“”,
        encoding=“utf-8”,
    ) as file:

        writer = csv.DictWriter(
            file,
            fieldnames=fields,
        )

        writer.writeheader()

        writer.writerows(
            report[“findings”]
        )


# ============================================================
# COMMAND-LINE INTERFACE
# ============================================================

def parse_arguments() -> argparse.Namespace:
    “””Parse command-line arguments.”””

    parser = argparse.ArgumentParser(
        prog=“medorbits-security-audit”,
        description=(
            “Perform static security checks on MedOrbits Global.”
        ),
    )

    parser.add_argument(
        “—path”,
        default=“.”,
        help=“Repository directory to audit.”,
    )

    parser.add_argument(
        “—format”,
        choices=(“console”, “json”, “csv”),
        default=“console”,
        help=“Report output format.”,
    )

    parser.add_argument(
        “—output”,
        help=“Report output file.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Fail when high or critical findings are detected.”,
    )

    parser.add_argument(
        “—fail-on-warning”,
        action=“store_true”,
        help=“Fail when warning-level findings are detected.”,
    )

    parser.add_argument(
        “—verbose”,
        action=“store_true”,
        help=“Enable debug logging.”,
    )

    return parser.parse_args()


# ============================================================
# MAIN
# ============================================================

def main() -> int:
    “””Execute the security audit.”””

    args = parse_arguments()

    configure_logging(
        args.verbose
    )

    root = Path(
        args.path
    ).expanduser().resolve()

    if not root.exists() or not root.is_dir():
        logger.error(
            “Invalid repository directory: %s”,
            root,
        )

        return EXIT_FILESYSTEM_ERROR

    if root.is_symlink():
        logger.error(
            “Symbolic-link repository roots are not permitted.”
        )

        return EXIT_FILESYSTEM_ERROR

    if args.format in {“json”, “csv”} and not args.output:
        logger.error(
            “—output is required for JSON and CSV formats.”
        )

        return EXIT_ARGUMENT_ERROR

    logger.info(
        “Starting MedOrbits security audit.”
    )

    logger.info(
        “Repository: %s”,
        root,
    )

    findings: list[Finding] = []

    files_scanned = 0
    files_skipped = 0

    for path in discover_files(root):

        successful = audit_file(
            path,
            root,
            findings,
        )

        if successful:
            files_scanned += 1
        else:
            files_skipped += 1

    report = build_report(
        root=root,
        files_scanned=files_scanned,
        files_skipped=files_skipped,
        findings=findings,
    )

    if args.format == “console”:
        print_report(report)

    elif args.format == “json”:
        output = Path(
            args.output
        ).expanduser()

        write_json_report(
            report,
            output,
        )

        logger.info(
            “JSON report saved: %s”,
            output,
        )

    elif args.format == “csv”:
        output = Path(
            args.output
        ).expanduser()

        write_csv_report(
            report,
            output,
        )

        logger.info(
            “CSV report saved: %s”,
            output,
        )

    summary = report[“summary”]

    logger.info(
        “Security audit complete: %d finding(s).”,
        summary[“total_findings”],
    )

    if args.strict:
        if (
            summary[“critical”] > 0
            or summary[“high”] > 0
        ):
            return EXIT_AUDIT_FAILURE

    if args.fail_on_warning:
        if summary[“warnings”] > 0:
            return EXIT_AUDIT_FAILURE

    if (
        summary[“critical”] > 0
        or summary[“high”] > 0
    ):
        return EXIT_AUDIT_FAILURE

    return EXIT_SUCCESS


if __name__ == “__main__”:
    raise SystemExit(main())
