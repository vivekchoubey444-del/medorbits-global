#!/usr/bin/env python3
#
# MedOrbits - Advanced Repository Repair, Scaffolding and Git Release Engine
# File: .github/scripts/repository-repair.py
# Version: 2.0.0
#
# Purpose:
#     - Read and inspect repository files and directory structure.
#     - Discover project conventions from existing files.
#     - Create missing standard and project-related support directories.
#     - Scaffold useful documentation and repository support files.
#     - Add missing .gitignore rules without removing existing rules.
#     - Validate JSON files, package.json and package-lock.json.
#     - Optionally synchronize package-lock.json using npm.
#     - Support explicitly requested directory creation.
#     - Generate timestamped JSON and Markdown reports.
#     - Stage only files created or updated by this execution.
#     - Commit validated changes and optionally push to the configured remote.
#     - Support dry-run, check-only, interactive and non-interactive modes.
#
# Safety:
#     - Existing support files are preserved by default.
#     - Existing application source files are never automatically rewritten.
#     - No files or directories are deleted.
#     - Symlink traversal and paths outside the repository are rejected.
#     - Git publishing requires explicit —commit / —push options.
#     - Force push is not supported.
#     - Git staging is limited to files changed by this script.
#     - No credentials, tokens or secrets are generated.
#
# Requirements:
#     Python 3.10+
#     Node.js and npm only for —sync-lockfile.
#     Git only for —commit and —push.
#
# Examples:
#     python .github/scripts/repository-repair.py
#     python .github/scripts/repository-repair.py —dry-run
#     python .github/scripts/repository-repair.py —check
#     python .github/scripts/repository-repair.py —scaffold
#     python .github/scripts/repository-repair.py —mkdir docs/api
#     python .github/scripts/repository-repair.py —sync-lockfile
#     python .github/scripts/repository-repair.py —commit
#     python .github/scripts/repository-repair.py —push
#     python .github/scripts/repository-repair.py —push —yes
#     python .github/scripts/repository-repair.py —root /path/to/repository
#
# Publishing:
#     —commit creates a commit after validation.
#     —push validates, stages, commits and pushes.
#     —yes skips the interactive confirmation prompt.
#     —message sets the commit message.
#     —remote and —branch select the push destination.
#
# Exit codes:
#     0 = Success
#     1 = Repair, validation or Git operation failure
#     2 = Invalid configuration or arguments
#     130 = Interrupted
#

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Sequence


VERSION = “2.0.0”

MAX_PACKAGE_SIZE = 5 * 1024 * 1024
MAX_LOCKFILE_SIZE = 50 * 1024 * 1024
MAX_JSON_SIZE = 10 * 1024 * 1024
MAX_REPORTS = 20

IGNORED_SCAN_DIRECTORIES = {
    “.git”,
    “node_modules”,
    “.next”,
    “.nuxt”,
    “.venv”,
    “venv”,
    “__pycache__”,
    “dist”,
    “build”,
    “coverage”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “.repair-backups”,
}

DEFAULT_IGNORE_RULES = (
    “node_modules/“,
    “.npm/“,
    “.venv/“,
    “venv/“,
    “__pycache__/“,
    “*.py[cod]”,
    “.pytest_cache/“,
    “.mypy_cache/“,
    “.ruff_cache/“,
    “.coverage”,
    “coverage/“,
    “.nyc_output/“,
    “dist/“,
    “build/“,
    “.next/“,
    “.nuxt/“,
    “.DS_Store”,
    “Thumbs.db”,
    “*.log”,
    “.env”,
    “.env.*”,
    “!.env.example”,
    “.repair-backups/“,
    “.github/reports/repository-repair-*.json”,
    “.github/reports/repository-repair-*.md”,
)

DEFAULT_GITIGNORE = “””\
# Dependencies
node_modules/
.npm/

# Python environments and caches
.venv/
venv/
__pycache__/
*.py[cod]
.pytest_cache/
.mypy_cache/
.ruff_cache/
.coverage

# Build and test output
dist/
build/
out/
coverage/
.nyc_output/
.next/
.nuxt/

# Operating system files
.DS_Store
Thumbs.db

# Logs
*.log

# Local environment files
.env
.env.*
!.env.example

# Local repair backups
.repair-backups/
“””

SUPPORT_DIRECTORIES = (
    “.github”,
    “.github/workflows”,
    “.github/scripts”,
    “.github/reports”,
)

