#!/usr/bin/env python3
# =============================================================================
# MedOrbits - Advanced Repository Lockfile Generator
# File: .github/scripts/generate-lockfiles.py
# Version: 3.1.0
#
# Purpose:
#   - Discover npm projects recursively.
#   - Detect npm workspace roots and members.
#   - Generate lockfiles only for independent projects and workspace roots.
#   - Validate Node.js, npm, package.json and package-lock.json.
#   - Repair only UTF-8 BOM and JSON trailing commas.
#   - Back up manifests and existing lockfiles before modification.
#   - Restore lockfiles if generation or validation fails.
#   - Disable npm lifecycle scripts and nonessential npm network activity.
#   - Support dry-run, strict, repair-only and project filtering.
#   - Generate JSON and Markdown reports.
#   - Support GitHub Actions annotations and step summaries.
#   - Never commit, push or create pull requests.
#
# Requirements:
#   Python >= 3.10
#   Node.js >= 22.13.0
#   npm >= 10.8.0
#
# Exit codes:
#   0 = Successful
#   1 = Validation or generation failure
#   2 = Configuration or environment failure
#   130 = Interrupted
# =============================================================================

from __future__ import annotations

import argparse
import fnmatch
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


VERSION = "3.1.0"

LOGGER = logging.getLogger("medorbits.generate_lockfiles")

ROOT = Path(__file__).resolve().parents[2]

NODE_MINIMUM = (22, 13, 0)
NPM_MINIMUM = (10, 8, 0)

COMMAND_TIMEOUT = 900
MAX_MANIFEST_SIZE = 5 * 1024 * 1024
MAX_LOCKFILE_SIZE = 100 * 1024 * 1024
MAX_REPORT_SIZE = 10 * 1024 * 1024

LOCKFILE_VERSIONS = {2, 3}

IGNORED_DIRECTORIES = {
    ".git",
    ".hg",
    ".svn",
    ".venv",
    "venv",
    "node_modules",
    "__pycache__",
    ".next",
    ".nuxt",
    ".output",
    ".turbo",
    ".cache",
    ".parcel-cache",
    ".pytest_cache",
    ".mypy_cache",
    "coverage",
    "dist",
    "build",
    "out",
    "vendor",
    "bower_components",
    ".vercel",
    ".netlify",
    ".github-backups",
}

DEFAULT_REPORT_DIRECTORY = Path(
    ".github/reports/lockfile-generation"
)

DEFAULT_BACKUP_DIRECTORY = Path(
    ".github/backups/lockfile-generation"
)

SEMVER_PATTERN = re.compile(
    r"^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)"
    r"(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$"
)

PACKAGE_NAME_PATTERN = re.compile(
    r"^(?:@[a-z0-9._-]+/)?[a-z0-9._-]+$"
)


# =============================================================================
# Exceptions and data structures
# =============================================================================

class LockfileError(Exception):
    pass


@dataclass
class Finding:
    severity: str
    code: str
    project: str
    message: str
    path: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class ProjectResult:
    path: str
    name: str = ""
    version: str | None = None
    status: str = "pending"
    workspace_member: bool = False
    manifest_repaired: bool = False
    lockfile_generated: bool = False
    lockfile_validated: bool = False
    lockfile_existed: bool = False
    error: str | None = None


@dataclass
class Statistics:
    projects_discovered: int = 0
    independent_projects: int = 0
    workspace_members: int = 0
    projects_processed: int = 0
    projects_skipped: int = 0
    manifests_validated: int = 0
    manifests_repaired: int = 0
    lockfiles_generated: int = 0
    lockfiles_validated: int = 0
    backups_created: int = 0
    npm_commands_executed: int = 0


# =============================================================================
# General utilities
# =============================================================================

def log(message: str) -> None:
    print(f"[MedOrbits] {message}", file=sys.stderr, flush=True)


