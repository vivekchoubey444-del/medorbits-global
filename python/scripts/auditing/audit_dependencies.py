#!/usr/bin/env python3
"""
MedOrbits Global - Advanced Dependency Audit
================================================
Version: 2.0.0
Python: 3.11+

File:
    python/scripts/diagnostics/audit_dependencies.py

Purpose:
    Perform repository-wide static dependency analysis for Node.js
    and Python projects.

Capabilities:
    - Recursive dependency manifest discovery.
    - Node.js package.json analysis.
    - npm package-lock and shrinkwrap inspection.
    - Node.js workspace awareness.
    - Dependency declaration consistency checks.
    - Unsafe dependency source detection.
    - Python requirements inspection.
    - PEP 621 pyproject.toml inspection.
    - Python lockfile discovery.
    - Unpinned and floating version detection.
    - Optional npm audit execution per Node.js project.
    - Optional pip-audit execution.
    - Structured findings and severity normalization.
    - JSON, CSV and console reports.
    - Deterministic report structure.
    - CI-compatible exit codes.
    - Timeouts and safe subprocess execution.
    - Configurable strict failure thresholds.

Security:
    This script does not install, upgrade, remove, or modify
    project dependencies or lockfiles.

Limitations:
    Static analysis is not a substitute for dependency resolution,
    software composition analysis, or a complete lockfile verifier.
"""

from __future__ import annotations

import argparse
import csv
import json
import logging
import os
import re
import shutil
import subprocess
import sys
import tomllib

from collections import Counter
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable


# ============================================================
# APPLICATION CONSTANTS
# ============================================================

APP_NAME = "MedOrbits Global"
AUDIT_NAME = "Dependency Audit"
SCRIPT_VERSION = "2.0.0"
MINIMUM_PYTHON = (3, 11)

LOGGER = logging.getLogger("medorbits.dependency_audit")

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

NODE_MANIFESTS = {
    "package.json",
}

NODE_LOCKFILES = {
    "package-lock.json",
    "npm-shrinkwrap.json",
    "yarn.lock",
    "pnpm-lock.yaml",
}

PYTHON_REQUIREMENT_FILES = {
    "requirements.txt",
    "requirements-dev.txt",
    "requirements-test.txt",
    "requirements-prod.txt",
}

PYTHON_LOCKFILES = {
    "poetry.lock",
    "uv.lock",
    "Pipfile.lock",
}

PYTHON_MANIFESTS = {
    "pyproject.toml",
    "Pipfile",
}

PACKAGE_FILES = (
    NODE_MANIFESTS
    | NODE_LOCKFILES
    | PYTHON_REQUIREMENT_FILES
    | PYTHON_MANIFESTS
    | PYTHON_LOCKFILES
)

NODE_DEPENDENCY_SECTIONS = (
    "dependencies",
    "devDependencies",
    "optionalDependencies",
    "peerDependencies",
)

FLOATING_NODE_VERSIONS = {
    "*",
    "latest",
    "x",
}

UNSAFE_SCHEME_PATTERN = re.compile(
    r"^(?:http|git|git\+http)://",
    re.IGNORECASE,
)

REQUIREMENT_PATTERN = re.compile(
    r"^\s*"
    r"(?P<name>[A-Za-z0-9][A-Za-z0-9._-]*)"
    r"(?P<extras>\[[^\]]+\])?"
    r"\s*"
    r"(?P<operator>===|==|~=|!=|<=|>=|<|>)?"
    r"\s*"
    r"(?P<version>[^;\s]+)?"
)


# ============================================================
# DATA MODELS
# ============================================================

@dataclass(frozen=True)
class Finding:
    """A normalized dependency audit finding."""

    file: str
    rule: str
    severity: str
    message: str
    package: str | None = None
    line: int | None = None
    category: str = "dependency"

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class AuditSummary:
    """Aggregate audit statistics."""

    files_discovered: int = 0
    files_scanned: int = 0
    node_projects: int = 0
    python_projects: int = 0
    dependencies_scanned: int = 0
    findings: int = 0
    critical: int = 0
    high: int = 0
    medium: int = 0
    low: int = 0
    warning: int = 0
    notice: int = 0
    info: int = 0
    vulnerabilities: int = 0
    tool_failures: int = 0


