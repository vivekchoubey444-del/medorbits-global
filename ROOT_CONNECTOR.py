
#!/usr/bin/env python3
“””
MEDORBITS CENTRAL REPOSITORY & PROJECT CONNECTOR
================================================

Version: 3.1.0
Python: 3.10+

Run from repository root:
    python ROOT_CONNECTOR.py

Purpose:
    - Scan the complete MedOrbits repository.
    - Detect nested repositories.
    - Identify project configuration files.
    - Inventory directories and files.
    - Inspect symbolic links.
    - Generate dependency reports.
    - Generate SHA-256 file hashes.
    - Generate a VS Code workspace.
    - Generate machine-readable workspace metadata.

Safety:
    - Does not install dependencies.
    - Does not execute application code.
    - Does not follow directory symbolic links.
    - Excludes dependency and build directories.
    - Does not modify existing source files.
    - Writes generated reports only to ROOT_SYSTEM
      and MEDORBITS.code-workspace.
“””

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys

from datetime import datetime, timezone
from pathlib import Path
from typing import Any


# ============================================================
# CONFIGURATION
# ============================================================

VERSION = “3.1.0”

SCRIPT_FILE = Path(__file__).resolve()
ROOT = SCRIPT_FILE.parent.resolve()

OUTPUT = ROOT / “ROOT_SYSTEM”

WORKSPACE_FILE = ROOT / “MEDORBITS.code-workspace”

OUTPUT.mkdir(parents=True, exist_ok=True)

EXCLUDED = {
    “.git”,
    “node_modules”,
    “__pycache__”,
    “.venv”,
    “venv”,
    “env”,
    “dist”,
    “build”,
    “.next”,
    “.nuxt”,
    “.output”,
    “coverage”,
    “.idea”,
    “.vscode”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “.tox”,
    “.cache”,
    “site-packages”,
    “vendor”
}

REPO_MARKERS = {
    “.git”,
    “package.json”,
    “pyproject.toml”,
    “Cargo.toml”,
    “go.mod”,
    “pom.xml”,
    “composer.json”
}

PROJECT_CONFIGS = {
    “package.json”,
    “requirements.txt”,
    “requirements-dev.txt”,
    “pyproject.toml”,
    “Pipfile”,
    “Pipfile.lock”,
    “Cargo.toml”,
    “go.mod”,
    “go.sum”,
    “composer.json”,
    “composer.lock”,
    “tsconfig.json”,
    “vite.config.js”,
    “vite.config.ts”,
    “webpack.config.js”,
    “next.config.js”,
    “next.config.ts”,
    “Dockerfile”,
    “docker-compose.yml”,
    “docker-compose.yaml”,
    “eslint.config.js”,
    “eslint.config.mjs”,
    “.pre-commit-config.yaml”
}


# ============================================================
# LOGGING
# ============================================================

def log(message: str) -> None:
    print(f”[ROOT CONNECTOR] {message}”)


def timestamp() -> str:
    return datetime.now(timezone.utc).isoformat()


def relative_path(path: Path) -> str:
    try:
        return path.relative_to(ROOT).as_posix()
    except ValueError:
        return str(path)


def is_output_path(path: Path) -> bool:
    try:
        path.relative_to(OUTPUT)
        return True
    except ValueError:
        return False


def should_exclude_directory(path: Path) -> bool:
    if path.name in EXCLUDED:
        return True

    if is_output_path(path):
        return True

    return False


# ============================================================
# DIRECTORY TRAVERSAL
# ============================================================

def walk_repository():
    “””
    Safely traverse repository directories.

    Directory symlinks are never followed.
    Excluded directories are pruned before recursion.
    “””

    for current, dirs, files in os.walk(
        ROOT,
        topdown=True,
        followlinks=False
    ):
        current_path = Path(current)

        if is_output_path(current_path):
            dirs[:] = []
            continue

        # Preserve marker information before pruning.
        original_dirs = list(dirs)
        original_files = list(files)

        dirs[:] = [
            directory
            for directory in original_dirs
            if not should_exclude_directory(
                current_path / directory
            )
            and not (current_path / directory).is_symlink()
        ]

        yield current_path, original_dirs, original_files


# ============================================================
# DIRECTORY AND REPOSITORY SCAN
# ============================================================

def scan_directories() -> tuple[list[str], list[dict[str, Any]]]:

    directories: list[str] = []
    repositories: list[dict[str, Any]] = []

    for current, original_dirs, files in walk_repository():

        if current != ROOT:
            directories.append(relative_path(current))

        markers = REPO_MARKERS.intersection(
            set(original_dirs) | set(files)
        )

        if markers:
            git_path = current / “.git”

            repositories.append({
                “name”: current.name,
                “path”: relative_path(current),
                “markers”: sorted(markers),
                “git_repository”: git_path.exists(),
                “git_marker_is_file”: (
                    git_path.is_file()
                    if git_path.exists()
                    else False
                )
            })

    return sorted(directories), repositories


# ============================================================
# FILE INVENTORY
# ============================================================