def sha256_bytes(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


def relative(path: Path, root: Path = ROOT) -> str:
    try:
        return path.resolve(strict=False).relative_to(
            root.resolve()
        ).as_posix()
    except (ValueError, OSError, RuntimeError):
        return str(path)


def is_inside_root(path: Path, root: Path = ROOT) -> bool:
    try:
        path.resolve(strict=False).relative_to(root.resolve())
        return True
    except (ValueError, OSError, RuntimeError):
        return False


def version_tuple(value: str) -> tuple[int, int, int]:
    match = re.search(
        r"(?<!\d)v?(\d+)\.(\d+)\.(\d+)",
        value.strip(),
    )

    if not match:
        raise LockfileError(
            f"Cannot parse version from command output: {value!r}"
        )

    return tuple(int(part) for part in match.groups())


def reject_symlink(path: Path, description: str) -> None:
    if path.is_symlink():
        raise LockfileError(
            f"Refusing symbolic link for {description}: {path}"
        )

    if path.exists() and not path.is_file():
        raise LockfileError(
            f"{description} is not a regular file: {path}"
        )


def validate_project_path(project: Path, root: Path) -> None:
    if not is_inside_root(project, root):
        raise LockfileError(
            f"Project resolves outside repository: {project}"
        )

    if project.is_symlink():
        raise LockfileError(
            f"Project directory is a symbolic link: {project}"
        )

    if not project.is_dir():
        raise LockfileError(
            f"Project directory does not exist: {project}"
        )


def validate_relative_directory(value: Path, label: str) -> None:
    if value.is_absolute():
        raise LockfileError(
            f"{label} must be repository-relative."
        )

    if ".." in value.parts:
        raise LockfileError(
            f"{label} cannot contain parent-directory traversal."
        )

    if not value.parts:
        raise LockfileError(
            f"{label} cannot be empty."
        )


def run_command(
    command: list[str],
    cwd: Path,
    env: dict[str, str] | None = None,
    timeout: int = COMMAND_TIMEOUT,
) -> subprocess.CompletedProcess[str]:
    LOGGER.info(
        "Running in %s: %s",
        relative(cwd),
        " ".join(command),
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

    except subprocess.TimeoutExpired as error:
        raise LockfileError(
            f"Command timed out after {timeout} seconds: "
            f"{' '.join(command)}"
        ) from error

    except OSError as error:
        raise LockfileError(
            f"Unable to execute {' '.join(command)}: {error}"
        ) from error


# =============================================================================
# Toolchain validation
# =============================================================================

def check_tool_versions(root: Path) -> tuple[str, str]:
    if shutil.which("node") is None:
        raise LockfileError(
            "Node.js is not installed or not available in PATH."
        )

    if shutil.which("npm") is None:
        raise LockfileError(
            "npm is not installed or not available in PATH."
        )

    node = run_command(
        ["node", "--version"],
        root,
    )

    npm = run_command(
        ["npm", "--version"],
        root,
    )

    if node.returncode != 0:
        raise LockfileError(
            f"Unable to determine Node.js version: {node.stdout.strip()}"
        )

    if npm.returncode != 0:
        raise LockfileError(
            f"Unable to determine npm version: {npm.stdout.strip()}"
        )

    node_version = version_tuple(node.stdout)
    npm_version = version_tuple(npm.stdout)

    log(f"Node.js: {node.stdout.strip()}")
    log(f"npm: {npm.stdout.strip()}")

    if node_version < NODE_MINIMUM:
        raise LockfileError(
            "Node.js 22.13.0 or newer is required."
        )

    if npm_version < NPM_MINIMUM:
        raise LockfileError(
            "npm 10.8.0 or newer is required."
        )

    return node.stdout.strip(), npm.stdout.strip()


# =============================================================================
# Safe JSON repair and parsing
# =============================================================================

def remove_json_trailing_commas(content: str) -> str:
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
            elif char == "\\":
                escaped = True
            elif char == '"':
                in_string = False

            index += 1
            continue

        if char == '"':
            in_string = True
            output.append(char)
            index += 1
            continue

        if char == ",":
            lookahead = index + 1

            while (
                lookahead < len(content)
                and content[lookahead].isspace()
            ):
                lookahead += 1

            if (
                lookahead < len(content)
                and content[lookahead] in "}]"
            ):
                index += 1
                continue

        output.append(char)
        index += 1

    return "".join(output)


def parse_json_bytes(
    raw: bytes,
    path: Path,
) -> tuple[dict[str, Any], bool, list[str]]:
    repairs: list[str] = []

    try:
        content = raw.decode("utf-8")
    except UnicodeDecodeError as error:
        raise LockfileError(
            f"Manifest is not valid UTF-8: {path}: {error}"
        ) from error

    if content.startswith("\ufeff"):
        content = content[1:]
        repairs.append("Removed UTF-8 BOM")

    try:
        data = json.loads(content)

    except json.JSONDecodeError as original_error:
        repaired = remove_json_trailing_commas(content)

        if repaired == content:
            raise LockfileError(
                f"Invalid JSON in {path}: {original_error}"
            ) from original_error

        try:
            data = json.loads(repaired)
            content = repaired
            repairs.append("Removed trailing commas")

        except json.JSONDecodeError as repaired_error:
            raise LockfileError(
                f"Invalid JSON in {path}: {repaired_error}. "
                "Automatic repair was not safe; manual correction is required."
            ) from repaired_error

    if not isinstance(data, dict):
        raise LockfileError(
            f"JSON document must contain an object: {path}"
        )

    return data, bool(repairs), repairs


def atomic_write_bytes(path: Path, content: bytes) -> None:
    if path.is_symlink():
        raise LockfileError(
            f"Refusing to write through symbolic link: {path}"
        )

    if not path.parent.is_dir():
        raise LockfileError(
            f"Parent directory does not exist: {path.parent}"
        )

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{path.name}.",
        suffix=".tmp",
        dir=path.parent,
    )

    temporary = Path(temporary_name)

    try:
        with os.fdopen(descriptor, "wb") as handle:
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


def validate_manifest_structure(
    manifest: dict[str, Any],
    path: Path,
) -> None:
    name = manifest.get("name")

    if not isinstance(name, str) or not name.strip():
        raise LockfileError(
            f"Missing or invalid package name in {path}"
        )

    if not PACKAGE_NAME_PATTERN.fullmatch(name):
        raise LockfileError(
            f"Invalid npm package name {name!r} in {path}"
        )

    version = manifest.get("version")

    if version is not None:
        if not isinstance(version, str) or not SEMVER_PATTERN.fullmatch(version):
            raise LockfileError(
                f"Package version is not valid semantic version syntax: "
                f"{version!r} in {path}"
            )

    object_fields = (
        "dependencies",
        "devDependencies",
        "optionalDependencies",
        "peerDependencies",
        "overrides",
        "scripts",
        "engines",
    )

    for field_name in object_fields:
        value = manifest.get(field_name)

        if value is not None and not isinstance(value, dict):
            raise LockfileError(
                f"package.json field {field_name!r} must be an object: {path}"
            )

    workspaces = manifest.get("workspaces")

    if workspaces is not None:
        if isinstance(workspaces, list):
            workspace_items = workspaces
        elif isinstance(workspaces, dict):
            workspace_items = workspaces.get("packages", [])
        else:
            raise LockfileError(
                f"package.json workspaces must be an array or object: {path}"
            )

        if not isinstance(workspace_items, list):
            raise LockfileError(
                f"Workspace packages must be an array: {path}"
            )

        if not all(
            isinstance(item, str) and item.strip()
            for item in workspace_items
        ):
            raise LockfileError(
                f"Invalid workspace pattern in {path}"
            )

    dependency_fields = (
        "dependencies",
        "devDependencies",
        "optionalDependencies",
        "peerDependencies",
    )

    for field_name in dependency_fields:
        dependencies = manifest.get(field_name, {})

        if not isinstance(dependencies, dict):
            continue

        for dependency_name, dependency_version in dependencies.items():
            if (
                not isinstance(dependency_name, str)
                or not dependency_name.strip()
            ):
                raise LockfileError(
                    f"Invalid dependency name in {path}: {dependency_name!r}"
                )

            if (
                not isinstance(dependency_version, str)
                or not dependency_version.strip()
            ):
                raise LockfileError(
                    f"Invalid dependency version for {dependency_name!r} "
                    f"in {path}"
                )

    scripts = manifest.get("scripts", {})

    if isinstance(scripts, dict):
        for script_name, script_command in scripts.items():
            if not isinstance(script_name, str):
                raise LockfileError(
                    f"Invalid script name in {path}: {script_name!r}"
                )

            if not isinstance(script_command, str):
                raise LockfileError(
                    f"Script {script_name!r} must have a string command in {path}"
                )


def load_manifest(
    project: Path,
    *,
    repair: bool,
    dry_run: bool,
    backup_manager: BackupManager,
    validator: RepositoryLockfileGenerator,
) -> dict[str, Any]:
    manifest_path = project / "package.json"

    reject_symlink(manifest_path, "package.json")

    if not is_inside_root(manifest_path, validator.root):
        raise LockfileError(
            f"Manifest resolves outside repository: {manifest_path}"
        )

    if not manifest_path.is_file():
        raise LockfileError(
            f"package.json is missing: {manifest_path}"
        )

    if manifest_path.stat().st_size > MAX_MANIFEST_SIZE:
        raise LockfileError(
            f"package.json exceeds the size limit: {manifest_path}"
        )

    original = manifest_path.read_bytes()

    data, changed, repairs = parse_json_bytes(
        original,
        manifest_path,
    )

    if changed:
        if not repair:
            raise LockfileError(
                f"Repairable package.json formatting issue found in "
                f"{manifest_path}; run without --no-repair."
            )

        validator.add_finding(
            "warning",
            "PACKAGE_JSON_REPAIR_REQUIRED",
            project,
            "; ".join(repairs),
            manifest_path,
        )

        if dry_run:
            log(
                f"DRY RUN: Would repair {relative(manifest_path, validator.root)}: "
                + "; ".join(repairs)
            )

        else:
            backup_manager.backup(manifest_path)

            repaired_content = (
                json.dumps(
                    data,
                    indent=2,
                    ensure_ascii=False,
                )
                + "\n"
            ).encode("utf-8")

            atomic_write_bytes(
                manifest_path,
                repaired_content,
            )

            validator.stats.manifests_repaired += 1

            result = validator.get_project_result(project)

            if result:
                result.manifest_repaired = True

            log(
                f"Repaired {relative(manifest_path, validator.root)}: "
                + "; ".join(repairs)
            )

    validate_manifest_structure(data, manifest_path)

    validator.stats.manifests_validated += 1

    return data


# =============================================================================
# Backup and recovery
# =============================================================================

class BackupManager:
    def __init__(
        self,
        root: Path,
        backup_directory: Path,
    ) -> None:
        self.root = root.resolve()
        self.backup_directory = (
            self.root / backup_directory
        )

        self.backups: dict[Path, Path] = {}

    def backup(self, path: Path) -> Path:
        path = path.resolve(strict=True)

        if not is_inside_root(path, self.root):
            raise LockfileError(
                f"Backup source resolves outside repository: {path}"
            )

        reject_symlink(path, "backup source")

        if not path.is_file():
            raise LockfileError(
                f"Cannot back up missing file: {path}"
            )

        if path in self.backups:
            return self.backups[path]

        self.backup_directory.mkdir(
            parents=True,
            exist_ok=True,
        )

        if self.backup_directory.is_symlink():
            raise LockfileError(
                "Backup directory must not be a symbolic link."
            )

        if not is_inside_root(self.backup_directory, self.root):
            raise LockfileError(
                "Backup directory resolves outside repository."
            )

        relative_path = path.relative_to(self.root)
        safe_name = "__".join(relative_path.parts)

        descriptor, backup_name = tempfile.mkstemp(
            prefix=f"{safe_name}.",
            suffix=".backup",
            dir=self.backup_directory,
        )

        backup_path = Path(backup_name)

        try:
            with os.fdopen(descriptor, "wb") as target:
                with path.open("rb") as source:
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

        LOGGER.info(
            "Backup created: %s",
            relative(backup_path, self.root),
        )

        return backup_path

    def restore(self, original: Path) -> None:
        original = original.resolve(strict=False)
        backup = self.backups.get(original)

        if backup is None or not backup.is_file():
            raise LockfileError(
                f"Recovery backup is unavailable for {original}"
            )

        if original.is_symlink():
            raise LockfileError(
                f"Refusing to restore through symbolic link: {original}"
            )

        atomic_write_bytes(
            original,
            backup.read_bytes(),
        )

        log(
            f"Restored: {relative(original, self.root)}"
        )

    def discard(self, original: Path) -> None:
        original = original.resolve(strict=False)
        backup = self.backups.pop(original, None)

        if backup is not None:
            backup.unlink(missing_ok=True)

    def cleanup_successful(self) -> None:
        for backup in list(self.backups.values()):
            backup.unlink(missing_ok=True)

        self.backups.clear()

    def count(self) -> int:
        return len(self.backups)


# =============================================================================
# Project discovery and workspace detection
# =============================================================================

def discover_package_manifests(root: Path) -> list[Path]:
    manifests: list[Path] = []

    for current, directories, filenames in os.walk(
        root,
        followlinks=False,
    ):
        current_path = Path(current)

        directories[:] = sorted(
            name
            for name in directories
            if name not in IGNORED_DIRECTORIES
            and not (current_path / name).is_symlink()
        )

        if "package.json" not in filenames:
            continue

        manifest = current_path / "package.json"

        if manifest.is_symlink():
            raise LockfileError(
                f"Symbolic-link package.json discovered: {manifest}"
            )

        if not is_inside_root(manifest, root):
            raise LockfileError(
                f"package.json resolves outside repository: {manifest}"
            )

        manifests.append(manifest)

    return sorted(
        manifests,
        key=lambda item: relative(item, root),
    )


def workspace_patterns(
    manifest: dict[str, Any],
) -> list[str]:
    workspaces = manifest.get("workspaces", [])

    if isinstance(workspaces, dict):
        workspaces = workspaces.get("packages", [])

    if not isinstance(workspaces, list):
        return []

    return [
        item.strip().replace("\\", "/")
        for item in workspaces
        if isinstance(item, str) and item.strip()
    ]


def is_workspace_member(
    project: Path,
    workspace_roots: list[tuple[Path, list[str]]],
) -> bool:
    resolved_project = project.resolve()

    for workspace_root, patterns in workspace_roots:
        resolved_root = workspace_root.resolve()

        if resolved_project == resolved_root:
            continue

        try:
            relative_path = (
                resolved_project
                .relative_to(resolved_root)
                .as_posix()
            )
        except ValueError:
            continue

        for pattern in patterns:
            normalized = pattern.rstrip("/")

            if not normalized:
                continue

            if fnmatch.fnmatchcase(relative_path, normalized):
                return True

            if fnmatch.fnmatchcase(
                relative_path,
                normalized + "/**",
            ):
                return True

    return False


def find_workspace_root(
    project: Path,
    workspace_roots: list[tuple[Path, list[str]]],
) -> Path | None:
    candidates: list[Path] = []

    resolved_project = project.resolve()

    for workspace_root, patterns in workspace_roots:
        resolved_root = workspace_root.resolve()

        if resolved_project == resolved_root:
            continue

        try:
            relative_path = (
                resolved_project
                .relative_to(resolved_root)
                .as_posix()
            )
        except ValueError:
            continue

        if any(
            fnmatch.fnmatchcase(relative_path, pattern.rstrip("/"))
            or fnmatch.fnmatchcase(
                relative_path,
                pattern.rstrip("/") + "/**",
            )
            for pattern in patterns
        ):
            candidates.append(workspace_root)

    if not candidates:
        return None

    return max(
        candidates,
        key=lambda item: len(item.resolve().parts),
    )


# =============================================================================
# Lockfile validation
# =============================================================================

def validate_lockfile(
    project: Path,
    manifest: dict[str, Any],
    root: Path,
) -> dict[str, Any]:
    lockfile = project / "package-lock.json"

    reject_symlink(lockfile, "package-lock.json")

    if not lockfile.is_file():
        raise LockfileError(
            f"Generated lockfile is missing: {lockfile}"
        )

    if not is_inside_root(lockfile, root):
        raise LockfileError(
            f"Lockfile resolves outside repository: {lockfile}"
        )

    if lockfile.stat().st_size > MAX_LOCKFILE_SIZE:
        raise LockfileError(
            f"Lockfile exceeds the size limit: {lockfile}"
        )

    try:
        raw = lockfile.read_bytes()

        if raw.startswith(b"\xef\xbb\xbf"):
            raise LockfileError(
                f"Generated lockfile contains a UTF-8 BOM: {lockfile}"
            )

        lock = json.loads(raw.decode("utf-8"))

    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as error:
        raise LockfileError(
            f"Invalid generated lockfile {lockfile}: {error}"
        ) from error

    if not isinstance(lock, dict):
        raise LockfileError(
            f"Lockfile must contain a JSON object: {lockfile}"
        )

    lock_version = lock.get("lockfileVersion")

    if (
        isinstance(lock_version, bool)
        or not isinstance(lock_version, int)
        or lock_version not in LOCKFILE_VERSIONS
    ):
        raise LockfileError(
            f"Unsupported lockfileVersion in {lockfile}: "
            f"{lock_version!r}"
        )

    if lock_version != 3:
        LOGGER.warning(
            "%s uses lockfileVersion %s; npm 10 normally generates v3.",
            relative(lockfile, root),
            lock_version,
        )

    packages = lock.get("packages")

    if not isinstance(packages, dict):
        raise LockfileError(
            f"Missing or invalid packages object in {lockfile}"
        )

    root_package = packages.get("")

    if not isinstance(root_package, dict):
        raise LockfileError(
            f"Missing root package metadata in {lockfile}"
        )

    expected_name = manifest.get("name")
    actual_name = root_package.get("name")

    if actual_name != expected_name:
        raise LockfileError(
            f"Package name mismatch in {lockfile}: "
            f"expected {expected_name!r}, got {actual_name!r}"
        )

    expected_version = manifest.get("version")
    actual_version = root_package.get("version")

    if actual_version != expected_version:
        raise LockfileError(
            f"Package version mismatch in {lockfile}: "
            f"expected {expected_version!r}, got {actual_version!r}"
        )

    for package_path, package_data in packages.items():
        if not isinstance(package_path, str):
            raise LockfileError(
                f"Invalid package path in lockfile: {lockfile}"
            )

        if not isinstance(package_data, dict):
            raise LockfileError(
                f"Invalid package metadata for {package_path!r} "
                f"in {lockfile}"
            )

        normalized = PurePosixPath(package_path)

        if (
            package_path.startswith("/")
            or "\\" in package_path
            or ".." in normalized.parts
        ):
            raise LockfileError(
                f"Unsafe package path in lockfile: {package_path!r}"
            )

    dependencies = lock.get("dependencies")

    if dependencies is not None and not isinstance(dependencies, dict):
        raise LockfileError(
            f"Invalid legacy dependencies section in {lockfile}"
        )

    log(f"Validated: {relative(lockfile, root)}")

    return lock


# =============================================================================
# npm generation
# =============================================================================

def npm_environment() -> dict[str, str]:
    env = os.environ.copy()

    env.update({
        "CI": "true",
        "NPM_CONFIG_IGNORE_SCRIPTS": "true",
        "NPM_CONFIG_AUDIT": "false",
        "NPM_CONFIG_FUND": "false",
        "NPM_CONFIG_UPDATE_NOTIFIER": "false",
        "NPM_CONFIG_PROGRESS": "false",
        "NPM_CONFIG_COLOR": "false",
        "NPM_CONFIG_PACKAGE_LOCK": "true",
    })

    return env


def generate_one_lockfile(
    project: Path,
    manifest: dict[str, Any],
    *,
    dry_run: bool,
    backup_manager: BackupManager,
    validator: RepositoryLockfileGenerator,
) -> None:
    manifest_path = project / "package.json"
    lockfile = project / "package-lock.json"

    reject_symlink(manifest_path, "package.json")
    reject_symlink(lockfile, "package-lock.json")

    if not manifest_path.is_file():
        raise LockfileError(
            f"package.json is missing: {manifest_path}"
        )

    original_manifest = manifest_path.read_bytes()
    original_manifest_hash = sha256_bytes(original_manifest)

    original_lockfile_exists = lockfile.exists()

    if original_lockfile_exists and not dry_run:
        backup_manager.backup(lockfile)

    if dry_run:
        log(
            f"DRY RUN: Would generate lockfile in "
            f"{relative(project, validator.root)}"
        )
        return

    command = [
        "npm",
        "install",
        "--package-lock-only",
        "--ignore-scripts",
        "--no-audit",
        "--no-fund",
        "--no-progress",
        "--no-update-notifier",
    ]

    try:
        result = run_command(
            command,
            project,
            env=npm_environment(),
        )

        validator.stats.npm_commands_executed += 1

        if result.stdout:
            LOGGER.info(
                "npm output for %s:\n%s",
                relative(project, validator.root),
                result.stdout.rstrip(),
            )

        if result.returncode != 0:
            raise LockfileError(
                f"npm lockfile generation failed in "
                f"{relative(project, validator.root)} "
                f"(exit code {result.returncode})."
            )

        reject_symlink(manifest_path, "package.json")
        reject_symlink(lockfile, "package-lock.json")

        if not manifest_path.is_file():
            raise LockfileError(
                f"package.json disappeared during generation: {manifest_path}"
            )

        current_manifest = manifest_path.read_bytes()

        if sha256_bytes(current_manifest) != original_manifest_hash:
            raise LockfileError(
                f"npm modified package.json unexpectedly: {manifest_path}"
            )

        validate_lockfile(
            project,
            manifest,
            validator.root,
        )

        validator.stats.lockfiles_generated += 1
        validator.stats.lockfiles_validated += 1

        log(
            f"SUCCESS: {relative(lockfile, validator.root)}"
        )

    except Exception as generation_error:
        restoration_errors: list[str] = []

        try:
            if original_lockfile_exists:
                backup_manager.restore(lockfile)

            elif lockfile.is_symlink():
                restoration_errors.append(
                    "Generated lockfile became a symbolic link; "
                    "automatic removal was refused."
                )

            elif lockfile.exists():
                lockfile.unlink()

        except Exception as restore_error:
            restoration_errors.append(
                f"Lockfile restoration failed: {restore_error}"
            )

        try:
            if manifest_path.is_symlink():
                restoration_errors.append(
                    "package.json became a symbolic link; "
                    "automatic restoration was refused."
                )

            elif (
                not manifest_path.exists()
                or manifest_path.read_bytes() != original_manifest
            ):
                if manifest_path.exists():
                    reject_symlink(manifest_path, "package.json")

                atomic_write_bytes(
                    manifest_path,
                    original_manifest,
                )

                log(
                    "Restored package.json to its pre-generation state."
                )

        except Exception as restore_error:
            restoration_errors.append(
                f"Manifest restoration failed: {restore_error}"
            )

        if restoration_errors:
            raise LockfileError(
                f"{generation_error}. Recovery problems: "
                + "; ".join(restoration_errors)
                + ". Inspect this project immediately."
            ) from generation_error

        raise


# =============================================================================
# Main repository generator
# =============================================================================

class RepositoryLockfileGenerator:
    def __init__(
        self,
        *,
        root: Path,
        strict: bool = False,
        repair: bool = True,
        dry_run: bool = False,
        repair_only: bool = False,
        verbose: bool = False,
        project_filter: str | None = None,
        report: bool = True,
        report_directory: Path = DEFAULT_REPORT_DIRECTORY,
        backup_directory: Path = DEFAULT_BACKUP_DIRECTORY,
        github_annotations: bool = True,
    ) -> None:
        self.root = root.expanduser().resolve()

        self.strict = strict
        self.repair = repair
        self.dry_run = dry_run
        self.repair_only = repair_only
        self.verbose = verbose
        self.project_filter = project_filter
        self.generate_reports = report
        self.report_directory = report_directory
        self.github_annotations = github_annotations

        self.findings: list[Finding] = []
        self.projects: list[ProjectResult] = []
        self.stats = Statistics()

        self.backup_manager = BackupManager(
            self.root,
            backup_directory,
        )

        self.node_version: str | None = None
        self.npm_version: str | None = None

        self.started_at = datetime.now(timezone.utc)

    # -------------------------------------------------------------------------
    # Project result helpers
    # -------------------------------------------------------------------------

    def get_project_result(
        self,
        project: Path,
    ) -> ProjectResult | None:
        project_path = relative(project, self.root)

        return next(
            (
                item for item in self.projects
                if item.path == project_path
            ),
            None,
        )

    def add_finding(
        self,
        severity: str,
        code: str,
        project: Path,
        message: str,
        path: Path | None = None,
    ) -> None:
        finding = Finding(
            severity=severity,
            code=code,
            project=relative(project, self.root),
            message=message,
            path=relative(path, self.root) if path else None,
        )

        self.findings.append(finding)

        if self.verbose:
            LOGGER.debug(
                "%s %s %s: %s",
                severity.upper(),
                code,
                finding.project,
                message,
            )

    # -------------------------------------------------------------------------
    # Discovery and filtering
    # -------------------------------------------------------------------------

    def discover(self) -> list[Path]:
        manifests = discover_package_manifests(self.root)

        self.stats.projects_discovered = len(manifests)

        return [
            path.parent
            for path in manifests
        ]

    def filter_projects(
        self,
        projects: list[Path],
    ) -> list[Path]:
        if not self.project_filter:
            return projects

        selected: list[Path] = []

        requested = self.project_filter.strip().replace("\\", "/").rstrip("/")

        for project in projects:
            project_relative = relative(project, self.root)

            if (
                project_relative == requested
                or project_relative.startswith(requested + "/")
                or project.name == requested
            ):
                selected.append(project)

        if not selected:
            raise LockfileError(
                f"No npm project matched --project {self.project_filter!r}."
            )

        return selected

    # -------------------------------------------------------------------------
    # Manifest loading
    # -------------------------------------------------------------------------

    def load_all_manifests(
        self,
        projects: list[Path],
    ) -> dict[Path, dict[str, Any]]:
        manifests: dict[Path, dict[str, Any]] = {}

        for project in projects:
            validate_project_path(project, self.root)

            result = ProjectResult(
                path=relative(project, self.root),
                lockfile_existed=(
                    project / "package-lock.json"
                ).exists(),
            )

            self.projects.append(result)

            try:
                manifest = load_manifest(
                    project,
                    repair=self.repair,
                    dry_run=self.dry_run,
                    backup_manager=self.backup_manager,
                    validator=self,
                )

                manifests[project] = manifest

                result.name = str(manifest.get("name", ""))
                result.version = manifest.get("version")

                result.manifest_repaired = (
                    result.manifest_repaired
                    or any(
                        finding.code == "PACKAGE_JSON_REPAIR_REQUIRED"
                        and finding.project == result.path
                        for finding in self.findings
                    )
                )

            except Exception as error:
                result.status = "failed"
                result.error = str(error)

                self.add_finding(
                    "error",
                    "PACKAGE_JSON_INVALID",
                    project,
                    str(error),
                    project / "package.json",
                )

        return manifests

    # -------------------------------------------------------------------------
    # Workspace classification
    # -------------------------------------------------------------------------

    def classify_workspaces(
        self,
        manifests: dict[Path, dict[str, Any]],
    ) -> tuple[
        list[tuple[Path, list[str]]],
        list[Path],
        dict[Path, Path],
    ]:
        workspace_roots: list[tuple[Path, list[str]]] = []

        for project, manifest in manifests.items():
            patterns = workspace_patterns(manifest)

            if patterns:
                workspace_roots.append(
                    (project, patterns)
                )

        members: list[Path] = []
        member_roots: dict[Path, Path] = {}

        for project in manifests:
            workspace_root = find_workspace_root(
                project,
                workspace_roots,
            )

            if workspace_root is not None:
                members.append(project)
                member_roots[project] = workspace_root

        return workspace_roots, members, member_roots

    # -------------------------------------------------------------------------
    # Processing
    # -------------------------------------------------------------------------

    def process_projects(
        self,
        projects: list[Path],
    ) -> None:
        manifests = self.load_all_manifests(projects)

        workspace_roots, members, member_roots = (
            self.classify_workspaces(manifests)
        )

        self.stats.workspace_members = len(members)

        independent = [
            project
            for project in manifests
            if project not in members
        ]

        self.stats.independent_projects = len(independent)

        selected_projects = self.filter_projects(projects)

        selected_set = set(selected_projects)

        # If a selected package is a workspace member, include its workspace
        # root in processing. Never generate a separate member lockfile.
        required_roots: set[Path] = set()

        for project in selected_projects:
            workspace_root = member_roots.get(project)

            if workspace_root is not None:
                required_roots.add(workspace_root)

        selected_independent = [
            project
            for project in independent
            if project in selected_set or project in required_roots
        ]

        for project in members:
            result = self.get_project_result(project)

            if result is None:
                continue

            result.workspace_member = True
            result.status = "workspace-member"

            workspace_root = member_roots.get(project)

            self.add_finding(
                "info",
                "WORKSPACE_MEMBER",
                project,
                (
                    "This package is managed by workspace root "
                    f"{relative(workspace_root, self.root)}. "
                    "Its lockfile is generated at the workspace root."
                ),
            )

        for project in independent:
            if project not in selected_independent:
                result = self.get_project_result(project)

                if result:
                    result.status = "filtered"

        for project in selected_independent:
            result = self.get_project_result(project)

            if result is None:
                continue

            manifest = manifests[project]

            try:
                if self.repair_only:
                    result.status = "manifest-validated"
                    self.stats.projects_processed += 1
                    continue

                generate_one_lockfile(
                    project,
                    manifest,
                    dry_run=self.dry_run,
                    backup_manager=self.backup_manager,
                    validator=self,
                )

                result.status = (
                    "dry-run"
                    if self.dry_run
                    else "generated"
                )

                result.lockfile_generated = not self.dry_run
                result.lockfile_validated = not self.dry_run

                self.stats.projects_processed += 1

                if not self.dry_run:
                    self.add_finding(
                        "info",
                        "LOCKFILE_GENERATED",
                        project,
                        "package-lock.json generated and validated successfully.",
                        project / "package-lock.json",
                    )

            except Exception as error:
                result.status = "failed"
                result.error = str(error)

                self.add_finding(
                    "error",
                    "LOCKFILE_GENERATION_FAILED",
                    project,
                    str(error),
                    project / "package-lock.json",
                )

        self.stats.projects_skipped = (
            self.stats.workspace_members
            + sum(
                item.status == "filtered"
                for item in self.projects
            )
        )

    # -------------------------------------------------------------------------
    # GitHub Actions integration
    # -------------------------------------------------------------------------

    def emit_github_annotations(self) -> None:
        if not self.github_annotations:
            return

        if not os.environ.get("GITHUB_ACTIONS"):
            return

        for finding in self.findings:
            if finding.severity not in {"error", "warning"}:
                continue

            properties = []

            if finding.path:
                properties.append(
                    f"file={finding.path}"
                )

            properties.append(
                f"title={finding.code}"
            )

            message = (
                finding.message
                .replace("%", "%25")
                .replace("\r", "%0D")
                .replace("\n", "%0A")
                .replace(":", "%3A")
                .replace(",", "%2C")
            )

            print(
                f"::{finding.severity} {','.join(properties)}::{message}",
                file=sys.stderr,
                flush=True,
            )

    def write_github_summary(self) -> None:
        summary_path = os.environ.get("GITHUB_STEP_SUMMARY")

        if not summary_path:
            return

        lines = [
            "# MedOrbits Lockfile Generation",
            "",
            f"**Status:** {'FAILED' if self.error_count() else 'PASSED'}",
            "",
            "| Metric | Result |",
            "|---|---:|",
            f"| Projects discovered | {self.stats.projects_discovered} |",
            f"| Independent projects | {self.stats.independent_projects} |",
            f"| Workspace members | {self.stats.workspace_members} |",
            f"| Projects processed | {self.stats.projects_processed} |",
            f"| Manifests validated | {self.stats.manifests_validated} |",
            f"| Manifests repaired | {self.stats.manifests_repaired} |",
            f"| Lockfiles generated | {self.stats.lockfiles_generated} |",
            f"| Errors | {self.error_count()} |",
            f"| Warnings | {self.warning_count()} |",
            "",
        ]

        if self.findings:
            lines.extend([
                "## Findings",
                "",
                "| Severity | Code | Project | Message |",
                "|---|---|---|---|",
            ])

            for finding in self.findings[:200]:
                message = (
                    finding.message
                    .replace("|", "\\|")
                    .replace("\n", " ")
                )

                lines.append(
                    f"| {finding.severity} | `{finding.code}` "
                    f"| `{finding.project}` | {message} |"
                )

        try:
            summary_file = Path(summary_path)

            if summary_file.is_symlink():
                raise OSError(
                    "GitHub summary path is a symbolic link."
                )

            with summary_file.open(
                "a",
                encoding="utf-8",
            ) as handle:
                handle.write("\n".join(lines) + "\n")

        except OSError as error:
            LOGGER.warning(
                "Unable to write GitHub step summary: %s",
                error,
            )

    # -------------------------------------------------------------------------
    # Statistics and reports
    # -------------------------------------------------------------------------

    def error_count(self) -> int:
        return sum(
            item.severity == "error"
            for item in self.findings
        )

    def warning_count(self) -> int:
        return sum(
            item.severity == "warning"
            for item in self.findings
        )

    def info_count(self) -> int:
        return sum(
            item.severity == "info"
            for item in self.findings
        )

    def report_data(self) -> dict[str, Any]:
        return {
            "tool": "MedOrbits Advanced Repository Lockfile Generator",
            "version": VERSION,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "repository": str(self.root),
            "status": (
                "FAILED"
                if self.error_count()
                else "PASSED"
            ),
            "configuration": {
                "strict": self.strict,
                "repair_enabled": self.repair,
                "dry_run": self.dry_run,
                "repair_only": self.repair_only,
                "project_filter": self.project_filter,
            },
            "toolchain": {
                "node": self.node_version,
                "npm": self.npm_version,
            },
            "statistics": asdict(self.stats),
            "summary": {
                "errors": self.error_count(),
                "warnings": self.warning_count(),
                "info": self.info_count(),
                "passed": self.error_count() == 0,
            },
            "projects": [
                asdict(item)
                for item in self.projects
            ],
            "findings": [
                item.to_dict()
                for item in self.findings
            ],
        }

    def write_unique_report(
        self,
        path: Path,
        content: str,
    ) -> None:
        if path.is_symlink():
            raise LockfileError(
                f"Refusing symbolic-link report path: {path}"
            )

        if path.exists():
            raise LockfileError(
                f"Refusing to overwrite existing report: {path}"
            )

        descriptor, temporary_name = tempfile.mkstemp(
            prefix=f".{path.name}.",
            suffix=".tmp",
            dir=path.parent,
        )

        temporary = Path(temporary_name)

        try:
            with os.fdopen(
                descriptor,
                "w",
                encoding="utf-8",
                newline="\n",
            ) as handle:
                handle.write(content)
                handle.flush()
                os.fsync(handle.fileno())

            os.link(temporary, path)

        finally:
            temporary.unlink(missing_ok=True)

    def render_markdown_report(
        self,
        data: dict[str, Any],
    ) -> str:
        statistics = data["statistics"]
        summary = data["summary"]

        lines = [
            "# MedOrbits Lockfile Generation Report",
            "",
            f"- Version: `{VERSION}`",
            f"- Timestamp: `{data['timestamp']}`",
            f"- Repository: `{self.root}`",
            f"- Status: **{data['status']}**",
            f"- Node.js: `{self.node_version}`",
            f"- npm: `{self.npm_version}`",
            f"- Dry run: `{self.dry_run}`",
            f"- Repair enabled: `{self.repair}`",
            "",
            "## Statistics",
            "",
            "| Metric | Result |",
            "|---|---:|",
            f"| Projects discovered | {statistics['projects_discovered']} |",
            f"| Independent projects | {statistics['independent_projects']} |",
            f"| Workspace members | {statistics['workspace_members']} |",
            f"| Projects processed | {statistics['projects_processed']} |",
            f"| Projects skipped | {statistics['projects_skipped']} |",
            f"| Manifests validated | {statistics['manifests_validated']} |",
            f"| Manifests repaired | {statistics['manifests_repaired']} |",
            f"| Lockfiles generated | {statistics['lockfiles_generated']} |",
            f"| Lockfiles validated | {statistics['lockfiles_validated']} |",
            f"| Backups created | {self.backup_manager.count()} |",
            f"| Errors | {summary['errors']} |",
            f"| Warnings | {summary['warnings']} |",
            f"| Informational | {summary['info']} |",
            "",
            "## Projects",
            "",
            "| Project | Package | Status | Lockfile |",
            "|---|---|---|---|",
        ]

        for project in self.projects:
            package_name = (
                project.name.replace("|", "\\|")
                if project.name
                else "unknown"
            )

            lines.append(
                f"| `{project.path}` "
                f"| `{package_name}` "
                f"| {project.status} "
                f"| {'validated' if project.lockfile_validated else 'not generated'} |"
            )

        lines.extend([
            "",
            "## Findings",
            "",
        ])

        if not self.findings:
            lines.append("No findings.")
        else:
            lines.extend([
                "| Severity | Code | Project | Message |",
                "|---|---|---|---|",
            ])

            for finding in self.findings:
                message = (
                    finding.message
                    .replace("|", "\\|")
                    .replace("\n", " ")
                )

                lines.append(
                    f"| {finding.severity} | `{finding.code}` "
                    f"| `{finding.project}` | {message} |"
                )

        lines.extend([
            "",
            "## Safety controls",
            "",
            "- npm lifecycle scripts disabled.",
            "- npm audit disabled during generation.",
            "- npm funding notices disabled.",
            "- package.json changes verified after generation.",
            "- Existing lockfiles backed up before generation.",
            "- Existing lockfiles restored after generation failure.",
            "- Newly created lockfiles removed after generation failure.",
            "- Symbolic-link manifests and lockfiles rejected.",
            "- Workspace members use their workspace root lockfile.",
            "- No Git commit, push or pull request is created.",
            "",
            "## Automatic repair limitations",
            "",
            "- UTF-8 BOM removal is supported.",
            "- JSON trailing comma removal is supported.",
            "- Missing dependency versions are not invented.",
            "- Missing package names or versions are not invented.",
            "- Ambiguous JSON syntax errors require manual correction.",
            "",
        ])

        return "\n".join(lines)

    def write_reports(self) -> None:
        if not self.generate_reports:
            return

        directory = self.root / self.report_directory

        if not is_inside_root(directory, self.root):
            LOGGER.error(
                "Report directory resolves outside repository."
            )
            return

        try:
            if directory.is_symlink():
                raise LockfileError(
                    "Report directory must not be a symbolic link."
                )

            directory.mkdir(
                parents=True,
                exist_ok=True,
            )

            if directory.is_symlink():
                raise LockfileError(
                    "Report directory must not be a symbolic link."
                )

            timestamp = datetime.now(timezone.utc).strftime(
                "%Y%m%dT%H%M%SZ"
            )

            json_path = directory / (
                f"lockfile-report-{timestamp}.json"
            )

            markdown_path = directory / (
                f"lockfile-report-{timestamp}.md"
            )

            data = self.report_data()

            json_content = (
                json.dumps(
                    data,
                    indent=2,
                    ensure_ascii=False,
                )
                + "\n"
            )

            if len(json_content.encode("utf-8")) > MAX_REPORT_SIZE:
                raise LockfileError(
                    "Generated JSON report exceeds the size limit."
                )

            markdown_content = self.render_markdown_report(data)

            self.write_unique_report(
                json_path,
                json_content,
            )

            self.write_unique_report(
                markdown_path,
                markdown_content,
            )

            LOGGER.info(
                "Reports written to %s",
                relative(directory, self.root),
            )

        except (OSError, LockfileError) as error:
            LOGGER.error(
                "Unable to write reports: %s",
                error,
            )

    # -------------------------------------------------------------------------
    # Console output
    # -------------------------------------------------------------------------

    def report_console(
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
                f"{data['status']}: "
                f"{self.stats.projects_processed} project(s) processed, "
                f"{self.stats.lockfiles_generated} lockfile(s) generated, "
                f"{self.error_count()} error(s), "
                f"{self.warning_count()} warning(s)"
            )
            return

        print("\nMedOrbits - Repository Lockfile Generator")
        print("=" * 68)
        print(f"Version              : {VERSION}")
        print(f"Repository           : {self.root}")
        print(f"Node.js              : {self.node_version}")
        print(f"npm                  : {self.npm_version}")
        print(f"Projects discovered  : {self.stats.projects_discovered}")
        print(f"Independent projects : {self.stats.independent_projects}")
        print(f"Workspace members    : {self.stats.workspace_members}")
        print(f"Projects processed   : {self.stats.projects_processed}")
        print(f"Manifests validated  : {self.stats.manifests_validated}")
        print(f"Manifests repaired   : {self.stats.manifests_repaired}")
        print(f"Lockfiles generated  : {self.stats.lockfiles_generated}")
        print(f"Lockfiles validated  : {self.stats.lockfiles_validated}")
        print(f"Backups created      : {self.backup_manager.count()}")
        print(f"Errors               : {self.error_count()}")
        print(f"Warnings             : {self.warning_count()}")

        for finding in self.findings:
            print(
                f"\n[{finding.severity.upper()}] {finding.code}"
            )
            print(f"  Project: {finding.project}")

            if finding.path:
                print(f"  Path: {finding.path}")

            print(f"  {finding.message}")

        print("\n" + "-" * 68)
        print(
            "RESULT: FAILED"
            if self.error_count()
            else "RESULT: PASSED"
        )
        print("=" * 68)

    # -------------------------------------------------------------------------
    # Execution
    # -------------------------------------------------------------------------

    def run(self) -> bool:
        if not self.root.is_dir():
            raise LockfileError(
                f"Repository root does not exist: {self.root}"
            )

        if self.root.is_symlink():
            raise LockfileError(
                "Repository root must not be a symbolic link."
            )

        self.node_version, self.npm_version = check_tool_versions(
            self.root
        )

        projects = self.discover()

        if not projects:
            raise LockfileError(
                "No package.json files were discovered."
            )

        # Classify and process all discovered manifests before applying the
        # filter, so a workspace member cannot accidentally receive its own
        # lockfile when the workspace root was not explicitly selected.
        self.process_projects(projects)

        if self.strict:
            self.findings = [
                Finding(
                    severity=(
                        "error"
                        if finding.severity == "warning"
                        else finding.severity
                    ),
                    code=finding.code,
                    project=finding.project,
                    message=finding.message,
                    path=finding.path,
                )
                for finding in self.findings
            ]

        self.findings.sort(
            key=lambda item: (
                item.project,
                item.path or "",
                item.severity,
                item.code,
            )
        )

        self.emit_github_annotations()
        self.write_github_summary()

        return self.error_count() == 0


# =============================================================================
# CLI
# =============================================================================

def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Discover npm projects, repair safe package.json formatting "
            "issues and generate validated repository lockfiles."
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        "--root",
        type=Path,
        default=ROOT,
        help="Repository root directory.",
    )

    parser.add_argument(
        "--project",
        type=str,
        help="Process a matching project path or directory name.",
    )

    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Discover and validate projects without modifying files.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Treat warnings as errors.",
    )

    parser.add_argument(
        "--no-repair",
        action="store_true",
        help="Do not repair safe package.json formatting issues.",
    )

    parser.add_argument(
        "--repair-only",
        action="store_true",
        help="Validate and repair manifests without generating lockfiles.",
    )

    parser.add_argument(
        "--json",
        action="store_true",
        help="Print a machine-readable JSON report to stdout.",
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable diagnostic logging.",
    )

    parser.add_argument(
        "--quiet",
        action="store_true",
        help="Print only the final summary.",
    )

    parser.add_argument(
        "--no-report",
        action="store_true",
        help="Do not write JSON or Markdown report files.",
    )

    parser.add_argument(
        "--report-dir",
        type=Path,
        default=DEFAULT_REPORT_DIRECTORY,
        help="Repository-relative report directory.",
    )

    parser.add_argument(
        "--backup-dir",
        type=Path,
        default=DEFAULT_BACKUP_DIRECTORY,
        help="Repository-relative backup directory.",
    )

    parser.add_argument(
        "--no-github-annotations",
        action="store_true",
        help="Disable GitHub Actions annotations.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"MedOrbits Lockfile Generator {VERSION}",
    )

    args = parser.parse_args()

    if args.quiet and args.verbose:
        parser.error(
            "--quiet and --verbose cannot be used together."
        )

    if args.dry_run and args.repair_only:
        parser.error(
            "--dry-run and --repair-only cannot be combined."
        )

    if args.json and args.quiet:
        parser.error(
            "--json and --quiet cannot be combined."
        )

    if args.project is not None and not args.project.strip():
        parser.error(
            "--project cannot be empty."
        )

    for label, path in (
        ("--report-dir", args.report_dir),
        ("--backup-dir", args.backup_dir),
    ):
        try:
            validate_relative_directory(path, label)
        except LockfileError as error:
            parser.error(str(error))

    return args


