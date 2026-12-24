#!/usr/bin/env python3
"""
MedOrbits Global - Advanced Repository Audit
================================================
Version: 2.0.0
Python: 3.11+

File:
    python/scripts/auditing/audit_repository.py

Purpose:
    Perform repository-wide structural, integrity, configuration,
    and source-file auditing.

Capabilities:
    - Repository structure inspection.
    - File and directory inventory.
    - Git repository integrity checks.
    - Untracked and modified file discovery.
    - Sensitive file and credential-name detection.
    - Oversized file detection.
    - Symlink and path-boundary checks.
    - Python syntax verification.
    - JSON syntax verification.
    - Empty file detection.
    - Naming convention checks.
    - Required directory and file checks.
    - Duplicate filename reporting.
    - Structured findings and severity normalization.
    - JSON, CSV, and console reports.
    - Deterministic finding ordering.
    - CI-compatible exit codes.

Security:
    This script is read-only. It does not modify repository files,
    Git history, configuration, or source code.

Limitations:
    This is a static repository audit. It does not replace
    dedicated security scanners, dependency analysis, or
    application-level integration testing.
"""

from __future__ import annotations

import argparse
import ast
import csv
import json
import logging
import os
import re
import subprocess
import sys

from collections import Counter, defaultdict
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable


# ============================================================
# APPLICATION CONSTANTS
# ============================================================

APP_NAME = "MedOrbits Global"
AUDIT_NAME = "Repository Audit"
SCRIPT_VERSION = "2.0.0"
MINIMUM_PYTHON = (3, 11)

LOGGER = logging.getLogger("medorbits.repository_audit")

EXIT_SUCCESS = 0
EXIT_FAILURE = 1
EXIT_ARGUMENT_ERROR = 2
EXIT_AUDIT_FAILURE = 3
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

DEFAULT_REQUIRED_DIRECTORIES = (
    "api",
    "assets",
    "config",
    "python",
    "python/scripts",
)

DEFAULT_REQUIRED_FILES = (
    "README.md",
    ".gitignore",
)

SENSITIVE_FILENAMES = {
    ".env",
    ".env.local",
    ".env.production",
    ".env.development",
    "id_rsa",
    "id_ed25519",
    "id_ecdsa",
    "credentials.json",
    "service-account.json",
    "secrets.json",
    "private.key",
    "server.key",
}

SENSITIVE_NAME_PATTERNS = (
    re.compile(r"^\.env\..+$", re.IGNORECASE),
    re.compile(r".*password.*", re.IGNORECASE),
    re.compile(r".*credential.*", re.IGNORECASE),
    re.compile(r".*secret.*", re.IGNORECASE),
    re.compile(r".*private[-_]?key.*", re.IGNORECASE),
)

ALLOWED_EMPTY_FILES = {
    ".gitkeep",
    ".gitignore",
    ".npmignore",
    ".dockerignore",
    "CNAME",
}

SOURCE_EXTENSIONS = {
    ".py",
    ".js",
    ".mjs",
    ".cjs",
    ".ts",
    ".tsx",
    ".jsx",
}

JSON_EXTENSIONS = {
    ".json",
    ".jsonc",
}

DEFAULT_MAX_FILE_SIZE = 10 * 1024 * 1024

DEFAULT_MAX_FILES = 100_000

DEFAULT_MAX_DEPTH = 50

DEFAULT_TIMEOUT = 30

INVALID_FILENAME_PATTERN = re.compile(
    r'[<>:"|?*\x00-\x1f]'
)

TRAILING_SPACE_PATTERN = re.compile(
    r"[ \t]+$"
)

PLACEHOLDER_SECRET_PATTERN = re.compile(
    r"(?i)\b("
    r"your[_ -]?(?:api[_ -]?)?key|"
    r"replace[_ -]?me|"
    r"example[_ -]?secret|"
    r"changeme|"
    r"placeholder"
    r")\b"
)


# ============================================================
# DATA MODELS
# ============================================================