@dataclass
class AuditContext:
    """Shared state for a repository audit."""

    root: Path
    findings: list[Finding] = field(default_factory=list)
    files: list[Path] = field(default_factory=list)
    dependencies_scanned: int = 0
    node_projects: set[Path] = field(default_factory=set)
    python_projects: set[Path] = field(default_factory=set)
    tool_failures: int = 0

    def add(
        self,
        file: Path | str,
        rule: str,
        severity: str,
        message: str,
        package: str | None = None,
        line: int | None = None,
        category: str = "dependency",
    ) -> None:
        """Add a normalized finding."""

        normalized = severity.lower()
        normalized = SEVERITY_ALIASES.get(normalized, normalized)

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
                package=package,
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
    """Convert a path into a repository-relative path."""

    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return path.as_posix()


def is_within_root(path: Path, root: Path) -> bool:
    """Check whether a resolved path is inside the audit root."""

    try:
        path.resolve().relative_to(root.resolve())
        return True
    except (ValueError, OSError, RuntimeError):
        return False


def discover_files(root: Path) -> list[Path]:
    """Discover supported dependency files without following symlinks."""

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
            if filename not in PACKAGE_FILES:
                continue

            path = current_path / filename

            if path.is_symlink() or not is_within_root(path, root):
                continue

            discovered.append(path)

    return sorted(discovered)


def group_files_by_directory(
    files: Iterable[Path],
) -> dict[Path, set[str]]:
    """Group discovered dependency files by directory."""

    grouped: dict[Path, set[str]] = {}

    for path in files:
        grouped.setdefault(path.parent, set()).add(path.name)

    return grouped


# ============================================================
# JSON AND TOML UTILITIES
# ============================================================

def read_json(path: Path) -> dict[str, Any]:
    """Read a JSON object safely."""

    with path.open("r", encoding="utf-8-sig") as stream:
        data = json.load(stream)

    if not isinstance(data, dict):
        raise ValueError("JSON root must be an object.")

    return data


def read_toml(path: Path) -> dict[str, Any]:
    """Read a TOML document."""

    with path.open("rb") as stream:
        data = tomllib.load(stream)

    if not isinstance(data, dict):
        raise ValueError("TOML root must be a table.")

    return data


# ============================================================
# NODE.JS DEPENDENCY ANALYSIS
# ============================================================

def get_node_dependencies(
    data: dict[str, Any],
) -> dict[str, dict[str, str]]:
    """Extract dependency declarations by package and section."""

    dependencies: dict[str, dict[str, str]] = {}

    for section in NODE_DEPENDENCY_SECTIONS:
        values = data.get(section, {})

        if values is None:
            continue

        if not isinstance(values, dict):
            raise ValueError(f"{section} must be an object.")

        for name, version in values.items():
            if not isinstance(name, str):
                continue

            if not isinstance(version, str):
                raise ValueError(
                    f"Dependency specification for {name} "
                    "must be a string."
                )

            dependencies.setdefault(name, {})[section] = version

    return dependencies


