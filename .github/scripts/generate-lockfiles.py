#!/usr/bin/env python3
“””
MedOrbits Lockfile Generator
Version: 1.1.0
File: .github/scripts/generate-lockfiles.py

Features:
    - Detects the repository root and independent API npm projects.
    - Checks Node.js and npm versions.
    - Generates package-lock.json files.
    - Disables lifecycle scripts during generation.
    - Validates generated lockfile metadata.
    - Preserves existing lockfiles if generation or validation fails.
    - Verifies that package.json remains unchanged.
    - Creates unique temporary backups without overwriting existing files.
    - Rejects symbolic-link manifests and lockfiles.
    - Does not commit, push, or create pull requests.

Requirements:
    Node.js >= 22.13.0
    npm >= 10.8.0

Usage:
    python .github/scripts/generate-lockfiles.py
“””

from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[2]

NODE_MINIMUM = (22, 13, 0)
NPM_MINIMUM = (10, 8, 0)

PROJECTS = [
    ROOT,
    ROOT / “api”,
]

COMMAND_TIMEOUT = 900

LOCKFILE_VERSIONS = {2, 3}


class LockfileError(Exception):
    “””Raised when lockfile generation or validation fails.”””


def log(message: str) -> None:
    print(f”[MedOrbits] {message}”, flush=True)


def fail(message: str, exit_code: int = 1) -> None:
    log(f”ERROR: {message}”)
    raise SystemExit(exit_code)


def version_tuple(value: str) -> tuple[int, int, int]:
    “””
    Parse a semantic version from output such as:
        v22.13.0
        10.8.2
        v22.13.0-pre
    “””

    match = re.search(
        r”(?<!\d)v?(\d+)\.(\d+)\.(\d+)”,
        value.strip(),
    )

    if not match:
        raise LockfileError(
            f”Cannot parse version from command output: {value!r}”
        )

    return tuple(int(part) for part in match.groups())


def run(
    command: list[str],
    cwd: Path,
    env: dict[str, str] | None = None,
) -> subprocess.CompletedProcess[str]:
    “””Run a subprocess with captured output and a timeout.”””

    log(f”Running: {‘ ‘.join(command)}”)

    try:
        return subprocess.run(
            command,
            cwd=cwd,
            env=env,
            text=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            check=False,
            timeout=COMMAND_TIMEOUT,
        )
    except subprocess.TimeoutExpired as error:
        raise LockfileError(
            f”Command timed out after {COMMAND_TIMEOUT} seconds: “
            f”{‘ ‘.join(command)}”
        ) from error
    except OSError as error:
        raise LockfileError(
            f”Unable to execute {‘ ‘.join(command)}: {error}”
        ) from error


def check_tool_versions() -> None:
    “””Verify Node.js and npm availability and minimum versions.”””

    if shutil.which(“node”) is None:
        raise LockfileError(
            “Node.js is not installed or not available in PATH.”
        )

    if shutil.which(“npm”) is None:
        raise LockfileError(
            “npm is not installed or not available in PATH.”
        )

    node = run([“node”, “—version”], ROOT)
    npm = run([“npm”, “—version”], ROOT)

    if node.returncode != 0:
        raise LockfileError(
            f”Unable to determine Node.js version: {node.stdout.strip()}”
        )

    if npm.returncode != 0:
        raise LockfileError(
            f”Unable to determine npm version: {npm.stdout.strip()}”
        )

    node_version = version_tuple(node.stdout)
    npm_version = version_tuple(npm.stdout)

    log(f”Node.js: {node.stdout.strip()}”)
    log(f”npm: {npm.stdout.strip()}”)

    if node_version < NODE_MINIMUM:
        raise LockfileError(
            “Node.js 22.13.0 or newer is required.”
        )

    if npm_version < NPM_MINIMUM:
        raise LockfileError(
            “npm 10.8.0 or newer is required.”
        )


def reject_symlink(path: Path, description: str) -> None:
    “””Reject symbolic links and non-regular existing files.”””

    if path.is_symlink():
        raise LockfileError(
            f”Refusing to use symbolic link for {description}: {path}”
        )

    if path.exists() and not path.is_file():
        raise LockfileError(
            f”{description} is not a regular file: {path}”
        )


def sha256_bytes(content: bytes) -> str:
    “””Return the SHA-256 digest of bytes.”””

    return hashlib.sha256(content).hexdigest()


