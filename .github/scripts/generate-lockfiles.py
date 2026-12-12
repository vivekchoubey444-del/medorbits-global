#!/usr/bin/env python3
“””
MedOrbits Lockfile Generator
Version: 1.0.0

Features:
- Detects root and independent API npm projects.
- Checks Node.js and npm versions.
- Generates package-lock.json files.
- Disables lifecycle scripts during generation.
- Validates lockfile metadata.
- Preserves existing lockfiles if generation fails.
- Does not modify package.json.
- Does not commit, push, or create pull requests.
“””

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
NODE_MINIMUM = (22, 13, 0)
NPM_MINIMUM = (10, 8, 0)

PROJECTS = [
    ROOT,
    ROOT / “api”,
]


def log(message: str) -> None:
    print(f”[MedOrbits] {message}”, flush=True)


def fail(message: str) -> None:
    log(f”ERROR: {message}”)
    sys.exit(1)


def version_tuple(value: str) -> tuple[int, ...]:
    parts = value.strip().lstrip(“v”).split(“.”)
    try:
        return tuple(int(part) for part in parts[:3])
    except ValueError:
        fail(f”Cannot parse version: {value}”)
        return (0, 0, 0)


def run(
    command: list[str],
    cwd: Path,
    env: dict[str, str] | None = None,
) -> subprocess.CompletedProcess[str]:
    log(f”Running: {‘ ‘.join(command)}”)

    return subprocess.run(
        command,
        cwd=cwd,
        env=env,
        text=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        check=False,
    )


def check_tool_versions() -> None:
    if shutil.which(“node”) is None:
        fail(“Node.js is not installed or not in PATH.”)

    if shutil.which(“npm”) is None:
        fail(“npm is not installed or not in PATH.”)

    node = run([“node”, “—version”], ROOT)
    npm = run([“npm”, “—version”], ROOT)

    if node.returncode != 0 or npm.returncode != 0:
        fail(“Unable to determine Node.js/npm versions.”)

    node_version = version_tuple(node.stdout)
    npm_version = version_tuple(npm.stdout)

    log(f”Node.js: {node.stdout.strip()}”)
    log(f”npm: {npm.stdout.strip()}”)

    if node_version < NODE_MINIMUM:
        fail(“Node.js 22.13.0 or newer is required.”)

    if npm_version < NPM_MINIMUM:
        fail(“npm 10.8.0 or newer is required.”)


def load_manifest(project: Path) -> dict[str, Any] | None:
    manifest = project / “package.json”

    if not manifest.is_file():
        return None

    try:
        data = json.loads(manifest.read_text(encoding=“utf-8”))
    except (OSError, json.JSONDecodeError) as exc:
        fail(f”Invalid manifest {manifest}: {exc}”)

    if not isinstance(data, dict):
        fail(f”Manifest must contain a JSON object: {manifest}”)

    if not isinstance(data.get(“name”), str):
        fail(f”Missing valid package name in {manifest}”)

    return data


def validate_lockfile(
    project: Path,
    manifest: dict[str, Any],
) -> None:
    lockfile = project / “package-lock.json”

    if not lockfile.is_file():
        fail(f”Generated lockfile is missing: {lockfile}”)

    try:
        lock = json.loads(lockfile.read_text(encoding=“utf-8”))
    except (OSError, json.JSONDecodeError) as exc:
        fail(f”Invalid generated lockfile {lockfile}: {exc}”)

    if not isinstance(lock, dict):
        fail(f”Lockfile must contain a JSON object: {lockfile}”)

    if lock.get(“lockfileVersion”) not in (2, 3):
        fail(f”Unsupported lockfileVersion in {lockfile}”)

    root_package = lock.get(“packages”, {}).get(“”)

    if not isinstance(root_package, dict):
        fail(f”Missing root package metadata in {lockfile}”)

    if root_package.get(“name”) != manifest.get(“name”):
        fail(f”Package name mismatch in {lockfile}”)

    if root_package.get(“version”) != manifest.get(“version”):
        fail(f”Package version mismatch in {lockfile}”)

    log(f”Validated: {lockfile.relative_to(ROOT)}”)


def generate_lockfile(
    project: Path,
    manifest: dict[str, Any],
) -> None:
    lockfile = project / “package-lock.json”
    backup = project / “package-lock.json.backup”

    existed = lockfile.exists()

    if existed:
        shutil.copy2(lockfile, backup)
        log(f”Backup created: {backup.relative_to(ROOT)}”)

    env = os.environ.copy()
    env.update({
        “CI”: “true”,
        “NPM_CONFIG_IGNORE_SCRIPTS”: “true”,
        “NPM_CONFIG_AUDIT”: “false”,
        “NPM_CONFIG_FUND”: “false”,
    })

    command = [
        “npm”,
        “install”,
        “—package-lock-only”,
        “—ignore-scripts”,
        “—no-audit”,
        “—no-fund”,
    ]

    result = run(command, project, env)

    if result.stdout:
        print(result.stdout)

    if result.returncode != 0:
        if existed and backup.exists():
            shutil.copy2(backup, lockfile)
            log(“Restored previous lockfile after generation failure.”)
        elif lockfile.exists():
            lockfile.unlink()

        fail(f”Lockfile generation failed in {project}”)

    try:
        validate_lockfile(project, manifest)
    except SystemExit:
        if existed and backup.exists():
            shutil.copy2(backup, lockfile)
            log(“Restored previous lockfile after validation failure.”)
        elif lockfile.exists():
            lockfile.unlink()
        raise

    if backup.exists():
        backup.unlink()

    log(f”SUCCESS: {lockfile.relative_to(ROOT)}”)


def main() -> None:
    log(“MedOrbits lockfile generation started.”)
    log(f”Repository: {ROOT}”)

    check_tool_versions()

    generated = 0

    for project in PROJECTS:
        manifest = load_manifest(project)

        if manifest is None:
            if project == ROOT:
                fail(“Root package.json is missing.”)
            log(“Independent API package.json not found; skipping API.”)
            continue

        log(f”Processing package: {manifest[‘name’]}”)
        generate_lockfile(project, manifest)
        generated += 1

    if generated == 0:
        fail(“No npm projects were processed.”)

    log(“=“ * 55)
    log(f”SUCCESS: Generated {generated} npm lockfile(s).”)
    log(“No Git commit, push, or pull request was created.”)
    log(“=“ * 55)


if __name__ == “__main__”:
    main()
