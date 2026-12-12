#!/usr/bin/env python3
“””
MedOrbits - Repository Repair and Upgrade Engine
File: .github/scripts/repository-repair.py
Version: 1.1.0

Purpose:
    - Inspect repository structure.
    - Create missing standard support directories.
    - Create missing repository support files.
    - Add safe missing .gitignore entries.
    - Validate package.json.
    - Optionally synchronize package-lock.json.
    - Validate lockfile metadata.
    - Generate a repository repair report.
    - Support dry-run and check-only modes.

Safety:
    - Never overwrites existing support files.
    - Never rewrites application source code.
    - Never creates credentials or secrets.
    - Never deletes repository files.
    - Uses atomic file creation and updates.
    - Does not commit or push changes.
    - Rejects paths that escape the repository root.

Requirements:
    Python 3.10+
    Node.js and npm only for —sync-lockfile

Usage:
    python .github/scripts/repository-repair.py
    python .github/scripts/repository-repair.py —dry-run
    python .github/scripts/repository-repair.py —check
    python .github/scripts/repository-repair.py —sync-lockfile
    python .github/scripts/repository-repair.py —no-report
    python .github/scripts/repository-repair.py —root /path/to/repository

Exit codes:
    0 = Success
    1 = Repair or validation failure
    2 = Invalid configuration or arguments
    130 = Interrupted
“””

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile

from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Sequence


VERSION = “1.1.0”

MAX_PACKAGE_SIZE = 5 * 1024 * 1024
MAX_LOCKFILE_SIZE = 50 * 1024 * 1024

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
    “.DS_Store”,
    “Thumbs.db”,
    “*.log”,
    “.env”,
    “.env.*”,
    “!.env.example”,
    “.repair-backups/“,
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
validation scripts, issue templates, and generated reports.

## Security

- Keep workflow permissions minimal.
- Never commit credentials or private keys.
- Review automation-generated pull requests.
- Do not bypass required repository checks.
“””,
    “.github/scripts/README.md”: “””\
# Repository Scripts

Store repository-maintenance and validation scripts here.

Scripts should be deterministic, documented, safe to rerun,
and should never expose secret values.

## Repository Repair

Run:

```bash
python .github/scripts/repository-repair.py
```

Use `—dry-run` to preview changes and `—check` to detect
missing standard support files without modifying the repository.
“””,
    “.github/reports/README.md”: “””\
# Automated Repository Reports

This directory stores machine-generated repository reports.

Reports must not contain credentials, tokens, personal data,
or other sensitive information.
“””,
}


@dataclass
class RepairResult:
    created: list[str] = field(default_factory=list)
    updated: list[str] = field(default_factory=list)
    unchanged: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)

    @property
    def changed(self) -> bool:
        return bool(self.created or self.updated)

    @property
    def successful(self) -> bool:
        return not self.errors