def load_manifest(project: Path) -> dict[str, Any] | None:
    “””Load and validate a project’s package.json.”””

    manifest_path = project / “package.json”

    if not manifest_path.exists():
        return None

    reject_symlink(manifest_path, “package.json”)

    try:
        raw = manifest_path.read_bytes()
        data = json.loads(raw.decode(“utf-8”))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as error:
        raise LockfileError(
            f”Invalid package.json at {manifest_path}: {error}”
        ) from error

    if not isinstance(data, dict):
        raise LockfileError(
            f”package.json must contain a JSON object: {manifest_path}”
        )

    name = data.get(“name”)

    if not isinstance(name, str) or not name.strip():
        raise LockfileError(
            f”Missing or invalid package name in {manifest_path}”
        )

    version = data.get(“version”)

    if version is not None and (
        not isinstance(version, str) or not version.strip()
    ):
        raise LockfileError(
            f”Invalid package version in {manifest_path}”
        )

    return data


def validate_lockfile(
    project: Path,
    manifest: dict[str, Any],
) -> None:
    “””Validate lockfile structure and root package metadata.”””

    lockfile = project / “package-lock.json”

    reject_symlink(lockfile, “package-lock.json”)

    if not lockfile.is_file():
        raise LockfileError(
            f”Generated lockfile is missing: {lockfile}”
        )

    try:
        lock = json.loads(lockfile.read_text(encoding=“utf-8”))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as error:
        raise LockfileError(
            f”Invalid generated lockfile {lockfile}: {error}”
        ) from error

    if not isinstance(lock, dict):
        raise LockfileError(
            f”Lockfile must contain a JSON object: {lockfile}”
        )

    lock_version = lock.get(“lockfileVersion”)

    if (
        not isinstance(lock_version, int)
        or isinstance(lock_version, bool)
        or lock_version not in LOCKFILE_VERSIONS
    ):
        raise LockfileError(
            f”Unsupported lockfileVersion in {lockfile}: “
            f”{lock_version!r}”
        )

    packages = lock.get(“packages”)

    if not isinstance(packages, dict):
        raise LockfileError(
            f”Missing or invalid packages object in {lockfile}”
        )

    root_package = packages.get(“”)

    if not isinstance(root_package, dict):
        raise LockfileError(
            f”Missing root package metadata in {lockfile}”
        )

    expected_name = manifest.get(“name”)
    actual_name = root_package.get(“name”)

    if actual_name != expected_name:
        raise LockfileError(
            f”Package name mismatch in {lockfile}: “
            f”expected {expected_name!r}, got {actual_name!r}”
        )

    expected_version = manifest.get(“version”)
    actual_version = root_package.get(“version”)

    if actual_version != expected_version:
        raise LockfileError(
            f”Package version mismatch in {lockfile}: “
            f”expected {expected_version!r}, got {actual_version!r}”
        )

    log(f”Validated: {lockfile.relative_to(ROOT)}”)


def create_temporary_backup(path: Path) -> Path:
    “””
    Create a unique backup beside the original file.

    The backup is never created by overwriting an existing path.
    “””

    descriptor, backup_name = tempfile.mkstemp(
        prefix=f”.{path.name}.”,
        suffix=“.backup”,
        dir=path.parent,
    )

    backup = Path(backup_name)

    try:
        with os.fdopen(descriptor, “wb”) as handle:
            with path.open(“rb”) as original:
                shutil.copyfileobj(original, handle)

            handle.flush()
            os.fsync(handle.fileno())

        shutil.copystat(path, backup, follow_symlinks=False)

    except Exception:
        try:
            backup.unlink(missing_ok=True)
        except OSError:
            pass
        raise

    return backup


def restore_backup(backup: Path, destination: Path) -> None:
    “””Restore the original file atomically from its backup.”””

    if not backup.is_file():
        raise LockfileError(
            f”Required recovery backup is missing: {backup}”
        )

    os.replace(backup, destination)


def verify_manifest_unchanged(
    manifest_path: Path,
    original_bytes: bytes,
) -> None:
    “””Ensure npm did not modify package.json.”””

    reject_symlink(manifest_path, “package.json”)

    if not manifest_path.is_file():
        raise LockfileError(
            f”package.json disappeared during generation: {manifest_path}”
        )

    current_bytes = manifest_path.read_bytes()

    if sha256_bytes(current_bytes) != sha256_bytes(original_bytes):
        raise LockfileError(
            f”npm modified package.json unexpectedly: {manifest_path}”
        )