def audit_node_manifest(
    manifest: Path,
    context: AuditContext,
) -> int:
    """Inspect one package.json file."""

    try:
        data = read_json(manifest)

    except (OSError, ValueError, json.JSONDecodeError) as exc:
        context.add(
            manifest,
            "NODE001",
            "high",
            f"Unable to parse package.json: {exc}",
        )
        return 0

    context.node_projects.add(manifest.parent)

    if not isinstance(data.get("name"), str):
        context.add(
            manifest,
            "NODE002",
            "notice",
            "Package name is not declared.",
        )

    version = data.get("version")

    if not isinstance(version, str) or not version.strip():
        context.add(
            manifest,
            "NODE003",
            "warning",
            "Package version is missing.",
        )

    if data.get("private") is False:
        context.add(
            manifest,
            "NODE004",
            "notice",
            "Package is publishable. Verify publication is intentional.",
        )

    try:
        dependencies = get_node_dependencies(data)

    except ValueError as exc:
        context.add(
            manifest,
            "NODE005",
            "high",
            str(exc),
        )
        return 0

    for package, sections in dependencies.items():
        if len(set(sections.values())) > 1:
            context.add(
                manifest,
                "NODE006",
                "warning",
                "Dependency declarations differ across sections.",
                package,
            )

        for specification in sections.values():
            spec = specification.strip()

            if spec.lower() in FLOATING_NODE_VERSIONS:
                context.add(
                    manifest,
                    "NODE007",
                    "warning",
                    f"Floating dependency specification: {spec}",
                    package,
                )

            if spec.startswith("file:"):
                context.add(
                    manifest,
                    "NODE008",
                    "notice",
                    "Local filesystem dependency detected.",
                    package,
                )

            if spec.startswith(("git+", "github:", "gitlab:")):
                context.add(
                    manifest,
                    "NODE009",
                    "notice",
                    "Git-based dependency detected. Review source and commit immutability.",
                    package,
                )

            if UNSAFE_SCHEME_PATTERN.match(spec):
                context.add(
                    manifest,
                    "NODE010",
                    "high",
                    "Dependency uses an insecure transport URL.",
                    package,
                )

    engines = data.get("engines")

    if not isinstance(engines, dict) or not engines.get("node"):
        context.add(
            manifest,
            "NODE011",
            "notice",
            "Node.js engine compatibility is not declared.",
        )

    if not dependencies:
        context.add(
            manifest,
            "NODE012",
            "info",
            "No dependencies are declared in this manifest.",
        )

    audit_npm_lockfile(
        manifest,
        dependencies,
        context,
    )

    return len(dependencies)


# ============================================================
# NPM LOCKFILE ANALYSIS
# ============================================================

def audit_npm_lockfile(
    manifest: Path,
    dependencies: dict[str, dict[str, str]],
    context: AuditContext,
) -> None:
    """Inspect npm lockfile presence and consistency."""

    candidates = (
        manifest.parent / "npm-shrinkwrap.json",
        manifest.parent / "package-lock.json",
    )

    lockfile = next(
        (
            path for path in candidates
            if path.is_file()
            and not path.is_symlink()
            and is_within_root(path, context.root)
        ),
        None,
    )

    if dependencies and lockfile is None:
        context.add(
            manifest,
            "LOCK001",
            "warning",
            "No npm lockfile found beside package.json.",
        )
        return

    if lockfile is None:
        return

    try:
        lock_data = read_json(lockfile)

    except (OSError, ValueError, json.JSONDecodeError) as exc:
        context.add(
            lockfile,
            "LOCK002",
            "high",
            f"Unable to parse npm lockfile: {exc}",
        )
        return

    lock_version = lock_data.get("lockfileVersion")

    if not isinstance(lock_version, int):
        context.add(
            lockfile,
            "LOCK003",
            "warning",
            "Lockfile version is missing or invalid.",
        )

    elif lock_version < 2:
        context.add(
            lockfile,
            "LOCK004",
            "notice",
            f"Legacy npm lockfile version: {lock_version}.",
        )

    packages = lock_data.get("packages")

    if packages is not None and not isinstance(packages, dict):
        context.add(
            lockfile,
            "LOCK005",
            "high",
            "Lockfile packages field must be an object.",
        )
        return

    if not isinstance(packages, dict):
        context.add(
            lockfile,
            "LOCK007",
            "notice",
            "Legacy lockfile format prevents full root metadata comparison.",
        )
        return

    root_package = packages.get("", {})

    if not isinstance(root_package, dict):
        context.add(
            lockfile,
            "LOCK006",
            "warning",
            "Lockfile root package metadata is invalid.",
        )
        return

    locked_dependencies: dict[str, str] = {}

    for section in NODE_DEPENDENCY_SECTIONS:
        section_data = root_package.get(section, {})

        if isinstance(section_data, dict):
            locked_dependencies.update(
                {
                    name: str(value)
                    for name, value in section_data.items()
                }
            )

    for package, sections in dependencies.items():
        if package not in locked_dependencies:
            context.add(
                lockfile,
                "LOCK008",
                "warning",
                "Declared dependency is missing from lockfile root metadata.",
                package,
            )
            continue

        declared_values = set(sections.values())
        locked_value = locked_dependencies[package]

        if locked_value not in declared_values:
            context.add(
                lockfile,
                "LOCK009",
                "warning",
                "Manifest and lockfile dependency specifications differ.",
                package,
            )

    manifest_name = None

    try:
        manifest_name = read_json(manifest).get("name")
    except (OSError, ValueError, json.JSONDecodeError):
        pass

    lock_name = lock_data.get("name")

    if manifest_name and lock_name and manifest_name != lock_name:
        context.add(
            lockfile,
            "LOCK010",
            "warning",
            "Package name differs between manifest and lockfile.",
        )


