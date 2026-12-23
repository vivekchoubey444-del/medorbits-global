#!/usr/bin/env python3
# =============================================================================
# MEDORBITS GLOBAL
# Advanced Repository Repair, Scaffolding and Git Release Engine
# File: .github/scripts/repository-repair.py
# Version: 3.0.0
#
# Features:
#   - Repository discovery and project profiling
#   - Standard repository structure creation
#   - Project-aware documentation scaffolding
#   - Optional forced refresh of generated support files
#   - Gitignore rule synchronization
#   - JSON validation with duplicate-key detection
#   - package.json and package-lock.json validation
#   - Optional npm lockfile synchronization
#   - Timestamped JSON and Markdown reports
#   - Git status and change inspection
#   - Automated staging, commit and push
#   - Dry-run, check-only and unattended automation modes
#
# Requirements:
#   Python 3.10+
#   Node.js/npm for --sync-lockfile
#   Git for --commit or --push
#
# Examples:
#   python .github/scripts/repository-repair.py
#   python .github/scripts/repository-repair.py --dry-run
#   python .github/scripts/repository-repair.py --check
#   python .github/scripts/repository-repair.py --scaffold
#   python .github/scripts/repository-repair.py --mkdir docs/api
#   python .github/scripts/repository-repair.py --sync-lockfile
#   python .github/scripts/repository-repair.py --force-update
#   python .github/scripts/repository-repair.py --auto
#   python .github/scripts/repository-repair.py --auto --commit
#   python .github/scripts/repository-repair.py --auto --push
#
# Exit codes:
#   0   Success
#   1   Repair, validation or Git operation failure
#   2   Invalid arguments
#   130 Interrupted
# =============================================================================

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Sequence


VERSION = "3.0.0"

MAX_PACKAGE_SIZE = 5 * 1024 * 1024
MAX_LOCKFILE_SIZE = 50 * 1024 * 1024
MAX_JSON_SIZE = 10 * 1024 * 1024
MAX_COMMAND_OUTPUT = 5000

IGNORED_SCAN_DIRECTORIES = {
    ".git",
    "node_modules",
    ".next",
    ".nuxt",
    ".venv",
    "venv",
    "__pycache__",
    "dist",
    "build",
    "coverage",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".repair-backups",
}

DEFAULT_IGNORE_RULES = (
    "node_modules/",
    ".npm/",
    ".venv/",
    "venv/",
    "__pycache__/",
    "*.py[cod]",
    ".pytest_cache/",
    ".mypy_cache/",
    ".ruff_cache/",
    ".coverage",
    "coverage/",
    ".nyc_output/",
    "dist/",
    "build/",
    ".next/",
    ".nuxt/",
    ".DS_Store",
    "Thumbs.db",
    "*.log",
    ".env",
    ".env.*",
    "!.env.example",
    ".repair-backups/",
    ".github/reports/repository-repair-*.json",
    ".github/reports/repository-repair-*.md",
)

DEFAULT_GITIGNORE = """\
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

# Generated repository repair reports
.github/reports/repository-repair-*.json
.github/reports/repository-repair-*.md
"""

SUPPORT_DIRECTORIES = (
    ".github",
    ".github/workflows",
    ".github/scripts",
    ".github/reports",
)

SUPPORT_FILES: dict[str, str] = {
    ".editorconfig": """\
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
""",
    ".gitattributes": """\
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
""",
    ".github/README.md": """\
# GitHub Repository Automation

This directory contains repository automation, workflows,
validation scripts, issue templates and generated reports.

## Automation

- Keep workflow permissions minimal.
- Run validation before publishing changes.
- Review generated reports and Git changes.
- Never commit credentials or private keys.
""",
    ".github/scripts/README.md": """\
# Repository Scripts

Store repository-maintenance and validation scripts here.

## Repository Repair

```bash
python .github/scripts/repository-repair.py --dry-run
python .github/scripts/repository-repair.py --check
python .github/scripts/repository-repair.py --scaffold
```

For unattended maintenance:

```bash
python .github/scripts/repository-repair.py --auto
```

Use `--force-update` to refresh existing generated support files.
""",
    ".github/reports/README.md": """\
# Automated Repository Reports

This directory stores machine-generated repository reports.

Reports contain execution summaries, validation results,
repository maintenance actions and Git operation results.

Do not include credentials, tokens or private environment values.
""",
    "CONTRIBUTING.md": """\
# Contributing

## Before submitting changes

1. Review the repository conventions.
2. Validate changed files.
3. Run the relevant project tests.
4. Review the complete Git diff.
5. Submit changes through the approved repository process.

Do not commit secrets, credentials or local environment files.
""",
    "CHANGELOG.md": """\
# Changelog

All notable project changes should be documented here.

## Unreleased

- Repository maintenance and automation improvements.
""",
}

