
#!/usr/bin/env python3
“””
MEDORBITS CENTRAL REPOSITORY & PROJECT CONNECTOR
================================================

File: ROOT_CONNECTOR.py
Version: 3.2.0
Python: 3.12+

Purpose:
    - Inventory repository files and directories.
    - Detect nested repositories.
    - Discover project configuration files.
    - Audit symbolic links.
    - Generate dependency reports.
    - Generate SHA-256 file hashes.
    - Generate a VS Code workspace.
    - Generate machine-readable workspace metadata.

Safety:
    - Enforces /repair-config.json.
    - Requires explicit script allowlisting.
    - Dry-run is the default.
    - Requires explicit confirmation before writing.
    - Does not execute application code.
    - Does not install dependencies.
    - Does not access the network.
    - Does not follow directory symbolic links.
    - Creates verified backups outside the repository.
    - Uses atomic report writes.
“””

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import stat
import sys
import tempfile

from datetime import datetime, timezone
from pathlib import Path
from typing import Any


# ============================================================
# CONFIGURATION
# ============================================================

VERSION = “3.2.0”

SCRIPT_FILE = Path(__file__).absolute()
ROOT = SCRIPT_FILE.parent.resolve()

POLICY_FILE = ROOT / “repair-config.json”

OUTPUT = ROOT / “ROOT_SYSTEM”
WORKSPACE_FILE = ROOT / “MEDORBITS.code-workspace”

MAX_FILE_SIZE = 10 * 1024 * 1024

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
    “vendor”,
    “ROOT_SYSTEM”,
    “logs”,
    “backups”,
    “uploads”,
}

REPO_MARKERS = {
    “.git”,
    “package.json”,
    “pyproject.toml”,
    “Cargo.toml”,
    “go.mod”,
    “pom.xml”,
    “composer.json”,
}

PROJECT_CONFIGS = {
    “package.json”,
    “package-lock.json”,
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
    “.pre-commit-config.yaml”,
    “repair-config.json”,
    “VERSION”,
}

GENERATED_REPORTS = (
    “workspace-map.json”,
    “file-hashes.json”,
    “dependencies.json”,
    “symlink-audit.json”,
    “PROJECT_INVENTORY.md”,
)


# ============================================================
# LOGGING
# ============================================================

def log(message: str) -> None:
    print(f”[ROOT CONNECTOR] {message}”)


def warning(message: str) -> None:
    print(f”[WARNING] {message}”, file=sys.stderr)


def timestamp() -> str:
    return datetime.now(timezone.utc).isoformat()


def relative_path(path: Path) -> str:
    try:
        return path.relative_to(ROOT).as_posix()
    except ValueError:
        return str(path)