# ============================================================
# PYTHON REQUIREMENT ANALYSIS
# ============================================================

def normalize_python_package_name(name: str) -> str:
    """Normalize Python package names using PEP 503 conventions."""

    return re.sub(r"[-_.]+", "-", name).lower()


def strip_requirement_comment(line: str) -> str:
    """Remove a trailing whitespace-separated comment."""

    return re.split(r"\s+#", line, maxsplit=1)[0].strip()


def audit_requirement_line(
    raw_line: str,
    file: Path,
    line_number: int,
    context: AuditContext,
) -> bool:
    """Inspect a requirement declaration."""

    line = strip_requirement_comment(raw_line)

    if not line or line.startswith("#"):
        return False

    if line.startswith(("-r ", "--requirement ", "-c ", "--constraint ")):
        parts = line.split(maxsplit=1)

        if len(parts) > 1:
            reference = parts[1].strip()

            if reference.startswith("http://"):
                context.add(
                    file,
                    "PY001",
                    "high",
                    "Requirements include uses insecure HTTP.",
                    line=line_number,
                )

        return False

    if line.startswith(("-", "--")):
        context.add(
            file,
            "PY002",
            "notice",
            "Review pip option, editable install, or index directive.",
            line=line_number,
        )
        return False

    if line.startswith(("git+", "https://", "http://")):
        severity = (
            "high"
            if line.startswith("http://")
            else "notice"
        )

        context.add(
            file,
            "PY003",
            severity,
            "Direct URL or Git dependency detected.",
            line=line_number,
        )
        return True

    match = REQUIREMENT_PATTERN.match(line)

    if not match:
        context.add(
            file,
            "PY004",
            "warning",
            f"Unrecognized requirement syntax: {line[:120]}",
            line=line_number,
        )
        return False

    package = match.group("name")
    operator = match.group("operator")
    version = match.group("version")

    if not operator or not version:
        context.add(
            file,
            "PY005",
            "warning",
            "Dependency has no explicit version constraint.",
            package,
            line_number,
        )

    elif operator in {">", ">=", "<", "<="}:
        context.add(
            file,
            "PY006",
            "notice",
            "Dependency uses a version range.",
            package,
            line_number,
        )

    elif operator in {"~=", "!=", "==="}:
        context.add(
            file,
            "PY007",
            "notice",
            f"Non-exact version constraint detected: {operator}",
            package,
            line_number,
        )

    return True


def audit_requirements_file(
    path: Path,
    context: AuditContext,
) -> int:
    """Audit a requirements file."""

    try:
        lines = path.read_text(
            encoding="utf-8-sig"
        ).splitlines()

    except (OSError, UnicodeError) as exc:
        context.add(
            path,
            "PY008",
            "high",
            f"Unable to read requirements file: {exc}",
        )
        return 0

    count = 0

    for line_number, line in enumerate(lines, start=1):
        if audit_requirement_line(
            line,
            path,
            line_number,
            context,
        ):
            count += 1

    context.python_projects.add(path.parent)

    return count


