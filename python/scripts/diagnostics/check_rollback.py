#!/usr/bin/env python3
"""
MedOrbits Global - Advanced Rollback Readiness Checker
=======================================================
Version: 2.0.0
Python: 3.11+

File:
    python/scripts/diagnostics/check_rollback.py

Purpose:
    Assess whether a MedOrbits repository or deployment has
    sufficient verified information and artifacts for rollback.

Capabilities:
    - Repository root verification.
    - Git repository and reference inspection.
    - Current commit and branch identification.
    - Previous commit availability checks.
    - Deployment metadata discovery.
    - Backup directory discovery.
    - Backup file integrity checks.
    - SHA-256 checksum verification.
    - Database migration rollback inspection.
    - Migration downgrade file discovery.
    - Rollback configuration validation.
    - Environment configuration checks.
    - Artifact age reporting.
    - Structured findings and severity normalization.
    - JSON, CSV, and console reports.
    - CI-compatible exit codes.
    - Configurable backup age and size thresholds.

Security:
    This script is read-only.
    It does not execute rollback commands, reset Git branches,
    restore databases, delete files, or modify deployment state.

Limitations:
    File presence and checksum validity do not prove that a
    backup can be restored. Database restoration and application
    rollback must be verified separately in a controlled environment.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import logging
import os
import re
import shutil
import subprocess
import sys

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


# ============================================================
# APPLICATION CONSTANTS
# ============================================================

APP_NAME = "MedOrbits Global"
CHECK_NAME = "Rollback Readiness Audit"
SCRIPT_VERSION = "2.0.0"

MINIMUM_PYTHON = (3, 11)

LOGGER = logging.getLogger("medorbits.rollback_check")

EXIT_SUCCESS = 0
EXIT_FAILURE = 1
EXIT_ARGUMENT_ERROR = 2
EXIT_ROLLBACK_FAILURE = 3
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

STATUS_ORDER = {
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

DEFAULT_BACKUP_DIRECTORIES = (
    "backups",
    "backup",
    "storage/backups",
    "storage/backup",
    "database/backups",
    "database/backup",
    "deployment/backups",
)

DEFAULT_DEPLOYMENT_DIRECTORIES = (
    "deployment",
    "deploy",
    "infrastructure",
)

DEFAULT_MIGRATION_DIRECTORIES = (
    "migrations",
    "database/migrations",
    "db/migrations",
)

DEPLOYMENT_METADATA_NAMES = {
    "deployment.json",
    "release.json",
    "rollback.json",
    "deployment-manifest.json",
    "release-manifest.json",
}

BACKUP_EXTENSIONS = {
    ".sql",
    ".dump",
    ".backup",
    ".bak",
    ".gz",
    ".zip",
    ".tar",
    ".xz",
    ".zst",
}

MIGRATION_EXTENSIONS = {
    ".sql",
    ".py",
    ".js",
    ".ts",
}

MAX_METADATA_SIZE = 5 * 1024 * 1024
MAX_DISCOVERED_FILES = 100_000
MAX_DIRECTORY_DEPTH = 50
HASH_CHUNK_SIZE = 1024 * 1024

DEFAULT_MAX_BACKUP_AGE_DAYS = 30
DEFAULT_MINIMUM_BACKUP_BYTES = 1

GIT_REFERENCE_PATTERN = re.compile(
    r"^[A-Za-z0-9._/-]+$"
)

SHA256_PATTERN = re.compile(
    r"^[a-fA-F0-9]{64}$"
)

MIGRATION_DOWNGRADE_MARKERS = (
    "downgrade",
    "rollback",
    "revert",
    "down",
    "undo",
)

METADATA_BACKUP_KEYS = (
    "backup",
    "backup_path",
    "backup_file",
    "database_backup",
    "artifact",
    "artifact_path",
)

METADATA_CHECKSUM_KEYS = (
    "sha256",
    "checksum",
    "backup_sha256",
)


# ============================================================
# DATA MODELS
# ============================================================

@dataclass(frozen=True)
class RollbackCheck:
    """Individual rollback readiness result."""

    name: str
    status: str
    severity: str
    message: str
    category: str = "rollback"
    value: str | int | float | bool | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class RollbackSummary:
    """Aggregate rollback readiness statistics."""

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

    backup_files: int = 0
    valid_backups: int = 0
    invalid_backups: int = 0
    migration_files: int = 0
    downgrade_candidates: int = 0

    git_available: bool = False
    rollback_ready: bool = False


@dataclass
class RollbackContext:
    """Shared state for rollback readiness inspection."""

    root: Path

    checks: list[RollbackCheck] = field(default_factory=list)

    files: list[Path] = field(default_factory=list)
    backup_files: list[Path] = field(default_factory=list)
    migration_files: list[Path] = field(default_factory=list)
    downgrade_candidates: list[Path] = field(default_factory=list)

    git_available: bool = False
    git_branch: str | None = None
    current_commit: str | None = None
    previous_commit: str | None = None

    backup_valid_count: int = 0
    backup_invalid_count: int = 0

    tool_failures: int = 0

    def add(
        self,
        name: str,
        status: str,
        severity: str,
        message: str,
        category: str = "rollback",
        value: str | int | float | bool | None = None,
    ) -> None:
        """Register a normalized rollback check."""

        normalized_status = status.lower()

        if normalized_status not in STATUS_ORDER:
            normalized_status = "warning"

        normalized_severity = severity.lower()

        normalized_severity = SEVERITY_ALIASES.get(
            normalized_severity,
            normalized_severity,
        )

        if normalized_severity not in SEVERITY_ORDER:
            normalized_severity = "warning"

        self.checks.append(
            RollbackCheck(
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

def relative_path(path: Path, root: Path) -> str:
    """Return a repository-relative path."""

    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return path.as_posix()


def is_within_root(path: Path, root: Path) -> bool:
    """Check whether a resolved path stays inside the repository."""

    try:
        path.resolve().relative_to(root.resolve())
        return True
    except (ValueError, OSError, RuntimeError):
        return False


def format_bytes(value: int) -> str:
    """Convert bytes to a readable size."""

    units = ("B", "KB", "MB", "GB", "TB")
    size = float(value)

    for unit in units:
        if size < 1024 or unit == units[-1]:
            return f"{size:.2f} {unit}"

        size /= 1024

    return f"{size:.2f} TB"


def utc_datetime(timestamp: float) -> datetime:
    """Convert a timestamp into a timezone-aware UTC datetime."""

    return datetime.fromtimestamp(
        timestamp,
        tz=timezone.utc,
    )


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
# REPOSITORY DISCOVERY
# ============================================================

def discover_files(root: Path) -> list[Path]:
    """Discover repository files without following symlinks."""

    discovered: list[Path] = []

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

        directory_names[:] = retained

        for filename in sorted(filenames):
            path = current_path / filename

            if path.is_symlink():
                continue

            if not path.is_file():
                continue

            if not is_within_root(path, root):
                continue

            discovered.append(path)

            if len(discovered) >= MAX_DISCOVERED_FILES:
                LOGGER.warning(
                    "Maximum discovery limit reached: %d",
                    MAX_DISCOVERED_FILES,
                )
                return sorted(discovered)

    return sorted(discovered)


def discover_named_directories(
    root: Path,
    names: tuple[str, ...],
) -> list[Path]:
    """Find existing configured directories."""

    results = []

    for relative in names:
        path = root / relative

        if (
            path.is_dir()
            and not path.is_symlink()
            and is_within_root(path, root)
        ):
            results.append(path)

    return results


# ============================================================
# GIT ROLLBACK REFERENCE CHECKS
# ============================================================

def validate_git_reference(reference: str) -> bool:
    """Validate a Git reference before passing it to Git."""

    if not reference or not GIT_REFERENCE_PATTERN.fullmatch(reference):
        return False

    if reference.startswith("-"):
        return False

    if ".." in reference:
        return False

    if reference.endswith("/"):
        return False

    if reference.endswith(".lock"):
        return False

    return True


def check_git_rollback(
    context: RollbackContext,
    timeout: int,
    target_reference: str | None,
) -> None:
    """Inspect Git repository and rollback references."""

    git = shutil.which("git")

    if not git:
        context.add(
            "git_availability",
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
            "warning",
            "high",
            "Selected directory is not a Git working tree.",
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
            "high",
            "Git returned an invalid repository root.",
            category="git",
        )
        return

    if git_root != context.root.resolve():
        context.add(
            "git_repository",
            "warning",
            "medium",
            "Audit directory is not the Git repository root.",
            category="git",
        )
        return

    context.git_available = True

    context.add(
        "git_repository",
        "pass",
        "info",
        "Git repository is available.",
        category="git",
    )

    try:
        branch_result = run_command(
            [
                git,
                "branch",
                "--show-current",
            ],
            context.root,
            timeout,
        )

        commit_result = run_command(
            [
                git,
                "rev-parse",
                "--verify",
                "HEAD^{commit}",
            ],
            context.root,
            timeout,
        )

    except (OSError, subprocess.TimeoutExpired) as exc:
        context.tool_failures += 1
        context.add(
            "git_metadata",
            "warning",
            "medium",
            f"Unable to inspect Git metadata: {exc}",
            category="git",
        )
        return

    if branch_result.returncode == 0:
        context.git_branch = branch_result.stdout.strip() or None

    if commit_result.returncode == 0:
        context.current_commit = commit_result.stdout.strip()

        context.add(
            "git_current_commit",
            "pass",
            "info",
            "Current Git commit is available.",
            category="git",
            value=context.current_commit,
        )
    else:
        context.add(
            "git_current_commit",
            "fail",
            "high",
            "Unable to resolve current Git commit.",
            category="git",
        )

    try:
        previous_result = run_command(
            [
                git,
                "rev-parse",
                "--verify",
                "HEAD^",
            ],
            context.root,
            timeout,
        )

    except (OSError, subprocess.TimeoutExpired) as exc:
        context.tool_failures += 1
        context.add(
            "git_previous_commit",
            "warning",
            "medium",
            f"Unable to inspect previous commit: {exc}",
            category="git",
        )
        previous_result = None

    if previous_result is not None:
        if previous_result.returncode == 0:
            context.previous_commit = previous_result.stdout.strip()

            context.add(
                "git_previous_commit",
                "pass",
                "info",
                "Previous Git commit is available.",
                category="git",
                value=context.previous_commit,
            )
        else:
            context.add(
                "git_previous_commit",
                "warning",
                "medium",
                "No previous Git commit is available.",
                category="git",
            )

    if target_reference:
        if not validate_git_reference(target_reference):
            context.add(
                "git_target_reference",
                "fail",
                "high",
                "Target Git reference has an invalid or unsafe format.",
                category="git",
            )
            return

        try:
            target_result = run_command(
                [
                    git,
                    "rev-parse",
                    "--verify",
                    f"{target_reference}^{{commit}}",
                ],
                context.root,
                timeout,
            )

        except (OSError, subprocess.TimeoutExpired) as exc:
            context.tool_failures += 1
            context.add(
                "git_target_reference",
                "warning",
                "medium",
                f"Unable to verify target Git reference: {exc}",
                category="git",
            )
            return

        if target_result.returncode == 0:
            context.add(
                "git_target_reference",
                "pass",
                "info",
                "Requested rollback reference resolves to a commit.",
                category="git",
                value=target_result.stdout.strip(),
            )
        else:
            context.add(
                "git_target_reference",
                "fail",
                "high",
                "Requested rollback reference does not resolve to a commit.",
                category="git",
                value=target_reference,
            )


# ============================================================
# BACKUP DISCOVERY
# ============================================================

def discover_backup_files(
    context: RollbackContext,
) -> None:
    """Discover backup artifacts in configured backup locations."""

    backup_directories = discover_named_directories(
        context.root,
        DEFAULT_BACKUP_DIRECTORIES,
    )

    found = []

    for directory in backup_directories:
        for current, directory_names, filenames in os.walk(
            directory,
            followlinks=False,
        ):
            current_path = Path(current)

            directory_names[:] = [
                name
                for name in directory_names
                if name not in IGNORED_DIRECTORIES
                and not (current_path / name).is_symlink()
            ]

            for filename in filenames:
                path = current_path / filename

                if path.is_symlink():
                    continue

                if path.suffix.lower() not in BACKUP_EXTENSIONS:
                    continue

                if not is_within_root(path, context.root):
                    continue

                found.append(path)

    context.backup_files = sorted(set(found))

    if context.backup_files:
        context.add(
            "backup_discovery",
            "pass",
            "info",
            f"Discovered {len(context.backup_files)} backup artifacts.",
            category="backup",
            value=len(context.backup_files),
        )
    else:
        context.add(
            "backup_discovery",
            "fail",
            "high",
            "No backup artifacts were discovered in configured backup directories.",
            category="backup",
        )


# ============================================================
# BACKUP INTEGRITY
# ============================================================

def calculate_sha256(path: Path) -> str:
    """Calculate a file SHA-256 digest incrementally."""

    digest = hashlib.sha256()

    with path.open("rb") as stream:
        while True:
            chunk = stream.read(HASH_CHUNK_SIZE)

            if not chunk:
                break

            digest.update(chunk)

    return digest.hexdigest()


def verify_backup_file(
    path: Path,
    minimum_size: int,
    maximum_age_days: int,
    context: RollbackContext,
    expected_checksum: str | None = None,
) -> None:
    """Inspect backup size, age, and optional checksum."""

    relative = relative_path(path, context.root)

    try:
        stat = path.stat()

    except OSError as exc:
        context.backup_invalid_count += 1

        context.add(
            f"backup:{relative}",
            "fail",
            "high",
            f"Unable to inspect backup: {exc}",
            category="backup",
        )
        return

    if stat.st_size < minimum_size:
        context.backup_invalid_count += 1

        context.add(
            f"backup:{relative}",
            "fail",
            "high",
            "Backup file is smaller than the configured minimum size.",
            category="backup",
            value=stat.st_size,
        )
        return

    modified = utc_datetime(stat.st_mtime)

    age_days = (
        datetime.now(timezone.utc) - modified
    ).total_seconds() / 86400

    if age_days < 0:
        context.add(
            f"backup:{relative}",
            "warning",
            "medium",
            "Backup modification time is in the future.",
            category="backup",
            value=modified.isoformat(),
        )

    elif age_days > maximum_age_days:
        context.add(
            f"backup:{relative}",
            "warning",
            "medium",
            f"Backup is older than {maximum_age_days} days.",
            category="backup",
            value=round(age_days, 2),
        )

    checksum = None

    if expected_checksum:
        if not SHA256_PATTERN.fullmatch(expected_checksum):
            context.backup_invalid_count += 1

            context.add(
                f"backup_checksum:{relative}",
                "fail",
                "high",
                "Expected SHA-256 checksum has an invalid format.",
                category="backup",
            )
            return

        try:
            checksum = calculate_sha256(path)

        except OSError as exc:
            context.backup_invalid_count += 1

            context.add(
                f"backup_checksum:{relative}",
                "fail",
                "high",
                f"Unable to calculate backup checksum: {exc}",
                category="backup",
            )
            return

        if checksum.lower() != expected_checksum.lower():
            context.backup_invalid_count += 1

            context.add(
                f"backup_checksum:{relative}",
                "fail",
                "critical",
                "Backup SHA-256 checksum does not match.",
                category="backup",
            )
            return

        context.add(
            f"backup_checksum:{relative}",
            "pass",
            "info",
            "Backup SHA-256 checksum matches.",
            category="backup",
            value=checksum,
        )

    context.backup_valid_count += 1

    context.add(
        f"backup_integrity:{relative}",
        "pass",
        "info",
        "Backup file exists and meets the configured size threshold.",
        category="backup",
        value={
            "size_bytes": stat.st_size,
            "size_readable": format_bytes(stat.st_size),
            "modified_at": modified.isoformat(),
            "age_days": round(age_days, 2),
            "sha256": checksum,
        }.__str__(),
    )


def audit_backups(
    context: RollbackContext,
    minimum_size: int,
    maximum_age_days: int,
) -> None:
    """Audit all discovered backup artifacts."""

    if not context.backup_files:
        return

    for path in context.backup_files:
        verify_backup_file(
            path,
            minimum_size,
            maximum_age_days,
            context,
        )


# ============================================================
# DEPLOYMENT METADATA
# ============================================================

def audit_deployment_metadata(
    context: RollbackContext,
) -> None:
    """Inspect deployment metadata documents."""

    metadata_files = [
        path
        for path in context.files
        if path.name in DEPLOYMENT_METADATA_NAMES
    ]

    if not metadata_files:
        context.add(
            "deployment_metadata",
            "warning",
            "medium",
            "No recognized deployment metadata file was discovered.",
            category="deployment",
        )
        return

    for path in metadata_files:
        relative = relative_path(path, context.root)

        try:
            if path.stat().st_size > MAX_METADATA_SIZE:
                raise ValueError(
                    "Deployment metadata exceeds the configured size limit."
                )

            with path.open(
                "r",
                encoding="utf-8-sig",
            ) as stream:
                data = json.load(stream)

        except (OSError, UnicodeError, ValueError, json.JSONDecodeError) as exc:
            context.add(
                f"deployment_metadata:{relative}",
                "fail",
                "high",
                f"Unable to parse deployment metadata: {exc}",
                category="deployment",
            )
            continue

        if not isinstance(data, dict):
            context.add(
                f"deployment_metadata:{relative}",
                "fail",
                "high",
                "Deployment metadata root must be a JSON object.",
                category="deployment",
            )
            continue

        has_version = any(
            key in data
            for key in (
                "version",
                "release",
                "deployment_id",
                "commit",
                "git_commit",
            )
        )

        if not has_version:
            context.add(
                f"deployment_metadata:{relative}",
                "warning",
                "medium",
                "Deployment metadata does not contain a recognizable release identifier.",
                category="deployment",
            )
        else:
            context.add(
                f"deployment_metadata:{relative}",
                "pass",
                "info",
                "Deployment metadata is valid JSON and contains a release identifier.",
                category="deployment",
            )


# ============================================================
# MIGRATION ROLLBACK INSPECTION
# ============================================================

def discover_migrations(
    context: RollbackContext,
) -> None:
    """Discover migration files in recognized directories."""

    directories = discover_named_directories(
        context.root,
        DEFAULT_MIGRATION_DIRECTORIES,
    )

    migrations = []

    for directory in directories:
        for current, directory_names, filenames in os.walk(
            directory,
            followlinks=False,
        ):
            current_path = Path(current)

            directory_names[:] = [
                name
                for name in directory_names
                if not (current_path / name).is_symlink()
            ]

            for filename in filenames:
                path = current_path / filename

                if path.is_symlink():
                    continue

                if path.suffix.lower() not in MIGRATION_EXTENSIONS:
                    continue

                if not is_within_root(path, context.root):
                    continue

                migrations.append(path)

    context.migration_files = sorted(set(migrations))

    if not context.migration_files:
        context.add(
            "migration_discovery",
            "notice",
            "notice",
            "No migration files were discovered in configured directories.",
            category="database",
        )
        return

    context.add(
        "migration_discovery",
        "pass",
        "info",
        f"Discovered {len(context.migration_files)} migration files.",
        category="database",
        value=len(context.migration_files),
    )


def has_downgrade_marker(path: Path) -> bool:
    """Identify possible downgrade or rollback migration files."""

    stem = path.stem.lower()
    parts = re.split(r"[^a-z0-9]+", stem)

    return any(
        marker in parts
        for marker in MIGRATION_DOWNGRADE_MARKERS
    )


def audit_migration_rollbacks(
    context: RollbackContext,
) -> None:
    """Inspect migration naming for downgrade candidates."""

    for path in context.migration_files:
        if has_downgrade_marker(path):
            context.downgrade_candidates.append(path)

    if not context.migration_files:
        return

    if context.downgrade_candidates:
        context.add(
            "migration_downgrade_candidates",
            "pass",
            "info",
            (
                f"Found {len(context.downgrade_candidates)} "
                "migration files with downgrade-related names."
            ),
            category="database",
            value=len(context.downgrade_candidates),
        )
    else:
        context.add(
            "migration_downgrade_candidates",
            "warning",
            "medium",
            (
                "No downgrade-related migration filenames were detected. "
                "This does not prove that downgrade operations are absent."
            ),
            category="database",
        )


# ============================================================
# ROLLBACK CONFIGURATION
# ============================================================

def audit_rollback_configuration(
    context: RollbackContext,
) -> None:
    """Inspect known rollback configuration files."""

    candidates = [
        path
        for path in context.files
        if path.name.lower() in {
            "rollback.json",
            "deployment.json",
            "release.json",
            "deployment-manifest.json",
            "release-manifest.json",
        }
    ]

    if candidates:
        context.add(
            "rollback_configuration",
            "pass",
            "info",
            "Recognized rollback or deployment configuration exists.",
            category="configuration",
            value=len(candidates),
        )
    else:
        context.add(
            "rollback_configuration",
            "warning",
            "medium",
            "No dedicated rollback configuration file was discovered.",
            category="configuration",
        )


# ============================================================
# METADATA BACKUP REFERENCES
# ============================================================

def audit_metadata_backup_references(
    context: RollbackContext,
) -> None:
    """Validate backup paths referenced by deployment metadata."""

    metadata_files = [
        path
        for path in context.files
        if path.name in DEPLOYMENT_METADATA_NAMES
    ]

    for metadata_path in metadata_files:
        try:
            with metadata_path.open(
                "r",
                encoding="utf-8-sig",
            ) as stream:
                data = json.load(stream)

        except (OSError, UnicodeError, ValueError, json.JSONDecodeError):
            continue

        if not isinstance(data, dict):
            continue

        for key in METADATA_BACKUP_KEYS:
            reference = data.get(key)

            if not isinstance(reference, str) or not reference.strip():
                continue

            candidate = Path(reference)

            if candidate.is_absolute():
                context.add(
                    f"metadata_backup_reference:{metadata_path.name}",
                    "fail",
                    "high",
                    "Absolute backup paths in metadata are not accepted.",
                    category="backup",
                )
                continue

            resolved = (
                metadata_path.parent / candidate
            ).resolve()

            if not is_within_root(resolved, context.root):
                context.add(
                    f"metadata_backup_reference:{metadata_path.name}",
                    "fail",
                    "high",
                    "Backup reference escapes the repository boundary.",
                    category="backup",
                )
                continue

            if resolved.is_file() and not resolved.is_symlink():
                context.add(
                    f"metadata_backup_reference:{metadata_path.name}",
                    "pass",
                    "info",
                    "Referenced backup file exists.",
                    category="backup",
                    value=relative_path(resolved, context.root),
                )
            else:
                context.add(
                    f"metadata_backup_reference:{metadata_path.name}",
                    "fail",
                    "high",
                    "Referenced backup file does not exist.",
                    category="backup",
                    value=reference,
                )

            for checksum_key in METADATA_CHECKSUM_KEYS:
                checksum = data.get(checksum_key)

                if not isinstance(checksum, str):
                    continue

                if not SHA256_PATTERN.fullmatch(checksum):
                    context.add(
                        f"metadata_checksum:{metadata_path.name}",
                        "fail",
                        "high",
                        "Metadata contains an invalid SHA-256 checksum.",
                        category="backup",
                    )
                    break

                try:
                    actual = calculate_sha256(resolved)
                except OSError:
                    break

                if actual.lower() == checksum.lower():
                    context.add(
                        f"metadata_checksum:{metadata_path.name}",
                        "pass",
                        "info",
                        "Metadata backup checksum matches the referenced file.",
                        category="backup",
                    )
                else:
                    context.add(
                        f"metadata_checksum:{metadata_path.name}",
                        "fail",
                        "critical",
                        "Metadata backup checksum does not match the referenced file.",
                        category="backup",
                    )

                break


# ============================================================
# ROLLBACK READINESS ASSESSMENT
# ============================================================

def assess_rollback_readiness(
    context: RollbackContext,
) -> None:
    """Evaluate the presence of basic rollback prerequisites."""

    git_ready = (
        context.git_available
        and context.current_commit is not None
        and context.previous_commit is not None
    )

    backup_ready = context.backup_valid_count > 0

    migration_ready = (
        not context.migration_files
        or bool(context.downgrade_candidates)
    )

    if git_ready and backup_ready and migration_ready:
        context.add(
            "rollback_readiness",
            "pass",
            "info",
            (
                "Basic rollback prerequisites were detected: "
                "Git history, a qualifying backup artifact, "
                "and migration downgrade candidates where migrations exist."
            ),
            category="readiness",
        )
    else:
        missing = []

        if not git_ready:
            missing.append("verified previous Git commit")

        if not backup_ready:
            missing.append("qualifying backup artifact")

        if not migration_ready:
            missing.append("downgrade-related migration candidates")

        context.add(
            "rollback_readiness",
            "fail",
            "high",
            (
                "Rollback readiness requirements are incomplete: "
                + ", ".join(missing)
            ),
            category="readiness",
        )


# ============================================================
# REPORT BUILDING
# ============================================================

def determine_status(
    checks: list[RollbackCheck],
) -> str:
    """Determine overall rollback audit status."""

    statuses = {
        check.status
        for check in checks
    }

    if "fail" in statuses:
        return "not_ready"

    if "warning" in statuses:
        return "needs_review"

    if "pass" in statuses:
        return "ready_for_review"

    return "unknown"


def build_report(
    context: RollbackContext,
) -> dict[str, Any]:
    """Build the normalized rollback report."""

    status_counts = {
        status: sum(
            check.status == status
            for check in context.checks
        )
        for status in STATUS_ORDER
    }

    severity_counts = {
        severity: sum(
            check.severity == severity
            for check in context.checks
        )
        for severity in SEVERITY_ORDER
    }

    overall_status = determine_status(context.checks)

    summary = RollbackSummary(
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
        backup_files=len(context.backup_files),
        valid_backups=context.backup_valid_count,
        invalid_backups=context.backup_invalid_count,
        migration_files=len(context.migration_files),
        downgrade_candidates=len(context.downgrade_candidates),
        git_available=context.git_available,
        rollback_ready=overall_status == "ready_for_review",
    )

    checks = sorted(
        context.checks,
        key=lambda check: (
            STATUS_ORDER.get(check.status, 99),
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
        "git": {
            "available": context.git_available,
            "branch": context.git_branch,
            "current_commit": context.current_commit,
            "previous_commit": context.previous_commit,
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
    """Print a readable rollback audit report."""

    summary = report["summary"]
    git = report["git"]

    print()
    print("=" * 80)
    print("MEDORBITS GLOBAL - ADVANCED ROLLBACK READINESS CHECK")
    print("=" * 80)

    print(f"Version              : {report['script_version']}")
    print(f"Repository           : {report['repository']}")
    print(f"Git available        : {git['available']}")
    print(f"Git branch           : {git['branch'] or 'Unknown'}")
    print(f"Current commit       : {git['current_commit'] or 'Unknown'}")
    print(f"Previous commit      : {git['previous_commit'] or 'Unknown'}")

    print("-" * 80)

    print(f"Overall status       : {determine_status_from_summary(summary).upper()}")
    print(f"Total checks         : {summary['total_checks']}")
    print(f"Passed               : {summary['passed']}")
    print(f"Warnings             : {summary['warnings']}")
    print(f"Failed               : {summary['failed']}")
    print(f"Skipped              : {summary['skipped']}")

    print("-" * 80)

    print(f"Backup artifacts     : {summary['backup_files']}")
    print(f"Valid backup files   : {summary['valid_backups']}")
    print(f"Invalid backup files : {summary['invalid_backups']}")
    print(f"Migration files      : {summary['migration_files']}")
    print(f"Downgrade candidates : {summary['downgrade_candidates']}")

    print("-" * 80)

    for check in report["checks"]:
        print(
            f"[{check['status'].upper()}] "
            f"[{check['severity'].upper()}] "
            f"{check['name']}"
        )

        print(f"  {check['message']}")

    print("=" * 80)


def determine_status_from_summary(
    summary: dict[str, Any],
) -> str:
    """Determine overall status from summary counts."""

    if summary["failed"] > 0:
        return "not_ready"

    if summary["warnings"] > 0:
        return "needs_review"

    return "ready_for_review"


# ============================================================
# REPORT OUTPUT
# ============================================================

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
    """Write rollback checks to CSV."""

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
        prog="medorbits-rollback-check",
        description=(
            "Advanced rollback readiness verification "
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
        "--target-ref",
        help="Optional Git commit, tag, or branch to verify.",
    )

    parser.add_argument(
        "--max-backup-age",
        type=int,
        default=DEFAULT_MAX_BACKUP_AGE_DAYS,
        help="Maximum backup age in days before a warning.",
    )

    parser.add_argument(
        "--min-backup-size",
        type=int,
        default=DEFAULT_MINIMUM_BACKUP_BYTES,
        help="Minimum acceptable backup size in bytes.",
    )

    parser.add_argument(
        "--timeout",
        type=int,
        default=30,
        help="Git command timeout in seconds.",
    )

    parser.add_argument(
        "--skip-git",
        action="store_true",
        help="Skip Git rollback checks.",
    )

    parser.add_argument(
        "--skip-backups",
        action="store_true",
        help="Skip backup discovery and integrity checks.",
    )

    parser.add_argument(
        "--skip-migrations",
        action="store_true",
        help="Skip migration rollback inspection.",
    )

    parser.add_argument(
        "--strict",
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

def run_rollback_audit(
    root: Path,
    args: argparse.Namespace,
) -> RollbackContext:
    """Execute all configured rollback readiness checks."""

    context = RollbackContext(root=root)

    LOGGER.info("Discovering repository files.")

    context.files = discover_files(root)

    LOGGER.info(
        "Discovered %d repository files.",
        len(context.files),
    )

    if not args.skip_git:
        check_git_rollback(
            context,
            args.timeout,
            args.target_ref,
        )

    if not args.skip_backups:
        discover_backup_files(context)

        audit_backups(
            context,
            minimum_size=args.min_backup_size,
            maximum_age_days=args.max_backup_age,
        )

        audit_metadata_backup_references(context)

    if not args.skip_migrations:
        discover_migrations(context)
        audit_migration_rollbacks(context)

    audit_deployment_metadata(context)
    audit_rollback_configuration(context)

    if (
        not args.skip_git
        and not args.skip_backups
        and not args.skip_migrations
    ):
        assess_rollback_readiness(context)

    else:
        context.add(
            "rollback_readiness",
            "skipped",
            "notice",
            (
                "Complete rollback readiness assessment was skipped "
                "because one or more check groups were disabled."
            ),
            category="readiness",
        )

    return context


# ============================================================
# EXIT CODE POLICY
# ============================================================

def evaluate_exit_code(
    report: dict[str, Any],
    args: argparse.Namespace,
) -> int:
    """Evaluate rollback checks against CI failure policy."""

    summary = report["summary"]

    if summary["critical"] > 0 or summary["high"] > 0:
        return EXIT_ROLLBACK_FAILURE

    if args.strict and (
        summary["failed"] > 0
        or summary["warnings"] > 0
    ):
        return EXIT_ROLLBACK_FAILURE

    if summary["failed"] > 0:
        return EXIT_ROLLBACK_FAILURE

    return EXIT_SUCCESS


# ============================================================
# MAIN ENTRY POINT
# ============================================================

def main() -> int:
    """Execute the rollback readiness audit."""

    args = parse_arguments()
    configure_logging(args.verbose)

    if sys.version_info < MINIMUM_PYTHON:
        LOGGER.error(
            "Python %s or newer is required.",
            ".".join(map(str, MINIMUM_PYTHON)),
        )
        return EXIT_FAILURE

    if args.max_backup_age < 0:
        LOGGER.error("--max-backup-age cannot be negative.")
        return EXIT_ARGUMENT_ERROR

    if args.min_backup_size < 0:
        LOGGER.error("--min-backup-size cannot be negative.")
        return EXIT_ARGUMENT_ERROR

    if args.timeout <= 0:
        LOGGER.error("--timeout must be greater than zero.")
        return EXIT_ARGUMENT_ERROR

    if args.target_ref and not validate_git_reference(args.target_ref):
        LOGGER.error("--target-ref contains an invalid Git reference.")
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
        "Starting rollback readiness audit: %s",
        root,
    )

    context = run_rollback_audit(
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
            "Unable to write rollback report: %s",
            exc,
        )
        return EXIT_FILESYSTEM_ERROR

    LOGGER.info(
        "Rollback audit completed. Status: %s",
        determine_status_from_summary(report["summary"]),
    )

    return evaluate_exit_code(
        report,
        args,
    )


if __name__ == "__main__":
    raise SystemExit(main())