def sha256_bytes(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open(“rb”) as stream:
        for chunk in iter(
            lambda: stream.read(1024 * 1024),
            b””,
        ):
            digest.update(chunk)

    return digest.hexdigest()


# ============================================================
# POLICY ENFORCEMENT
# ============================================================

def load_policy() -> dict[str, Any]:
    if POLICY_FILE.is_symlink():
        raise RuntimeError(
            “repair-config.json cannot be a symbolic link.”
        )

    if not POLICY_FILE.is_file():
        raise RuntimeError(
            “repair-config.json is missing.”
        )

    with POLICY_FILE.open(
        “r”,
        encoding=“utf-8”,
    ) as stream:
        policy = json.load(stream)

    if not isinstance(policy, dict):
        raise RuntimeError(
            “Repair policy must be a JSON object.”
        )

    return policy


def enforce_policy(
    policy: dict[str, Any],
    apply: bool,
) -> None:

    execution = policy.get(“execution_policy”)

    if not isinstance(execution, dict):
        raise RuntimeError(
            “Missing execution_policy configuration.”
        )

    if execution.get(“mode”) != “explicit_allowlist”:
        raise RuntimeError(
            “Unsupported execution policy mode.”
        )

    if execution.get(“default_action”) != “deny”:
        raise RuntimeError(
            “Repair policy must use default_action=deny.”
        )

    approved = execution.get(
        “approved_python_scripts”,
        [],
    )

    if not isinstance(approved, list):
        raise RuntimeError(
            “approved_python_scripts must be a list.”
        )

    script_name = SCRIPT_FILE.name

    if script_name not in approved:
        raise PermissionError(
            f”{script_name} is not approved by “
            “repair-config.json. Execution denied.”
        )

    if execution.get(
        “execute_unlisted_scripts”
    ) is not False:
        raise RuntimeError(
            “Unlisted script execution must remain disabled.”
        )

    if execution.get(
        “reject_symbolic_link_targets”
    ) is not True:
        raise RuntimeError(
            “Symbolic-link rejection must be enabled.”
        )

    if execution.get(
        “reject_paths_outside_repository”
    ) is not True:
        raise RuntimeError(
            “Repository path restrictions must be enabled.”
        )

    if apply:
        required_flags = (
            “require_backup_before_repair”,
            “verify_backup_before_modification”,
            “require_explicit_confirmation_for_repair”,
            “require_dry_run_before_write”,
            “rollback_on_failed_repair”,
        )

        for flag in required_flags:
            if execution.get(flag) is not True:
                raise PermissionError(
                    f”Required safety setting is disabled: {flag}”
                )

        if execution.get(
            “allow_file_overwrite_without_backup”
        ) is not False:
            raise PermissionError(
                “Unsafe overwrite policy.”
            )

        if execution.get(
            “allow_network_access”
        ) is not False:
            raise PermissionError(
                “Network access must remain disabled.”
            )

        if execution.get(
            “allow_dependency_installation”
        ) is not False:
            raise PermissionError(
                “Dependency installation must remain disabled.”
            )

    log(f”Policy approved: {script_name}”)


# ============================================================
# SAFE PATH HELPERS
# ============================================================

def is_inside_root(path: Path) -> bool:
    try:
        path.resolve().relative_to(ROOT)
        return True
    except (ValueError, OSError):
        return False


def is_excluded(path: Path) -> bool:
    return any(
        part in EXCLUDED
        for part in path.relative_to(ROOT).parts
    )


def safe_regular_file(path: Path) -> bool:
    try:
        metadata = path.lstat()
        return stat.S_ISREG(metadata.st_mode)
    except OSError:
        return False


# ============================================================
# DIRECTORY TRAVERSAL
# ============================================================

def walk_repository():
    “””
    Traverse repository without following directory symlinks.

    Excluded directories are pruned before recursion.
    “””

    for current, dirs, files in os.walk(
        ROOT,
        topdown=True,
        followlinks=False,
    ):
        current_path = Path(current)

        if current_path == OUTPUT:
            dirs[:] = []
            continue

        original_dirs = sorted(dirs)
        original_files = sorted(files)

        dirs[:] = [
            name
            for name in original_dirs
            if name not in EXCLUDED
            and not (current_path / name).is_symlink()
        ]

        yield current_path, original_dirs, original_files


# ============================================================
# DIRECTORY AND REPOSITORY SCAN
# ============================================================

def scan_directories() -> tuple[
    list[str],
    list[dict[str, Any]],
]:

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
                “git_marker_is_directory”: (
                    git_path.is_dir()
                    if git_path.exists()
                    else False
                ),
                “git_marker_is_file”: (
                    git_path.is_file()
                    if git_path.exists()
                    else False
                ),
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
                metadata = path.lstat()

                result.append({
                    “name”: filename,
                    “path”: relative_path(path),
                    “extension”: path.suffix.lower(),
                    “size”: metadata.st_size,
                    “is_symlink”: stat.S_ISLNK(metadata.st_mode),
                    “is_file”: stat.S_ISREG(metadata.st_mode),
                    “is_directory”: stat.S_ISDIR(metadata.st_mode),
                })

            except OSError as error:
                warning(
                    f”Cannot inspect {relative_path(path)}: {error}”
                )

    return sorted(
        result,
        key=lambda item: item[“path”],
    )


# ============================================================
# SYMBOLIC LINK AUDIT
# ============================================================

def check_symlinks() -> dict[str, list[str]]:

    report = {
        “broken”: [],
        “valid”: [],
        “directory”: [],
        “file”: [],
        “external”: [],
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
                elif path.is_file():
                    report[“file”].append(relative)

                if not is_inside_root(path):
                    report[“external”].append(relative)

            except OSError:
                report[“broken”].append(relative)

    for entries in report.values():
        entries.sort()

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
                “path”: relative_path(path),
            })

    return sorted(
        found,
        key=lambda item: item[“path”],
    )


# ============================================================
# DEPENDENCY REPORT
# ============================================================

