#!/usr/bin/env python3
“””
MedOrbits Global — Dependency Audit
===================================

File:
    src/python/scripts/audit_dependencies.py

Purpose:
    Audit Node.js and Python project dependencies.

Features:
    - Discover package.json files.
    - Inspect package-lock.json lockfiles.
    - Detect missing Node.js dependencies.
    - Detect dependency declarations without lockfiles.
    - Inspect Python requirements files.
    - Inspect pyproject.toml dependencies.
    - Identify unpinned Python dependencies.
    - Detect wildcard and unsafe dependency declarations.
    - Run npm audit when explicitly enabled.
    - Run pip-audit when explicitly enabled.
    - Generate JSON and CSV reports.
    - CI-compatible exit codes.

Requirements:
    Python 3.11+

Optional tools:
    Node.js and npm.
    pip-audit.

Examples:
    python -m src.python.scripts.audit_dependencies

    python -m src.python.scripts.audit_dependencies \
        —path apps/web

    python -m src.python.scripts.audit_dependencies \
        —path . \
        —format json \
        —output reports/dependency-audit.json

    python -m src.python.scripts.audit_dependencies \
        —path . \
        —run-npm-audit \
        —run-pip-audit

    python -m src.python.scripts.audit_dependencies \
        —path . \
        —strict
“””

from __future__ import annotations

import argparse
import csv
import json
import logging
import re
import shutil
import subprocess
import sys
import tomllib

from collections import Counter
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


# ============================================================
# CONSTANTS
# ============================================================

SCRIPT_VERSION = “1.0.0”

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

PACKAGE_FILES = {
    “package.json”,
    “package-lock.json”,
    “npm-shrinkwrap.json”,
    “requirements.txt”,
    “requirements-dev.txt”,
    “pyproject.toml”,
    “Pipfile”,
    “Pipfile.lock”,
    “poetry.lock”,
    “uv.lock”,
}

SEVERITY_ORDER = {
    “critical”: 0,
    “high”: 1,
    “medium”: 2,
    “low”: 3,
    “warning”: 4,
    “notice”: 5,
    “info”: 6,
}

EXIT_SUCCESS = 0
EXIT_FAILURE = 1
EXIT_ARGUMENT_ERROR = 2
EXIT_AUDIT_FAILURE = 3
EXIT_TOOL_FAILURE = 4
EXIT_FILESYSTEM_ERROR = 5

NODE_DEPENDENCY_SECTIONS = (
    “dependencies”,
    “devDependencies”,
    “optionalDependencies”,
    “peerDependencies”,
)

PYTHON_REQUIREMENT_FILES = {
    “requirements.txt”,
    “requirements-dev.txt”,
    “requirements-test.txt”,
    “requirements-prod.txt”,
}

logger = logging.getLogger(
    “medorbits.dependency_audit”
)


# ============================================================
# DATA MODELS
# ============================================================

@dataclass(frozen=True)
class Finding:
    “””One dependency audit finding.”””

    file: str
    rule: str
    severity: str
    message: str
    package: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class AuditSummary:
    “””Aggregate audit results.”””

    files_scanned: int = 0
    node_projects: int = 0
    python_projects: int = 0
    dependencies_scanned: int = 0
    errors: int = 0
    warnings: int = 0
    notices: int = 0
    vulnerabilities: int = 0


# ============================================================
# LOGGING
# ============================================================

def configure_logging(verbose: bool = False) -> None:
    “””Configure application logging.”””

    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format=“%(asctime)s | %(levelname)s | %(message)s”,
        datefmt=“%Y-%m-%d %H:%M:%S”,
    )


# ============================================================
# FILE DISCOVERY
# ============================================================

def is_ignored(path: Path) -> bool:
    “””Determine whether a directory or file should be ignored.”””

    return any(
        part in IGNORED_DIRECTORIES
        for part in path.parts
    )


def discover_files(root: Path) -> list[Path]:
    “””Discover dependency manifests and lockfiles.”””

    discovered: list[Path] = []

    for current, directories, filenames in __import__(
        “os”
    ).walk(root, followlinks=False):

        current_path = Path(current)

        directories[:] = [
            directory
            for directory in directories
            if directory not in IGNORED_DIRECTORIES
            and not (current_path / directory).is_symlink()
        ]

        for filename in filenames:
            if filename not in PACKAGE_FILES:
                continue

            path = current_path / filename

            if path.is_symlink():
                continue

            discovered.append(path)

    return sorted(discovered)


