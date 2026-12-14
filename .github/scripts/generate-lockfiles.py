#!/usr/bin/env python3
# =============================================================================
# MedOrbits | Repository Package & Lockfile Integrity Engine
# File: .github/scripts/generate-lockfiles.py
# Version: 5.0.0
#
# PURPOSE
#   • Discover independent npm projects and workspace roots recursively.
#   • Create missing or empty package.json files in identifiable project roots.
#   • Safely repair UTF-8 BOMs and JSON trailing commas.
#   • Validate package metadata, dependencies, scripts and workspace patterns.
#   • Generate, validate and recover package-lock.json files.
#   • Back up every pre-existing file before modification.
#   • Retain recovery copies on failure.
#   • Disable npm lifecycle scripts, audit, funding and update notifications.
#   • Support dry-run, strict, repair-only, project filters and reports.
#   • Generate GitHub Actions annotations and step summaries.
#
# REPOSITORY-WIDE REPAIR POLICY
#   • Inspect existing manifests, lockfiles and workspace definitions.
#   • Inspect related GitHub Actions workflow definitions after failures.
#   • Inspect recent related workflow runs when GitHub CLI authentication
#     and actions:read permission are available.
#   • Correlate package, dependency, lockfile, CI, build, test and deployment
#     failures before recommending further changes.
#   • Preserve existing project-specific metadata and dependency declarations.
#   • Never invent dependency versions, scripts or package metadata.
#   • Never overwrite non-empty malformed JSON.
#   • Never blindly rewrite unrelated source or workflow files.
#   • Report files requiring a separate, validated repair.
#
# SAFETY
#   • Never follow project, manifest, lockfile, backup or report symlinks.
#   • Never commit, push, publish or create pull requests.
#   • Never execute package lifecycle scripts during lockfile generation.
#   • Never silently discard recovery backups after a failed run.
#
# REQUIREMENTS
#   Python >= 3.10 | Node.js >= 22.19.0 | npm >= 10.9.0
#
# EXIT CODES
#   0 = Success
#   1 = Validation/generation failure
#   2 = Configuration/environment failure
#   130 = Interrupted
# =============================================================================

from __future__ import annotations

import argparse
import fnmatch
import glob
import hashlib
import json
import logging
import os
import re
import shutil
import subprocess
import sys
import tempfile

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath
from typing import Any


# =============================================================================
# 01 | ENGINE CONFIGURATION
# =============================================================================

VERSION = “5.0.0”

LOGGER = logging.getLogger(“medorbits.package_integrity”)

ROOT = Path(__file__).resolve().parents[2]

NODE_MINIMUM = (22, 19, 0)
NPM_MINIMUM = (10, 9, 0)

COMMAND_TIMEOUT = 900
WORKFLOW_COMMAND_TIMEOUT = 180

MAX_MANIFEST_SIZE = 5 * 1024 * 1024
MAX_LOCKFILE_SIZE = 100 * 1024 * 1024
MAX_REPORT_SIZE = 10 * 1024 * 1024
MAX_WORKFLOW_LOG_SIZE = 2 * 1024 * 1024

MAX_WORKFLOW_RUNS = 20
MAX_WORKFLOW_FINDINGS = 60

LOCKFILE_VERSIONS = {2, 3}

DEFAULT_REPORT_DIRECTORY = Path(
    “.github/reports/lockfile-generation”
)

DEFAULT_BACKUP_DIRECTORY = Path(
    “.github/backups/lockfile-generation”
)

WORKFLOW_DIRECTORY = Path(“.github/workflows”)

IGNORED_DIRECTORIES = {
    “.git”,
    “.hg”,
    “.svn”,
    “.venv”,
    “venv”,
    “node_modules”,
    “__pycache__”,
    “.next”,
    “.nuxt”,
    “.output”,
    “.turbo”,
    “.cache”,
    “.parcel-cache”,
    “.pytest_cache”,
    “.mypy_cache”,
    “coverage”,
    “dist”,
    “build”,
    “out”,
    “vendor”,
    “bower_components”,
    “.vercel”,
    “.netlify”,
    “.github-backups”,
}

PROJECT_MARKERS = {
    “package-lock.json”,
    “npm-shrinkwrap.json”,
    “pnpm-lock.yaml”,
    “yarn.lock”,
    “vite.config.js”,
    “vite.config.mjs”,
    “vite.config.ts”,
    “next.config.js”,
    “next.config.mjs”,
    “next.config.ts”,
    “nuxt.config.js”,
    “nuxt.config.ts”,
    “playwright.config.js”,
    “playwright.config.mjs”,
    “playwright.config.ts”,
    “webpack.config.js”,
    “rollup.config.js”,
    “rollup.config.mjs”,
    “babel.config.js”,
    “jest.config.js”,
    “vitest.config.js”,
    “vitest.config.ts”,
    “eslint.config.js”,
    “eslint.config.mjs”,
    “tsconfig.json”,
    “astro.config.js”,
    “astro.config.mjs”,
    “astro.config.ts”,
}

SOURCE_EXTENSIONS = {
    “.js”,
    “.mjs”,
    “.cjs”,
    “.ts”,
    “.tsx”,
    “.jsx”,
}

RELATED_WORKFLOW_KEYWORDS = (
    “package”,
    “lockfile”,
    “dependency”,
    “integrity”,
    “validation”,
    “ci”,
    “build”,
    “test”,
    “security”,
    “deployment”,
    “release”,
)

WORKFLOW_ERROR_PATTERN = re.compile(
    r”\b(“
    r”error|failed|failure|”
    r”EBADENGINE|”
    r”ERR!|”
    r”ENOENT|”
    r”ETARGET|”
    r”EJSONPARSE|”
    r”MODULE_NOT_FOUND|”
    r”Cannot find module|”
    r”Unsupported engine|”
    r”npm error”
    r”)\b”,
    re.IGNORECASE,
)

SEMVER = re.compile(
    r”^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)”
    r”(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$”
)

PACKAGE_NAME = re.compile(
    r”^(?:@[a-z0-9._-]+/)?[a-z0-9._-]+$”
)


# =============================================================================
# 02 | EXCEPTIONS AND DATA MODELS
# =============================================================================

class IntegrityError(Exception):
    “””Expected validation, configuration or generation failure.”””


@dataclass
class Finding:
    severity: str
    code: str
    project: str
    message: str
    path: str | None = None


@dataclass
class ProjectResult:
    path: str
    name: str = “”
    version: str | None = None
    status: str = “pending”
    workspace_member: bool = False
    manifest_created: bool = False
    manifest_repaired: bool = False
    lockfile_generated: bool = False
    lockfile_validated: bool = False
    lockfile_existed: bool = False
    error: str | None = None


@dataclass
class Statistics:
    directories_scanned: int = 0
    projects_discovered: int = 0
    independent_projects: int = 0
    workspace_members: int = 0
    projects_processed: int = 0
    projects_skipped: int = 0
    manifests_created: int = 0
    manifests_validated: int = 0
    manifests_repaired: int = 0
    lockfiles_generated: int = 0
    lockfiles_validated: int = 0
    backups_created: int = 0
    npm_commands_executed: int = 0
    workflow_files_inspected: int = 0
    workflow_runs_inspected: int = 0
    workflow_failures_detected: int = 0


# =============================================================================
# 03 | GENERAL UTILITIES
# =============================================================================

def log(message: str) -> None:
    print(
        f”[MedOrbits] {message}”,
        file=sys.stderr,
        flush=True,
    )


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def relative(path: Path, root: Path = ROOT) -> str:
    try:
        return path.resolve(strict=False).relative_to(
            root.resolve()
        ).as_posix()
    except (ValueError, OSError, RuntimeError):
        return str(path)


def inside(path: Path, root: Path) -> bool:
    try:
        path.resolve(strict=False).relative_to(root.resolve())
        return True
    except (ValueError, OSError, RuntimeError):
        return False


def ensure_no_symlink_components(
    path: Path,
    root: Path,
) -> None:
    “””
    Reject symlinks in the path and its existing parent components.

    This check must happen before resolving the target path.
    “””
    root = root.absolute()
    path = path.absolute()

    try:
        relative_path = path.relative_to(root)
    except ValueError as exc:
        raise IntegrityError(
            f”Path is outside repository root: {path}”
        ) from exc

    current = root

    if current.is_symlink():
        raise IntegrityError(
            f”Repository root is a symbolic link: {current}”
        )

    for component in relative_path.parts:
        current = current / component

        if current.is_symlink():
            raise IntegrityError(
                f”Symbolic links are not permitted: {current}”
            )