def scan_files() -> list[dict[str, Any]]:

    result: list[dict[str, Any]] = []

    for current, _, filenames in walk_repository():

        for filename in filenames:

            path = current / filename

            if path == SCRIPT_FILE:
                continue

            try:
                stat = path.lstat()

                result.append({
                    “name”: filename,
                    “path”: relative_path(path),
                    “extension”: path.suffix.lower(),
                    “size”: stat.st_size,
                    “is_symlink”: path.is_symlink(),
                    “is_file”: path.is_file(),
                    “is_directory”: path.is_dir()
                })

            except (OSError, ValueError):
                continue

    return sorted(result, key=lambda item: item[“path”])


# ============================================================
# SYMBOLIC LINK AUDIT
# ============================================================

def check_symlinks() -> dict[str, list[str]]:

    report = {
        “broken”: [],
        “valid”: [],
        “directory”: [],
        “file”: []
    }

    for current, dirs, files in walk_repository():

        for name in dirs + files:

            path = current / name

            if not path.is_symlink():
                continue

            relative = relative_path(path)

            try:
                if not path.exists():
                    report[“broken”].append(relative)
                    continue

                report[“valid”].append(relative)

                if path.is_dir():
                    report[“directory”].append(relative)
                else:
                    report[“file”].append(relative)

            except OSError:
                report[“broken”].append(relative)

    return report


# ============================================================
# PROJECT CONFIGURATION DETECTION
# ============================================================

def detect_project_configs() -> list[dict[str, str]]:

    found: list[dict[str, str]] = []

    for current, _, filenames in walk_repository():

        for filename in filenames:

            if filename not in PROJECT_CONFIGS:
                continue

            path = current / filename

            found.append({
                “name”: filename,
                “path”: relative_path(path)
            })

    return sorted(found, key=lambda item: item[“path”])


# ============================================================
# VS CODE WORKSPACE GENERATOR
# ============================================================