def generate_lockfile(
    project: Path,
    manifest: dict[str, Any],
) -> None:
    “””Generate and validate one project’s package-lock.json.”””

    manifest_path = project / “package.json”
    lockfile = project / “package-lock.json”

    reject_symlink(manifest_path, “package.json”)
    reject_symlink(lockfile, “package-lock.json”)

    original_manifest = manifest_path.read_bytes()
    original_lockfile_exists = lockfile.exists()

    backup: Path | None = None

    if original_lockfile_exists:
        backup = create_temporary_backup(lockfile)
        log(f”Temporary lockfile backup created: {backup.name}”)

    env = os.environ.copy()
    env.update({
        “CI”: “true”,
        “NPM_CONFIG_IGNORE_SCRIPTS”: “true”,
        “NPM_CONFIG_AUDIT”: “false”,
        “NPM_CONFIG_FUND”: “false”,
        “NPM_CONFIG_UPDATE_NOTIFIER”: “false”,
    })

    command = [
        “npm”,
        “install”,
        “—package-lock-only”,
        “—ignore-scripts”,
        “—no-audit”,
        “—no-fund”,
    ]

    try:
        result = run(command, project, env)

        if result.stdout:
            print(result.stdout, end=“”, flush=True)

        if result.returncode != 0:
            raise LockfileError(
                f”npm lockfile generation failed in {project}”
            )

        verify_manifest_unchanged(
            manifest_path,
            original_manifest,
        )

        validate_lockfile(project, manifest)

    except Exception as generation_error:
        restoration_error: Exception | None = None

        try:
            if backup is not None and backup.exists():
                restore_backup(backup, lockfile)
                backup = None
                log(“Restored original lockfile.”)
            elif not original_lockfile_exists:
                if lockfile.is_symlink():
                    raise LockfileError(
                        “Generated lockfile became a symbolic link; “
                        “manual inspection is required.”
                    )

                if lockfile.exists():
                    lockfile.unlink()

            # Restore package.json if npm unexpectedly changed it.
            if manifest_path.exists():
                current_manifest = manifest_path.read_bytes()

                if current_manifest != original_manifest:
                    restore_manifest_atomically(
                        manifest_path,
                        original_manifest,
                    )
                    log(“Restored original package.json.”)
            else:
                restore_manifest_atomically(
                    manifest_path,
                    original_manifest,
                )
                log(“Restored missing package.json.”)

        except Exception as error:
            restoration_error = error

        if restoration_error is not None:
            raise LockfileError(
                f”{generation_error}. Recovery also failed: “
                f”{restoration_error}. Inspect {project} immediately.”
            ) from generation_error

        raise

    else:
        if backup is not None:
            backup.unlink(missing_ok=True)
            backup = None

        log(f”SUCCESS: {lockfile.relative_to(ROOT)}”)


def restore_manifest_atomically(
    manifest_path: Path,
    original_bytes: bytes,
) -> None:
    “””Restore package.json atomically without following symlinks.”””

    if manifest_path.is_symlink():
        raise LockfileError(
            f”Refusing to restore through symbolic link: {manifest_path}”
        )

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f”.{manifest_path.name}.”,
        suffix=“.restore”,
        dir=manifest_path.parent,
    )

    temporary = Path(temporary_name)

    try:
        with os.fdopen(descriptor, “wb”) as handle:
            handle.write(original_bytes)
            handle.flush()
            os.fsync(handle.fileno())

        os.replace(temporary, manifest_path)

    finally:
        temporary.unlink(missing_ok=True)


def main() -> int:
    log(“MedOrbits lockfile generation started.”)
    log(f”Repository: {ROOT}”)

    if not ROOT.is_dir():
        fail(f”Repository root does not exist: {ROOT}”)

    try:
        check_tool_versions()

        generated = 0

        for project in PROJECTS:
            if not project.is_dir():
                if project == ROOT:
                    raise LockfileError(
                        f”Repository root does not exist: {project}”
                    )

                log(f”Optional project directory not found; skipping: {project}”)
                continue

            manifest = load_manifest(project)

            if manifest is None:
                if project == ROOT:
                    raise LockfileError(
                        “Root package.json is missing.”
                    )

                log(
                    “Independent API package.json not found; “
                    “skipping API.”
                )
                continue

            log(f”Processing package: {manifest[‘name’]}”)
            generate_lockfile(project, manifest)
            generated += 1

        if generated == 0:
            raise LockfileError(
                “No npm projects were processed.”
            )

        log(“=“ * 55)
        log(f”SUCCESS: Generated {generated} npm lockfile(s).”)
        log(“package.json files were verified unchanged.”)
        log(“No Git commit, push, or pull request was created.”)
        log(“=“ * 55)

        return 0

    except LockfileError as error:
        log(f”ERROR: {error}”)
        return 1

    except KeyboardInterrupt:
        log(“Interrupted by user.”)
        return 130


if __name__ == “__main__”:
    raise SystemExit(main())