def reject_symlink(path: Path, label: str) -> None:
    if path.is_symlink():
        raise IntegrityError(
            f”Refusing symbolic link for {label}: {path}”
        )

    if path.exists() and not path.is_file():
        raise IntegrityError(
            f”{label} is not a regular file: {path}”
        )


def run_command(
    command: list[str],
    cwd: Path,
    env: dict[str, str] | None = None,
    timeout: int = COMMAND_TIMEOUT,
) -> subprocess.CompletedProcess[str]:
    LOGGER.info(
        “%s: %s”,
        relative(cwd),
        “ “.join(command),
    )

    try:
        return subprocess.run(
            command,
            cwd=cwd,
            env=env,
            text=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            check=False,
            timeout=timeout,
        )

    except subprocess.TimeoutExpired as exc:
        raise IntegrityError(
            f”Command timed out after {timeout}s: “
            f”{‘ ‘.join(command)}”
        ) from exc

    except OSError as exc:
        raise IntegrityError(
            f”Cannot execute command: {exc}”
        ) from exc


def parse_version(value: str) -> tuple[int, int, int]:
    match = re.search(
        r”(?<!\d)v?(\d+)\.(\d+)\.(\d+)”,
        value.strip(),
    )

    if not match:
        raise IntegrityError(
            f”Cannot parse tool version: {value!r}”
        )

    return tuple(map(int, match.groups()))


# =============================================================================
# 04 | TOOLCHAIN VALIDATION
# =============================================================================

def check_tool_versions(
    root: Path,
) -> tuple[str, str]:

    if not shutil.which(“node”) or not shutil.which(“npm”):
        raise IntegrityError(
            “Node.js and npm must both be available in PATH.”
        )

    node = run_command(
        [“node”, “—version”],
        root,
    )

    npm = run_command(
        [“npm”, “—version”],
        root,
    )

    if node.returncode or npm.returncode:
        raise IntegrityError(
            “Unable to determine Node.js/npm versions.”
        )

    node_version = parse_version(node.stdout)
    npm_version = parse_version(npm.stdout)

    if node_version < NODE_MINIMUM:
        raise IntegrityError(
            “Node.js >=22.19.0 is required. “
            f”Detected {node.stdout.strip()}.”
        )

    if npm_version < NPM_MINIMUM:
        raise IntegrityError(
            “npm >=10.9.0 is required. “
            f”Detected {npm.stdout.strip()}.”
        )

    log(
        f”Node.js {node.stdout.strip()} | “
        f”npm {npm.stdout.strip()}”
    )

    return (
        node.stdout.strip(),
        npm.stdout.strip(),
    )


# =============================================================================
# 05 | SAFE JSON PROCESSING
# =============================================================================

def remove_trailing_commas(content: str) -> str:
    “””Remove commas immediately preceding } or ] without touching strings.”””

    output: list[str] = []

    in_string = False
    escaped = False
    index = 0

    while index < len(content):
        char = content[index]

        if in_string:
            output.append(char)

            if escaped:
                escaped = False

            elif char == “\\”:
                escaped = True

            elif char == ‘”’:
                in_string = False

            index += 1
            continue

        if char == ‘”’:
            in_string = True
            output.append(char)
            index += 1
            continue

        if char == “,”:
            lookahead = index + 1

            while (
                lookahead < len(content)
                and content[lookahead].isspace()
            ):
                lookahead += 1

            if (
                lookahead < len(content)
                and content[lookahead] in “}]”
            ):
                index += 1
                continue

        output.append(char)
        index += 1

    return “”.join(output)


def parse_json_bytes(
    raw: bytes,
    path: Path,
) -> tuple[dict[str, Any], list[str]]:

    try:
        content = raw.decode(“utf-8”)

    except UnicodeDecodeError as exc:
        raise IntegrityError(
            f”Invalid UTF-8 in {path}: {exc}”
        ) from exc

    repairs: list[str] = []

    if content.startswith(“\ufeff”):
        content = content[1:]
        repairs.append(“Removed UTF-8 BOM”)

    try:
        data = json.loads(content)

    except json.JSONDecodeError as original:
        repaired = remove_trailing_commas(content)

        if repaired == content:
            raise IntegrityError(
                f”Invalid JSON in {path}: {original}”
            ) from original

        try:
            data = json.loads(repaired)
            content = repaired
            repairs.append(
                “Removed JSON trailing comma(s)”
            )

        except json.JSONDecodeError as exc:
            raise IntegrityError(
                f”Invalid JSON in {path}; “
                f”safe repair failed: {exc}”
            ) from exc

    if not isinstance(data, dict):
        raise IntegrityError(
            f”JSON root must be an object: {path}”
        )

    return data, repairs


def atomic_write(
    path: Path,
    content: bytes,
) -> None:

    if path.is_symlink():
        raise IntegrityError(
            f”Refusing to write through symlink: {path}”
        )

    if not path.parent.is_dir():
        raise IntegrityError(
            f”Parent directory does not exist: {path.parent}”
        )

    fd, temporary_name = tempfile.mkstemp(
        prefix=f”.{path.name}.”,
        suffix=“.tmp”,
        dir=path.parent,
    )

    temporary = Path(temporary_name)

    try:
        with os.fdopen(fd, “wb”) as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        if path.exists():
            shutil.copystat(
                path,
                temporary,
                follow_symlinks=False,
            )

        os.replace(temporary, path)

    finally:
        temporary.unlink(missing_ok=True)


# =============================================================================
# 06 | PACKAGE METADATA VALIDATION
# =============================================================================

def valid_package_name(value: Any) -> bool:
    return (
        isinstance(value, str)
        and 0 < len(value) <= 214
        and bool(PACKAGE_NAME.fullmatch(value))
    )


def valid_version(value: Any) -> bool:
    return (
        isinstance(value, str)
        and bool(SEMVER.fullmatch(value))
    )


def validate_manifest(
    manifest: dict[str, Any],
    path: Path,
) -> None:

    if not valid_package_name(manifest.get(“name”)):
        raise IntegrityError(
            f”Missing or invalid npm package name: {path}”
        )

    if (
        “version” in manifest
        and not valid_version(manifest[“version”])
    ):
        raise IntegrityError(
            f”Invalid semantic package version: {path}”
        )

    object_fields = (
        “dependencies”,
        “devDependencies”,
        “optionalDependencies”,
        “peerDependencies”,
        “overrides”,
        “scripts”,
        “engines”,
    )

    for field in object_fields:
        value = manifest.get(field)

        if value is not None and not isinstance(value, dict):
            raise IntegrityError(
                f”package.json field {field!r} “
                f”must be an object: {path}”
            )

    for field in (
        “dependencies”,
        “devDependencies”,
        “optionalDependencies”,
        “peerDependencies”,
    ):
        for name, version in manifest.get(field, {}).items():

            if not isinstance(name, str) or not name.strip():
                raise IntegrityError(
                    f”Invalid dependency name in {path}: {name!r}”
                )

            if (
                not isinstance(version, str)
                or not version.strip()
            ):
                raise IntegrityError(
                    f”Invalid dependency version for “
                    f”{name!r} in {path}”
                )

    for name, command in manifest.get(“scripts”, {}).items():
        if (
            not isinstance(name, str)
            or not isinstance(command, str)
        ):
            raise IntegrityError(
                f”Invalid script entry in {path}: {name!r}”
            )

    workspaces = manifest.get(“workspaces”)

    if workspaces is not None:
        patterns = (
            workspaces.get(“packages”, [])
            if isinstance(workspaces, dict)
            else workspaces
        )

        if not isinstance(patterns, list) or not all(
            isinstance(item, str) and item.strip()
            for item in patterns
        ):
            raise IntegrityError(
                f”Invalid workspace patterns in {path}”
            )


# =============================================================================
# 07 | BACKUP AND RECOVERY MANAGER
# =============================================================================