DIRECTORY_READMES: dict[str, str] = {
    "docs": """\
# Documentation

Store project documentation, architecture notes, operational
guides and technical references here.

Keep documentation aligned with the current implementation.
""",
    "tests": """\
# Tests

Store automated tests and test fixtures here.

Tests should be deterministic and should not contain credentials
or production customer data.
""",
    "test": """\
# Tests

Store automated tests and test fixtures here.

Keep test data separate from production data.
""",
    "scripts": """\
# Project Scripts

Store repeatable development, maintenance and operational
scripts here.

Document required arguments and expected behavior.
""",
    "config": """\
# Configuration

Store validated application configuration and configuration
schemas here.

Never store credentials or private environment values.
""",
    "docs/api": """\
# API Documentation

Store API specifications, endpoint references, examples
and integration documentation here.
""",
    "docs/architecture": """\
# Architecture Documentation

Store system architecture, component relationships,
data-flow diagrams and technical decisions here.
""",
}

DEFAULT_COMMIT_MESSAGE = "chore: repair and improve repository structure"


@dataclass
class RepairResult:
    created: list[str] = field(default_factory=list)
    updated: list[str] = field(default_factory=list)
    unchanged: list[str] = field(default_factory=list)
    validated: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)
    git_actions: list[str] = field(default_factory=list)

    @property
    def changed(self) -> bool:
        return bool(self.created or self.updated)

    @property
    def successful(self) -> bool:
        return not self.errors


class DuplicateJSONKeyError(ValueError):
    """Raised when a JSON object contains duplicate keys."""


def reject_duplicate_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise DuplicateJSONKeyError(
                f"Duplicate JSON object key: {key!r}"
            )
        result[key] = value

    return result