@dataclass(frozen=True)
class Finding:
    """A normalized repository audit finding."""

    file: str
    rule: str
    severity: str
    message: str
    category: str = "repository"
    line: int | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class AuditSummary:
    """Aggregate repository audit statistics."""

    files_discovered: int = 0
    files_scanned: int = 0
    directories_discovered: int = 0
    python_files: int = 0
    json_files: int = 0
    empty_files: int = 0
    oversized_files: int = 0
    symlinks: int = 0
    findings: int = 0
    critical: int = 0
    high: int = 0
    medium: int = 0
    low: int = 0
    warning: int = 0
    notice: int = 0
    info: int = 0
    git_available: bool = False


@dataclass
class AuditContext:
    """Shared state for repository auditing."""

    root: Path
    files: list[Path] = field(default_factory=list)
    directories: list[Path] = field(default_factory=list)
    findings: list[Finding] = field(default_factory=list)
    symlinks: list[Path] = field(default_factory=list)

    python_files: int = 0
    json_files: int = 0
    empty_files: int = 0
    oversized_files: int = 0

    git_available: bool = False
    git_branch: str | None = None
    git_status: list[str] = field(default_factory=list)

    def add(
        self,
        file: Path | str,
        rule: str,
        severity: str,
        message: str,
        category: str = "repository",
        line: int | None = None,
    ) -> None:
        """Add a normalized finding."""

        normalized = severity.lower()
        normalized = SEVERITY_ALIASES.get(
            normalized,
            normalized,
        )

        if normalized not in SEVERITY_ORDER:
            normalized = "warning"

        if isinstance(file, Path):
            file_name = relative_path(file, self.root)
        else:
            file_name = file

        self.findings.append(
            Finding(
                file=file_name,
                rule=rule,
                severity=normalized,
                message=message,
                category=category,
                line=line,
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
# PATH UTILITIES
# ============================================================

def relative_path(path: Path, root: Path) -> str:
    """Return a repository-relative path."""

    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return path.as_posix()


def is_within_root(path: Path, root: Path) -> bool:
    """Verify that a resolved path stays inside the repository."""

    try:
        path.resolve().relative_to(root.resolve())
        return True
    except (ValueError, OSError, RuntimeError):
        return False


def is_ignored_directory(name: str) -> bool:
    """Check whether a directory should be excluded."""

    return name in IGNORED_DIRECTORIES


def discover_repository(
    root: Path,
    max_files: int,
    max_depth: int,
) -> tuple[list[Path], list[Path], list[Path]]:
    """Discover files, directories, and symlinks safely."""

    files: list[Path] = []
    directories: list[Path] = []
    symlinks: list[Path] = []

    for current, directory_names, filenames in os.walk(
        root,
        followlinks=False,
    ):
        current_path = Path(current)

        try:
            depth = len(current_path.relative_to(root).parts)
        except ValueError:
            continue

        if depth > max_depth:
            directory_names[:] = []
            continue

        retained_directories = []

        for name in sorted(directory_names):
            directory_path = current_path / name

            if is_ignored_directory(name):
                continue

            if directory_path.is_symlink():
                symlinks.append(directory_path)
                continue

            if not is_within_root(directory_path, root):
                symlinks.append(directory_path)
                continue

            retained_directories.append(name)
            directories.append(directory_path)

        directory_names[:] = retained_directories

        for filename in sorted(filenames):
            path = current_path / filename

            if path.is_symlink():
                symlinks.append(path)
                continue

            if not is_within_root(path, root):
                symlinks.append(path)
                continue

            if not path.is_file():
                continue

            files.append(path)

            if len(files) >= max_files:
                LOGGER.warning(
                    "Maximum file discovery limit reached: %d",
                    max_files,
                )
                return files, directories, symlinks

    return (
        sorted(files),
        sorted(directories),
        sorted(symlinks),
    )


# ============================================================
# FILE UTILITIES
# ============================================================

def file_size(path: Path) -> int:
    """Return file size in bytes."""

    return path.stat().st_size


def is_sensitive_filename(path: Path) -> bool:
    """Detect filenames commonly associated with secrets."""

    name = path.name

    if name.lower() in {
        filename.lower()
        for filename in SENSITIVE_FILENAMES
    }:
        return True

    return any(
        pattern.match(name)
        for pattern in SENSITIVE_NAME_PATTERNS
    )


def is_allowed_empty_file(path: Path) -> bool:
    """Check whether an empty file is an accepted repository marker."""

    return path.name in ALLOWED_EMPTY_FILES


def read_text_file(path: Path) -> str:
    """Read UTF-8 text with optional BOM support."""

    return path.read_text(
        encoding="utf-8-sig",
    )


# ============================================================
# REQUIRED STRUCTURE VALIDATION
# ============================================================

def audit_required_structure(
    context: AuditContext,
    required_directories: Iterable[str],
    required_files: Iterable[str],
) -> None:
    """Verify required repository paths."""

    for relative in required_directories:
        candidate = context.root / relative

        if not candidate.is_dir():
            context.add(
                relative,
                "STRUCT001",
                "high",
                "Required directory is missing.",
                category="structure",
            )

    for relative in required_files:
        candidate = context.root / relative

        if not candidate.is_file():
            context.add(
                relative,
                "STRUCT002",
                "warning",
                "Required repository file is missing.",
                category="structure",
            )


# ============================================================
# FILE INVENTORY AND INTEGRITY
# ============================================================

def audit_file_inventory(
    context: AuditContext,
    max_file_size: int,
) -> None:
    """Inspect file sizes, empty files, and sensitive filenames."""

    for path in context.files:
        try:
            size = file_size(path)

        except OSError as exc:
            context.add(
                path,
                "FILE001",
                "warning",
                f"Unable to read file metadata: {exc}",
                category="integrity",
            )
            continue

        if size == 0:
            context.empty_files += 1

            if not is_allowed_empty_file(path):
                context.add(
                    path,
                    "FILE002",
                    "notice",
                    "Empty file detected.",
                    category="integrity",
                )

        if size > max_file_size:
            context.oversized_files += 1

            context.add(
                path,
                "FILE003",
                "warning",
                (
                    f"File exceeds configured size limit: "
                    f"{size} bytes."
                ),
                category="integrity",
            )

        if is_sensitive_filename(path):
            context.add(
                path,
                "FILE004",
                "high",
                (
                    "Filename resembles a credential, secret, "
                    "private key, or environment file. "
                    "Verify that it is not exposed."
                ),
                category="security",
            )


def audit_symlinks(context: AuditContext) -> None:
    """Report discovered symbolic links."""

    for path in context.symlinks:
        context.add(
            path,
            "FILE005",
            "notice",
            "Symbolic link detected and excluded from traversal.",
            category="integrity",
        )


# ============================================================
# SOURCE FILE VALIDATION
# ============================================================

def audit_python_file(
    path: Path,
    context: AuditContext,
) -> None:
    """Verify Python source syntax."""

    try:
        source = read_text_file(path)

    except (OSError, UnicodeError) as exc:
        context.add(
            path,
            "PY001",
            "high",
            f"Unable to read Python source: {exc}",
            category="syntax",
        )
        return

    try:
        ast.parse(
            source,
            filename=str(path),
        )

    except SyntaxError as exc:
        context.add(
            path,
            "PY002",
            "high",
            f"Python syntax error: {exc.msg}",
            category="syntax",
            line=exc.lineno,
        )

    except (ValueError, TypeError) as exc:
        context.add(
            path,
            "PY003",
            "high",
            f"Unable to parse Python source: {exc}",
            category="syntax",
        )


def audit_json_file(
    path: Path,
    context: AuditContext,
) -> None:
    """Validate JSON syntax and reject duplicate object keys."""

    def reject_duplicate_keys(
        pairs: list[tuple[str, Any]],
    ) -> dict[str, Any]:
        result: dict[str, Any] = {}

        for key, value in pairs:
            if key in result:
                raise ValueError(
                    f"Duplicate JSON object key: {key}"
                )

            result[key] = value

        return result

    def reject_nonstandard_constant(value: str) -> None:
        raise ValueError(
            f"Non-standard JSON constant: {value}"
        )

    try:
        with path.open(
            "r",
            encoding="utf-8-sig",
        ) as stream:
            json.load(
                stream,
                object_pairs_hook=reject_duplicate_keys,
                parse_constant=reject_nonstandard_constant,
            )

    except json.JSONDecodeError as exc:
        context.add(
            path,
            "JSON001",
            "high",
            f"Invalid JSON: {exc.msg}",
            category="syntax",
            line=exc.lineno,
        )

    except (OSError, UnicodeError, ValueError) as exc:
        context.add(
            path,
            "JSON002",
            "high",
            f"Unable to validate JSON: {exc}",
            category="syntax",
        )


def audit_source_files(context: AuditContext) -> None:
    """Run syntax checks on supported source files."""

    for path in context.files:
        suffix = path.suffix.lower()

        if suffix == ".py":
            context.python_files += 1
            audit_python_file(path, context)

        elif suffix in JSON_EXTENSIONS:
            context.json_files += 1

            if suffix == ".json":
                audit_json_file(path, context)


# ============================================================
# FILENAME AND NAMING AUDIT
# ============================================================

def audit_filename_conventions(
    context: AuditContext,
) -> None:
    """Check suspicious and platform-incompatible filenames."""

    for path in context.files:
        name = path.name

        if INVALID_FILENAME_PATTERN.search(name):
            context.add(
                path,
                "NAME001",
                "warning",
                "Filename contains characters that may be incompatible with common platforms.",
                category="naming",
            )

        if name.endswith((" ", ".")):
            context.add(
                path,
                "NAME002",
                "warning",
                "Filename ends with a space or period.",
                category="naming",
            )

        if name != name.strip():
            context.add(
                path,
                "NAME003",
                "warning",
                "Filename contains leading or trailing whitespace.",
                category="naming",
            )


# ============================================================
# DUPLICATE FILE NAME ANALYSIS
# ============================================================

def audit_duplicate_filenames(
    context: AuditContext,
) -> None:
    """Report duplicate filenames in different directories."""

    grouped: dict[str, list[Path]] = defaultdict(list)

    for path in context.files:
        grouped[path.name.lower()].append(path)

    for filename, paths in sorted(grouped.items()):
        if len(paths) < 2:
            continue

        locations = [
            relative_path(path, context.root)
            for path in sorted(paths)
        ]

        message = (
            "Duplicate filename detected in multiple locations: "
            + ", ".join(locations[:10])
        )

        for path in paths:
            context.add(
                path,
                "DUP001",
                "info",
                message,
                category="structure",
            )


# ============================================================
# GIT INTEGRITY ANALYSIS
# ============================================================

def run_git_command(
    command: list[str],
    root: Path,
    timeout: int,
) -> subprocess.CompletedProcess[str]:
    """Execute a Git command without shell interpretation."""

    return subprocess.run(
        command,
        cwd=root,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
        check=False,
        shell=False,
    )


def audit_git_repository(
    context: AuditContext,
    timeout: int,
) -> None:
    """Inspect Git repository status and metadata."""

    git = shutil.which("git")

    if not git:
        context.add(
            ".",
            "GIT001",
            "notice",
            "Git executable is unavailable; Git checks skipped.",
            category="git",
        )
        return

    try:
        result = run_git_command(
            [
                git,
                "rev-parse",
                "--show-toplevel",
            ],
            context.root,
            timeout,
        )

    except subprocess.TimeoutExpired:
        context.add(
            ".",
            "GIT002",
            "warning",
            "Git repository detection timed out.",
            category="git",
        )
        return

    except OSError as exc:
        context.add(
            ".",
            "GIT003",
            "warning",
            f"Unable to execute Git: {exc}",
            category="git",
        )
        return

    if result.returncode != 0:
        context.add(
            ".",
            "GIT004",
            "notice",
            "Directory is not recognized as a Git working tree.",
            category="git",
        )
        return

    try:
        git_root = Path(
            result.stdout.strip()
        ).resolve(strict=True)

    except (OSError, RuntimeError):
        context.add(
            ".",
            "GIT005",
            "warning",
            "Git returned an invalid repository root.",
            category="git",
        )
        return

    if git_root != context.root.resolve():
        context.add(
            ".",
            "GIT006",
            "warning",
            "Audit root is inside a Git repository, not its root directory.",
            category="git",
        )

    context.git_available = True

    commands = {
        "branch": [
            git,
            "branch",
            "--show-current",
        ],
        "status": [
            git,
            "status",
            "--short",
            "--untracked-files=normal",
        ],
    }

    for label, command in commands.items():
        try:
            result = run_git_command(
                command,
                context.root,
                timeout,
            )

        except (OSError, subprocess.TimeoutExpired) as exc:
            context.add(
                ".",
                "GIT007",
                "warning",
                f"Git {label} inspection failed: {exc}",
                category="git",
            )
            continue

        if result.returncode != 0:
            context.add(
                ".",
                "GIT008",
                "warning",
                f"Git {label} command returned code {result.returncode}.",
                category="git",
            )
            continue

        if label == "branch":
            context.git_branch = result.stdout.strip() or None

        elif label == "status":
            context.git_status = [
                line
                for line in result.stdout.splitlines()
                if line.strip()
            ]

    if context.git_status:
        context.add(
            ".",
            "GIT009",
            "notice",
            (
                f"Git working tree contains "
                f"{len(context.git_status)} changed or untracked entries."
            ),
            category="git",
        )


# ============================================================
# REPOSITORY TEXT HYGIENE
# ============================================================

def audit_text_hygiene(
    context: AuditContext,
    max_file_size: int,
) -> None:
    """Check trailing whitespace in reasonably sized text files."""

    text_extensions = {
        ".py",
        ".js",
        ".mjs",
        ".cjs",
        ".ts",
        ".tsx",
        ".jsx",
        ".json",
        ".md",
        ".txt",
        ".toml",
        ".yaml",
        ".yml",
        ".html",
        ".css",
        ".xml",
        ".sh",
        ".sql",
    }

    for path in context.files:
        if path.suffix.lower() not in text_extensions:
            continue

        try:
            if file_size(path) > max_file_size:
                continue

            lines = read_text_file(path).splitlines()

        except (OSError, UnicodeError):
            continue

        for line_number, line in enumerate(lines, start=1):
            if TRAILING_SPACE_PATTERN.search(line):
                context.add(
                    path,
                    "TEXT001",
                    "info",
                    "Trailing whitespace detected.",
                    category="quality",
                    line=line_number,
                )


# ============================================================
# REPORT BUILDING
# ============================================================

def build_report(
    context: AuditContext,
) -> dict[str, Any]:
    """Build a normalized repository audit report."""

    counts = Counter(
        finding.severity
        for finding in context.findings
    )

    summary = AuditSummary(
        files_discovered=len(context.files),
        files_scanned=len(context.files),
        directories_discovered=len(context.directories),
        python_files=context.python_files,
        json_files=context.json_files,
        empty_files=context.empty_files,
        oversized_files=context.oversized_files,
        symlinks=len(context.symlinks),
        findings=len(context.findings),
        critical=counts["critical"],
        high=counts["high"],
        medium=counts["medium"],
        low=counts["low"],
        warning=counts["warning"],
        notice=counts["notice"],
        info=counts["info"],
        git_available=context.git_available,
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
        "git": {
            "available": context.git_available,
            "branch": context.git_branch,
            "changed_entries": len(context.git_status),
            "status": context.git_status,
        },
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
    """Print a readable repository audit report."""

    summary = report["summary"]

    print()
    print("=" * 78)
    print("MEDORBITS GLOBAL - ADVANCED REPOSITORY AUDIT")
    print("=" * 78)

    print(f"Version              : {report['script_version']}")
    print(f"Repository           : {report['repository']}")
    print(f"Git available        : {summary['git_available']}")
    print(f"Files discovered     : {summary['files_discovered']}")
    print(f"Directories          : {summary['directories_discovered']}")
    print(f"Python files         : {summary['python_files']}")
    print(f"JSON files           : {summary['json_files']}")
    print(f"Empty files          : {summary['empty_files']}")
    print(f"Oversized files      : {summary['oversized_files']}")
    print(f"Symbolic links       : {summary['symlinks']}")
    print(f"Total findings       : {summary['findings']}")

    print("-" * 78)

    for finding in report["findings"]:
        line = (
            f":{finding['line']}"
            if finding["line"] is not None
            else ""
        )

        print(
            f"[{finding['severity'].upper()}] "
            f"{finding['rule']} "
            f"{finding['file']}{line}"
        )

        print(f"  {finding['message']}")

    print("=" * 78)


def write_json_report(
    report: dict[str, Any],
    output: Path,
) -> None:
    """Write a JSON report using atomic replacement."""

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


def write_csv_report(
    report: dict[str, Any],
    output: Path,
) -> None:
    """Write findings to a CSV report."""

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

            for finding in report["findings"]:
                writer.writerow(finding)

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
        prog="medorbits-repository-audit",
        description=(
            "Advanced repository structure and integrity audit "
            "for MedOrbits Global."
        ),
    )

    parser.add_argument(
        "--path",
        default=".",
        help="Repository directory to audit.",
    )

    parser.add_argument(
        "--format",
        choices=("console", "json", "csv"),
        default="console",
        help="Report output format.",
    )

    parser.add_argument(
        "--output",
        help="Report output file path.",
    )

    parser.add_argument(
        "--max-file-size",
        type=int,
        default=DEFAULT_MAX_FILE_SIZE,
        help="Maximum permitted file size in bytes.",
    )

    parser.add_argument(
        "--max-files",
        type=int,
        default=DEFAULT_MAX_FILES,
        help="Maximum number of files to discover.",
    )

    parser.add_argument(
        "--max-depth",
        type=int,
        default=DEFAULT_MAX_DEPTH,
        help="Maximum repository traversal depth.",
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
        help="Skip Git repository checks.",
    )

    parser.add_argument(
        "--skip-text-hygiene",
        action="store_true",
        help="Skip trailing whitespace checks.",
    )

    parser.add_argument(
        "--skip-required-structure",
        action="store_true",
        help="Skip default required directory and file checks.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Fail on low severity or higher findings.",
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
# AUDIT ORCHESTRATION
# ============================================================

def run_repository_audit(
    root: Path,
    args: argparse.Namespace,
) -> AuditContext:
    """Execute all configured repository audit checks."""

    context = AuditContext(root=root)

    (
        context.files,
        context.directories,
        context.symlinks,
    ) = discover_repository(
        root,
        max_files=args.max_files,
        max_depth=args.max_depth,
    )

    LOGGER.info(
        "Discovered %d files and %d directories.",
        len(context.files),
        len(context.directories),
    )

    if not args.skip_required_structure:
        audit_required_structure(
            context,
            DEFAULT_REQUIRED_DIRECTORIES,
            DEFAULT_REQUIRED_FILES,
        )

    audit_file_inventory(
        context,
        args.max_file_size,
    )

    audit_symlinks(context)

    audit_source_files(context)

    audit_filename_conventions(context)

    audit_duplicate_filenames(context)

    if not args.skip_text_hygiene:
        audit_text_hygiene(
            context,
            args.max_file_size,
        )

    if not args.skip_git:
        audit_git_repository(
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
    """Evaluate findings against CI failure policy."""

    summary = report["summary"]

    if summary["critical"] or summary["high"]:
        return EXIT_AUDIT_FAILURE

    if args.strict:
        blocking = (
            summary["medium"]
            + summary["low"]
        )

        if blocking:
            return EXIT_AUDIT_FAILURE

    if args.fail_on_warning and summary["warning"]:
        return EXIT_AUDIT_FAILURE

    return EXIT_SUCCESS


# ============================================================
# MAIN ENTRY POINT
# ============================================================

def main() -> int:
    """Execute repository auditing."""

    args = parse_arguments()
    configure_logging(args.verbose)

    if sys.version_info < MINIMUM_PYTHON:
        LOGGER.error(
            "Python %s or newer is required.",
            ".".join(map(str, MINIMUM_PYTHON)),
        )
        return EXIT_FAILURE

    if args.max_file_size <= 0:
        LOGGER.error("--max-file-size must be greater than zero.")
        return EXIT_ARGUMENT_ERROR

    if args.max_files <= 0:
        LOGGER.error("--max-files must be greater than zero.")
        return EXIT_ARGUMENT_ERROR

    if args.max_depth < 0:
        LOGGER.error("--max-depth cannot be negative.")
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

    LOGGER.info(
        "Starting repository audit: %s",
        root,
    )

    context = run_repository_audit(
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
            "Unable to write audit report: %s",
            exc,
        )
        return EXIT_FILESYSTEM_ERROR

    LOGGER.info(
        "Repository audit completed with %d findings.",
        report["summary"]["findings"],
    )

    return evaluate_exit_code(
        report,
        args,
    )


if __name__ == "__main__":
    raise SystemExit(main())