SUPPORT_FILES: dict[str, str] = {
    “.editorconfig”: “””\
root = true

[*]
charset = utf-8
end_of_line = lf
insert_final_newline = true
trim_trailing_whitespace = true
indent_style = space
indent_size = 2

[*.py]
indent_size = 4

[Makefile]
indent_style = tab

[*.md]
trim_trailing_whitespace = false
“””,
    “.gitattributes”: “””\
* text=auto

*.js text eol=lf
*.mjs text eol=lf
*.cjs text eol=lf
*.ts text eol=lf
*.tsx text eol=lf
*.json text eol=lf
*.yml text eol=lf
*.yaml text eol=lf
*.py text eol=lf
*.html text eol=lf
*.css text eol=lf
*.md text eol=lf

*.png binary
*.jpg binary
*.jpeg binary
*.webp binary
*.ico binary
*.pdf binary
*.woff binary
*.woff2 binary
“””,
    “.github/README.md”: “””\
# GitHub Repository Automation

This directory contains repository automation, workflows,
validation scripts, issue templates and generated reports.

## Security

- Keep workflow permissions minimal.
- Never commit credentials or private keys.
- Review automation-generated changes.
- Do not bypass required repository checks.
“””,
    “.github/scripts/README.md”: “””\
# Repository Scripts

Store repository-maintenance and validation scripts here.

Scripts should be deterministic, documented, safe to rerun,
and should never expose secret values.

## Repository Repair

```bash
python .github/scripts/repository-repair.py —dry-run
python .github/scripts/repository-repair.py
```

Use `—check` to detect missing support files without modifying
the repository.
“””,
    “.github/reports/README.md”: “””\
# Automated Repository Reports

This directory stores machine-generated repository reports.

Reports must not contain credentials, tokens, personal data,
or other sensitive information.
“””,
    “CONTRIBUTING.md”: “””\
# Contributing

## Before submitting changes

1. Review the repository conventions.
2. Validate changed files.
3. Run the relevant project tests.
4. Review the complete Git diff.
5. Submit changes through the repository’s approved process.

Do not commit secrets, credentials, generated dependencies,
or local environment files.
“””,
    “CHANGELOG.md”: “””\
# Changelog

All notable project changes should be documented in this file.

## Unreleased

- Repository maintenance and documentation updates.
“””,
}

DIRECTORY_READMES: dict[str, str] = {
    “docs”: “””\
# Documentation

Store project documentation, architecture notes, operational
guides and technical references here.

Keep documentation aligned with the current implementation.
“””,
    “tests”: “””\
# Tests

Store automated tests and test fixtures here.

Tests should be deterministic and should not contain credentials
or production customer data.
“””,
    “scripts”: “””\
# Project Scripts

Store repeatable development, maintenance and operational
scripts here.

Document required arguments and avoid destructive defaults.
“””,
    “config”: “””\
# Configuration

Store validated application configuration and configuration
schemas here.

Never store credentials or private environment values.
“””,
    “docs/api”: “””\
# API Documentation

Store API specifications, endpoint references, examples
and integration documentation here.
“””,
    “docs/architecture”: “””\
# Architecture Documentation

Store system architecture, component relationships,
data-flow diagrams and technical decisions here.
“””,
}

SAFE_COMMIT_MESSAGE = “chore: repair and improve repository structure”


@dataclass
class RepairResult:
    created: list[str] = field(default_factory=list)
    updated: list[str] = field(default_factory=list)
    unchanged: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)
    validated: list[str] = field(default_factory=list)
    git_actions: list[str] = field(default_factory=list)

    @property
    def changed(self) -> bool:
        return bool(self.created or self.updated)

    @property
    def successful(self) -> bool:
        return not self.errors