class RepositoryRepair:
    """Repository inspection, scaffolding, validation and publishing."""

    def __init__(self, args: argparse.Namespace) -> None:
        self.args = args
        self.root = args.root.expanduser().resolve()
        self.result = RepairResult()
        self.package: dict[str, Any] | None = None
        self.changed_paths: set[str] = set()
        self.started_at = datetime.now(timezone.utc)
        self.profile: dict[str, Any] = {}
        self.git_available = shutil.which("git") is not None

    def log(self, message: str) -> None:
        print(f"[repository-repair] {message}")

    def error(self, message: str) -> None:
        self.result.errors.append(message)
        print(f"[ERROR] {message}", file=sys.stderr)

    def warning(self, message: str) -> None:
        self.result.warnings.append(message)
        print(f"[WARNING] {message}")

    def relative(self, path: Path) -> str:
        try:
            return path.relative_to(self.root).as_posix()
        except ValueError:
            return str(path)

    def safe_path(self, relative: str) -> Path:
        """Resolve repository-relative paths and reject traversal/symlinks."""

        if not relative or "\x00" in relative:
            raise ValueError("Path cannot be empty or contain null bytes.")

        normalized = relative.replace("\\", "/")
        input_path = Path(normalized)

        if input_path.is_absolute():
            raise ValueError(f"Absolute paths are not permitted: {relative}")

        if ".." in input_path.parts:
            raise ValueError(f"Parent traversal is not permitted: {relative}")

        candidate = self.root / input_path
        current = self.root

        for part in input_path.parts:
            if part in ("", "."):
                continue

            current = current / part

            if current.is_symlink():
                raise ValueError(
                    f"Symbolic links are not permitted in repair paths: {relative}"
                )

        try:
            candidate.resolve(strict=False).relative_to(self.root)
        except (ValueError, OSError, RuntimeError) as exc:
            raise ValueError(
                f"Path escapes repository root: {relative}"
            ) from exc

        return candidate

    @staticmethod
    def atomic_create(path: Path, content: str) -> None:
        """Create a file atomically without replacing an existing file."""

        path.parent.mkdir(parents=True, exist_ok=True)

        fd, temporary_name = tempfile.mkstemp(
            prefix=f".{path.name}.",
            suffix=".tmp",
            dir=path.parent,
        )
        temporary_path = Path(temporary_name)

        try:
            with os.fdopen(
                fd,
                "w",
                encoding="utf-8",
                newline="\n",
            ) as handle:
                handle.write(content)
                handle.flush()
                os.fsync(handle.fileno())

            os.link(temporary_path, path)

        finally:
            temporary_path.unlink(missing_ok=True)

    @staticmethod
    def atomic_replace(path: Path, content: str) -> None:
        """Atomically replace an existing regular file."""

        original_mode = path.stat().st_mode

        fd, temporary_name = tempfile.mkstemp(
            prefix=f".{path.name}.",
            suffix=".tmp",
            dir=path.parent,
        )
        temporary_path = Path(temporary_name)

        try:
            with os.fdopen(
                fd,
                "w",
                encoding="utf-8",
                newline="\n",
            ) as handle:
                handle.write(content)
                handle.flush()
                os.fsync(handle.fileno())

            os.chmod(temporary_path, original_mode)
            os.replace(temporary_path, path)

        finally:
            temporary_path.unlink(missing_ok=True)

    def record_created(self, relative: str) -> None:
        if relative not in self.result.created:
            self.result.created.append(relative)
        self.changed_paths.add(relative)

    def record_updated(self, relative: str) -> None:
        if relative not in self.result.updated:
            self.result.updated.append(relative)
        self.changed_paths.add(relative)

    def record_validated(self, relative: str) -> None:
        if relative not in self.result.validated:
            self.result.validated.append(relative)

    def ensure_directory(self, relative: str) -> None:
        try:
            path = self.safe_path(relative)

            if path.exists():
                if not path.is_dir():
                    self.error(
                        f"Expected directory but found another object: {relative}"
                    )
                elif relative not in self.result.unchanged:
                    self.result.unchanged.append(relative)
                return

            if self.args.check:
                self.error(f"Missing required directory: {relative}")
                return

            if self.args.dry_run:
                self.log(f"Would create directory: {relative}")
                self.record_created(relative)
                return

            path.mkdir(parents=True, exist_ok=True)

            if not path.is_dir():
                self.error(f"Directory creation failed: {relative}")
                return

            self.record_created(relative)
            self.log(f"Created directory: {relative}")

        except (OSError, ValueError) as exc:
            self.error(f"Cannot create directory {relative}: {exc}")

    def ensure_file(self, relative: str, content: str) -> None:
        try:
            path = self.safe_path(relative)

            if path.exists():
                if not path.is_file():
                    self.error(
                        f"Expected file but found another object: {relative}"
                    )
                    return

                if not self.args.force_update:
                    if relative not in self.result.unchanged:
                        self.result.unchanged.append(relative)
                    return

                current = path.read_text(encoding="utf-8")

                if current == content:
                    if relative not in self.result.unchanged:
                        self.result.unchanged.append(relative)
                    return

                if self.args.check:
                    self.error(f"Generated support file differs: {relative}")
                    return

                if self.args.dry_run:
                    self.log(f"Would update support file: {relative}")
                    self.record_updated(relative)
                    return

                self.safe_path(relative)
                self.atomic_replace(path, content)
                self.record_updated(relative)
                self.log(f"Updated support file: {relative}")
                return

            if self.args.check:
                self.error(f"Missing required file: {relative}")
                return

            if self.args.dry_run:
                self.log(f"Would create file: {relative}")
                self.record_created(relative)
                return

            self.atomic_create(path, content)
            self.record_created(relative)
            self.log(f"Created file: {relative}")

        except FileExistsError:
            if relative not in self.result.unchanged:
                self.result.unchanged.append(relative)
            self.log(f"Preserved concurrently created file: {relative}")

        except (OSError, UnicodeError, ValueError) as exc:
            self.error(f"Cannot create or update {relative}: {exc}")

    @staticmethod
    def read_json(path: Path, max_size: int) -> Any:
        size = path.stat().st_size

        if size > max_size:
            raise ValueError(
                f"{path.name} exceeds the {max_size}-byte size limit"
            )

        with path.open("r", encoding="utf-8-sig") as handle:
            return json.load(
                handle,
                object_pairs_hook=reject_duplicate_keys,
            )

    def inspect_project(self) -> dict[str, Any]:
        """Discover project metadata and existing repository conventions."""

        profile: dict[str, Any] = {
            "name": self.root.name,
            "package_manager": "unknown",
            "has_node": False,
            "has_python": False,
            "has_tests": False,
            "has_docs": False,
            "has_readme": False,
            "directories": [],
            "files": [],
            "package_scripts": [],
        }

        package_path = self.safe_path("package.json")

        if package_path.is_file():
            profile["has_node"] = True

            try:
                package = self.read_json(package_path, MAX_PACKAGE_SIZE)

                if isinstance(package, dict):
                    self.package = package
                    profile["name"] = (
                        package.get("name") or profile["name"]
                    )

                    scripts = package.get("scripts", {})
                    if isinstance(scripts, dict):
                        profile["package_scripts"] = sorted(scripts)

            except (
                OSError,
                ValueError,
                UnicodeError,
                json.JSONDecodeError,
            ) as exc:
                self.error(f"Cannot inspect package.json: {exc}")

        profile["has_python"] = (
            (self.root / "pyproject.toml").is_file()
            or (self.root / "requirements.txt").is_file()
            or (self.root / "setup.py").is_file()
        )

        profile["has_tests"] = (
            (self.root / "tests").is_dir()
            or (self.root / "test").is_dir()
        )

        profile["has_docs"] = (self.root / "docs").is_dir()
        profile["has_readme"] = (self.root / "README.md").is_file()

        if (self.root / "pnpm-lock.yaml").is_file():
            profile["package_manager"] = "pnpm"
        elif (self.root / "yarn.lock").is_file():
            profile["package_manager"] = "yarn"
        elif (self.root / "package-lock.json").is_file():
            profile["package_manager"] = "npm"

        try:
            for item in self.root.iterdir():
                if item.is_symlink():
                    continue

                if item.is_dir():
                    profile["directories"].append(item.name)
                elif item.is_file():
                    profile["files"].append(item.name)

        except OSError as exc:
            self.warning(f"Unable to inspect repository root: {exc}")

        profile["directories"].sort()
        profile["files"].sort()

        self.profile = profile
        return profile

    def validate_repository(self) -> bool:
        self.log("Inspecting repository.")

        if not self.root.exists() or not self.root.is_dir():
            self.error(f"Repository root does not exist: {self.root}")
            return False

        if not (self.root / "package.json").is_file():
            self.error("Required repository file is missing: package.json")
            return False

        self.validate_package_json()
        return self.result.successful

    def validate_package_json(self) -> None:
        try:
            path = self.safe_path("package.json")
            package = self.read_json(path, MAX_PACKAGE_SIZE)

        except (
            OSError,
            UnicodeError,
            ValueError,
            json.JSONDecodeError,
        ) as exc:
            self.error(f"Invalid package.json: {exc}")
            return

        if not isinstance(package, dict):
            self.error("package.json must contain a JSON object.")
            return

        for field_name in ("name", "version"):
            value = package.get(field_name)

            if not isinstance(value, str) or not value.strip():
                self.error(
                    f"package.json must define a non-empty {field_name}."
                )

        for field_name in (
            "engines",
            "scripts",
            "dependencies",
            "devDependencies",
            "optionalDependencies",
        ):
            value = package.get(field_name, {})

            if not isinstance(value, dict):
                self.error(
                    f"package.json {field_name} must be an object."
                )

        if self.result.successful:
            self.package = package
            self.record_validated("package.json")
            self.log("package.json validation passed.")

    def create_standard_structure(self) -> None:
        self.log("Creating standard repository structure.")

        for directory in SUPPORT_DIRECTORIES:
            self.ensure_directory(directory)

        for relative, content in SUPPORT_FILES.items():
            self.ensure_file(relative, content)

    def build_root_readme(self, profile: dict[str, Any]) -> str:
        project_name = str(profile.get("name") or self.root.name)
        package_manager = profile.get("package_manager", "unknown")

        sections = [
            f"# {project_name}",
            "",
            "Project documentation and operational guidance.",
            "",
            "## Repository structure",
            "",
            "Keep application code, configuration, documentation and tests",
            "in their appropriate project directories.",
            "",
            "## Repository maintenance",
            "",
            "```bash",
            "python .github/scripts/repository-repair.py --dry-run",
            "python .github/scripts/repository-repair.py --check",
            "python .github/scripts/repository-repair.py --scaffold",
            "```",
        ]

        if package_manager == "npm":
            sections.extend([
                "",
                "## Node.js",
                "",
                "```bash",
                "npm install",
                "npm test",
                "```",
            ])

        if profile.get("has_python"):
            sections.extend([
                "",
                "## Python",
                "",
                "Run the project-specific validation and test commands",
                "documented in the project configuration.",
            ])

        return "\n".join(sections) + "\n"

    def scaffold_related_files(self, profile: dict[str, Any]) -> None:
        if not self.args.scaffold:
            return

        self.log("Scaffolding project documentation.")

        existing_directories = set(profile["directories"])

        for directory, content in DIRECTORY_READMES.items():
            top_level = directory.split("/", 1)[0]

            if (
                top_level not in existing_directories
                and directory not in ("docs/api", "docs/architecture")
            ):
                continue

            if directory in ("docs/api", "docs/architecture"):
                continue

            self.ensure_file(f"{directory}/README.md", content)

        if profile["has_docs"]:
            for directory in ("docs/api", "docs/architecture"):
                self.ensure_directory(directory)
                self.ensure_file(
                    f"{directory}/README.md",
                    DIRECTORY_READMES[directory],
                )

        self.ensure_file(
            "README.md",
            self.build_root_readme(profile),
        )

    def create_requested_directories(self) -> None:
        for directory in self.args.mkdir:
            self.ensure_directory(directory)

    def ensure_gitignore(self) -> None:
        relative = ".gitignore"

        try:
            path = self.safe_path(relative)

            if not path.exists():
                self.ensure_file(relative, DEFAULT_GITIGNORE)
                return

            if not path.is_file():
                self.error(".gitignore exists but is not a regular file.")
                return

            original = path.read_text(encoding="utf-8-sig")

            existing = {
                line.strip()
                for line in original.splitlines()
                if line.strip()
                and not line.lstrip().startswith("#")
            }

            missing = [
                rule
                for rule in DEFAULT_IGNORE_RULES
                if rule not in existing
            ]

            if not missing:
                self.result.unchanged.append(relative)
                return

            if self.args.check:
                self.error(
                    f".gitignore is missing {len(missing)} standard rules."
                )
                return

            updated = original

            if updated and not updated.endswith("\n"):
                updated += "\n"

            updated += (
                "\n# MedOrbits standard generated and temporary files\n"
            )
            updated += "".join(f"{rule}\n" for rule in missing)

            if self.args.dry_run:
                self.log(
                    f"Would add {len(missing)} .gitignore entries."
                )
                self.record_updated(relative)
                return

            self.safe_path(relative)
            self.atomic_replace(path, updated)
            self.record_updated(relative)

            self.log(f"Added {len(missing)} .gitignore entries.")

        except (OSError, UnicodeError, ValueError) as exc:
            self.error(f"Cannot update .gitignore: {exc}")

    def synchronize_lockfile(self) -> None:
        if not self.args.sync_lockfile:
            return

        if self.args.check:
            self.error("--sync-lockfile cannot be used with --check.")
            return

        if self.args.dry_run:
            self.log(
                "Dry-run: npm lockfile synchronization was not executed."
            )
            return

        npm = shutil.which("npm")

        if not npm:
            self.error("npm executable was not found.")
            return

        try:
            self.safe_path("package.json")
            self.safe_path("package-lock.json")

            command = [
                npm,
                "install",
                "--package-lock-only",
                "--ignore-scripts",
                "--no-audit",
                "--no-fund",
            ]

            self.log("Synchronizing package-lock.json.")

            completed = subprocess.run(
                command,
                cwd=self.root,
                check=False,
                capture_output=True,
                text=True,
                timeout=600,
            )

        except subprocess.TimeoutExpired:
            self.error("npm lockfile synchronization timed out.")
            return

        except (OSError, ValueError) as exc:
            self.error(f"Unable to execute npm: {exc}")
            return

        if completed.returncode != 0:
            details = (
                completed.stderr or completed.stdout or ""
            ).strip()[-MAX_COMMAND_OUTPUT:]

            self.error(
                "npm lockfile synchronization failed."
                + (f" Output: {details}" if details else "")
            )
            return

        lock_path = self.safe_path("package-lock.json")

        if not lock_path.is_file():
            self.error("npm did not produce package-lock.json.")
            return

        self.record_updated("package-lock.json")
        self.log("package-lock.json synchronization completed.")

    def validate_all_json(self) -> None:
        """Parse all eligible JSON files and reject duplicate object keys."""

        self.log("Validating repository JSON files.")

        count = 0

        for current, directories, filenames in os.walk(
            self.root,
            followlinks=False,
        ):
            current_path = Path(current)

            directories[:] = [
                name
                for name in directories
                if name not in IGNORED_SCAN_DIRECTORIES
                and not (current_path / name).is_symlink()
            ]

            for filename in filenames:
                if not filename.lower().endswith(".json"):
                    continue

                path = current_path / filename

                if path.is_symlink() or not path.is_file():
                    continue

                relative = self.relative(path)

                try:
                    self.safe_path(relative)
                    self.read_json(path, MAX_JSON_SIZE)
                    self.record_validated(relative)
                    count += 1

                except json.JSONDecodeError as exc:
                    self.error(
                        f"Invalid JSON in {relative}: "
                        f"line {exc.lineno}, column {exc.colno}: {exc.msg}"
                    )

                except (
                    OSError,
                    UnicodeError,
                    ValueError,
                ) as exc:
                    self.error(f"Cannot validate {relative}: {exc}")

        self.log(f"Validated {count} JSON file(s).")

    def validate_lockfile(self) -> None:
        package_path = self.safe_path("package.json")
        lock_path = self.safe_path("package-lock.json")

        if not lock_path.exists():
            if self.args.sync_lockfile:
                self.error("package-lock.json was not generated.")
            else:
                self.warning("package-lock.json is not present.")
            return

        try:
            package = self.read_json(
                package_path,
                MAX_PACKAGE_SIZE,
            )
            lock = self.read_json(
                lock_path,
                MAX_LOCKFILE_SIZE,
            )

        except (
            OSError,
            UnicodeError,
            ValueError,
            json.JSONDecodeError,
        ) as exc:
            self.error(f"Cannot validate package lockfile: {exc}")
            return

        if not isinstance(package, dict) or not isinstance(lock, dict):
            self.error(
                "package.json and package-lock.json must contain JSON objects."
            )
            return

        lock_version = lock.get("lockfileVersion")

        if (
            isinstance(lock_version, bool)
            or not isinstance(lock_version, int)
            or lock_version not in (1, 2, 3)
        ):
            self.error(
                "package-lock.json must use lockfileVersion 1, 2 or 3."
            )

        for key in ("name", "version"):
            lock_value = lock.get(key)
            package_value = package.get(key)

            if (
                lock_value is not None
                and package_value is not None
                and lock_value != package_value
            ):
                self.error(
                    f"package-lock.json {key} does not match package.json."
                )

        packages = lock.get("packages")

        if packages is not None and not isinstance(packages, dict):
            self.error("package-lock.json packages must be an object.")
            return

        if isinstance(packages, dict):
            root_package = packages.get("")

            if root_package is not None:
                if not isinstance(root_package, dict):
                    self.error(
                        "Root lockfile package entry must be an object."
                    )
                    return

                for key in ("name", "version"):
                    root_value = root_package.get(key)
                    package_value = package.get(key)

                    if (
                        root_value is not None
                        and package_value is not None
                        and root_value != package_value
                    ):
                        self.error(
                            f"Root lockfile package {key} mismatch."
                        )

        if self.result.successful:
            self.record_validated("package-lock.json")
            self.log("Lockfile metadata validation passed.")

    def git(
        self,
        arguments: list[str],
        *,
        check: bool = True,
        timeout: int = 120,
    ) -> subprocess.CompletedProcess[str]:
        if not self.git_available:
            raise RuntimeError("Git executable is not installed.")

        completed = subprocess.run(
            ["git", *arguments],
            cwd=self.root,
            capture_output=True,
            text=True,
            check=False,
            timeout=timeout,
        )

        if check and completed.returncode != 0:
            detail = (
                completed.stderr or completed.stdout or ""
            ).strip()

            raise RuntimeError(
                f"git {' '.join(arguments)} failed"
                + (
                    f": {detail[-MAX_COMMAND_OUTPUT:]}"
                    if detail
                    else ""
                )
            )

        return completed

    def validate_git_worktree(self) -> bool:
        if not self.git_available:
            self.error("Git executable is not installed.")
            return False

        result = self.git(
            ["rev-parse", "--is-inside-work-tree"],
            check=False,
        )

        if (
            result.returncode != 0
            or result.stdout.strip() != "true"
        ):
            self.error(
                "The selected repository root is not a Git worktree."
            )
            return False

        return True

    def inspect_git_status(self) -> None:
        if not self.git_available:
            return

        result = self.git(
            ["status", "--short"],
            check=False,
        )

        if result.returncode == 0:
            lines = [
                line
                for line in result.stdout.splitlines()
                if line.strip()
            ]

            self.log(
                f"Git worktree contains {len(lines)} status entry/entries."
            )

    def publish_git_changes(self) -> None:
        if not (self.args.commit or self.args.push):
            return

        if self.args.check or self.args.dry_run:
            self.error(
                "Git publishing cannot be combined with --check or --dry-run."
            )
            return

        if not self.result.successful:
            self.error(
                "Git publishing blocked because validation failed."
            )
            return

        if not self.validate_git_worktree():
            return

        if not self.changed_paths:
            self.warning(
                "No script-generated changes are available to commit."
            )
            return

        try:
            remote = self.args.remote
            branch = self.args.branch

            if self.args.push and not branch:
                branch_result = self.git(
                    ["branch", "--show-current"],
                    check=False,
                )
                branch = branch_result.stdout.strip()

                if not branch:
                    raise RuntimeError(
                        "Cannot determine current branch. Supply --branch."
                    )

            if self.args.push:
                remote_result = self.git(
                    ["remote", "get-url", remote],
                    check=False,
                )

                if remote_result.returncode != 0:
                    raise RuntimeError(
                        f"Git remote does not exist: {remote}"
                    )

            paths = sorted(self.changed_paths)

            self.git(["add", "--", *paths])
            self.result.git_actions.append(
                "Staged script-generated changes."
            )

            staged = self.git(
                ["diff", "--cached", "--name-only"],
                check=True,
            )

            staged_paths = {
                line.strip()
                for line in staged.stdout.splitlines()
                if line.strip()
            }

            unexpected = sorted(staged_paths - self.changed_paths)

            if unexpected:
                raise RuntimeError(
                    "Unexpected staged paths detected: "
                    + ", ".join(unexpected[:20])
                )

            if not staged_paths:
                self.warning("No staged changes remain.")
                return

            self.git([
                "commit",
                "-m",
                self.args.message or DEFAULT_COMMIT_MESSAGE,
            ])

            self.result.git_actions.append("Created Git commit.")

            if self.args.push:
                self.git([
                    "push",
                    remote,
                    f"HEAD:refs/heads/{branch}",
                ])

                self.result.git_actions.append(
                    f"Pushed commit to {remote}/{branch}."
                )

        except (
            OSError,
            subprocess.TimeoutExpired,
            RuntimeError,
        ) as exc:
            self.error(f"Git publishing failed: {exc}")

    @staticmethod
    def render_items(items: Sequence[str]) -> str:
        if not items:
            return "- None"

        return "\n".join(f"- `{item}`" for item in items)

    def build_report(self, timestamp: datetime) -> dict[str, Any]:
        return {
            "tool": "MedOrbits Repository Repair",
            "version": VERSION,
            "timestamp": timestamp.isoformat(),
            "repository": str(self.root),
            "status": "PASSED" if self.result.successful else "FAILED",
            "mode": (
                "dry-run" if self.args.dry_run
                else "automation" if self.args.auto
                else "normal"
            ),
            "profile": self.profile,
            "summary": {
                "created": len(self.result.created),
                "updated": len(self.result.updated),
                "unchanged": len(self.result.unchanged),
                "validated": len(set(self.result.validated)),
                "warnings": len(self.result.warnings),
                "errors": len(self.result.errors),
            },
            "result": asdict(self.result),
        }

    def generate_report(self) -> None:
        if self.args.no_report or self.args.check:
            return

        report_dir = ".github/reports"
        self.ensure_directory(report_dir)

        if self.args.dry_run:
            self.log("Dry-run: report files were not written.")
            return

        timestamp = datetime.now(timezone.utc)
        stamp = timestamp.strftime("%Y%m%dT%H%M%S%fZ")

        markdown_path = (
            f"{report_dir}/repository-repair-{stamp}.md"
        )
        json_path = (
            f"{report_dir}/repository-repair-{stamp}.json"
        )

        report = self.build_report(timestamp)
        status = report["status"]

        markdown = f"""# MedOrbits Repository Repair Report

## Execution

- Version: `{VERSION}`
- Timestamp: `{timestamp.isoformat()}`
- Repository: `{self.root}`
- Status: **{status}**
- Mode: `{report["mode"]}`

## Summary

- Created: {len(self.result.created)}
- Updated: {len(self.result.updated)}
- Unchanged: {len(self.result.unchanged)}
- Validated: {len(set(self.result.validated))}
- Warnings: {len(self.result.warnings)}
- Errors: {len(self.result.errors)}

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
"""

        try:
            self.ensure_file(markdown_path, markdown)
            self.ensure_file(
                json_path,
                json.dumps(
                    report,
                    indent=2,
                    ensure_ascii=False,
                ) + "\n",
            )

        except (OSError, ValueError) as exc:
            self.error(f"Unable to generate repair report: {exc}")

    def print_summary(self) -> None:
        print("\n" + "=" * 64)
        print("MEDORBITS REPOSITORY REPAIR SUMMARY")
        print("=" * 64)
        print(f"Created:   {len(self.result.created)}")
        print(f"Updated:   {len(self.result.updated)}")
        print(f"Unchanged: {len(self.result.unchanged)}")
        print(f"Validated: {len(set(self.result.validated))}")
        print(f"Warnings:  {len(self.result.warnings)}")
        print(f"Errors:    {len(self.result.errors)}")
        print("-" * 64)

        if self.result.successful:
            print("RESULT: SUCCESS")
        else:
            print("RESULT: FAILED")

        print("=" * 64)

    def run(self) -> int:
        self.log(f"MedOrbits Repository Repair v{VERSION}")
        self.log(f"Root: {self.root}")

        if self.args.auto:
            self.log("Unattended automation mode enabled.")
            self.args.scaffold = True

        if not self.validate_repository():
            self.print_summary()
            return 1

        profile = self.inspect_project()

        self.inspect_git_status()
        self.create_standard_structure()
        self.create_requested_directories()
        self.scaffold_related_files(profile)
        self.ensure_gitignore()

        self.synchronize_lockfile()

        self.validate_all_json()
        self.validate_package_json()
        self.validate_lockfile()

        if self.result.successful:
            self.log("Repository validation completed successfully.")
        else:
            self.log(
                "Validation errors detected. Publishing will not proceed."
            )

        self.generate_report()
        self.publish_git_changes()
        self.print_summary()

        if not self.result.successful:
            return 1

        if self.args.check:
            self.log("Check completed successfully.")
        elif self.args.dry_run:
            self.log("Dry-run completed. No repair changes were written.")
        else:
            self.log("Repository maintenance completed successfully.")

        return 0