def generate_dependency_report() -> list[dict[str, Any]]:

    dependencies: list[dict[str, Any]] = []

    for current, _, filenames in walk_repository():

        if “package.json” not in filenames:
            continue

        package = current / “package.json”

        if not safe_regular_file(package):
            continue

        try:
            data = json.loads(
                package.read_text(encoding=“utf-8”)
            )

            if not isinstance(data, dict):
                raise ValueError(
                    “package.json must contain a JSON object.”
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
                ),
            })

        except (OSError, UnicodeError, json.JSONDecodeError, ValueError) as error:
            warning(
                f”Invalid package.json: “
                f”{relative_path(package)}: {error}”
            )

    return dependencies


# ============================================================
# SHA-256 FILE HASHES
# ============================================================

def generate_hash_manifest(
    files: list[dict[str, Any]],
) -> tuple[dict[str, str], list[str]]:

    hashes: dict[str, str] = {}
    skipped: list[str] = []

    for item in files:

        path = ROOT / item[“path”]
        relative = item[“path”]

        if path.is_symlink() or not safe_regular_file(path):
            skipped.append(relative)
            continue

        try:
            size = path.stat().st_size

            if size > MAX_FILE_SIZE:
                skipped.append(relative)
                continue

            hashes[relative] = sha256_file(path)

        except OSError as error:
            warning(f”Hash failed for {relative}: {error}”)
            skipped.append(relative)

    return hashes, skipped


# ============================================================
# WORKSPACE GENERATOR
# ============================================================