# ============================================================
# PATH AND JSON UTILITIES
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


def read_json(path: Path) -> dict[str, Any]:
    “””Read and validate a JSON object.”””

    try:
        with path.open(
            “r”,
            encoding=“utf-8”,
        ) as file:
            result = json.load(file)

    except json.JSONDecodeError as exc:
        raise ValueError(
            f”Invalid JSON at line {exc.lineno}, “
            f”column {exc.colno}: {exc.msg}”
        ) from exc

    if not isinstance(result, dict):
        raise ValueError(
            “Expected a JSON object at the document root.”
        )

    return result


def add_finding(
    findings: list[Finding],
    file: str,
    rule: str,
    severity: str,
    message: str,
    package: str | None = None,
) -> None:
    “””Append a structured finding.”””

    findings.append(
        Finding(
            file=file,
            rule=rule,
            severity=severity,
            message=message,
            package=package,
        )
    )


# ============================================================
# NODE.JS PACKAGE AUDIT
# ============================================================

def get_node_dependencies(
    package_data: dict[str, Any],
) -> dict[str, dict[str, str]]:
    “””Extract dependencies from package.json.”””

    dependencies: dict[str, dict[str, str]] = {}

    for section in NODE_DEPENDENCY_SECTIONS:
        values = package_data.get(section, {})

        if values is None:
            continue

        if not isinstance(values, dict):
            raise ValueError(
                f”{section} must be a JSON object.”
            )

        for package, version in values.items():
            if not isinstance(package, str):
                continue

            dependencies.setdefault(
                package,
                {},
            )[section] = str(version)

    return dependencies