class RepositoryRepair:
    “””Safe and deterministic repository maintenance.”””

    def __init__(
        self,
        root: Path,
        *,
        dry_run: bool = False,
        check_only: bool = False,
        sync_lockfile: bool = False,
        generate_report: bool = True,
    ) -> None:
        self.root = root.expanduser().resolve()
        self.dry_run = dry_run
        self.check_only = check_only
        self.sync_lockfile = sync_lockfile
        self.generate_report = generate_report
        self.result = RepairResult()
        self.package: dict | None = None

    def log(self, message: str) -> None:
        print(f”[repository-repair] {message}”)

    def error(self, message: str) -> None:
        self.result.errors.append(message)
        print(f”[ERROR] {message}”, file=sys.stderr)

    def warning(self, message: str) -> None:
        self.result.warnings.append(message)
        print(f”[WARNING] {message}”)

    def safe_path(self, relative: str) -> Path:
        “””Resolve a repository-relative path without escaping root.”””

        relative_path = Path(relative)

        if relative_path.is_absolute():
            raise ValueError(
                f”Absolute paths are not permitted: {relative}”
            )

        if “..” in relative_path.parts:
            raise ValueError(
                f”Parent-directory traversal is not permitted: {relative}”
            )

        candidate = self.root / relative_path

        # Reject symlinks in every existing path component.
        current = self.root

        for part in relative_path.parts:
            current = current / part

            if current.is_symlink():
                raise ValueError(
                    f”Symbolic links are not permitted in repair paths: {relative}”
                )

        try:
            candidate.resolve(strict=False).relative_to(self.root)
        except (ValueError, OSError, RuntimeError) as exc:
            raise ValueError(
                f”Path escapes repository root: {relative}”
            ) from exc

        return candidate

    @staticmethod
    def atomic_create(path: Path, content: str) -> None:
        “””
        Atomically create a new file without overwriting an existing file.

        Uses a temporary sibling and an exclusive hard-link operation.
        “””

        path.parent.mkdir(parents=True, exist_ok=True)

        file_descriptor, temporary_name = tempfile.mkstemp(
            prefix=f”.{path.name}.”,
            suffix=“.tmp”,
            dir=path.parent,
        )

        temporary_path = Path(temporary_name)

        try:
            with os.fdopen(
                file_descriptor,
                “w”,
                encoding=“utf-8”,
                newline=“\n”,
            ) as handle:
                handle.write(content)
                handle.flush()
                os.fsync(handle.fileno())

            # os.link fails if the destination already exists.
            os.link(temporary_path, path)

        finally:
            temporary_path.unlink(missing_ok=True)

    @staticmethod
    def atomic_replace(path: Path, content: str) -> None:
        “””Atomically replace an existing regular file.”””

        file_descriptor, temporary_name = tempfile.mkstemp(
            prefix=f”.{path.name}.”,
            suffix=“.tmp”,
            dir=path.parent,
        )

        temporary_path = Path(temporary_name)

        try:
            with os.fdopen(
                file_descriptor,
                “w”,
                encoding=“utf-8”,
                newline=“\n”,
            ) as handle:
                handle.write(content)
                handle.flush()
                os.fsync(handle.fileno())

            os.replace(temporary_path, path)

        finally:
            temporary_path.unlink(missing_ok=True)

    def ensure_directory(self, relative: str) -> None:
        try:
            path = self.safe_path(relative)

            if path.exists():
                if not path.is_dir():
                    self.error(
                        f”Expected directory but found another object: {relative}”
                    )
                    return

                self.result.unchanged.append(relative)
                return

            if self.check_only:
                self.error(f”Missing required directory: {relative}”)
                return

            if self.dry_run:
                self.log(f”Would create directory: {relative}”)
                self.result.created.append(relative)
                return

            path.mkdir(parents=True, exist_ok=True)

            if not path.is_dir():
                self.error(f”Directory creation failed: {relative}”)
                return

            self.result.created.append(relative)
            self.log(f”Created directory: {relative}”)

        except (OSError, ValueError) as exc:
            self.error(f”Cannot create directory {relative}: {exc}”)

    def ensure_file(self, relative: str, content: str) -> None:
        try:
            path = self.safe_path(relative)

            if path.exists():
                if not path.is_file():
                    self.error(
                        f”Expected file but found another object: {relative}”
                    )
                    return

                self.result.unchanged.append(relative)
                self.log(f”Preserved existing file: {relative}”)
                return

            if self.check_only:
                self.error(f”Missing required file: {relative}”)
                return

            if self.dry_run:
                self.log(f”Would create file: {relative}”)
                self.result.created.append(relative)
                return

            self.atomic_create(path, content)

            self.result.created.append(relative)
            self.log(f”Created file: {relative}”)

        except FileExistsError:
            # Another process created the file after the initial check.
            self.result.unchanged.append(relative)
            self.log(f”Preserved concurrently created file: {relative}”)

        except (OSError, ValueError) as exc:
            self.error(f”Cannot create {relative}: {exc}”)

    def validate_repository(self) -> bool:
        self.log(“Inspecting repository structure.”)

        if not self.root.is_dir():
            self.error(f”Repository root does not exist: {self.root}”)
            return False

        if not (self.root / “.git”).exists():
            self.warning(
                “No .git entry found. Git operations may be unavailable.”
            )

        package_path = self.root / “package.json”

        if not package_path.is_file():
            self.error(“Required repository file is missing: package.json”)
            return False

        self.validate_package_json(package_path)

        return self.result.successful

    def validate_package_json(self, path: Path) -> None:
        try:
            if path.stat().st_size > MAX_PACKAGE_SIZE:
                raise ValueError(“package.json exceeds the size limit”)

            with path.open(
                “r”,
                encoding=“utf-8-sig”,
            ) as handle:
                package = json.load(handle)

        except (OSError, UnicodeError, json.JSONDecodeError, ValueError) as exc:
            self.error(f”Invalid package.json: {exc}”)
            return

        if not isinstance(package, dict):
            self.error(“package.json must contain a JSON object.”)
            return

        name = package.get(“name”)
        version = package.get(“version”)

        if not isinstance(name, str) or not name.strip():
            self.error(“package.json must define a non-empty name.”)

        if not isinstance(version, str) or not version.strip():
            self.error(“package.json must define a non-empty version.”)

        engines = package.get(“engines”, {})

        if not isinstance(engines, dict):
            self.error(“package.json engines must be an object.”)

        scripts = package.get(“scripts”, {})

        if not isinstance(scripts, dict):
            self.error(“package.json scripts must be an object.”)

        dependencies = package.get(“dependencies”, {})
        dev_dependencies = package.get(“devDependencies”, {})

        if not isinstance(dependencies, dict):
            self.error(“package.json dependencies must be an object.”)

        if not isinstance(dev_dependencies, dict):
            self.error(“package.json devDependencies must be an object.”)

        if self.result.successful:
            self.package = package
            self.log(“package.json validation completed.”)

    def ensure_support_directories(self) -> None:
        for directory in SUPPORT_DIRECTORIES:
            self.ensure_directory(directory)

    def create_support_files(self) -> None:
        for relative, content in SUPPORT_FILES.items():
            self.ensure_file(relative, content)

    def ensure_gitignore(self) -> None:
        “””Create a missing .gitignore or safely add missing standard rules.”””

        try:
            path = self.safe_path(“.gitignore”)

            if not path.exists():
                self.ensure_file(“.gitignore”, DEFAULT_GITIGNORE)
                return

            if not path.is_file():
                self.error(“.gitignore exists but is not a regular file.”)
                return

            original = path.read_text(encoding=“utf-8-sig”)

            existing = {
                line.strip()
                for line in original.splitlines()
                if line.strip()
                and not line.lstrip().startswith(“#”)
            }

            missing = [
                rule
                for rule in DEFAULT_IGNORE_RULES
                if rule not in existing
            ]

            if not missing:
                self.result.unchanged.append(“.gitignore”)
                self.log(“.gitignore already contains standard rules.”)
                return

            if self.check_only:
                self.error(
                    f”.gitignore is missing {len(missing)} standard rules.”
                )
                return

            updated = original

            if updated and not updated.endswith(“\n”):
                updated += “\n”

            updated += “\n# MedOrbits standard generated and temporary files\n”
            updated += “”.join(f”{rule}\n” for rule in missing)

            if self.dry_run:
                self.log(
                    f”Would add {len(missing)} entries to .gitignore.”
                )
                self.result.updated.append(“.gitignore”)
                return

            # Recheck that the target has not become a symlink.
            self.safe_path(“.gitignore”)

            self.atomic_replace(path, updated)

            self.result.updated.append(“.gitignore”)
            self.log(f”Added {len(missing)} .gitignore entries.”)

        except (OSError, UnicodeError, ValueError) as exc:
            self.error(f”Cannot update .gitignore: {exc}”)

    def synchronize_lockfile(self) -> None:
        if not self.sync_lockfile:
            return

        if self.check_only:
            self.error(
                “—sync-lockfile cannot be used with —check.”
            )
            return

        if self.dry_run:
            self.log(
                “Dry-run: npm lockfile synchronization was not executed.”
            )
            return

        npm = shutil.which(“npm”)

        if not npm:
            self.error(“npm executable was not found.”)
            return

        try:
            self.safe_path(“package.json”)
            lock_path = self.safe_path(“package-lock.json”)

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

        except OSError as exc:
            self.error(f”Unable to execute npm: {exc}”)
            return

        except ValueError as exc:
            self.error(str(exc))
            return

        if completed.returncode != 0:
            details = (completed.stderr or completed.stdout or “”).strip()
            if details:
                details = details[-2000:]

            self.error(
                “npm lockfile synchronization failed.”
                + (f” npm output: {details}” if details else “”)
            )
            return

        if not lock_path.is_file() or lock_path.is_symlink():
            self.error(“npm did not produce a valid package-lock.json.”)
            return

        self.result.updated.append(“package-lock.json”)
        self.log(“package-lock.json synchronization completed.”)

    def validate_lockfile(self) -> None:
        package_path = self.root / “package.json”
        lock_path = self.root / “package-lock.json”

        if not lock_path.exists():
            if self.sync_lockfile:
                self.error(“package-lock.json was not generated.”)
            else:
                self.warning(“package-lock.json is not present.”)
            return

        try:
            self.safe_path(“package-lock.json”)

            if lock_path.stat().st_size > MAX_LOCKFILE_SIZE:
                raise ValueError(“package-lock.json exceeds the size limit”)

            with package_path.open(
                “r”,
                encoding=“utf-8-sig”,
            ) as handle:
                package = json.load(handle)

            with lock_path.open(
                “r”,
                encoding=“utf-8-sig”,
            ) as handle:
                lock = json.load(handle)

        except (
            OSError,
            UnicodeError,
            json.JSONDecodeError,
            ValueError,
        ) as exc:
            self.error(f”Cannot validate package lockfile: {exc}”)
            return

        if not isinstance(lock, dict):
            self.error(“package-lock.json must contain a JSON object.”)
            return

        lockfile_version = lock.get(“lockfileVersion”)

        if (
            isinstance(lockfile_version, bool)
            or not isinstance(lockfile_version, int)
            or lockfile_version not in (1, 2, 3)
        ):
            self.error(
                “package-lock.json must use a supported lockfile version “
                “(1, 2, or 3).”
            )

        if lock.get(“name”) and lock[“name”] != package.get(“name”):
            self.error(“package-lock.json package name mismatch.”)

        if lock.get(“version”) and lock[“version”] != package.get(“version”):
            self.error(“package-lock.json version mismatch.”)

        packages = lock.get(“packages”)

        if packages is not None and not isinstance(packages, dict):
            self.error(“package-lock.json packages must be an object.”)
            return

        if isinstance(packages, dict):
            root_package = packages.get(“”)

            if root_package is not None:
                if not isinstance(root_package, dict):
                    self.error(
                        “Root package-lock.json package entry must be an object.”
                    )
                    return

                if (
                    root_package.get(“name”)
                    and root_package[“name”] != package.get(“name”)
                ):
                    self.error(“Root lockfile package name mismatch.”)

                if (
                    root_package.get(“version”)
                    and root_package[“version”] != package.get(“version”)
                ):
                    self.error(“Root lockfile package version mismatch.”)

        self.log(“Lockfile metadata validation completed.”)

    @staticmethod
    def render_items(items: Sequence[str]) -> str:
        if not items:
            return “- None”

        return “\n”.join(f”- `{item}`” for item in items)

    def generate_repair_report(self) -> None:
        if not self.generate_report or self.check_only:
            return

        relative = “.github/reports/repository-repair.md”

        try:
            report_path = self.safe_path(relative)

            if report_path.exists():
                self.result.unchanged.append(relative)
                self.warning(
                    f”Existing report preserved: {relative}. “
                    “Remove or archive it manually before generating a new report.”
                )
                return

            if self.dry_run:
                self.log(f”Would create report: {relative}”)
                self.result.created.append(relative)
                return

            timestamp = datetime.now(timezone.utc).isoformat()
            status = “PASSED” if self.result.successful else “FAILED”

            report = f”””# MedOrbits Repository Repair Report

## Execution

- Version: `{VERSION}`
- Timestamp: `{timestamp}`
- Repository: `{self.root}`
- Status: **{status}**
- Mode: `{“dry-run” if self.dry_run else “normal”}`

## Created files and directories

{self.render_items(self.result.created)}

## Updated files

{self.render_items(self.result.updated)}

## Preserved files

{self.render_items(self.result.unchanged)}

## Warnings

{self.render_items(self.result.warnings)}

## Errors

{self.render_items(self.result.errors)}

## Safety policy

- Existing support files are preserved.
- Application source code is not automatically rewritten.
- No credentials or secret values are generated.
- No repository files are deleted.
- This script does not commit, push, merge, or deploy.

## Completion

Review all generated changes before publishing them.
“””

            self.atomic_create(report_path, report)
            self.result.created.append(relative)
            self.log(“Repository repair report generated.”)

        except FileExistsError:
            self.result.unchanged.append(relative)
            self.warning(f”Existing report preserved: {relative}”)

        except (OSError, ValueError) as exc:
            self.error(f”Unable to generate repair report: {exc}”)

    def print_summary(self) -> None:
        print(“\n” + “=“ * 60)
        print(“MEDORBITS REPOSITORY REPAIR SUMMARY”)
        print(“=“ * 60)

        print(f”Created:   {len(self.result.created)}”)
        print(f”Updated:   {len(self.result.updated)}”)
        print(f”Unchanged: {len(self.result.unchanged)}”)
        print(f”Warnings:  {len(self.result.warnings)}”)
        print(f”Errors:    {len(self.result.errors)}”)

        print(“-“ * 60)
        print(
            “RESULT: SUCCESS”
            if self.result.successful
            else “RESULT: FAILED”
        )
        print(“=“ * 60)

    def run(self) -> int:
        self.log(f”MedOrbits Repository Repair v{VERSION}”)
        self.log(f”Root: {self.root}”)

        if not self.validate_repository():
            self.print_summary()
            return 1

        self.ensure_support_directories()
        self.create_support_files()
        self.ensure_gitignore()

        if self.sync_lockfile:
            self.synchronize_lockfile()

        self.validate_lockfile()
        self.generate_repair_report()
        self.print_summary()

        if self.result.errors:
            return 1

        if self.check_only:
            self.log(“Check completed successfully.”)
        elif self.dry_run:
            self.log(“Dry-run completed. No repair changes were written.”)
        else:
            self.log(“Repository maintenance completed successfully.”)

        return 0


def discover_root() -> Path:
    “””Discover repository root from this script’s location.”””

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
        description=“MedOrbits repository repair and maintenance engine.”
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=None,
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Preview proposed changes without writing files.”,
    )

    parser.add_argument(
        “—check”,
        action=“store_true”,
        help=“Check for missing support files and rules without modifying.”,
    )

    parser.add_argument(
        “—sync-lockfile”,
        action=“store_true”,
        help=“Synchronize package-lock.json using npm.”,
    )

    parser.add_argument(
        “—no-report”,
        action=“store_true”,
        help=“Do not generate a repair report.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits Repository Repair {VERSION}”,
    )

    return parser.parse_args()


def main() -> int:
    args = parse_arguments()

    if args.dry_run and args.check:
        print(
            “ERROR: —dry-run and —check cannot be used together.”,
            file=sys.stderr,
        )
        return 2

    if args.check and args.sync_lockfile:
        print(
            “ERROR: —check and —sync-lockfile cannot be used together.”,
            file=sys.stderr,
        )
        return 2

    root = (
        args.root.expanduser().resolve()
        if args.root
        else discover_root()
    )

    repair = RepositoryRepair(
        root,
        dry_run=args.dry_run,
        check_only=args.check,
        sync_lockfile=args.sync_lockfile,
        generate_report=not args.no_report,
    )

    try:
        return repair.run()

    except KeyboardInterrupt:
        print(“\nOperation cancelled.”, file=sys.stderr)
        return 130

    except Exception as exc:
        print(
            f”[FATAL] Repository repair failed: {exc}”,
            file=sys.stderr,
        )
        return 1


if __name__ == “__main__”:
    raise SystemExit(main())