class BackupManager:

    def __init__(
        self,
        root: Path,
        backup_dir: Path,
    ) -> None:

        self.root = root.resolve()
        self.directory = self.root / backup_dir
        self.backups: dict[Path, Path] = {}

    def backup(self, path: Path) -> Path:

        ensure_no_symlink_components(
            path,
            self.root,
        )

        reject_symlink(path, “backup source”)

        path = path.resolve(strict=True)

        if not inside(path, self.root):
            raise IntegrityError(
                f”Backup source outside repository: {path}”
            )

        if not path.is_file():
            raise IntegrityError(
                f”Cannot back up missing file: {path}”
            )

        if path in self.backups:
            return self.backups[path]

        ensure_no_symlink_components(
            self.directory,
            self.root,
        )

        if not inside(self.directory, self.root):
            raise IntegrityError(
                “Backup directory is outside repository.”
            )

        self.directory.mkdir(
            parents=True,
            exist_ok=True,
        )

        safe_name = “__”.join(
            path.relative_to(self.root).parts
        )

        fd, name = tempfile.mkstemp(
            prefix=f”{safe_name}.”,
            suffix=“.backup”,
            dir=self.directory,
        )

        backup_path = Path(name)

        try:
            with (
                os.fdopen(fd, “wb”) as target,
                path.open(“rb”) as source,
            ):
                shutil.copyfileobj(source, target)
                target.flush()
                os.fsync(target.fileno())

            shutil.copystat(
                path,
                backup_path,
                follow_symlinks=False,
            )

        except Exception:
            backup_path.unlink(missing_ok=True)
            raise

        self.backups[path] = backup_path

        return backup_path

    def restore(self, original: Path) -> None:

        original = original.resolve(strict=False)

        backup_path = self.backups.get(original)

        if (
            backup_path is None
            or not backup_path.is_file()
        ):
            raise IntegrityError(
                f”Recovery backup unavailable: {original}”
            )

        if original.is_symlink():
            raise IntegrityError(
                f”Refusing restore through symlink: {original}”
            )

        atomic_write(
            original,
            backup_path.read_bytes(),
        )

    def discard(self, original: Path) -> None:

        backup_path = self.backups.pop(
            original.resolve(strict=False),
            None,
        )

        if backup_path:
            backup_path.unlink(missing_ok=True)

    def cleanup_successful(self) -> None:

        for backup_path in self.backups.values():
            backup_path.unlink(missing_ok=True)

        self.backups.clear()

    def count(self) -> int:
        return len(self.backups)


# =============================================================================
# 08 | RELATED WORKFLOW INSPECTION
# =============================================================================

class RelatedWorkflowInspector:
    “””
    Read-only inspection of related repository workflows.

    Local workflow files:
        Always inspected after a processing failure.

    Recent GitHub Actions runs:
        Inspected only when GitHub Actions, gh and an authenticated token
        are available.

    Required GitHub permission:
        actions: read

    This class does not modify workflow files or GitHub runs.
    “””

    def __init__(self, root: Path) -> None:

        self.root = root.resolve()
        self.workflow_dir = (
            self.root / WORKFLOW_DIRECTORY
        )

        self.diagnostics: list[dict[str, Any]] = []

        self.workflow_files_inspected = 0
        self.workflow_runs_inspected = 0
        self.workflow_failures_detected = 0

    def add(
        self,
        severity: str,
        source: str,
        message: str,
    ) -> None:

        self.diagnostics.append({
            “severity”: severity,
            “source”: source,
            “message”: message[:12000],
        })

    def inspect_workflow_files(self) -> None:

        if not self.workflow_dir.exists():
            self.add(
                “info”,
                “.github/workflows”,
                “Workflow directory does not exist.”,
            )
            return

        ensure_no_symlink_components(
            self.workflow_dir,
            self.root,
        )

        if not self.workflow_dir.is_dir():
            self.add(
                “warning”,
                “.github/workflows”,
                “Workflow path is not a directory.”,
            )
            return

        for path in sorted(self.workflow_dir.iterdir()):

            if path.suffix.lower() not in {“.yml”, “.yaml”}:
                continue

            if path.is_symlink() or not path.is_file():
                self.add(
                    “warning”,
                    str(path.relative_to(self.root)),
                    “Skipped unsafe or non-regular workflow file.”,
                )
                continue

            try:
                if path.stat().st_size > MAX_MANIFEST_SIZE:
                    self.add(
                        “warning”,
                        str(path.relative_to(self.root)),
                        “Workflow file exceeds inspection size limit.”,
                    )
                    continue

                content = path.read_text(
                    encoding=“utf-8”
                )

                self.workflow_files_inspected += 1

                lowered = content.lower()

                matched = [
                    keyword
                    for keyword in RELATED_WORKFLOW_KEYWORDS
                    if keyword in lowered
                ]

                if matched:
                    self.add(
                        “info”,
                        str(path.relative_to(self.root)),
                        “Related workflow definition inspected. “
                        “Matching terms: “
                        + “, “.join(matched),
                    )

            except (OSError, UnicodeDecodeError) as exc:
                self.add(
                    “warning”,
                    str(path.relative_to(self.root)),
                    f”Could not inspect workflow: {exc}”,
                )

    def inspect_recent_runs(self) -> None:

        if not os.environ.get(“GITHUB_ACTIONS”):
            self.add(
                “info”,
                “GitHub Actions”,
                “Remote workflow-log inspection skipped: “
                “script is not running inside GitHub Actions.”,
            )
            return

        if not shutil.which(“gh”):
            self.add(
                “warning”,
                “GitHub Actions”,
                “GitHub CLI is unavailable. “
                “Remote workflow logs were not inspected.”,
            )
            return

        token = (
            os.environ.get(“GH_TOKEN”)
            or os.environ.get(“GITHUB_TOKEN”)
        )

        if not token:
            self.add(
                “warning”,
                “GitHub Actions”,
                “No GitHub CLI token is available. “
                “Provide GH_TOKEN or GITHUB_TOKEN with actions:read.”,
            )
            return

        repository = os.environ.get(“GITHUB_REPOSITORY”)

        if not repository:
            self.add(
                “warning”,
                “GitHub Actions”,
                “GITHUB_REPOSITORY is unavailable.”,
            )
            return

        env = os.environ.copy()
        env[“GH_PAGER”] = “cat”
        env[“PAGER”] = “cat”

        command = [
            “gh”,
            “run”,
            “list”,
            “—repo”,
            repository,
            “—limit”,
            str(MAX_WORKFLOW_RUNS),
            “—json”,
            (
                “databaseId,workflowName,status,conclusion,”
                “headBranch,headSha,createdAt”
            ),
        ]

        result = run_command(
            command,
            self.root,
            env=env,
            timeout=WORKFLOW_COMMAND_TIMEOUT,
        )

        if result.returncode:
            self.add(
                “warning”,
                “GitHub Actions”,
                “Could not retrieve workflow runs. “
                “Check token authentication and actions:read permission. “
                + result.stdout[-2000:],
            )
            return

        try:
            runs = json.loads(result.stdout)

        except json.JSONDecodeError:
            self.add(
                “warning”,
                “GitHub Actions”,
                “GitHub CLI returned invalid workflow-run JSON.”,
            )
            return

        if not isinstance(runs, list):
            self.add(
                “warning”,
                “GitHub Actions”,
                “Unexpected workflow-run response.”,
            )
            return

        for run in runs:

            if not isinstance(run, dict):
                continue

            workflow_name = str(
                run.get(“workflowName”, “”)
            )

            if not any(
                keyword in workflow_name.lower()
                for keyword in RELATED_WORKFLOW_KEYWORDS
            ):
                continue

            if run.get(“conclusion”) != “failure”:
                continue

            run_id = run.get(“databaseId”)

            if (
                isinstance(run_id, bool)
                or not isinstance(run_id, int)
            ):
                continue

            log_result = run_command(
                [
                    “gh”,
                    “run”,
                    “view”,
                    str(run_id),
                    “—repo”,
                    repository,
                    “—log”,
                ],
                self.root,
                env=env,
                timeout=WORKFLOW_COMMAND_TIMEOUT,
            )

            self.workflow_runs_inspected += 1

            if log_result.returncode:
                self.add(
                    “warning”,
                    f”{workflow_name} · run {run_id}”,
                    “Failed to retrieve workflow logs: “
                    + log_result.stdout[-2000:],
                )
                continue

            output = log_result.stdout[
                -MAX_WORKFLOW_LOG_SIZE:
            ]

            relevant_lines = [
                line.strip()
                for line in output.splitlines()
                if WORKFLOW_ERROR_PATTERN.search(line)
            ]

            self.workflow_failures_detected += 1

            if relevant_lines:
                message = (
                    f”Related failed workflow detected.\n”
                    f”Branch: {run.get(‘headBranch’, ‘unknown’)}\n”
                    f”Commit: {run.get(‘headSha’, ‘unknown’)}\n”
                    f”Created: {run.get(‘createdAt’, ‘unknown’)}\n”
                    “Relevant log excerpts:\n”
                    + “\n”.join(
                        relevant_lines[:MAX_WORKFLOW_FINDINGS]
                    )
                )
            else:
                message = (
                    f”Related failed workflow detected.\n”
                    f”Branch: {run.get(‘headBranch’, ‘unknown’)}\n”
                    f”Commit: {run.get(‘headSha’, ‘unknown’)}\n”
                    “No matching error lines were extracted.”
                )

            self.add(
                “warning”,
                f”{workflow_name} · run {run_id}”,
                message,
            )

        if self.workflow_runs_inspected == 0:
            self.add(
                “info”,
                “GitHub Actions”,
                “No recent failed related workflow runs “
                “were found within the inspected run limit.”,
            )

    def inspect(self) -> list[dict[str, Any]]:

        self.inspect_workflow_files()
        self.inspect_recent_runs()

        return self.diagnostics