class RepositoryRepair:
    “””Repository inspection, safe scaffolding and controlled Git publishing.”””

    def __init__(self, args: argparse.Namespace) -> None:
        self.root = args.root.expanduser().resolve()
        self.args = args
        self.result = RepairResult()
        self.package: dict[str, Any] | None = None
        self.changed_paths: set[str] = set()
        self.started_at = datetime.now(timezone.utc)
        self.git_available = shutil.which(“git”) is not None

    def log(self, message: str) -> None:
        print(f”[repository-repair] {message}”)

    def error(self, message: str) -> None:
        self.result.errors.append(message)
        print(f”[ERROR] {message}”, file=sys.stderr)

    def warning(self, message: str) -> None:
        self.result.warnings.append(message)
        print(f”[WARNING] {message}”)

    def relative(self, path: Path) -> str:
        try:
            return path.relative_to(self.root).as_posix()
        except ValueError:
            return str(path)

    def safe_path(self, relative: str) -> Path:
        “””Resolve a repository path and reject traversal and symlink components.”””

        if not relative or “\x00” in relative:
            raise ValueError(“Path cannot be empty or contain null bytes.”)

        normalized = relative.replace(“\\”, “/“)
        candidate_input = Path(normalized)

        if candidate_input.is_absolute():
            raise ValueError(f”Absolute paths are not permitted: {relative}”)

        if “..” in candidate_input.parts:
            raise ValueError(f”Parent traversal is not permitted: {relative}”)

        candidate = self.root / candidate_input
        current = self.root

        for part in candidate_input.parts:
            if part in (“”, “.”):
                continue

            current = current / part

            if current.is_symlink():
                raise ValueError(
                    f”Symbolic links are not permitted in repair paths: {relative}”
                )

        try:
            candidate.resolve(strict=False).relative_to(self.root)
        except (ValueError, OSError, RuntimeError) as exc:
            raise ValueError(f”Path escapes repository root: {relative}”) from exc

        return candidate

    @staticmethod
    def atomic_create(path: Path, content: str) -> None:
        “””Atomically create a new file without replacing an existing file.”””

        path.parent.mkdir(parents=True, exist_ok=True)

        fd, temporary_name = tempfile.mkstemp(
            prefix=f”.{path.name}.”,
            suffix=“.tmp”,
            dir=path.parent,
        )
        temporary_path = Path(temporary_name)

        try:
            with os.fdopen(fd, “w”, encoding=“utf-8”, newline=“\n”) as handle:
                handle.write(content)
                handle.flush()
                os.fsync(handle.fileno())

            # Exclusive destination creation: fails if the file already exists.
            os.link(temporary_path, path)

        finally:
            temporary_path.unlink(missing_ok=True)

    @staticmethod
    def atomic_replace(path: Path, content: str) -> None:
        “””Atomically replace a regular file while preserving its mode.”””

        original_mode = path.stat().st_mode
        fd, temporary_name = tempfile.mkstemp(
            prefix=f”.{path.name}.”,
            suffix=“.tmp”,
            dir=path.parent,
        )
        temporary_path = Path(temporary_name)

        try:
            with os.fdopen(fd, “w”, encoding=“utf-8”, newline=“\n”) as handle:
                handle.write(content)
                handle.flush()
                os.fsync(handle.fileno())

            os.chmod(temporary_path, original_mode)
            os.replace(temporary_path, path)

        finally:
            temporary_path.unlink(missing_ok=True)

    def record_created(self, relative: str) -> None:
        self.result.created.append(relative)
        self.changed_paths.add(relative)

    def record_updated(self, relative: str) -> None:
        self.result.updated.append(relative)
        self.changed_paths.add(relative)

    def ensure_directory(self, relative: str) -> None:
        try:
            path = self.safe_path(relative)

            if path.exists():
                if not path.is_dir():
                    self.error(f”Expected directory but found another object: {relative}”)
                else:
                    self.result.unchanged.append(relative)
                return

            if self.args.check:
                self.error(f”Missing required directory: {relative}”)
                return

            if self.args.dry_run:
                self.log(f”Would create directory: {relative}”)
                self.result.created.append(relative)
                return

            path.mkdir(parents=True, exist_ok=True)

            if not path.is_dir():
                self.error(f”Directory creation failed: {relative}”)
                return

            self.record_created(relative)
            self.log(f”Created directory: {relative}”)

        except (OSError, ValueError) as exc:
            self.error(f”Cannot create directory {relative}: {exc}”)

    def ensure_file(self, relative: str, content: str) -> None:
        try:
            path = self.safe_path(relative)

            if path.exists():
                if not path.is_file():
                    self.error(f”Expected file but found another object: {relative}”)
                else:
                    self.result.unchanged.append(relative)
                return

            if self.args.check:
                self.error(f”Missing required file: {relative}”)
                return

            if self.args.dry_run:
                self.log(f”Would create file: {relative}”)
                self.result.created.append(relative)
                return

            self.atomic_create(path, content)
            self.record_created(relative)
            self.log(f”Created file: {relative}”)

        except FileExistsError:
            self.result.unchanged.append(relative)
            self.log(f”Preserved concurrently created file: {relative}”)

        except (OSError, ValueError) as exc:
            self.error(f”Cannot create {relative}: {exc}”)

    def inspect_project(self) -> dict[str, Any]:
        “””Read project metadata and identify existing project conventions.”””

        profile: dict[str, Any] = {
            “name”: self.root.name,
            “package_manager”: “unknown”,
            “has_node”: False,
            “has_python”: False,
            “has_tests”: False,
            “has_docs”: False,
            “directories”: [],
            “files”: [],
        }

        package_path = self.safe_path(“package.json”)

        if package_path.is_file():
            profile[“has_node”] = True

            try:
                package = self.read_json(package_path, MAX_PACKAGE_SIZE)
                if isinstance(package, dict):
                    self.package = package
                    profile[“name”] = package.get(“name”) or profile[“name”]
                    profile[“package_scripts”] = sorted(
                        package.get(“scripts”, {}).keys()
                    ) if isinstance(package.get(“scripts”), dict) else []
            except (OSError, ValueError, UnicodeError, json.JSONDecodeError) as exc:
                self.error(f”Cannot inspect package.json: {exc}”)

        if (self.root / “pyproject.toml”).is_file() or (self.root / “requirements.txt”).is_file():
            profile[“has_python”] = True

        if (self.root / “tests”).is_dir() or (self.root / “test”).is_dir():
            profile[“has_tests”] = True

        if (self.root / “docs”).is_dir():
            profile[“has_docs”] = True

        if (self.root / “pnpm-lock.yaml”).is_file():
            profile[“package_manager”] = “pnpm”
        elif (self.root / “yarn.lock”).is_file():
            profile[“package_manager”] = “yarn”
        elif (self.root / “package-lock.json”).is_file():
            profile[“package_manager”] = “npm”

        try:
            for item in self.root.iterdir():
                if item.is_symlink():
                    continue
                if item.is_dir():
                    profile[“directories”].append(item.name)
                elif item.is_file():
                    profile[“files”].append(item.name)
        except OSError as exc:
            self.warning(f”Unable to inspect repository root entries: {exc}”)

        return profile

    @staticmethod
    def read_json(path: Path, max_size: int) -> Any:
        if path.stat().st_size > max_size:
            raise ValueError(f”{path.name} exceeds the {max_size}-byte size limit”)

        with path.open(“r”, encoding=“utf-8-sig”) as handle:
            return json.load(handle)

    def validate_repository(self) -> bool:
        self.log(“Inspecting repository structure.”)

        if not self.root.exists() or not self.root.is_dir():
            self.error(f”Repository root does not exist: {self.root}”)
            return False

        if not (self.root / “package.json”).is_file():
            self.error(“Required repository file is missing: package.json”)
            return False

        if not (self.root / “.git”).exists():
            self.warning(“No .git entry found. Git publishing will be unavailable.”)

        self.validate_package_json()
        return self.result.successful

    def validate_package_json(self) -> None:
        path = self.safe_path(“package.json”)

        try:
            package = self.read_json(path, MAX_PACKAGE_SIZE)
        except (OSError, UnicodeError, ValueError, json.JSONDecodeError) as exc:
            self.error(f”Invalid package.json: {exc}”)
            return

        if not isinstance(package, dict):
            self.error(“package.json must contain a JSON object.”)
            return

        for field_name in (“name”, “version”):
            value = package.get(field_name)
            if not isinstance(value, str) or not value.strip():
                self.error(f”package.json must define a non-empty {field_name}.”)

        for field_name in (
            “engines”,
            “scripts”,
            “dependencies”,
            “devDependencies”,
            “optionalDependencies”,
        ):
            value = package.get(field_name, {})
            if not isinstance(value, dict):
                self.error(f”package.json {field_name} must be an object.”)

        if self.result.successful:
            self.package = package
            self.result.validated.append(“package.json”)
            self.log(“package.json validation passed.”)

    def create_standard_structure(self) -> None:
        for directory in SUPPORT_DIRECTORIES:
            self.ensure_directory(directory)

        for relative, content in SUPPORT_FILES.items():
            self.ensure_file(relative, content)

    def scaffold_related_files(self, profile: dict[str, Any]) -> None:
        “””Create useful documentation based on directories already in the project.”””

        if not self.args.scaffold:
            return

        self.log(“Discovering related project folders and documentation.”)

        for directory, content in DIRECTORY_READMES.items():
            if directory not in profile[“directories”] and directory not in (
                “docs/api”,
                “docs/architecture”,
            ):
                continue

            readme = f”{directory}/README.md”
            self.ensure_file(readme, content)

        # Create docs subfolders only when a docs directory already exists.
        if profile[“has_docs”]:
            for directory in (“docs/api”, “docs/architecture”):
                self.ensure_directory(directory)
                self.ensure_file(directory + “/README.md”, DIRECTORY_READMES[directory])

        # Create a project-specific root README only when one is absent.
        self.ensure_file(
            “README.md”,
            self.build_root_readme(profile),
        )

    def build_root_readme(self, profile: dict[str, Any]) -> str:
        project_name = str(profile.get(“name”) or self.root.name)
        package_manager = profile.get(“package_manager”, “unknown”)

        commands = [
            “## Repository maintenance”,
            “”,
            “```bash”,
            “python .github/scripts/repository-repair.py —dry-run”,
            “python .github/scripts/repository-repair.py —check”,
            “```”,
        ]

        if package_manager == “npm”:
            commands.extend([
                “”,
                “## Node.js”,
                “”,
                “```bash”,
                “npm install”,
                “npm test”,
                “```”,
            ])

        if profile.get(“has_python”):
            commands.extend([
                “”,
                “## Python”,
                “”,
                “Run the project-specific validation and test commands “
                “documented in the project configuration.”,
            ])

        return (
            f”# {project_name}\n\n”
            “Project documentation and operational guidance.\n\n”
            “## Project structure\n\n”
            “Keep application code, configuration, documentation and tests “
            “in their appropriate project directories.\n\n”
            + “\n”.join(commands)
            + “\n”
        )

    def create_requested_directories(self) -> None:
        for directory in self.args.mkdir:
            self.ensure_directory(directory)

    def ensure_gitignore(self) -> None:
        relative = “.gitignore”

        try:
            path = self.safe_path(relative)

            if not path.exists():
                self.ensure_file(relative, DEFAULT_GITIGNORE)
                return

            if not path.is_file():
                self.error(“.gitignore exists but is not a regular file.”)
                return

            original = path.read_text(encoding=“utf-8-sig”)

            existing = {
                line.strip()
                for line in original.splitlines()
                if line.strip() and not line.lstrip().startswith(“#”)
            }

            missing = [
                rule for rule in DEFAULT_IGNORE_RULES
                if rule not in existing
            ]

            if not missing:
                self.result.unchanged.append(relative)
                return

            if self.args.check:
                self.error(f”.gitignore is missing {len(missing)} standard rules.”)
                return

            updated = original
            if updated and not updated.endswith(“\n”):
                updated += “\n”

            updated += “\n# MedOrbits standard generated and temporary files\n”
            updated += “”.join(f”{rule}\n” for rule in missing)

            if self.args.dry_run:
                self.log(f”Would add {len(missing)} .gitignore entries.”)
                self.result.updated.append(relative)
                return

            # Revalidate immediately before replacement.
            self.safe_path(relative)
            self.atomic_replace(path, updated)
            self.record_updated(relative)
            self.log(f”Added {len(missing)} .gitignore entries.”)

        except (OSError, UnicodeError, ValueError) as exc:
            self.error(f”Cannot update .gitignore: {exc}”)

    def synchronize_lockfile(self) -> None:
        if not self.args.sync_lockfile:
            return

        if self.args.check:
            self.error(“—sync-lockfile cannot be used with —check.”)
            return

        if self.args.dry_run:
            self.log(“Dry-run: npm lockfile synchronization was not executed.”)
            return

        npm = shutil.which(“npm”)
        if not npm:
            self.error(“npm executable was not found.”)
            return

        try:
            self.safe_path(“package.json”)
            self.safe_path(“package-lock.json”)

            command = [
                npm,
                “install”,
                “—package-lock-only”,
                “—ignore-scripts”,
                “—no-audit”,
                “—no-fund”,
            ]

            self.log(“Synchronizing package-lock.json.”)
            completed = subprocess.run(
                command,
                cwd=self.root,
                check=False,
                capture_output=True,
                text=True,
                timeout=600,
            )

        except subprocess.TimeoutExpired:
            self.error(“npm lockfile synchronization timed out.”)
            return
        except (OSError, ValueError) as exc:
            self.error(f”Unable to execute npm: {exc}”)
            return

        if completed.returncode != 0:
            details = (completed.stderr or completed.stdout or “”).strip()[-3000:]
            self.error(
                “npm lockfile synchronization failed.”
                + (f” Output: {details}” if details else “”)
            )
            return

        lock_path = self.root / “package-lock.json”
        if not lock_path.is_file() or lock_path.is_symlink():
            self.error(“npm did not produce a valid package-lock.json.”)
            return

        relative = “package-lock.json”
        if relative not in self.changed_paths:
            self.record_updated(relative)

        self.log(“package-lock.json synchronization completed.”)

    def validate_all_json(self) -> None:
        “””Read and parse repository JSON files, excluding generated/vendor trees.”””

        self.log(“Validating repository JSON files.”)

        count = 0

        for current, directories, filenames in os.walk(self.root, followlinks=False):
            current_path = Path(current)

            directories[:] = [
                name for name in directories
                if name not in IGNORED_SCAN_DIRECTORIES
                and not (current_path / name).is_symlink()
            ]

            for filename in filenames:
                if not filename.lower().endswith(“.json”):
                    continue

                path = current_path / filename

                if path.is_symlink() or not path.is_file():
                    continue

                relative = self.relative(path)

                try:
                    self.safe_path(relative)
                    self.read_json(path, MAX_JSON_SIZE)
                    self.result.validated.append(relative)
                    count += 1
                except json.JSONDecodeError as exc:
                    self.error(
                        f”Invalid JSON in {relative}: “
                        f”line {exc.lineno}, column {exc.colno}: {exc.msg}”
                    )
                except (OSError, UnicodeError, ValueError) as exc:
                    self.error(f”Cannot validate {relative}: {exc}”)

        self.log(f”Validated {count} JSON file(s).”)

    def validate_lockfile(self) -> None:
        package_path = self.root / “package.json”
        lock_path = self.root / “package-lock.json”

        if not lock_path.exists():
            if self.args.sync_lockfile:
                self.error(“package-lock.json was not generated.”)
            else:
                self.warning(“package-lock.json is not present.”)
            return

        try:
            self.safe_path(“package-lock.json”)
            package = self.read_json(package_path, MAX_PACKAGE_SIZE)
            lock = self.read_json(lock_path, MAX_LOCKFILE_SIZE)
        except (OSError, UnicodeError, ValueError, json.JSONDecodeError) as exc:
            self.error(f”Cannot validate package lockfile: {exc}”)
            return

        if not isinstance(package, dict) or not isinstance(lock, dict):
            self.error(“package.json and package-lock.json must contain JSON objects.”)
            return

        lock_version = lock.get(“lockfileVersion”)

        if (
            isinstance(lock_version, bool)
            or not isinstance(lock_version, int)
            or lock_version not in (1, 2, 3)
        ):
            self.error(“package-lock.json must use lockfileVersion 1, 2 or 3.”)

        for key in (“name”, “version”):
            lock_value = lock.get(key)
            package_value = package.get(key)

            if lock_value and package_value and lock_value != package_value:
                self.error(f”package-lock.json {key} does not match package.json.”)

        packages = lock.get(“packages”)

        if packages is not None and not isinstance(packages, dict):
            self.error(“package-lock.json packages must be an object.”)
            return

        if isinstance(packages, dict):
            root_package = packages.get(“”)

            if root_package is not None:
                if not isinstance(root_package, dict):
                    self.error(“Root lockfile package entry must be an object.”)
                    return

                for key in (“name”, “version”):
                    if (
                        root_package.get(key)
                        and package.get(key)
                        and root_package[key] != package[key]
                    ):
                        self.error(f”Root lockfile package {key} mismatch.”)

        if self.result.successful:
            self.result.validated.append(“package-lock.json”)
            self.log(“Lockfile metadata validation passed.”)

    def validate_git_worktree(self) -> bool:
        if not self.git_available:
            self.error(“Git executable is not installed.”)
            return False

        result = self.git([“rev-parse”, “—is-inside-work-tree”], check=False)

        if result.returncode != 0 or result.stdout.strip() != “true”:
            self.error(“The selected repository root is not a Git worktree.”)
            return False

        return True

    def git(self, arguments: list[str], *, check: bool = True) -> subprocess.CompletedProcess[str]:
        completed = subprocess.run(
            [“git”, *arguments],
            cwd=self.root,
            capture_output=True,
            text=True,
            check=False,
            timeout=120,
        )

        if check and completed.returncode != 0:
            detail = (completed.stderr or completed.stdout or “”).strip()
            raise RuntimeError(
                f”git {‘ ‘.join(arguments)} failed”
                + (f”: {detail[-2500:]}” if detail else “”)
            )

        return completed

    def confirm_publish(self) -> bool:
        if self.args.yes:
            return True

        if not sys.stdin.isatty():
            self.error(
                “Git publishing requires an interactive confirmation or —yes.”
            )
            return False

        print(“\nThe validated changes will be staged and published.”)
        print(f”Repository: {self.root}”)
        print(f”Changed paths: {len(self.changed_paths)}”)

        answer = input(“Continue with Git publishing? Type ‘yes’: “).strip()
        return answer.lower() == “yes”

    def publish_git_changes(self) -> None:
        if not (self.args.commit or self.args.push):
            return

        if self.args.check or self.args.dry_run:
            self.error(“Git publishing cannot be combined with —check or —dry-run.”)
            return

        if not self.result.successful:
            self.error(“Git publishing blocked because validation failed.”)
            return

        if not self.validate_git_worktree():
            return

        if not self.changed_paths:
            self.warning(“No script-generated changes are available to commit.”)
            return

        if not self.confirm_publish():
            self.warning(“Git publishing cancelled by user.”)
            return

        try:
            branch_result = self.git(
                [“branch”, “—show-current”],
                check=False,
            )
            branch = self.args.branch or branch_result.stdout.strip()

            if not branch:
                raise RuntimeError(
                    “Cannot determine the current branch. Supply —branch.”
                )

            remote = self.args.remote

            remote_check = self.git(
                [“remote”, “get-url”, remote],
                check=False,
            )

            if remote_check.returncode != 0:
                raise RuntimeError(f”Git remote does not exist: {remote}”)

            paths = sorted(self.changed_paths)

            # Stage only files created or updated by this script.
            self.git([“add”, “—“, *paths])
            self.result.git_actions.append(“Staged script-generated changes.”)

            staged = self.git(
                [“diff”, “—cached”, “—name-only”],
                check=True,
            )
            staged_paths = [
                line.strip()
                for line in staged.stdout.splitlines()
                if line.strip()
            ]

            if not staged_paths:
                self.warning(“No staged changes remain; nothing to commit.”)
                return

            # Prevent accidentally committing pre-existing staged user changes.
            unexpected = sorted(set(staged_paths) - self.changed_paths)

            if unexpected:
                raise RuntimeError(
                    “Unexpected staged paths detected. Commit blocked: “
                    + “, “.join(unexpected[:20])
                )

            self.git([
                “commit”,
                “-m”,
                self.args.message or SAFE_COMMIT_MESSAGE,
            ])
            self.result.git_actions.append(“Created Git commit.”)

            if self.args.push:
                self.git([
                    “push”,
                    remote,
                    f”HEAD:refs/heads/{branch}”,
                ])
                self.result.git_actions.append(
                    f”Pushed commit to {remote}/{branch}.”
                )

        except (OSError, subprocess.TimeoutExpired, RuntimeError) as exc:
            self.error(f”Git publishing failed: {exc}”)

    def render_items(self, items: Sequence[str]) -> str:
        if not items:
            return “- None”
        return “\n”.join(f”- `{item}`” for item in items)

    def generate_report(self) -> None:
        if self.args.no_report or self.args.check:
            return

        report_dir = “.github/reports”
        self.ensure_directory(report_dir)

        timestamp = datetime.now(timezone.utc)
        stamp = timestamp.strftime(“%Y%m%dT%H%M%SZ”)

        markdown_path = f”{report_dir}/repository-repair-{stamp}.md”
        json_path = f”{report_dir}/repository-repair-{stamp}.json”

        status = “PASSED” if self.result.successful else “FAILED”

        report = {
            “tool”: “MedOrbits Repository Repair”,
            “version”: VERSION,
            “timestamp”: timestamp.isoformat(),
            “repository”: str(self.root),
            “status”: status,
            “mode”: “dry-run” if self.args.dry_run else “normal”,
            “summary”: {
                “created”: len(self.result.created),
                “updated”: len(self.result.updated),
                “unchanged”: len(self.result.unchanged),
                “validated”: len(set(self.result.validated)),
                “warnings”: len(self.result.warnings),
                “errors”: len(self.result.errors),
            },
            “result”: asdict(self.result),
        }

        markdown = f”””# MedOrbits Repository Repair Report

## Execution

- Version: `{VERSION}`
- Timestamp: `{timestamp.isoformat()}`
- Repository: `{self.root}`
- Status: **{status}**
- Mode: `{“dry-run” if self.args.dry_run else “normal”}`

## Created

{self.render_items(self.result.created)}

## Updated

{self.render_items(self.result.updated)}

## Preserved

{self.render_items(self.result.unchanged)}

## Validated

{self.render_items(sorted(set(self.result.validated)))}

## Warnings

{self.render_items(self.result.warnings)}

## Errors

{self.render_items(self.result.errors)}

## Git actions

{self.render_items(self.result.git_actions)}

## Safety

- Existing support files are preserved by default.
- Application source code is not automatically rewritten.
- No repository files are deleted.
- Git staging is restricted to files changed by this script.
- No force push is performed.
“””

        try:
            self.ensure_file(markdown_path, markdown)
            self.ensure_file(
                json_path,
                json.dumps(report, indent=2, ensure_ascii=False) + “\n”,
            )
        except (OSError, ValueError) as exc:
            self.error(f”Unable to generate repair report: {exc}”)

    def print_summary(self) -> None:
        print(“\n” + “=“ * 64)
        print(“MEDORBITS REPOSITORY REPAIR SUMMARY”)
        print(“=“ * 64)
        print(f”Created:   {len(self.result.created)}”)
        print(f”Updated:   {len(self.result.updated)}”)
        print(f”Unchanged: {len(self.result.unchanged)}”)
        print(f”Validated: {len(set(self.result.validated))}”)
        print(f”Warnings:  {len(self.result.warnings)}”)
        print(f”Errors:    {len(self.result.errors)}”)
        print(“-“ * 64)
        print(“RESULT: SUCCESS” if self.result.successful else “RESULT: FAILED”)
        print(“=“ * 64)

    def run(self) -> int:
        self.log(f”MedOrbits Repository Repair v{VERSION}”)
        self.log(f”Root: {self.root}”)

        if not self.validate_repository():
            self.print_summary()
            return 1

        profile = self.inspect_project()

        self.create_standard_structure()
        self.create_requested_directories()
        self.scaffold_related_files(profile)
        self.ensure_gitignore()

        self.synchronize_lockfile()

        # Validate after modifications, before any Git publishing.
        self.validate_all_json()
        self.validate_lockfile()

        if self.result.successful:
            self.log(“Repository validation completed successfully.”)
        else:
            self.log(“Validation errors detected. Git publishing is disabled.”)

        self.generate_report()

        # Reports are JSON too; validate all JSON one final time before publishing.
        if self.result.successful and not self.args.no_report and not self.args.check:
            report_files = [
                path for path in self.changed_paths
                if path.endswith(“.json”)
            ]
            for relative in report_files:
                try:
                    self.read_json(self.safe_path(relative), MAX_JSON_SIZE)
                except (OSError, ValueError, UnicodeError, json.JSONDecodeError) as exc:
                    self.error(f”Generated report JSON is invalid ({relative}): {exc}”)

        self.publish_git_changes()
        self.print_summary()

        if not self.result.successful:
            return 1

        if self.args.check:
            self.log(“Check completed successfully.”)
        elif self.args.dry_run:
            self.log(“Dry-run completed. No repair changes were written.”)
        else:
            self.log(“Repository maintenance completed successfully.”)

        return 0


def discover_root() -> Path:
    “””Discover the repository root from this script’s location or working directory.”””

    script = Path(__file__).resolve()

    if len(script.parents) >= 3:
        candidate = script.parents[2]
        if (candidate / “package.json”).is_file():
            return candidate

    current = Path.cwd().resolve()

    for candidate in (current, *current.parents):
        if (candidate / “package.json”).is_file():
            return candidate

    return current


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            “Inspect, repair, scaffold, validate and optionally publish “
            “MedOrbits repository changes.”
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(“—root”, type=Path, default=None)
    parser.add_argument(“—dry-run”, action=“store_true”)
    parser.add_argument(“—check”, action=“store_true”)
    parser.add_argument(“—scaffold”, action=“store_true”,
                        help=“Create useful documentation based on existing project folders.”)
    parser.add_argument(“—mkdir”, action=“append”, default=[],
                        metavar=“RELATIVE_PATH”,
                        help=“Create an additional repository directory. Repeatable.”)
    parser.add_argument(“—sync-lockfile”, action=“store_true”)
    parser.add_argument(“—no-report”, action=“store_true”)

    parser.add_argument(“—commit”, action=“store_true”,
                        help=“Commit validated files created or updated by this script.”)
    parser.add_argument(“—push”, action=“store_true”,
                        help=“Commit and push validated script-generated changes.”)
    parser.add_argument(“—yes”, action=“store_true”,
                        help=“Skip the interactive Git publishing confirmation.”)
    parser.add_argument(“—message”, default=None,
                        help=“Git commit message.”)
    parser.add_argument(“—remote”, default=“origin”,
                        help=“Git remote used by —push.”)
    parser.add_argument(“—branch”, default=None,
                        help=“Destination branch used by —push.”)

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits Repository Repair {VERSION}”,
    )

    args = parser.parse_args()

    if args.root is None:
        args.root = discover_root()

    if args.dry_run and args.check:
        parser.error(“—dry-run and —check cannot be used together.”)

    if args.check and args.sync_lockfile:
        parser.error(“—check and —sync-lockfile cannot be used together.”)

    if args.check and (args.commit or args.push):
        parser.error(“—check cannot be combined with Git publishing.”)

    if args.dry_run and (args.commit or args.push):
        parser.error(“—dry-run cannot be combined with Git publishing.”)

    if args.push:
        args.commit = True

    if args.yes and not (args.commit or args.push):
        parser.error(“—yes requires —commit or —push.”)

    if args.branch and not args.push:
        parser.error(“—branch requires —push.”)

    if args.remote.strip() == “”:
        parser.error(“—remote cannot be empty.”)

    for directory in args.mkdir:
        normalized = directory.replace(“\\”, “/“)
        path = Path(normalized)

        if path.is_absolute() or “..” in path.parts:
            parser.error(f”Unsafe —mkdir path: {directory}”)

    return args


def main() -> int:
    try:
        args = parse_arguments()
        repair = RepositoryRepair(args)
        return repair.run()

    except KeyboardInterrupt:
        print(“\nOperation cancelled.”, file=sys.stderr)
        return 130

    except Exception as exc:
        print(f”[FATAL] Repository repair failed: {exc}”, file=sys.stderr)
        return 1


if __name__ == “__main__”:
    raise SystemExit(main())