def audit_node_manifest(
    manifest: Path,
    root: Path,
    findings: list[Finding],
) -> int:
    “””Audit one Node.js package.json.”””

    file = relative_path(
        manifest,
        root,
    )

    try:
        data = read_json(manifest)

    except (OSError, ValueError) as exc:
        add_finding(
            findings,
            file,
            “NODE001”,
            “high”,
            f”Cannot parse package manifest: {exc}”,
        )

        return 0

    package_name = data.get(
        “name”,
        manifest.parent.name,
    )

    package_version = data.get(“version”)

    if not isinstance(package_version, str) or not package_version.strip():
        add_finding(
            findings,
            file,
            “NODE002”,
            “warning”,
            “Package does not declare a version.”,
        )

    private = data.get(“private”)

    if private is False:
        add_finding(
            findings,
            file,
            “NODE003”,
            “notice”,
            “Package is publishable. Confirm that publication is intentional.”,
        )

    dependencies = get_node_dependencies(data)

    for package, sections in dependencies.items():

        versions = set(sections.values())

        if len(versions) > 1:
            add_finding(
                findings,
                file,
                “NODE004”,
                “warning”,
                “Dependency is declared with different versions across sections.”,
                package,
            )

        for section, version in sections.items():

            if version in {“*”, “latest”, “x”}:
                add_finding(
                    findings,
                    file,
                    “NODE005”,
                    “warning”,
                    f”Dependency uses a floating version declaration: {version}”,
                    package,
                )

            if version.startswith(“file:”):
                add_finding(
                    findings,
                    file,
                    “NODE006”,
                    “notice”,
                    “Dependency uses a local filesystem reference. Verify portability.”,
                    package,
                )

            if version.startswith(“git+”) or version.startswith(“github:”):
                add_finding(
                    findings,
                    file,
                    “NODE007”,
                    “notice”,
                    “Dependency uses a Git reference. Prefer a reviewed immutable commit where appropriate.”,
                    package,
                )

            if version.startswith(“http://“):
                add_finding(
                    findings,
                    file,
                    “NODE008”,
                    “high”,
                    “Dependency uses an insecure HTTP URL.”,
                    package,
                )

    if not dependencies:
        add_finding(
            findings,
            file,
            “NODE009”,
            “notice”,
            “No dependencies were declared in this package manifest.”,
        )

    lockfile_candidates = (
        manifest.parent / “package-lock.json”,
        manifest.parent / “npm-shrinkwrap.json”,
    )

    lockfile = next(
        (
            candidate
            for candidate in lockfile_candidates
            if candidate.is_file()
            and not candidate.is_symlink()
        ),
        None,
    )

    if dependencies and lockfile is None:
        add_finding(
            findings,
            file,
            “NODE010”,
            “warning”,
            “Dependencies exist but no npm lockfile was found.”,
        )

    if lockfile:
        audit_npm_lockfile(
            lockfile,
            manifest,
            root,
            dependencies,
            findings,
        )

    engines = data.get(“engines”, {})

    if isinstance(engines, dict):
        node_version = engines.get(“node”)

        if not node_version:
            add_finding(
                findings,
                file,
                “NODE011”,
                “notice”,
                “Node.js engine compatibility is not declared.”,
            )

    return len(dependencies)


# ============================================================
# NPM LOCKFILE AUDIT
# ============================================================

def audit_npm_lockfile(
    lockfile: Path,
    manifest: Path,
    root: Path,
    dependencies: dict[str, dict[str, str]],
    findings: list[Finding],
) -> None:
    “””Validate npm lockfile structure and dependency coverage.”””

    file = relative_path(
        lockfile,
        root,
    )

    try:
        lock_data = read_json(lockfile)

    except (OSError, ValueError) as exc:
        add_finding(
            findings,
            file,
            “LOCK001”,
            “high”,
            f”Cannot parse npm lockfile: {exc}”,
        )

        return

    lock_version = lock_data.get(“lockfileVersion”)

    if not isinstance(lock_version, int):
        add_finding(
            findings,
            file,
            “LOCK002”,
            “warning”,
            “Lockfile version is missing or invalid.”,
        )

    elif lock_version < 2:
        add_finding(
            findings,
            file,
            “LOCK003”,
            “notice”,
            f”Legacy npm lockfile version detected: {lock_version}.”,
        )

    packages = lock_data.get(“packages”, {})

    if not isinstance(packages, dict):
        add_finding(
            findings,
            file,
            “LOCK004”,
            “high”,
            “npm lockfile packages field is invalid.”,
        )

        return

    root_package = packages.get(“”, {})

    if isinstance(root_package, dict):
        locked_root_dependencies = {}

        for section in NODE_DEPENDENCY_SECTIONS:
            section_data = root_package.get(section, {})

            if isinstance(section_data, dict):
                locked_root_dependencies.update(
                    section_data
                )

        for package, sections in dependencies.items():
            for section, declared_version in sections.items():

                locked_version = locked_root_dependencies.get(
                    package
                )

                if locked_version is None:
                    add_finding(
                        findings,
                        file,
                        “LOCK005”,
                        “warning”,
                        “Declared dependency is missing from the root lockfile dependency metadata.”,
                        package,
                    )

                elif str(locked_version) != declared_version:
                    add_finding(
                        findings,
                        file,
                        “LOCK006”,
                        “warning”,
                        “Manifest and lockfile dependency specifications differ.”,
                        package,
                    )

    elif dependencies:
        add_finding(
            findings,
            file,
            “LOCK007”,
            “warning”,
            “Lockfile does not contain root package metadata.”,
        )

    lock_name = lock_data.get(“name”)
    manifest_data = None

    try:
        manifest_data = read_json(manifest)
    except (OSError, ValueError):
        pass

    if (
        manifest_data
        and lock_name
        and manifest_data.get(“name”)
        and lock_name != manifest_data[“name”]
    ):
        add_finding(
            findings,
            file,
            “LOCK008”,
            “warning”,
            “Package name differs between manifest and lockfile.”,
        )


# ============================================================
# PYTHON REQUIREMENTS AUDIT
# ============================================================

REQUIREMENT_PATTERN = re.compile(
    r”^\s*”
    r”(?P<name>[A-Za-z0-9][A-Za-z0-9._-]*)”
    r”(?P<extras>\[[^\]]+\])?”
    r”\s*”
    r”(?P<operator>===|==|~=|!=|<=|>=|<|>)?”
    r”\s*”
    r”(?P<version>[^\s;]+)?”
)