# =============================================================================
# 09 | MAIN REPOSITORY INTEGRITY ENGINE
# =============================================================================

class RepositoryLockfileGenerator:

    def __init__(
        self,
        args: argparse.Namespace,
    ) -> None:

        self.root = args.root.resolve()

        self.strict = args.strict
        self.repair = not args.no_repair
        self.dry_run = args.dry_run
        self.repair_only = args.repair_only

        self.create_missing = not args.no_create_missing

        self.verbose = args.verbose
        self.project_filter = args.project

        self.report_enabled = (
            not args.no_report
            and not args.json
        )

        self.report_dir = args.report_dir
        self.backup_dir = args.backup_dir

        self.github_annotations_enabled = (
            not args.no_github_annotations
        )

        self.workflow_inspection_enabled = (
            not args.no_workflow_inspection
        )

        self.findings: list[Finding] = []
        self.projects: list[ProjectResult] = []
        self.stats = Statistics()

        self.backups = BackupManager(
            self.root,
            self.backup_dir,
        )

        self.node_version: str | None = None
        self.npm_version: str | None = None

        self.created_paths: list[Path] = []

        self.workflow_diagnostics: list[
            dict[str, Any]
        ] = []

        self.workflow_inspector = (
            RelatedWorkflowInspector(self.root)
        )

    # -————————————————————————
    # 09.1 | FINDINGS
    # -————————————————————————

    def add_finding(
        self,
        severity: str,
        code: str,
        project: Path,
        message: str,
        path: Path | None = None,
    ) -> None:

        self.findings.append(
            Finding(
                severity=severity,
                code=code,
                project=relative(project, self.root),
                message=message,
                path=(
                    relative(path, self.root)
                    if path
                    else None
                ),
            )
        )

    def result_for(
        self,
        project: Path,
    ) -> ProjectResult | None:

        key = relative(project, self.root)

        return next(
            (
                item
                for item in self.projects
                if item.path == key
            ),
            None,
        )

    # -————————————————————————
    # 09.2 | PROJECT DISCOVERY
    # -————————————————————————

    def candidate_directories(self) -> list[Path]:
        “””
        Find manifests, lockfiles, workspace members and strong project roots.

        Symlink directories are excluded. Report and backup directories are
        excluded from discovery.
        “””

        candidates: set[Path] = set()
        workspace_specs: list[
            tuple[Path, list[str]]
        ] = []

        directories: list[Path] = []

        excluded_paths = {
            (self.root / self.report_dir).resolve(
                strict=False
            ),
            (self.root / self.backup_dir).resolve(
                strict=False
            ),
        }

        for current, names, files in os.walk(
            self.root,
            followlinks=False,
        ):

            current_path = Path(current)

            names[:] = sorted(
                name
                for name in names
                if (
                    name not in IGNORED_DIRECTORIES
                    and not (
                        current_path / name
                    ).is_symlink()
                    and (
                        current_path / name
                    ).resolve(strict=False)
                    not in excluded_paths
                )
            )

            directories.append(current_path)

            if (
                “package.json” in files
                or any(
                    marker in files
                    for marker in PROJECT_MARKERS
                )
            ):
                candidates.add(current_path)

        # -————————————————————
        # Workspace member discovery
        # -————————————————————

        for directory in list(candidates):

            manifest_path = directory / “package.json”

            if not manifest_path.is_file():
                continue

            try:
                reject_symlink(
                    manifest_path,
                    “workspace package.json”,
                )

                manifest, _ = parse_json_bytes(
                    manifest_path.read_bytes(),
                    manifest_path,
                )

                patterns = self.workspace_patterns(
                    manifest
                )

                if patterns:
                    workspace_specs.append(
                        (directory, patterns)
                    )

            except Exception as exc:
                LOGGER.warning(
                    “Could not inspect workspace manifest %s: %s”,
                    manifest_path,
                    exc,
                )

        for workspace_root, patterns in workspace_specs:

            for pattern in patterns:

                pattern_path = (
                    workspace_root / pattern
                ).as_posix()

                for match in glob.glob(
                    pattern_path,
                    recursive=True,
                ):

                    member = Path(match)

                    if (
                        member.is_dir()
                        and not member.is_symlink()
                        and inside(member, self.root)
                    ):
                        candidates.add(
                            member.resolve()
                        )

        # -————————————————————
        # Strong project marker discovery
        # -————————————————————

        for directory in directories:

            if directory in candidates:
                continue

            try:
                entries = list(directory.iterdir())

                files = {
                    entry.name
                    for entry in entries
                    if entry.is_file()
                    and not entry.is_symlink()
                }

                subdirs = {
                    entry.name
                    for entry in entries
                    if entry.is_dir()
                    and not entry.is_symlink()
                }

            except OSError:
                continue

            has_config = bool(
                files & PROJECT_MARKERS
            )

            has_source = any(
                entry.suffix in SOURCE_EXTENSIONS
                and entry.is_file()
                and not entry.is_symlink()
                for entry in entries
            )

            has_source_tree = bool(
                subdirs & {“src”, “app”, “lib”}
            )

            if (
                has_config
                and (has_source or has_source_tree)
            ):
                candidates.add(directory)

        # Root is always the baseline project.
        candidates.add(self.root)

        return sorted(
            candidates,
            key=lambda item: relative(item, self.root),
        )

    @staticmethod
    def workspace_patterns(
        manifest: dict[str, Any],
    ) -> list[str]:

        workspaces = manifest.get(
            “workspaces”,
            [],
        )

        if isinstance(workspaces, dict):
            workspaces = workspaces.get(
                “packages”,
                [],
            )

        if not isinstance(workspaces, list):
            return []

        return [
            item.strip().replace(“\\”, “/“)
            for item in workspaces
            if (
                isinstance(item, str)
                and item.strip()
            )
        ]

    # -————————————————————————
    # 09.3 | CONSERVATIVE PACKAGE METADATA
    # -————————————————————————

    def fallback_metadata(
        self,
        project: Path,
    ) -> tuple[str, str, dict[str, str]]:

        root_manifest_path = (
            self.root / “package.json”
        )

        root_data: dict[str, Any] = {}

        if project != self.root:

            if root_manifest_path.is_file():

                try:
                    reject_symlink(
                        root_manifest_path,
                        “root package.json”,
                    )

                    root_data, _ = parse_json_bytes(
                        root_manifest_path.read_bytes(),
                        root_manifest_path,
                    )

                except Exception:
                    root_data = {}

        if project == self.root:
            name = “medorbits”
            version = “3.2.1”

        else:
            rel = relative(
                project,
                self.root,
            )

            name = re.sub(
                r”[^a-z0-9._-]+”,
                “-“,
                rel.lower().replace(“/“, “-“),
            ).strip(“.-“)

            name = name or “medorbits-package”

            version = str(
                root_data.get(“version”, “3.2.1”)
            )

        if not valid_version(version):
            version = “0.0.0”

        engines = root_data.get(“engines”)

        if not isinstance(engines, dict):
            engines = {
                “node”: “>=22.19.0”,
                “npm”: “>=10.9.0”,
            }

        return (
            name,
            version,
            {
                str(key): str(value)
                for key, value in engines.items()
            },
        )

    def lock_metadata(
        self,
        project: Path,
    ) -> dict[str, Any]:

        for filename in (
            “package-lock.json”,
            “npm-shrinkwrap.json”,
        ):

            path = project / filename

            if not path.is_file():
                continue

            reject_symlink(path, filename)

            if path.stat().st_size > MAX_LOCKFILE_SIZE:
                raise IntegrityError(
                    f”Lockfile exceeds size limit: {path}”
                )

            lock, _ = parse_json_bytes(
                path.read_bytes(),
                path,
            )

            packages = lock.get(“packages”, {})

            root_package = (
                packages.get(“”, {})
                if isinstance(packages, dict)
                else {}
            )

            return {
                “name”: (
                    root_package.get(“name”)
                    or lock.get(“name”)
                ),
                “version”: (
                    root_package.get(“version”)
                    or lock.get(“version”)
                ),
            }

        return {}

    def create_manifest_data(
        self,
        project: Path,
    ) -> dict[str, Any]:

        name, version, engines = (
            self.fallback_metadata(project)
        )

        metadata = self.lock_metadata(project)

        if valid_package_name(
            metadata.get(“name”)
        ):
            name = metadata[“name”]

        if valid_version(
            metadata.get(“version”)
        ):
            version = metadata[“version”]

        manifest: dict[str, Any] = {
            “name”: name,
            “version”: version,
            “private”: True,
            “description”: (
                “MedOrbits root application.”
                if project == self.root
                else (
                    “MedOrbits package: “
                    f”{relative(project, self.root)}”
                )
            ),
            “engines”: engines,
        }

        files = [
            item
            for item in project.iterdir()
            if item.is_file()
            and not item.is_symlink()
        ]

        if any(
            item.suffix == “.mjs”
            for item in files
        ):
            manifest[“type”] = “module”

        elif any(
            item.suffix == “.cjs”
            for item in files
        ):
            manifest[“type”] = “commonjs”

        else:
            for item in files:

                if item.suffix not in {
                    “.js”,
                    “.ts”,
                    “.tsx”,
                    “.jsx”,
                }:
                    continue

                try:
                    sample = item.read_text(
                        encoding=“utf-8”,
                        errors=“ignore”,
                    )[:12000]

                except OSError:
                    continue

                if re.search(
                    r”\b(import\s.+\sfrom|”
                    r”export\s+(default|const|function|class))”,
                    sample,
                ):
                    manifest[“type”] = “module”
                    break

        return manifest

    # -————————————————————————
    # 09.4 | MANIFEST WRITING AND REPAIR
    # -————————————————————————

    def save_manifest(
        self,
        project: Path,
        manifest: dict[str, Any],
        *,
        created: bool = False,
    ) -> None:

        path = project / “package.json”

        ensure_no_symlink_components(
            path,
            self.root,
        )

        validate_manifest(
            manifest,
            path,
        )

        serialized = (
            json.dumps(
                manifest,
                indent=2,
                ensure_ascii=False,
            )
            + “\n”
        )

        try:
            round_trip = json.loads(serialized)

        except json.JSONDecodeError as exc:
            raise IntegrityError(
                “Generated package.json serialization “
                f”is invalid: {exc}”
            ) from exc

        validate_manifest(
            round_trip,
            path,
        )

        output = serialized.encode(“utf-8”)

        if self.dry_run:
            log(
                f”DRY RUN: would “
                f”{‘create’ if created else ‘repair’} “
                f”{relative(path, self.root)}”
            )
            return

        if path.exists():
            self.backups.backup(path)

        else:
            self.created_paths.append(path)

        atomic_write(
            path,
            output,
        )

        if created:

            self.stats.manifests_created += 1

            result = self.result_for(project)

            if result:
                result.manifest_created = True

            self.add_finding(
                “info”,
                “PACKAGE_JSON_CREATED”,
                project,
                “Created missing package.json.”,
                path,
            )

        else:

            self.stats.manifests_repaired += 1

            result = self.result_for(project)

            if result:
                result.manifest_repaired = True

            self.add_finding(
                “warning”,
                “PACKAGE_JSON_REPAIRED”,
                project,
                “Applied safe JSON formatting repair.”,
                path,
            )

    def load_or_create_manifest(
        self,
        project: Path,
    ) -> dict[str, Any]:

        path = project / “package.json”

        ensure_no_symlink_components(
            path,
            self.root,
        )

        reject_symlink(
            path,
            “package.json”,
        )

        if not inside(path, self.root):
            raise IntegrityError(
                f”Manifest resolves outside repository: {path}”
            )

        if not path.exists():

            if not self.create_missing:
                raise IntegrityError(
                    f”Missing package.json: {path}”
                )

            manifest = self.create_manifest_data(
                project
            )

            self.save_manifest(
                project,
                manifest,
                created=True,
            )

            self.stats.manifests_validated += 1

            return manifest

        if path.stat().st_size > MAX_MANIFEST_SIZE:
            raise IntegrityError(
                f”package.json exceeds size limit: {path}”
            )

        raw = path.read_bytes()

        if not raw.strip():

            if not self.create_missing:
                raise IntegrityError(
                    f”Empty package.json: {path}”
                )

            manifest = self.create_manifest_data(
                project
            )

            self.save_manifest(
                project,
                manifest,
                created=False,
            )

            self.stats.manifests_validated += 1

            return manifest

        manifest, repairs = parse_json_bytes(
            raw,
            path,
        )

        if repairs:

            if not self.repair:
                raise IntegrityError(
                    f”Safe JSON repair needed in {path}; “
                    “remove —no-repair.”
                )

            self.save_manifest(
                project,
                manifest,
            )

        validate_manifest(
            manifest,
            path,
        )

        self.stats.manifests_validated += 1

        return manifest

    # -————————————————————————
    # 09.5 | DISCOVERY AND VALIDATION
    # -————————————————————————

    def discover(
        self,
    ) -> tuple[
        list[Path],
        dict[Path, dict[str, Any]],
    ]:

        candidates = self.candidate_directories()

        manifests: dict[
            Path,
            dict[str, Any],
        ] = {}

        results: list[Path] = []

        self.stats.directories_scanned = len(
            candidates
        )

        for project in candidates:

            if (
                not project.is_dir()
                or project.is_symlink()
                or not inside(project, self.root)
            ):
                continue

            result = ProjectResult(
                path=relative(project, self.root),
                lockfile_existed=(
                    project / “package-lock.json”
                ).is_file(),
            )

            self.projects.append(result)

            try:
                manifest = self.load_or_create_manifest(
                    project
                )

                result.name = str(
                    manifest.get(“name”, “”)
                )

                result.version = manifest.get(
                    “version”
                )

                manifests[project] = manifest
                results.append(project)

            except Exception as exc:

                result.status = “failed”
                result.error = str(exc)

                self.add_finding(
                    “error”,
                    “PACKAGE_MANIFEST_INVALID”,
                    project,
                    str(exc),
                    project / “package.json”,
                )

        self.stats.projects_discovered = len(
            results
        )

        return results, manifests

    def workspace_classification(
        self,
        manifests: dict[Path, dict[str, Any]],
    ) -> tuple[
        set[Path],
        dict[Path, Path],
    ]:

        roots = [
            (
                project,
                self.workspace_patterns(manifest),
            )
            for project, manifest in manifests.items()
            if self.workspace_patterns(manifest)
        ]

        members: set[Path] = set()
        member_roots: dict[Path, Path] = {}

        for project in manifests:

            matches: list[Path] = []

            for root, patterns in roots:

                if (
                    project == root
                    or not inside(project, root)
                ):
                    continue

                rel = (
                    project.resolve()
                    .relative_to(root.resolve())
                    .as_posix()
                )

                for pattern in patterns:

                    normalized = pattern.rstrip(“/“)

                    if (
                        fnmatch.fnmatchcase(
                            rel,
                            normalized,
                        )
                        or fnmatch.fnmatchcase(
                            rel,
                            normalized + “/**”,
                        )
                    ):
                        matches.append(root)
                        break

            if matches:

                selected_root = max(
                    matches,
                    key=lambda item: len(item.parts),
                )

                members.add(project)
                member_roots[project] = selected_root

        return members, member_roots

    # -————————————————————————
    # 09.6 | LOCKFILE VALIDATION
    # -————————————————————————

    def validate_lockfile(
        self,
        project: Path,
        manifest: dict[str, Any],
    ) -> None:

        path = project / “package-lock.json”

        ensure_no_symlink_components(
            path,
            self.root,
        )

        reject_symlink(
            path,
            “package-lock.json”,
        )

        if (
            not path.is_file()
            or not inside(path, self.root)
        ):
            raise IntegrityError(
                “Generated package-lock.json missing “
                f”or unsafe: {path}”
            )

        if path.stat().st_size > MAX_LOCKFILE_SIZE:
            raise IntegrityError(
                f”package-lock.json exceeds size limit: {path}”
            )

        try:
            raw = path.read_bytes()

            if raw.startswith(b”\xef\xbb\xbf”):
                raise IntegrityError(
                    f”Lockfile contains UTF-8 BOM: {path}”
                )

            lock = json.loads(
                raw.decode(“utf-8”)
            )

        except (
            OSError,
            UnicodeDecodeError,
            json.JSONDecodeError,
        ) as exc:
            raise IntegrityError(
                f”Invalid lockfile {path}: {exc}”
            ) from exc

        if not isinstance(lock, dict):
            raise IntegrityError(
                f”Lockfile root must be an object: {path}”
            )

        version = lock.get(“lockfileVersion”)

        if (
            isinstance(version, bool)
            or version not in LOCKFILE_VERSIONS
        ):
            raise IntegrityError(
                f”Unsupported lockfileVersion “
                f”{version!r}: {path}”
            )

        packages = lock.get(“packages”)

        if (
            not isinstance(packages, dict)
            or not isinstance(packages.get(“”), dict)
        ):
            raise IntegrityError(
                f”Missing packages[‘’] root metadata: {path}”
            )

        root_package = packages[“”]

        for key in (“name”, “version”):

            expected = manifest.get(key)
            actual = root_package.get(key)

            if (
                expected is not None
                and actual != expected
            ):
                raise IntegrityError(
                    f”Lockfile {key} mismatch: “
                    f”expected {expected!r}, “
                    f”got {actual!r}: {path}”
                )

        for package_path, metadata in packages.items():

            if (
                not isinstance(package_path, str)
                or not isinstance(metadata, dict)
            ):
                raise IntegrityError(
                    f”Invalid package entry in {path}”
                )

            normalized = PurePosixPath(
                package_path
            )

            if (
                package_path.startswith(“/“)
                or “\\” in package_path
                or “..” in normalized.parts
            ):
                raise IntegrityError(
                    f”Unsafe package path “
                    f”{package_path!r}: {path}”
                )

        dependencies = lock.get(“dependencies”)

        if (
            dependencies is not None
            and not isinstance(dependencies, dict)
        ):
            raise IntegrityError(
                f”Invalid dependencies object: {path}”
            )

        self.stats.lockfiles_validated += 1

    # -————————————————————————
    # 09.7 | CONTROLLED NPM ENVIRONMENT
    # -————————————————————————

    def npm_env(self) -> dict[str, str]:

        env = os.environ.copy()

        env.update({
            “CI”: “true”,
            “NPM_CONFIG_IGNORE_SCRIPTS”: “true”,
            “NPM_CONFIG_AUDIT”: “false”,
            “NPM_CONFIG_FUND”: “false”,
            “NPM_CONFIG_UPDATE_NOTIFIER”: “false”,
            “NPM_CONFIG_PROGRESS”: “false”,
            “NPM_CONFIG_COLOR”: “false”,
            “NPM_CONFIG_PACKAGE_LOCK”: “true”,
        })

        return env

    # -————————————————————————
    # 09.8 | LOCKFILE GENERATION AND RECOVERY
    # -————————————————————————

    def generate_lockfile(
        self,
        project: Path,
        manifest: dict[str, Any],
    ) -> None:

        manifest_path = project / “package.json”
        lockfile = project / “package-lock.json”

        ensure_no_symlink_components(
            manifest_path,
            self.root,
        )

        ensure_no_symlink_components(
            lockfile,
            self.root,
        )

        reject_symlink(
            manifest_path,
            “package.json”,
        )

        reject_symlink(
            lockfile,
            “package-lock.json”,
        )

        if self.dry_run:
            log(
                “DRY RUN: would generate lockfile for “
                f”{relative(project, self.root)}”
            )
            return

        manifest_before = manifest_path.read_bytes()
        manifest_hash = sha256(manifest_before)

        had_lockfile = lockfile.exists()

        if had_lockfile:
            self.backups.backup(lockfile)

        command = [
            “npm”,
            “install”,
            “—package-lock-only”,
            “—ignore-scripts”,
            “—no-audit”,
            “—no-fund”,
            “—no-progress”,
            “—no-update-notifier”,
        ]

        try:

            result = run_command(
                command,
                project,
                self.npm_env(),
            )

            self.stats.npm_commands_executed += 1

            if result.stdout:
                LOGGER.info(
                    “%s”,
                    result.stdout.rstrip(),
                )

            if result.returncode:
                raise IntegrityError(
                    “npm lockfile generation failed in “
                    f”{relative(project, self.root)} “
                    f”(exit {result.returncode}).\n”
                    f”{result.stdout[-6000:]}”
                )

            if sha256(
                manifest_path.read_bytes()
            ) != manifest_hash:
                raise IntegrityError(
                    “npm unexpectedly modified package.json: “
                    f”{manifest_path}”
                )

            self.validate_lockfile(
                project,
                manifest,
            )

            self.stats.lockfiles_generated += 1

            result_record = self.result_for(project)

            if result_record:
                result_record.lockfile_generated = True
                result_record.lockfile_validated = True

            self.add_finding(
                “info”,
                “LOCKFILE_GENERATED”,
                project,
                “package-lock.json generated and validated.”,
                lockfile,
            )

        except Exception:

            if had_lockfile:
                self.backups.restore(lockfile)

            elif (
                lockfile.exists()
                and not lockfile.is_symlink()
            ):
                lockfile.unlink()

            if (
                manifest_path.exists()
                and not manifest_path.is_symlink()
            ):
                if (
                    manifest_path.read_bytes()
                    != manifest_before
                ):
                    atomic_write(
                        manifest_path,
                        manifest_before,
                    )

            raise

    # -————————————————————————
    # 09.9 | PROJECT FILTERING
    # -————————————————————————

    def filter_projects(
        self,
        projects: list[Path],
    ) -> list[Path]:

        if not self.project_filter:
            return projects

        requested = (
            self.project_filter
            .strip()
            .replace(“\\”, “/“)
            .rstrip(“/“)
        )

        selected = [
            project
            for project in projects
            if (
                relative(project, self.root)
                == requested
                or relative(project, self.root).startswith(
                    requested + “/“
                )
                or project.name == requested
            )
        ]

        if not selected:
            raise IntegrityError(
                “No project matched “
                f”—project {self.project_filter!r}.”
            )

        return selected

    # -————————————————————————
    # 09.10 | MAIN PROJECT PROCESSING
    # -————————————————————————

    def process(self) -> None:

        projects, manifests = self.discover()

        if not projects:
            raise IntegrityError(
                “No eligible npm projects or package roots discovered.”
            )

        members, member_roots = (
            self.workspace_classification(manifests)
        )

        self.stats.workspace_members = len(members)

        independent = [
            project
            for project in projects
            if project not in members
        ]

        self.stats.independent_projects = len(
            independent
        )

        selected = self.filter_projects(projects)
        selected_set = set(selected)

        required_roots = {
            member_roots[project]
            for project in selected_set
            if project in member_roots
        }

        targets = [
            project
            for project in independent
            if (
                project in selected_set
                or project in required_roots
            )
        ]

        # -————————————————————
        # Workspace reporting
        # -————————————————————

        for member in members:

            result = self.result_for(member)

            if result:
                result.workspace_member = True
                result.status = “workspace-member”

            self.add_finding(
                “info”,
                “WORKSPACE_MEMBER”,
                member,
                “Managed by workspace root “
                f”{relative(member_roots[member], self.root)}; “
                “no independent lockfile will be generated.”,
            )

        # -————————————————————
        # Filtered project reporting
        # -————————————————————

        for project in projects:

            if (
                project not in targets
                and project not in members
            ):

                result = self.result_for(project)

                if result:
                    result.status = “filtered”

                self.stats.projects_skipped += 1

        # -————————————————————
        # Independent project processing
        # -————————————————————

        for project in targets:

            result_record = self.result_for(project)
            manifest = manifests[project]

            try:

                if self.repair_only:

                    if result_record:
                        result_record.status = “manifest-validated”

                else:

                    self.generate_lockfile(
                        project,
                        manifest,
                    )

                    if result_record:
                        result_record.status = (
                            “dry-run”
                            if self.dry_run
                            else “generated”
                        )

                self.stats.projects_processed += 1

            except Exception as exc:

                if result_record:
                    result_record.status = “failed”
                    result_record.error = str(exc)

                self.add_finding(
                    “error”,
                    “LOCKFILE_GENERATION_FAILED”,
                    project,
                    str(exc),
                    project / “package-lock.json”,
                )

        # -————————————————————
        # Related workflow inspection after failures
        # -————————————————————

        if self.errors():
            self.inspect_related_workflows()

    # -————————————————————————
    # 09.11 | RELATED WORKFLOW DIAGNOSTICS
    # -————————————————————————

    def inspect_related_workflows(self) -> None:

        if not self.workflow_inspection_enabled:
            self.workflow_diagnostics = [{
                “severity”: “info”,
                “source”: “Workflow inspector”,
                “message”: (
                    “Related workflow inspection disabled “
                    “by —no-workflow-inspection.”
                ),
            }]
            return

        try:

            self.workflow_diagnostics = (
                self.workflow_inspector.inspect()
            )

            self.stats.workflow_files_inspected = (
                self.workflow_inspector.workflow_files_inspected
            )

            self.stats.workflow_runs_inspected = (
                self.workflow_inspector.workflow_runs_inspected
            )

            self.stats.workflow_failures_detected = (
                self.workflow_inspector.workflow_failures_detected
            )

        except Exception as exc:

            LOGGER.exception(
                “Related workflow inspection failed.”
            )

            self.workflow_diagnostics.append({
                “severity”: “warning”,
                “source”: “Related workflow inspector”,
                “message”: str(exc),
            })

    # -————————————————————————
    # 09.12 | STATUS AND FINDING COUNTS
    # -————————————————————————

    def errors(self) -> int:
        return sum(
            item.severity == “error”
            for item in self.findings
        )

    def warnings(self) -> int:
        return sum(
            item.severity == “warning”
            for item in self.findings
        )

    def finalize_strict(self) -> None:

        if not self.strict:
            return

        for finding in self.findings:

            if finding.severity == “warning”:
                finding.severity = “error”
                finding.code = (
                    f”STRICT_{finding.code}”
                )

    # -————————————————————————
    # 09.13 | REPORT DATA
    # -————————————————————————

    def report_data(self) -> dict[str, Any]:

        return {
            “tool”: (
                “MedOrbits Repository Package “
                “& Lockfile Integrity Engine”
            ),
            “version”: VERSION,
            “timestamp”: datetime.now(
                timezone.utc
            ).isoformat(),
            “repository”: str(self.root),
            “status”: (
                “FAILED”
                if self.errors()
                else “PASSED”
            ),
            “toolchain”: {
                “node”: self.node_version,
                “npm”: self.npm_version,
            },
            “configuration”: {
                “strict”: self.strict,
                “dry_run”: self.dry_run,
                “repair_only”: self.repair_only,
                “create_missing”: self.create_missing,
                “project_filter”: self.project_filter,
                “workflow_inspection”: (
                    self.workflow_inspection_enabled
                ),
            },
            “statistics”: asdict(self.stats),
            “projects”: [
                asdict(item)
                for item in self.projects
            ],
            “findings”: [
                asdict(item)
                for item in self.findings
            ],
            “related_workflow_diagnostics”: (
                self.workflow_diagnostics
            ),
            “recovery”: {
                “backups_retained”: self.backups.count(),
                “created_manifests”: [
                    relative(path, self.root)
                    for path in self.created_paths
                ],
            },
        }

    # -————————————————————————
    # 09.14 | GITHUB STEP SUMMARY
    # -————————————————————————

    def github_summary(self) -> None:

        target = os.environ.get(
            “GITHUB_STEP_SUMMARY”
        )

        if not target:
            return

        summary_path = Path(target)

        if summary_path.is_symlink():
            LOGGER.warning(
                “Refusing symbolic-link GitHub summary path.”
            )
            return

        lines = [
            “# MedOrbits | Package & Lockfile Integrity”,
            “”,
            (
                f”**Result:** “
                f”{‘FAILED’ if self.errors() else ‘PASSED’}”
            ),
            “”,
            “| Metric | Result |”,
            “|:—|—:|”,
        ]

        for key, value in asdict(self.stats).items():
            lines.append(
                f”| {key.replace(‘_’, ‘ ‘).title()} “
                f”| **{value}** |”
            )

        lines.extend([
            “”,
            “## Findings”,
            “”,
        ])

        if not self.findings:
            lines.append(“No findings.”)

        else:

            lines.extend([
                “| Severity | Code | Project | Message |”,
                “|:—|:—|:—|:—|”,
            ])

            for item in self.findings[:200]:

                message = (
                    item.message
                    .replace(“|”, “\\|”)
                    .replace(“\n”, “ “)
                )

                lines.append(
                    f”| {item.severity} “
                    f”| `{item.code}` “
                    f”| `{item.project}` “
                    f”| {message} |”
                )

        lines.extend([
            “”,
            “## Related Workflow Diagnostics”,
            “”,
        ])

        if not self.workflow_diagnostics:
            lines.append(
                “No workflow diagnostics were collected.”
            )

        else:

            for item in self.workflow_diagnostics:

                message = (
                    str(item[“message”])
                    .replace(“|”, “\\|”)
                    .replace(“\n”, “ “)
                )

                lines.append(
                    f”- **{item[‘severity’].upper()}** “
                    f”`{item[‘source’]}` — {message}”
                )

        lines.extend([
            “”,
            “## Recovery”,
            “”,
            f”- Retained backups: **{self.backups.count()}**”,
            (
                “- Git operations: **Not performed** “
                “(no commit, push, publish or pull request).”
            ),
            “”,
        ])

        try:
            with summary_path.open(
                “a”,
                encoding=“utf-8”,
            ) as handle:
                handle.write(
                    “\n”.join(lines) + “\n”
                )

        except OSError as exc:
            LOGGER.warning(
                “Could not write GitHub summary: %s”,
                exc,
            )

    # -————————————————————————
    # 09.15 | GITHUB ANNOTATIONS
    # -————————————————————————

    def github_annotations(self) -> None:

        if (
            not self.github_annotations_enabled
            or not os.environ.get(“GITHUB_ACTIONS”)
        ):
            return

        for item in self.findings:

            if item.severity not in {
                “error”,
                “warning”,
            }:
                continue

            props = []

            if item.path:
                props.append(
                    f”file={item.path}”
                )

            props.append(
                f”title={item.code}”
            )

            message = (
                item.message
                .replace(“%”, “%25”)
                .replace(“\r”, “%0D”)
                .replace(“\n”, “%0A”)
                .replace(“:”, “%3A”)
                .replace(“,”, “%2C”)
            )

            print(
                f”::{item.severity} “
                f”{‘,’.join(props)}::{message}”,
                file=sys.stderr,
                flush=True,
            )

    # -————————————————————————
    # 09.16 | REPORT FILE GENERATION
    # -————————————————————————

    def write_reports(self) -> None:

        if not self.report_enabled:
            return

        directory = (
            self.root / self.report_dir
        )

        ensure_no_symlink_components(
            directory,
            self.root,
        )

        if not inside(directory, self.root):
            raise IntegrityError(
                “Report directory is unsafe.”
            )

        directory.mkdir(
            parents=True,
            exist_ok=True,
        )

        stamp = datetime.now(
            timezone.utc
        ).strftime(“%Y%m%dT%H%M%SZ”)

        data = self.report_data()

        json_text = (
            json.dumps(
                data,
                indent=2,
                ensure_ascii=False,
            )
            + “\n”
        )

        if len(json_text.encode(“utf-8”)) > MAX_REPORT_SIZE:
            raise IntegrityError(
                “JSON report exceeds maximum size.”
            )

        md = [
            “# MedOrbits | Package & Lockfile Report”,
            “”,
            f”- Version: `{VERSION}`”,
            f”- Timestamp: `{data[‘timestamp’]}`”,
            f”- Status: **{data[‘status’]}**”,
            (
                f”- Node.js: `{self.node_version}` “
                f”| npm: `{self.npm_version}`”
            ),
            “”,
            “## Project summary”,
            “”,
            “| Project | Package | Status | Manifest | Lockfile |”,
            “|:—|:—|:—|:—|:—|”,
        ]

        for item in self.projects:

            md.append(
                f”| `{item.path}` “
                f”| `{item.name or ‘unknown’}` “
                f”| {item.status} “
                f”| {‘created’ if item.manifest_created else ‘checked’} “
                f”| {‘validated’ if item.lockfile_validated else ‘not generated’} |”
            )

        md.extend([
            “”,
            “## Findings”,
            “”,
        ])

        for item in self.findings:

            message = (
                item.message
                .replace(“\n”, “ “)
                .replace(“|”, “\\|”)
            )

            md.append(
                f”- **{item.severity.upper()} · “
                f”{item.code}** — `{item.project}`: “
                f”{message}”
            )

        md.extend([
            “”,
            “## Related workflow diagnostics”,
            “”,
        ])

        for item in self.workflow_diagnostics:

            message = (
                str(item[“message”])
                .replace(“\n”, “ “)
                .replace(“|”, “\\|”)
            )

            md.append(
                f”- **{item[‘severity’].upper()}** “
                f”`{item[‘source’]}` — {message}”
            )

        md.extend([
            “”,
            “## Recovery”,
            “”,
            f”- Backups retained: {self.backups.count()}”,
            “- Git operations: not performed.”,
            “”,
        ])

        for suffix, content in (
            (“json”, json_text),
            (“md”, “\n”.join(md) + “\n”),
        ):

            path = (
                directory
                / f”package-lock-report-{stamp}.{suffix}”
            )

            if path.exists() or path.is_symlink():
                raise IntegrityError(
                    f”Refusing to overwrite report: {path}”
                )

            fd, temporary_name = tempfile.mkstemp(
                prefix=f”.{path.name}.”,
                dir=directory,
            )

            temporary = Path(temporary_name)

            try:

                with os.fdopen(
                    fd,
                    “w”,
                    encoding=“utf-8”,
                ) as handle:

                    handle.write(content)
                    handle.flush()
                    os.fsync(handle.fileno())

                # Hard-link creation avoids replacing an existing report.
                os.link(
                    temporary,
                    path,
                )

            finally:
                temporary.unlink(missing_ok=True)

    # -————————————————————————
    # 09.17 | ROLLBACK
    # -————————————————————————

    def rollback_created_manifests(self) -> None:
        “””
        Restore every pre-existing file modified during this run.

        Newly created manifests are removed only when they were created
        by this run. Recovery backups are deliberately retained.
        “””

        for original in reversed(
            list(self.backups.backups)
        ):

            try:
                self.backups.restore(original)

            except Exception as exc:
                LOGGER.error(
                    “Could not restore %s: %s”,
                    original,
                    exc,
                )

        for path in reversed(
            self.created_paths
        ):

            try:

                if (
                    path.is_file()
                    and not path.is_symlink()
                ):
                    path.unlink()

            except OSError as exc:
                LOGGER.error(
                    “Could not remove newly created “
                    “manifest %s: %s”,
                    path,
                    exc,
                )

    # -————————————————————————
    # 09.18 | MAIN RUNNER
    # -————————————————————————

    def run(self) -> bool:

        if (
            not self.root.is_dir()
            or self.root.is_symlink()
        ):
            raise IntegrityError(
                f”Invalid repository root: {self.root}”
            )

        self.node_version, self.npm_version = (
            check_tool_versions(self.root)
        )

        self.process()

        self.finalize_strict()

        self.findings.sort(
            key=lambda finding: (
                finding.project,
                finding.path or “”,
                finding.severity,
                finding.code,
            )
        )

        self.github_annotations()
        self.github_summary()

        return self.errors() == 0

    # -————————————————————————
    # 09.19 | CONSOLE REPORT
    # -————————————————————————

    def print_report(
        self,
        *,
        json_output: bool = False,
        quiet: bool = False,
    ) -> None:

        data = self.report_data()

        if json_output:

            print(
                json.dumps(
                    data,
                    indent=2,
                    ensure_ascii=False,
                )
            )

            return

        if quiet:

            print(
                f”{data[‘status’]}: “
                f”{self.stats.projects_processed} processed, “
                f”{self.stats.manifests_created} manifests created, “
                f”{self.stats.lockfiles_generated} lockfiles generated, “
                f”{self.errors()} errors.”
            )

            return

        print(
            “\n╭──────────────────────────────────────────────────────────╮”
        )

        print(
            “│       MEDORBITS · PACKAGE & LOCKFILE INTEGRITY            │”
        )

        print(
            “╰──────────────────────────────────────────────────────────╯”
        )

        print(f” Version       : {VERSION}”)

        print(
            f” Node.js / npm : “
            f”{self.node_version} / {self.npm_version}”
        )

        print(
            f” Projects      : “
            f”{self.stats.projects_discovered}”
        )

        print(
            f” Manifests     : “
            f”{self.stats.manifests_created} created · “
            f”{self.stats.manifests_repaired} repaired · “
            f”{self.stats.manifests_validated} validated”
        )

        print(
            f” Lockfiles     : “
            f”{self.stats.lockfiles_generated} generated · “
            f”{self.stats.lockfiles_validated} validated”
        )

        print(
            f” Workspaces    : “
            f”{self.stats.workspace_members} members”
        )

        print(
            f” Findings      : “
            f”{self.errors()} errors · “
            f”{self.warnings()} warnings”
        )

        print(
            f” Backups       : “
            f”{self.backups.count()} retained”
        )

        print(“─” * 60)

        for item in self.findings:

            print(
                f” {item.severity.upper():7} “
                f”{item.code}: {item.project}”
            )

            print(
                f”          {item.message}”
            )

        if self.workflow_diagnostics:

            print(
                “\n RELATED WORKFLOW DIAGNOSTICS”
            )

            print(“─” * 60)

            for item in self.workflow_diagnostics:

                print(
                    f” {item[‘severity’].upper():7} “
                    f”{item[‘source’]}”
                )

                print(
                    f”          {item[‘message’]}”
                )

        print(“─” * 60)

        print(
            f” RESULT: “
            f”{‘FAILED’ if self.errors() else ‘PASSED’}”
        )

        print(
            “ No Git commit, push, publish or pull request is performed.”
        )


# =============================================================================
# 10 | COMMAND-LINE INTERFACE
# =============================================================================

def parse_args() -> argparse.Namespace:

    parser = argparse.ArgumentParser(
        description=(
            “MedOrbits repository package manifest “
            “and npm lockfile integrity engine.”
        ),
        formatter_class=(
            argparse.ArgumentDefaultsHelpFormatter
        ),
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=ROOT,
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—project”,
        help=“Filter by repository-relative project path.”,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Inspect and report without modifying manifests or lockfiles.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Treat warnings as errors.”,
    )

    parser.add_argument(
        “—no-repair”,
        action=“store_true”,
        help=“Disable safe BOM and trailing-comma repairs.”,
    )

    parser.add_argument(
        “—no-create-missing”,
        action=“store_true”,
        help=“Do not create missing or empty package.json files.”,
    )

    parser.add_argument(
        “—repair-only”,
        action=“store_true”,
        help=(
            “Create/repair and validate manifests “
            “without generating lockfiles.”
        ),
    )

    parser.add_argument(
        “—json”,
        action=“store_true”,
        help=“Print machine-readable JSON report.”,
    )

    parser.add_argument(
        “—verbose”,
        action=“store_true”,
        help=“Enable detailed logging.”,
    )

    parser.add_argument(
        “—quiet”,
        action=“store_true”,
        help=“Print only a concise result.”,
    )

    parser.add_argument(
        “—no-report”,
        action=“store_true”,
        help=“Do not create JSON or Markdown report files.”,
    )

    parser.add_argument(
        “—report-dir”,
        type=Path,
        default=DEFAULT_REPORT_DIRECTORY,
        help=“Repository-relative report directory.”,
    )

    parser.add_argument(
        “—backup-dir”,
        type=Path,
        default=DEFAULT_BACKUP_DIRECTORY,
        help=“Repository-relative backup directory.”,
    )

    parser.add_argument(
        “—no-github-annotations”,
        action=“store_true”,
        help=“Disable GitHub Actions annotations.”,
    )

    parser.add_argument(
        “—no-workflow-inspection”,
        action=“store_true”,
        help=(
            “Disable related workflow definition and “
            “workflow-run inspection after failures.”
        ),
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits {VERSION}”,
    )

    args = parser.parse_args()

    if args.quiet and args.verbose:
        parser.error(
            “—quiet and —verbose cannot be combined.”
        )

    if args.json and args.quiet:
        parser.error(
            “—json and —quiet cannot be combined.”
        )

    if args.dry_run and args.repair_only:
        parser.error(
            “—dry-run and —repair-only cannot be combined.”
        )

    for label, value in (
        (“—report-dir”, args.report_dir),
        (“—backup-dir”, args.backup_dir),
    ):

        if (
            value.is_absolute()
            or “..” in value.parts
            or not value.parts
        ):
            parser.error(
                f”{label} must be a safe “
                “repository-relative directory.”
            )

    if args.report_dir == args.backup_dir:
        parser.error(
            “—report-dir and —backup-dir must be different.”
        )

    return args


# =============================================================================
# 11 | APPLICATION ENTRY POINT
# =============================================================================

def main() -> int:

    args = parse_args()

    logging.basicConfig(
        level=(
            logging.DEBUG
            if args.verbose
            else logging.INFO
        ),
        format=“%(levelname)s: %(message)s”,
        stream=sys.stderr,
    )

    requested_root = args.root.expanduser().absolute()

    if requested_root.is_symlink():
        log(
            “ERROR: Repository root must not be a symbolic link.”
        )
        return 2

    root = requested_root.resolve()

    if not root.is_dir():
        log(
            f”ERROR: Invalid repository root: {root}”
        )
        return 2

    args.root = root

    generator = RepositoryLockfileGenerator(
        args
    )

    try:

        passed = generator.run()

        generator.print_report(
            json_output=args.json,
            quiet=args.quiet,
        )

        generator.write_reports()

        if passed:

            if not args.dry_run:
                generator.backups.cleanup_successful()

            log(
                “Validation and generation completed.”
            )

            return 0

        # Restore previous files and remove only manifests
        # created by this failed execution.
        generator.rollback_created_manifests()

        log(
            “Failures detected. Recovery backups have been retained.”
        )

        return 1

    except KeyboardInterrupt:

        generator.rollback_created_manifests()

        log(
            “Interrupted; recovery backups retained.”
        )

        return 130

    except IntegrityError as exc:

        generator.rollback_created_manifests()

        log(
            f”ERROR: {exc}”
        )

        return 2

    except Exception:

        generator.rollback_created_manifests()

        LOGGER.exception(
            “Unexpected integrity-engine failure.”
        )

        return 2


if __name__ == “__main__”:
    raise SystemExit(main())