# =============================================================================
# Main
# =============================================================================

def main() -> int:
    args = parse_arguments()

    logging.basicConfig(
        level=(
            logging.DEBUG
            if args.verbose
            else logging.INFO
        ),
        format="%(levelname)s: %(message)s",
        stream=sys.stderr,
    )

    root = args.root.expanduser().resolve()

    if not root.is_dir():
        log(
            f"ERROR: Repository root is not a directory: {root}"
        )
        return 2

    if root.is_symlink():
        log(
            "ERROR: Repository root must not be a symbolic link."
        )
        return 2

    if not args.json:
        log(
            "MedOrbits repository lockfile generation started."
        )
        log(f"Repository: {root}")

    generator = RepositoryLockfileGenerator(
        root=root,
        strict=args.strict,
        repair=not args.no_repair,
        dry_run=args.dry_run,
        repair_only=args.repair_only,
        verbose=args.verbose,
        project_filter=args.project,
        report=not args.no_report and not args.json,
        report_directory=args.report_dir,
        backup_directory=args.backup_dir,
        github_annotations=not args.no_github_annotations,
    )

    try:
        passed = generator.run()

        generator.report_console(
            json_output=args.json,
            quiet=args.quiet,
        )

        if not args.no_report and not args.json:
            generator.write_reports()

        if passed and not args.dry_run:
            generator.backup_manager.cleanup_successful()

        if passed:
            if not args.json:
                log("package.json files were validated.")
                log("Generated lockfiles were validated.")
                log("No Git commit, push or pull request was created.")

            return 0

        if not args.json:
            log(
                "One or more projects failed. "
                "Review the findings and recovery backups."
            )

        return 1

    except KeyboardInterrupt:
        log("Interrupted by user.")
        return 130

    except LockfileError as error:
        log(f"ERROR: {error}")
        return 2

    except Exception:
        LOGGER.exception(
            "Unexpected MedOrbits lockfile generation failure."
        )
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