# ============================================================
# PYPROJECT.TOML ANALYSIS
# ============================================================

def audit_pyproject(
    path: Path,
    context: AuditContext,
) -> int:
    """Audit PEP 621 project dependencies."""

    try:
        data = read_toml(path)

    except (OSError, tomllib.TOMLDecodeError, ValueError) as exc:
        context.add(
            path,
            "TOML001",
            "high",
            f"Unable to parse pyproject.toml: {exc}",
        )
        return 0

    project = data.get("project", {})

    if not isinstance(project, dict):
        context.add(
            path,
            "TOML002",
            "warning",
            "The project table must be a TOML table.",
        )
        return 0

    dependencies = project.get("dependencies", [])

    if not isinstance(dependencies, list):
        context.add(
            path,
            "TOML003",
            "high",
            "project.dependencies must be an array.",
        )
        return 0

    count = 0

    for requirement in dependencies:
        if not isinstance(requirement, str):
            context.add(
                path,
                "TOML004",
                "warning",
                "Non-string dependency declaration detected.",
            )
            continue

        if audit_requirement_line(
            requirement,
            path,
            0,
            context,
        ):
            count += 1

    optional = project.get("optional-dependencies", {})

    if isinstance(optional, dict):
        for group, requirements in optional.items():
            if not isinstance(requirements, list):
                context.add(
                    path,
                    "TOML005",
                    "warning",
                    f"Optional dependency group {group} must be an array.",
                )
                continue

            for requirement in requirements:
                if isinstance(requirement, str):
                    if audit_requirement_line(
                        requirement,
                        path,
                        0,
                        context,
                    ):
                        count += 1

    context.python_projects.add(path.parent)

    return count


# ============================================================
# PYTHON LOCKFILE ANALYSIS
# ============================================================

def audit_python_lockfiles(
    grouped: dict[Path, set[str]],
    context: AuditContext,
) -> None:
    """Check Python project lockfile availability."""

    for directory, names in grouped.items():
        has_python_manifest = bool(
            names.intersection(
                PYTHON_REQUIREMENT_FILES
                | PYTHON_MANIFESTS
            )
        )

        has_lockfile = bool(
            names.intersection(PYTHON_LOCKFILES)
        )

        if has_python_manifest and not has_lockfile:
            context.add(
                directory,
                "PY009",
                "notice",
                "No supported Python lockfile discovered in this directory.",
            )


# ============================================================
# EXTERNAL COMMAND EXECUTION
# ============================================================

def run_command(
    command: list[str],
    cwd: Path,
    timeout: int,
) -> subprocess.CompletedProcess[str]:
    """Execute an external command without a shell."""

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
# NPM SECURITY AUDIT
# ============================================================