def discover_root() -> Path:
    """Discover repository root from this script or the working directory."""

    script = Path(__file__).resolve()

    if len(script.parents) >= 3:
        candidate = script.parents[2]

        if (candidate / "package.json").is_file():
            return candidate

    current = Path.cwd().resolve()

    for candidate in (current, *current.parents):
        if (candidate / "package.json").is_file():
            return candidate

    return current


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Inspect, repair, scaffold, validate and publish "
            "MedOrbits repository changes."
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        "--root",
        type=Path,
        default=None,
        help="Repository root directory.",
    )

    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Preview repository changes without writing repair files.",
    )

    parser.add_argument(
        "--check",
        action="store_true",
        help="Check repository structure without modifying files.",
    )

    parser.add_argument(
        "--scaffold",
        action="store_true",
        help="Create project-aware documentation.",
    )

    parser.add_argument(
        "--mkdir",
        action="append",
        default=[],
        metavar="RELATIVE_PATH",
        help="Create an additional repository directory. Repeatable.",
    )

    parser.add_argument(
        "--sync-lockfile",
        action="store_true",
        help="Synchronize package-lock.json using npm.",
    )

    parser.add_argument(
        "--no-report",
        action="store_true",
        help="Disable report generation.",
    )

    parser.add_argument(
        "--force-update",
        action="store_true",
        help="Refresh existing generated support files.",
    )

    parser.add_argument(
        "--auto",
        action="store_true",
        help="Enable unattended maintenance and documentation scaffolding.",
    )

    parser.add_argument(
        "--commit",
        action="store_true",
        help="Commit script-generated changes.",
    )

    parser.add_argument(
        "--push",
        action="store_true",
        help="Commit and push script-generated changes.",
    )

    parser.add_argument(
        "--yes",
        action="store_true",
        help="Compatibility option; no interactive prompt is required.",
    )

    parser.add_argument(
        "--no-confirm",
        action="store_true",
        help="Run publishing without an interactive confirmation prompt.",
    )

    parser.add_argument(
        "--message",
        default=None,
        help="Git commit message.",
    )

    parser.add_argument(
        "--remote",
        default="origin",
        help="Git remote used by --push.",
    )

    parser.add_argument(
        "--branch",
        default=None,
        help="Destination branch used by --push.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"MedOrbits Repository Repair {VERSION}",
    )

    args = parser.parse_args()

    if args.root is None:
        args.root = discover_root()

    if args.dry_run and args.check:
        parser.error("--dry-run and --check cannot be combined.")

    if args.check and args.sync_lockfile:
        parser.error("--check and --sync-lockfile cannot be combined.")

    if args.check and (args.commit or args.push):
        parser.error("--check cannot be combined with Git publishing.")

    if args.dry_run and (args.commit or args.push):
        parser.error("--dry-run cannot be combined with Git publishing.")

    if args.push:
        args.commit = True

    if args.yes and not (args.commit or args.push):
        parser.error("--yes requires --commit or --push.")

    if args.no_confirm and not (args.commit or args.push):
        parser.error("--no-confirm requires --commit or --push.")

    if args.branch and not args.push:
        parser.error("--branch requires --push.")

    if not args.remote.strip():
        parser.error("--remote cannot be empty.")

    if args.auto and args.check:
        parser.error("--auto cannot be combined with --check.")

    if args.message is not None and not args.message.strip():
        parser.error("--message cannot be empty.")

    for directory in args.mkdir:
        normalized = directory.replace("\\", "/")
        path = Path(normalized)

        if path.is_absolute() or ".." in path.parts:
            parser.error(f"Unsafe --mkdir path: {directory}")

    return args


def main() -> int:
    try:
        args = parse_arguments()
        repair = RepositoryRepair(args)
        return repair.run()

    except KeyboardInterrupt:
        print("\nOperation interrupted.", file=sys.stderr)
        return 130

    except Exception as exc:
        print(
            f"[FATAL] Repository repair failed: {exc}",
            file=sys.stderr,
        )
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