def generate_workspace(
    repositories: list[dict[str, Any]]
) -> None:

    folders = [{“path”: “.”}]

    existing = {“.”}

    for repo in repositories:

        repo_path = repo[“path”]

        if repo_path in existing:
            continue

        existing.add(repo_path)

        folders.append({
            “path”: repo_path
        })

    workspace = {
        “folders”: folders,

        “settings”: {
            “files.exclude”: {
                “**/node_modules”: True,
                “**/__pycache__”: True,
                “**/.git”: True,
                “**/.venv”: True,
                “**/coverage”: True
            },

            “search.exclude”: {
                “**/node_modules”: True,
                “**/dist”: True,
                “**/build”: True,
                “**/coverage”: True,
                “**/.git”: True,
                “**/ROOT_SYSTEM/**”: True
            },

            “files.encoding”: “utf8”,
            “files.eol”: “\n”,
            “editor.insertSpaces”: True,
            “editor.tabSize”: 4
        }
    }

    WORKSPACE_FILE.write_text(
        json.dumps(workspace, indent=4) + “\n”,
        encoding=“utf-8”
    )

    log(“VS Code workspace generated.”)


# ============================================================
# INVENTORY GENERATOR
# ============================================================

def generate_inventory(
    directories: list[str],
    files: list[dict[str, Any]]
) -> None:

    lines = [
        “# MEDORBITS PROJECT INVENTORY”,
        “”,
        f”Version: {VERSION}”,
        “”,
        f”Generated: {timestamp()}”,
        “”,
        f”Repository: `{ROOT.name}`”,
        “”,
        “## DIRECTORIES”,
        “”
    ]

    for directory in directories:
        lines.append(f”- `{directory}`”)

    lines.extend([
        “”,
        “## FILES”,
        “”
    ])

    for item in files:

        lines.append(
            f”- `{item[‘path’]}` “
            f”({item[‘size’]} bytes)”
        )

    destination = OUTPUT / “PROJECT_INVENTORY.md”

    destination.write_text(
        “\n”.join(lines) + “\n”,
        encoding=“utf-8”
    )

    log(“Project inventory generated.”)


# ============================================================
# DEPENDENCY REPORT
# ============================================================

def generate_dependency_report() -> list[dict[str, Any]]:

    dependencies: list[dict[str, Any]] = []

    for current, _, filenames in walk_repository():

        if “package.json” not in filenames:
            continue

        package = current / “package.json”

        try:

            data = json.loads(
                package.read_text(encoding=“utf-8”)
            )

            dependencies.append({
                “project”: relative_path(current),
                “name”: data.get(“name”),
                “version”: data.get(“version”),
                “dependencies”: data.get(
                    “dependencies”, {}
                ),
                “devDependencies”: data.get(
                    “devDependencies”, {}
                ),
                “optionalDependencies”: data.get(
                    “optionalDependencies”, {}
                ),
                “peerDependencies”: data.get(
                    “peerDependencies”, {}
                )
            })

        except (OSError, json.JSONDecodeError) as error:

            log(
                f”Invalid package.json: “
                f”{relative_path(package)}: {error}”
            )

    return dependencies


# ============================================================
# SHA-256 FILE HASH
# ============================================================

def generate_hash(path: Path) -> str | None:

    digest = hashlib.sha256()

    try:

        if path.is_symlink() or not path.is_file():
            return None

        with path.open(“rb”) as file:

            for chunk in iter(
                lambda: file.read(1024 * 1024),
                b””
            ):
                digest.update(chunk)

        return digest.hexdigest()

    except OSError:
        return None


def generate_hash_manifest(
    files: list[dict[str, Any]]
) -> dict[str, str]:

    hashes: dict[str, str] = {}

    for item in files:

        path = ROOT / item[“path”]

        digest = generate_hash(path)

        if digest:
            hashes[item[“path”]] = digest

    return hashes


# ============================================================
# JSON REPORT WRITER
# ============================================================

def write_json(
    destination: Path,
    data: dict[str, Any]
) -> None:

    destination.write_text(
        json.dumps(
            data,
            indent=4,
            ensure_ascii=False
        ) + “\n”,
        encoding=“utf-8”
    )


# ============================================================
# MAIN REPORT GENERATOR
# ============================================================

def generate_reports() -> dict[str, Any]:

    log(“Starting full MedOrbits project scan...”)

    directories, repositories = scan_directories()

    files = scan_files()

    symlinks = check_symlinks()

    configs = detect_project_configs()

    dependencies = generate_dependency_report()

    hashes = generate_hash_manifest(files)

    manifest = {

        “project”: ROOT.name,

        “version”: VERSION,

        “root”: str(ROOT),

        “generated_at”: timestamp(),

        “python_version”: sys.version,

        “summary”: {

            “directories”: len(directories),

            “files”: len(files),

            “repositories”: len(repositories),

            “configurations”: len(configs),

            “dependencies_projects”: len(dependencies),

            “broken_symlinks”: len(symlinks[“broken”]),

            “valid_symlinks”: len(symlinks[“valid”]),

            “hashed_files”: len(hashes)

        },

        “repositories”: repositories,

        “directories”: directories,

        “files”: files,

        “configurations”: configs,

        “dependencies”: dependencies,

        “symlinks”: symlinks,

        “hashes”: hashes

    }

    # Generate machine-readable reports.

    write_json(
        OUTPUT / “workspace-map.json”,
        manifest
    )

    write_json(
        OUTPUT / “file-hashes.json”,
        hashes
    )

    write_json(
        OUTPUT / “dependencies.json”,
        {
            “generated_at”: timestamp(),
            “projects”: dependencies
        }
    )

    write_json(
        OUTPUT / “symlink-audit.json”,
        symlinks
    )

    # Generate human-readable inventory.

    generate_inventory(
        directories,
        files
    )

    # Generate workspace.

    generate_workspace(repositories)

    # Print summary.

    print()
    print(“=“ * 55)
    print(“          MEDORBITS CENTRAL CONNECTOR”)
    print(“=“ * 55)

    print(f”Version:             {VERSION}”)
    print(f”Root:                {ROOT}”)
    print(f”Directories:         {len(directories)}”)
    print(f”Files:               {len(files)}”)
    print(f”Repositories:        {len(repositories)}”)
    print(f”Configurations:      {len(configs)}”)
    print(f”Dependency projects: {len(dependencies)}”)
    print(f”Broken symlinks:     {len(symlinks[‘broken’])}”)
    print(f”Valid symlinks:      {len(symlinks[‘valid’])}”)
    print(f”Hashed files:        {len(hashes)}”)

    print(“=“ * 55)

    print(“\nGENERATED FILES:”)

    generated_files = [
        “ROOT_SYSTEM/workspace-map.json”,
        “ROOT_SYSTEM/PROJECT_INVENTORY.md”,
        “ROOT_SYSTEM/file-hashes.json”,
        “ROOT_SYSTEM/dependencies.json”,
        “ROOT_SYSTEM/symlink-audit.json”,
        “MEDORBITS.code-workspace”
    ]

    for filename in generated_files:
        print(f”  [OK] {filename}”)

    print(“\n[ROOT CONNECTOR] Scan completed successfully.”)

    return manifest


# ============================================================
# COMMAND LINE
# ============================================================

def parse_arguments():

    parser = argparse.ArgumentParser(
        description=(
            “MedOrbits Central Repository “
            “and Project Connector”
        )
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits Root Connector {VERSION}”
    )

    return parser.parse_args()


# ============================================================
# ENTRY POINT
# ============================================================

def main() -> int:

    parse_arguments()

    if not ROOT.is_dir():
        print(
            “[FATAL] Repository root is not a directory.”,
            file=sys.stderr
        )
        return 2

    if SCRIPT_FILE.parent != ROOT:
        print(
            “[FATAL] Connector must reside in repository root.”,
            file=sys.stderr
        )
        return 2

    try:

        generate_reports()

        return 0

    except KeyboardInterrupt:

        print(
            “\n[INTERRUPTED] Repository scan cancelled.”,
            file=sys.stderr
        )

        return 130

    except Exception as error:

        print(
            f”\n[FATAL] Connector failed: {error}”,
            file=sys.stderr
        )

        return 2


if __name__ == “__main__”:
    raise SystemExit(main())