def audit_npm_security(
    projects: Iterable[Path],
    context: AuditContext,
    timeout: int,
) -> None:
    """Run npm audit independently for discovered Node.js projects."""

    npm = shutil.which("npm")

    if not npm:
        context.tool_failures += 1
        context.add(
            ".",
            "SEC001",
            "warning",
            "npm executable is unavailable.",
            category="tool",
        )
        return

    for project in sorted(projects):
        lockfiles = (
            project / "package-lock.json",
            project / "npm-shrinkwrap.json",
        )

        if not any(
            path.is_file() and not path.is_symlink()
            for path in lockfiles
        ):
            context.add(
                project,
                "SEC002",
                "notice",
                "npm audit skipped because no npm lockfile exists.",
                category="tool",
            )
            continue

        try:
            result = run_command(
                [npm, "audit", "--json"],
                project,
                timeout,
            )

        except subprocess.TimeoutExpired:
            context.tool_failures += 1
            context.add(
                project,
                "SEC003",
                "high",
                "npm audit timed out.",
                category="tool",
            )
            continue

        except OSError as exc:
            context.tool_failures += 1
            context.add(
                project,
                "SEC004",
                "high",
                f"Unable to execute npm audit: {exc}",
                category="tool",
            )
            continue

        try:
            data = json.loads(result.stdout)

        except json.JSONDecodeError:
            context.tool_failures += 1
            context.add(
                project,
                "SEC005",
                "high",
                "npm audit returned invalid JSON.",
                category="tool",
            )
            continue

        if not isinstance(data, dict):
            context.tool_failures += 1
            context.add(
                project,
                "SEC005",
                "high",
                "npm audit returned an unexpected JSON structure.",
                category="tool",
            )
            continue

        metadata = data.get("metadata", {})
        counts = (
            metadata.get("vulnerabilities", {})
            if isinstance(metadata, dict)
            else {}
        )

        if isinstance(counts, dict):
            for severity, count in counts.items():
                normalized = SEVERITY_ALIASES.get(
                    str(severity).lower(),
                    str(severity).lower(),
                )

                if (
                    normalized in SEVERITY_ORDER
                    and isinstance(count, int)
                    and not isinstance(count, bool)
                    and count > 0
                ):
                    context.add(
                        project,
                        "SEC006",
                        normalized,
                        f"npm audit reported {count} {severity} vulnerabilities.",
                        category="vulnerability",
                    )

        advisories = data.get("vulnerabilities", {})

        if isinstance(advisories, dict):
            for package, details in advisories.items():
                if not isinstance(details, dict):
                    continue

                severity = str(
                    details.get("severity", "warning")
                ).lower()

                severity = SEVERITY_ALIASES.get(
                    severity,
                    severity,
                )

                if severity not in SEVERITY_ORDER:
                    severity = "warning"

                via = details.get("via", [])
                message = f"npm reports a {severity} vulnerability."

                if isinstance(via, list):
                    advisory = next(
                        (
                            item for item in via
                            if isinstance(item, dict)
                        ),
                        None,
                    )

                    if advisory and advisory.get("title"):
                        message = str(advisory["title"])

                context.add(
                    project,
                    "SEC007",
                    severity,
                    message,
                    str(package),
                    category="vulnerability",
                )

        if result.returncode not in {0, 1}:
            context.tool_failures += 1
            context.add(
                project,
                "SEC008",
                "warning",
                f"npm audit exited with code {result.returncode}.",
                category="tool",
            )


# ============================================================
# PYTHON SECURITY AUDIT
# ============================================================

def audit_python_security(
    root: Path,
    context: AuditContext,
    timeout: int,
) -> None:
    """Run pip-audit against the active Python environment."""

    pip_audit = shutil.which("pip-audit")

    if not pip_audit:
        context.tool_failures += 1
        context.add(
            ".",
            "SEC009",
            "warning",
            "pip-audit executable is unavailable.",
            category="tool",
        )
        return

    try:
        result = run_command(
            [
                pip_audit,
                "--format",
                "json",
            ],
            root,
            timeout,
        )

    except subprocess.TimeoutExpired:
        context.tool_failures += 1
        context.add(
            ".",
            "SEC010",
            "high",
            "pip-audit timed out.",
            category="tool",
        )
        return

    except OSError as exc:
        context.tool_failures += 1
        context.add(
            ".",
            "SEC011",
            "high",
            f"Unable to execute pip-audit: {exc}",
            category="tool",
        )
        return

    try:
        data = json.loads(result.stdout)

    except json.JSONDecodeError:
        context.tool_failures += 1
        context.add(
            ".",
            "SEC012",
            "high",
            "pip-audit returned invalid JSON.",
            category="tool",
        )
        return

    if not isinstance(data, list):
        context.tool_failures += 1
        context.add(
            ".",
            "SEC013",
            "high",
            "pip-audit returned an unexpected JSON structure.",
            category="tool",
        )
        return

    for item in data:
        if not isinstance(item, dict):
            continue

        package = str(item.get("name", "unknown"))
        version = str(item.get("version", "unknown"))
        vulnerabilities = item.get("vulns", [])

        if not isinstance(vulnerabilities, list):
            continue

        for vulnerability in vulnerabilities:
            if not isinstance(vulnerability, dict):
                continue

            identifier = vulnerability.get("id", "unknown")
            fixes = vulnerability.get("fix_versions", [])

            message = (
                f"Vulnerability {identifier} detected "
                f"in {package} {version}."
            )

            if isinstance(fixes, list) and fixes:
                message += (
                    " Available fix versions: "
                    + ", ".join(map(str, fixes))
                )

            context.add(
                ".",
                "SEC014",
                "high",
                message,
                package,
                category="vulnerability",
            )

    if result.returncode not in {0, 1}:
        context.tool_failures += 1
        context.add(
            ".",
            "SEC015",
            "warning",
            f"pip-audit exited with code {result.returncode}.",
            category="tool",
        )