def generate_workspace_data(
    repositories: list[dict[str, Any]],
) -> dict[str, Any]:

    folders = [{“path”: “.”}]
    existing = {“.”}

    for repo in repositories:

        repo_path = repo[“path”]

        if not repo_path or repo_path in existing:
            continue

        existing.add(repo_path)

        folders.append({
            “path”: repo_path,
        })

    return {
        “folders”: folders,
        “settings”: {
            “files.exclude”: {
                “**/node_modules”: True,
                “**/__pycache__”: True,
                “**/.git”: True,
                “**/.venv”: True,
                “**/coverage”: True,
                “**/ROOT_SYSTEM”: True,
            },
            “search.exclude”: {
                “**/node_modules”: True,
                “**/dist”: True,
                “**/build”: True,
                “**/coverage”: True,
                “**/.git”: True,
                “**/ROOT_SYSTEM/**”: True,
            },
            “files.encoding”: “utf8”,
            “files.eol”: “\n”,
            “editor.insertSpaces”: True,
            “editor.tabSize”: 4,
        },
    }


# ============================================================
# INVENTORY GENERATOR
# ============================================================

def generate_inventory(
    directories: list[str],
    files: list[dict[str, Any]],
) -> str:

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
        “”,
    ]

    for directory in directories:
        lines.append(f”- `{directory}`”)

    lines.extend([
        “”,
        “## FILES”,
        “”,
    ])

    for item in files:
        lines.append(
            f”- `{item[‘path’]}` ({item[‘size’]} bytes)”
        )

    return “\n”.join(lines) + “\n”


# ============================================================
# REPORT GENERATION
# ============================================================

def build_reports() -> dict[str, bytes]:

    log(“Scanning MedOrbits repository...”)

    directories, repositories = scan_directories()

    files = scan_files()

    symlinks = check_symlinks()

    configs = detect_project_configs()

    dependencies = generate_dependency_report()

    hashes, skipped_hashes = generate_hash_manifest(files)

    generated_at = timestamp()

    manifest = {
        “project”: ROOT.name,
        “version”: VERSION,
        “root”: str(ROOT),
        “generated_at”: generated_at,
        “python_version”: sys.version,
        “summary”: {
            “directories”: len(directories),
            “files”: len(files),
            “repositories”: len(repositories),
            “configurations”: len(configs),
            “dependency_projects”: len(dependencies),
            “broken_symlinks”: len(symlinks[“broken”]),
            “valid_symlinks”: len(symlinks[“valid”]),
            “hashed_files”: len(hashes),
            “skipped_hashes”: len(skipped_hashes),
        },
        “repositories”: repositories,
        “directories”: directories,
        “files”: files,
        “configurations”: configs,
        “dependencies”: dependencies,
        “symlinks”: symlinks,
        “hashes”: hashes,
        “skipped_hashes”: skipped_hashes,
    }

    workspace = generate_workspace_data(repositories)

    inventory = generate_inventory(
        directories,
        files,
    )

    report_data = {
        “workspace-map.json”: manifest,
        “file-hashes.json”: hashes,
        “dependencies.json”: {
            “generated_at”: generated_at,
            “projects”: dependencies,
        },
        “symlink-audit.json”: symlinks,
    }

    reports: dict[str, bytes] = {}

    for filename, data in report_data.items():
        reports[filename] = (
            json.dumps(
                data,
                indent=4,
                ensure_ascii=False,
            ) + “\n”
        ).encode(“utf-8”)

    reports[“PROJECT_INVENTORY.md”] = inventory.encode(“utf-8”)

    workspace_bytes = (
        json.dumps(
            workspace,
            indent=4,
            ensure_ascii=False,
        ) + “\n”
    ).encode(“utf-8”)

    return {
        **{
            str(OUTPUT / name): content
            for name, content in reports.items()
        },
        str(WORKSPACE_FILE): workspace_bytes,
    }


# ============================================================
# BACKUP MANAGEMENT
# ============================================================

def backup_directory() -> Path:

    parent = ROOT.parent

    destination = parent / (
        f”.{ROOT.name}.root-connector-backups”
    )

    if destination.resolve().is_relative_to(ROOT):
        raise RuntimeError(
            “Backup directory must be outside the repository.”
        )

    destination.mkdir(
        parents=True,
        exist_ok=True,
        mode=0o700,
    )

    if destination.is_symlink():
        raise RuntimeError(
            “Backup directory cannot be a symbolic link.”
        )

    return destination.resolve()


def create_backups(
    targets: list[Path],
    backup_root: Path,
) -> dict[Path, Path]:

    backup_folder = backup_root / (
        datetime.now(timezone.utc).strftime(
            “%Y%m%dT%H%M%SZ”
        ) + f”-{os.getpid()}”
    )

    backup_folder.mkdir(
        parents=True,
        exist_ok=False,
        mode=0o700,
    )

    backups: dict[Path, Path] = {}

    for target in targets:

        if not target.exists():
            continue

        if target.is_symlink():
            raise RuntimeError(
                f”Refusing to back up symbolic link: {target}”
            )

        if not target.is_file():
            raise RuntimeError(
                f”Expected regular file: {target}”
            )

        relative = target.relative_to(ROOT)

        destination = backup_folder / relative
        destination.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        shutil.copy2(target, destination)

        if sha256_file(target) != sha256_file(destination):
            raise RuntimeError(
                f”Backup checksum mismatch: {target}”
            )

        backups[target] = destination

        log(f”Verified backup: {relative}”)

    return backups


# ============================================================
# ATOMIC WRITING
# ============================================================

def atomic_write(
    destination: Path,
    content: bytes,
) -> None:

    if not is_inside_root(destination):
        raise RuntimeError(
            f”Output path is outside repository: {destination}”
        )

    if destination.is_symlink():
        raise RuntimeError(
            f”Refusing symbolic-link output: {destination}”
        )

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    existing_mode = None

    if destination.exists():
        if not destination.is_file():
            raise RuntimeError(
                f”Output is not a regular file: {destination}”
            )

        existing_mode = stat.S_IMODE(
            destination.stat().st_mode
        )

    fd, temporary_name = tempfile.mkstemp(
        prefix=“.medorbits-connector-“,
        suffix=“.tmp”,
        dir=destination.parent,
    )

    temporary = Path(temporary_name)

    try:
        with os.fdopen(fd, “wb”) as stream:
            stream.write(content)
            stream.flush()
            os.fsync(stream.fileno())

        if existing_mode is not None:
            os.chmod(temporary, existing_mode)

        os.replace(temporary, destination)

        if sha256_file(destination) != sha256_bytes(content):
            raise RuntimeError(
                f”Output checksum verification failed: {destination}”
            )

    finally:
        if temporary.exists():
            temporary.unlink()


# ============================================================
# REPORT WRITING
# ============================================================

def write_reports(
    reports: dict[str, bytes],
    backups: dict[Path, Path],
) -> None:

    completed: list[Path] = []

    try:
        for filename, content in reports.items():

            destination = Path(filename)

            if destination.exists() and destination not in backups:
                raise RuntimeError(
                    f”Existing output lacks verified backup: {destination}”
                )

            atomic_write(destination, content)
            completed.append(destination)

            log(f”Generated: {relative_path(destination)}”)

    except Exception:
        warning(
            “A report write failed. Restoring existing backed-up files.”
        )

        for destination in reversed(completed):

            backup = backups.get(destination)

            if backup is None:
                warning(
                    “New output was left in place because “
                    “file deletion is disabled by policy: “
                    f”{relative_path(destination)}”
                )
                continue

            try:
                original = backup.read_bytes()

                atomic_write(
                    destination,
                    original,
                )

                warning(
                    f”Restored: {relative_path(destination)}”
                )

            except Exception as rollback_error:
                warning(
                    f”Rollback failed for {destination}: “
                    f”{rollback_error}”
                )

        raise


# ============================================================
# SUMMARY
# ============================================================

def print_summary(reports: dict[str, bytes]) -> None:

    manifest = json.loads(
        reports[str(OUTPUT / “workspace-map.json”)]
    )

    summary = manifest[“summary”]

    print()
    print(“=“ * 55)
    print(“          MEDORBITS CENTRAL CONNECTOR”)
    print(“=“ * 55)

    print(f”Version:             {VERSION}”)
    print(f”Repository:          {ROOT}”)
    print(f”Directories:         {summary[‘directories’]}”)
    print(f”Files:               {summary[‘files’]}”)
    print(f”Repositories:        {summary[‘repositories’]}”)
    print(f”Configurations:      {summary[‘configurations’]}”)
    print(f”Dependency projects: {summary[‘dependency_projects’]}”)
    print(f”Broken symlinks:     {summary[‘broken_symlinks’]}”)
    print(f”Valid symlinks:      {summary[‘valid_symlinks’]}”)
    print(f”Hashed files:        {summary[‘hashed_files’]}”)
    print(f”Skipped hashes:      {summary[‘skipped_hashes’]}”)

    print(“=“ * 55)


# ============================================================
# COMMAND LINE
# ============================================================

def parse_arguments() -> argparse.Namespace:

    parser = argparse.ArgumentParser(
        description=(
            “MedOrbits Central Repository “
            “and Project Connector”
        )
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits Root Connector {VERSION}”,
    )

    mode = parser.add_mutually_exclusive_group()

    mode.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Preview generated reports without writing files.”,
    )

    mode.add_argument(
        “—apply”,
        action=“store_true”,
        help=“Generate reports after explicit confirmation.”,
    )

    parser.add_argument(
        “—confirm-write”,
        action=“store_true”,
        help=“Explicitly authorize report generation.”,
    )

    return parser.parse_args()


# ============================================================
# MAIN
# ============================================================

def main() -> int:

    args = parse_arguments()

    apply = args.apply

    if args.confirm_write and not apply:
        print(
            “[ERROR] —confirm-write requires —apply.”,
            file=sys.stderr,
        )
        return 2

    if apply and not args.confirm_write:
        print(
            “[ERROR] Writing requires —confirm-write.”,
            file=sys.stderr,
        )
        return 2

    try:
        policy = load_policy()

        enforce_policy(
            policy,
            apply=apply,
        )

        if not ROOT.is_dir():
            raise RuntimeError(
                “Repository root is not a directory.”
            )

        if SCRIPT_FILE.is_symlink():
            raise RuntimeError(
                “Connector cannot be a symbolic link.”
            )

        if not is_inside_root(SCRIPT_FILE):
            raise RuntimeError(
                “Connector must reside inside repository root.”
            )

        reports = build_reports()

        print_summary(reports)

        targets = [
            Path(filename)
            for filename in reports
        ]

        execution = policy[“execution_policy”]

        maximum_files = execution.get(
            “maximum_files_per_repair”,
            20,
        )

        if len(targets) > maximum_files:
            raise RuntimeError(
                “Generated output count exceeds policy limit.”
            )

        if not apply:
            print()
            log(“DRY RUN COMPLETED. No files were written.”)
            print()
            print(“Planned outputs:”)

            for target in targets:
                print(f”  {relative_path(target)}”)

            print()
            print(“Writing requires:”)
            print(“  1. Add ROOT_CONNECTOR.py to the approved script list.”)
            print(“  2. Review the dry-run report.”)
            print(“  3. Run with —apply —confirm-write.”)

            return 0

        backup_root = backup_directory()

        backups = create_backups(
            targets,
            backup_root,
        )

        write_reports(
            reports,
            backups,
        )

        print()
        log(“Repository reports generated successfully.”)
        log(f”Backup location: {backup_root}”)

        return 0

    except KeyboardInterrupt:
        warning(“Operation cancelled.”)
        return 130

    except Exception as error:
        print(
            f”\n[FATAL] {type(error).__name__}: {error}”,
            file=sys.stderr,
        )
        return 2


if __name__ == “__main__”:
    raise SystemExit(main())