def normalize_package_name(name: str) -> str:
    “””Normalize a Python distribution name.”””

    return re.sub(
        r”[-_.]+”,
        “-“,
        name,
    ).lower()


def audit_requirements_file(
    path: Path,
    root: Path,
    findings: list[Finding],
) -> int:
    “””Audit a pip requirements file.”””

    file = relative_path(
        path,
        root,
    )

    count = 0

    try:
        lines = path.read_text(
            encoding=“utf-8”
        ).splitlines()

    except OSError as exc:
        add_finding(
            findings,
            file,
            “PY001”,
            “high”,
            f”Unable to read requirements file: {exc}”,
        )

        return 0

    for line_number, raw_line in enumerate(lines, start=1):

        line = raw_line.strip()

        if not line or line.startswith(“#”):
            continue

        if line.startswith(
            (“-r “, “—requirement “, “-c “, “—constraint “)
        ):
            reference = line.split(maxsplit=1)[1].strip()

            if reference.startswith(“http://“):
                add_finding(
                    findings,
                    file,
                    “PY002”,
                    “high”,
                    f”Requirement include uses insecure HTTP at line {line_number}.”,
                )

            continue

        if line.startswith((“-“, “—“)):
            add_finding(
                findings,
                file,
                “PY003”,
                “notice”,
                f”Review pip option or editable requirement at line {line_number}.”,
            )

            continue

        if line.startswith(
            (“git+”, “https://“, “http://“)
        ):
            if line.startswith(“http://“):
                add_finding(
                    findings,
                    file,
                    “PY004”,
                    “high”,
                    f”Dependency URL uses insecure HTTP at line {line_number}.”,
                )
            else:
                add_finding(
                    findings,
                    file,
                    “PY005”,
                    “notice”,
                    f”Direct URL or Git dependency detected at line {line_number}.”,
                )

            count += 1
            continue

        match = REQUIREMENT_PATTERN.match(line)

        if not match:
            add_finding(
                findings,
                file,
                “PY006”,
                “warning”,
                f”Could not parse requirement at line {line_number}: {line[:120]}”,
            )

            continue

        package = match.group(“name”)
        operator = match.group(“operator”)
        version = match.group(“version”)

        count += 1

        if not operator or not version:
            add_finding(
                findings,
                file,
                “PY007”,
                “warning”,
                f”Dependency is not pinned to a version at line {line_number}.”,
                package,
            )

        elif operator in {“>”, “>=“, “<“, “<=“}:
            add_finding(
                findings,
                file,
                “PY008”,
                “notice”,
                f”Dependency uses a version range rather than an exact pin at line {line_number}.”,
                package,
            )

        elif operator == “===“:
            add_finding(
                findings,
                file,
                “PY009”,
                “notice”,
                f”Dependency uses strict version equality at line {line_number}.”,
                package,
            )

        if version and version in {“*”, “latest”}:
            add_finding(
                findings,
                file,
                “PY010”,
                “warning”,
                f”Dependency uses a floating version at line {line_number}.”,
                package,
            )

    return count


# ============================================================
# PYPROJECT.TOML AUDIT
# ============================================================

def audit_pyproject(
    path: Path,
    root: Path,
    findings: list[Finding],
) -> int:
    “””Inspect Python project dependency declarations.”””

    file = relative_path(
        path,
        root,
    )

    try:
        with path.open(“rb”) as stream:
            data = tomllib.load(stream)

    except (OSError, tomllib.TOMLDecodeError) as exc:
        add_finding(
            findings,
            file,
            “TOML001”,
            “high”,
            f”Unable to parse pyproject.toml: {exc}”,
        )

        return 0

    project = data.get(“project”, {})

    if not isinstance(project, dict):
        return 0

    dependencies = project.get(
        “dependencies”,
        [],
    )

    if not isinstance(dependencies, list):
        add_finding(
            findings,
            file,
            “TOML002”,
            “high”,
            “project.dependencies must be a list.”,
        )

        return 0

    count = 0

    for requirement in dependencies:

        if not isinstance(requirement, str):
            continue

        count += 1

        match = REQUIREMENT_PATTERN.match(
            requirement.strip()
        )

        if not match:
            continue

        package = match.group(“name”)
        operator = match.group(“operator”)
        version = match.group(“version”)

        if not operator or not version:
            add_finding(
                findings,
                file,
                “TOML003”,
                “warning”,
                “Python project dependency has no explicit version constraint.”,
                package,
            )

        elif operator != “==“:
            add_finding(
                findings,
                file,
                “TOML004”,
                “notice”,
                “Python project dependency is not pinned to an exact version.”,
                package,
            )

    return count


# ============================================================
# OPTIONAL SECURITY AUDITS
# ============================================================

def run_command(
    command: list[str],
    cwd: Path,
    timeout: int = 300,
) -> subprocess.CompletedProcess[str]:
    “””Execute an external audit command safely.”””

    return subprocess.run(
        command,
        cwd=cwd,
        capture_output=True,
        text=True,
        timeout=timeout,
        check=False,
        shell=False,
    )


def audit_npm_security(
    root: Path,
    findings: list[Finding],
) -> bool:
    “””Run npm audit and translate supported findings.”””

    npm = shutil.which(“npm”)

    if not npm:
        add_finding(
            findings,
            “.”,
            “SEC001”,
            “warning”,
            “npm is unavailable; npm audit could not run.”,
        )

        return False

    try:
        result = run_command(
            [
                npm,
                “audit”,
                “—json”,
            ],
            root,
        )

    except subprocess.TimeoutExpired:
        add_finding(
            findings,
            “.”,
            “SEC002”,
            “high”,
            “npm audit timed out.”,
        )

        return False

    try:
        data = json.loads(
            result.stdout
        )

    except json.JSONDecodeError:
        add_finding(
            findings,
            “.”,
            “SEC003”,
            “high”,
            “npm audit returned invalid or incomplete JSON.”,
        )

        return False

    metadata = data.get(
        “metadata”,
        {},
    )

    vulnerabilities = metadata.get(
        “vulnerabilities”,
        {},
    )

    if not isinstance(vulnerabilities, dict):
        vulnerabilities = {}

    for severity in (
        “critical”,
        “high”,
        “moderate”,
        “low”,
        “info”,
    ):

        count = vulnerabilities.get(
            severity,
            0,
        )

        if not isinstance(count, int) or count <= 0:
            continue

        normalized_severity = (
            “medium”
            if severity == “moderate”
            else severity
        )

        add_finding(
            findings,
            “npm audit”,
            “SEC004”,
            normalized_severity,
            f”npm audit reported {count} {severity} vulnerability/vulnerabilities.”,
        )

    advisories = data.get(
        “vulnerabilities”,
        {},
    )

    if isinstance(advisories, dict):
        for package, details in advisories.items():

            if not isinstance(details, dict):
                continue

            severity = str(
                details.get(“severity”, “warning”)
            ).lower()

            if severity == “moderate”:
                severity = “medium”

            if severity not in SEVERITY_ORDER:
                severity = “warning”

            via = details.get(“via”, [])

            description = (
                f”npm reports a {severity} vulnerability.”
            )

            if via and isinstance(via, list):
                first = via[0]

                if isinstance(first, dict):
                    title = first.get(“title”)

                    if title:
                        description = str(title)

            add_finding(
                findings,
                “npm audit”,
                “SEC005”,
                severity,
                description,
                package,
            )

    return result.returncode in {0, 1}


def audit_python_security(
    root: Path,
    findings: list[Finding],
) -> bool:
    “””Run pip-audit if installed.”””

    pip_audit = shutil.which(“pip-audit”)

    if not pip_audit:
        add_finding(
            findings,
            “.”,
            “SEC006”,
            “warning”,
            “pip-audit is unavailable. Install it to enable Python vulnerability scanning.”,
        )

        return False

    try:
        result = run_command(
            [
                pip_audit,
                “—format”,
                “json”,
            ],
            root,
        )

    except subprocess.TimeoutExpired:
        add_finding(
            findings,
            “.”,
            “SEC007”,
            “high”,
            “pip-audit timed out.”,
        )

        return False

    try:
        data = json.loads(
            result.stdout
        )

    except json.JSONDecodeError:
        add_finding(
            findings,
            “.”,
            “SEC008”,
            “high”,
            “pip-audit returned invalid or incomplete JSON.”,
        )

        return False

    if isinstance(data, list):
        for item in data:

            if not isinstance(item, dict):
                continue

            package = item.get(
                “name”,
                “unknown”,
            )

            version = item.get(
                “version”,
                “unknown”,
            )

            vulnerabilities = item.get(
                “vulns”,
                [],
            )

            if not isinstance(vulnerabilities, list):
                continue

            for vulnerability in vulnerabilities:

                if not isinstance(vulnerability, dict):
                    continue

                identifier = vulnerability.get(
                    “id”,
                    “unknown”,
                )

                fix_versions = vulnerability.get(
                    “fix_versions”,
                    [],
                )

                message = (
                    f”Vulnerability {identifier} detected “
                    f”in {package} {version}.”
                )

                if fix_versions:
                    message += (
                        “ Suggested fix versions: “
                        + “, “.join(map(str, fix_versions))
                    )

                add_finding(
                    findings,
                    “pip-audit”,
                    “SEC009”,
                    “high”,
                    message,
                    package,
                )

    return result.returncode in {0, 1}


# ============================================================
# REPORTING
# ============================================================

def build_report(
    root: Path,
    files_scanned: int,
    node_projects: int,
    python_projects: int,
    dependencies_scanned: int,
    findings: list[Finding],
) -> dict[str, Any]:

    counts = Counter(
        finding.severity
        for finding in findings
    )

    vulnerability_findings = [
        finding
        for finding in findings
        if finding.rule in {
            “SEC004”,
            “SEC005”,
            “SEC009”,
        }
    ]

    return {
        “project”: “MedOrbits Global”,
        “audit”: “Dependency Audit”,
        “version”: SCRIPT_VERSION,
        “generated_at”: datetime.now(
            timezone.utc
        ).isoformat(),
        “repository”: str(root),
        “summary”: {
            “files_scanned”: files_scanned,
            “node_projects”: node_projects,
            “python_projects”: python_projects,
            “dependencies_scanned”: dependencies_scanned,
            “total_findings”: len(findings),
            “critical”: counts[“critical”],
            “high”: counts[“high”],
            “medium”: counts[“medium”],
            “low”: counts[“low”],
            “errors”: counts[“error”],
            “warnings”: counts[“warning”],
            “notices”: counts[“notice”],
            “vulnerabilities”: len(vulnerability_findings),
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
                ),
            )
        ],
    }


def print_report(
    report: dict[str, Any],
) -> None:
    “””Display an audit report.”””

    summary = report[“summary”]

    print(“\n” + “=“ * 72)
    print(“MEDORBITS GLOBAL — DEPENDENCY AUDIT”)
    print(“=“ * 72)

    print(
        f”Files scanned          : {summary[‘files_scanned’]}”
    )

    print(
        f”Node.js projects       : {summary[‘node_projects’]}”
    )

    print(
        f”Python projects        : {summary[‘python_projects’]}”
    )

    print(
        f”Dependencies scanned   : {summary[‘dependencies_scanned’]}”
    )

    print(
        f”Total findings         : {summary[‘total_findings’]}”
    )

    print(
        f”Vulnerability findings : {summary[‘vulnerabilities’]}”
    )

    print(“-“ * 72)

    for item in report[“findings”]:

        package = (
            f” [{item[‘package’]}]”
            if item[“package”]
            else “”
        )

        print(
            f”[{item[‘severity’].upper()}] “
            f”{item[‘rule’]} “
            f”{item[‘file’]}{package}”
        )

        print(
            f”  {item[‘message’]}”
        )

    print(“=“ * 72)


def write_json_report(
    report: dict[str, Any],
    output: Path,
) -> None:
    “””Write a JSON report.”””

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
    “””Write findings to CSV.”””

    output.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    fields = [
        “file”,
        “rule”,
        “severity”,
        “message”,
        “package”,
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
        prog=“medorbits-dependency-audit”,
        description=(
            “Audit Node.js and Python dependencies “
            “for MedOrbits Global.”
        ),
    )

    parser.add_argument(
        “—path”,
        default=“.”,
        help=“Repository or project directory.”,
    )

    parser.add_argument(
        “—format”,
        choices=(“console”, “json”, “csv”),
        default=“console”,
        help=“Output report format.”,
    )

    parser.add_argument(
        “—output”,
        help=“Report output file.”,
    )

    parser.add_argument(
        “—run-npm-audit”,
        action=“store_true”,
        help=“Run npm audit in the selected root directory.”,
    )

    parser.add_argument(
        “—run-pip-audit”,
        action=“store_true”,
        help=“Run pip-audit in the selected root directory.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Fail if high or greater severity findings exist.”,
    )

    parser.add_argument(
        “—fail-on-warning”,
        action=“store_true”,
        help=“Fail if warning-level findings exist.”,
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
    “””Execute the dependency audit.”””

    args = parse_arguments()

    configure_logging(args.verbose)

    root = Path(
        args.path
    ).expanduser().resolve()

    if not root.exists() or not root.is_dir():
        logger.error(
            “Invalid project directory: %s”,
            root,
        )

        return EXIT_FILESYSTEM_ERROR

    if root.is_symlink():
        logger.error(
            “Symbolic-link project roots are not permitted.”
        )

        return EXIT_FILESYSTEM_ERROR

    files = discover_files(root)

    findings: list[Finding] = []

    node_manifests = [
        path
        for path in files
        if path.name == “package.json”
    ]

    python_manifests = [
        path
        for path in files
        if (
            path.name in PYTHON_REQUIREMENT_FILES
            or path.name == “pyproject.toml”
        )
    ]

    dependencies_scanned = 0

    logger.info(
        “Discovered %d dependency-related files.”,
        len(files),
    )

    for manifest in node_manifests:
        dependencies_scanned += audit_node_manifest(
            manifest,
            root,
            findings,
        )

    for manifest in python_manifests:

        if manifest.name == “pyproject.toml”:
            dependencies_scanned += audit_pyproject(
                manifest,
                root,
                findings,
            )

        else:
            dependencies_scanned += audit_requirements_file(
                manifest,
                root,
                findings,
            )

    tool_failures = False

    if args.run_npm_audit:
        if not audit_npm_security(
            root,
            findings,
        ):
            tool_failures = True

    if args.run_pip_audit:
        if not audit_python_security(
            root,
            findings,
        ):
            tool_failures = True

    report = build_report(
        root=root,
        files_scanned=len(files),
        node_projects=len(node_manifests),
        python_projects=len(python_manifests),
        dependencies_scanned=dependencies_scanned,
        findings=findings,
    )

    if args.format == “console”:
        print_report(report)

    elif args.format == “json”:
        if not args.output:
            logger.error(
                “—output is required for JSON format.”
            )

            return EXIT_ARGUMENT_ERROR

        write_json_report(
            report,
            Path(args.output).expanduser(),
        )

        logger.info(
            “JSON report saved to %s”,
            args.output,
        )

    elif args.format == “csv”:
        if not args.output:
            logger.error(
                “—output is required for CSV format.”
            )

            return EXIT_ARGUMENT_ERROR

        write_csv_report(
            report,
            Path(args.output).expanduser(),
        )

        logger.info(
            “CSV report saved to %s”,
            args.output,
        )

    summary = report[“summary”]

    logger.info(
        “Dependency audit completed: %d findings.”,
        summary[“total_findings”],
    )

    if tool_failures:
        return EXIT_TOOL_FAILURE

    if args.strict:
        blocking = (
            summary[“critical”]
            + summary[“high”]
            + summary[“medium”]
            + summary[“low”]
            + summary[“errors”]
        )

        if blocking > 0:
            return EXIT_AUDIT_FAILURE

    if args.fail_on_warning:
        if summary[“warnings”] > 0:
            return EXIT_AUDIT_FAILURE

    if (
        summary[“critical”] > 0
        or summary[“high”] > 0
        or summary[“errors”] > 0
    ):
        return EXIT_AUDIT_FAILURE

    return EXIT_SUCCESS


if __name__ == “__main__”:
    raise SystemExit(main())