# ============================================================
# REPORT BUILDING
# ============================================================

def build_report(
    context: AuditContext,
) -> dict[str, Any]:
    """Build the normalized report."""

    counts = Counter(
        finding.severity
        for finding in context.findings
    )

    vulnerability_count = sum(
        1
        for finding in context.findings
        if finding.category == "vulnerability"
    )

    summary = AuditSummary(
        files_discovered=len(context.files),
        files_scanned=len(context.files),
        node_projects=len(context.node_projects),
        python_projects=len(context.python_projects),
        dependencies_scanned=context.dependencies_scanned,
        findings=len(context.findings),
        critical=counts["critical"],
        high=counts["high"],
        medium=counts["medium"],
        low=counts["low"],
        warning=counts["warning"],
        notice=counts["notice"],
        info=counts["info"],
        vulnerabilities=vulnerability_count,
        tool_failures=context.tool_failures,
    )

    findings = sorted(
        context.findings,
        key=lambda item: (
            SEVERITY_ORDER.get(item.severity, 99),
            item.file,
            item.rule,
            item.package or "",
        ),
    )

    return {
        "schema_version": "1.0.0",
        "project": APP_NAME,
        "audit": AUDIT_NAME,
        "script_version": SCRIPT_VERSION,
        "generated_at": datetime.now(timezone.utc).isoformat(),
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
    """Display a readable audit summary."""

    summary = report["summary"]

    print()
    print("=" * 76)
    print("MEDORBITS GLOBAL - ADVANCED DEPENDENCY AUDIT")
    print("=" * 76)

    print(f"Version              : {report['script_version']}")
    print(f"Repository           : {report['repository']}")
    print(f"Files discovered     : {summary['files_discovered']}")
    print(f"Node.js projects     : {summary['node_projects']}")
    print(f"Python projects      : {summary['python_projects']}")
    print(f"Dependencies scanned : {summary['dependencies_scanned']}")
    print(f"Total findings       : {summary['findings']}")
    print(f"Vulnerabilities      : {summary['vulnerabilities']}")
    print(f"Tool failures        : {summary['tool_failures']}")

    print("-" * 76)

    for finding in report["findings"]:
        package = (
            f" [{finding['package']}]"
            if finding["package"]
            else ""
        )

        line = (
            f":{finding['line']}"
            if finding["line"] is not None
            else ""
        )

        print(
            f"[{finding['severity'].upper()}] "
            f"{finding['rule']} "
            f"{finding['file']}{line}{package}"
        )
        print(f"  {finding['message']}")

    print("=" * 76)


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


def write_csv_report(
    report: dict[str, Any],
    output: Path,
) -> None:
    """Write normalized findings to CSV."""

    output.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    fields = [
        "file",
        "rule",
        "severity",
        "category",
        "package",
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
    """Parse CLI arguments."""

    parser = argparse.ArgumentParser(
        prog="medorbits-dependency-audit",
        description=(
            "Advanced Node.js and Python dependency audit "
            "for MedOrbits Global."
        ),
    )

    parser.add_argument(
        "--path",
        default=".",
        help="Repository or project directory.",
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
        "--run-npm-audit",
        action="store_true",
        help="Run npm audit in discovered Node.js projects.",
    )

    parser.add_argument(
        "--run-pip-audit",
        action="store_true",
        help="Run pip-audit against the active Python environment.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Fail on low or greater severity findings.",
    )

    parser.add_argument(
        "--fail-on-warning",
        action="store_true",
        help="Fail when warning-level findings exist.",
    )

    parser.add_argument(
        "--timeout",
        type=int,
        default=300,
        help="External audit command timeout in seconds.",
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

def run_static_audit(
    root: Path,
) -> AuditContext:
    """Discover and statically audit dependency manifests."""

    context = AuditContext(root=root)
    context.files = discover_files(root)

    LOGGER.info(
        "Discovered %d dependency files.",
        len(context.files),
    )

    grouped = group_files_by_directory(context.files)

    for path in context.files:
        if path.name == "package.json":
            context.dependencies_scanned += audit_node_manifest(
                path,
                context,
            )

        elif path.name in PYTHON_REQUIREMENT_FILES:
            context.dependencies_scanned += audit_requirements_file(
                path,
                context,
            )

        elif path.name == "pyproject.toml":
            context.dependencies_scanned += audit_pyproject(
                path,
                context,
            )

    audit_python_lockfiles(
        grouped,
        context,
    )

    return context


def evaluate_exit_code(
    report: dict[str, Any],
    args: argparse.Namespace,
) -> int:
    """Evaluate audit results against CI failure policy."""

    summary = report["summary"]

    if summary["tool_failures"] > 0:
        return EXIT_TOOL_FAILURE

    if args.strict:
        blocking = (
            summary["critical"]
            + summary["high"]
            + summary["medium"]
            + summary["low"]
        )

        if blocking:
            return EXIT_AUDIT_FAILURE

    if args.fail_on_warning and summary["warning"] > 0:
        return EXIT_AUDIT_FAILURE

    if (
        summary["critical"]
        or summary["high"]
    ):
        return EXIT_AUDIT_FAILURE

    return EXIT_SUCCESS


# ============================================================
# MAIN ENTRY POINT
# ============================================================

def main() -> int:
    """Execute the dependency audit."""

    args = parse_arguments()
    configure_logging(args.verbose)

    if sys.version_info < MINIMUM_PYTHON:
        LOGGER.error(
            "Python %s or newer is required.",
            ".".join(map(str, MINIMUM_PYTHON)),
        )
        return EXIT_FAILURE

    if args.timeout <= 0:
        LOGGER.error("--timeout must be greater than zero.")
        return EXIT_ARGUMENT_ERROR

    if args.format in {"json", "csv"} and not args.output:
        LOGGER.error("--output is required for JSON and CSV reports.")
        return EXIT_ARGUMENT_ERROR

    try:
        root = Path(args.path).expanduser().resolve(strict=True)

    except (OSError, RuntimeError) as exc:
        LOGGER.error("Unable to resolve project path: %s", exc)
        return EXIT_FILESYSTEM_ERROR

    if not root.is_dir():
        LOGGER.error("Project path is not a directory: %s", root)
        return EXIT_FILESYSTEM_ERROR

    LOGGER.info("Starting dependency audit: %s", root)

    context = run_static_audit(root)

    if args.run_npm_audit:
        audit_npm_security(
            context.node_projects,
            context,
            args.timeout,
        )

    if args.run_pip_audit:
        audit_python_security(
            root,
            context,
            args.timeout,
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
        LOGGER.error("Unable to write report: %s", exc)
        return EXIT_FILESYSTEM_ERROR

    LOGGER.info(
        "Audit complete: %d findings.",
        report["summary"]["findings"],
    )

    return evaluate_exit_code(report, args)


if __name__ == "__main__":
    raise SystemExit(main())
