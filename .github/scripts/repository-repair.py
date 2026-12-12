#!/usr/bin/env python3
“””
MedOrbits — Repository Repair & Upgrade Engine
File: .github/scripts/repository-repair.py
Version: 1.0.0

Purpose:
    - Inspect repository structure.
    - Create missing standard support directories.
    - Create missing repository support files.
    - Add safe missing .gitignore entries.
    - Validate package.json.
    - Optionally synchronize package-lock.json.
    - Generate a repository repair report.
    - Support dry-run and check-only modes.

Safety:
    - Never overwrites existing support files.
    - Never rewrites application source code.
    - Never creates credentials or secrets.
    - Never deletes repository files.
    - Never commits or pushes changes.
    - Uses atomic file creation and updates.
    - Does not require third-party Python packages.

Usage:
    python .github/scripts/repository-repair.py
    python .github/scripts/repository-repair.py —dry-run
    python .github/scripts/repository-repair.py —check
    python .github/scripts/repository-repair.py —sync-lockfile
    python .github/scripts/repository-repair.py —no-report
    python .github/scripts/repository-repair.py —root /path/to/repository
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


VERSION = “1.0.0”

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
- Review automation-generated Pull Requests.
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
        self.root = root.resolve()
        self.dry_run = dry_run
        self.check_only = check_only
        self.sync_lockfile = sync_lockfile
        self.generate_report = generate_report
        self.result = RepairResult()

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
        path = (self.root / relative).resolve()

        try:
            path.relative_to(self.root)
        except ValueError as exc:
            raise ValueError(
                f”Path escapes repository root: {relative}”
            ) from exc

        return path

    def atomic_write(self, path: Path, content: str) -> None:
        “””Write a file atomically using a temporary sibling file.”””
        path.parent.mkdir(parents=True, exist_ok=True)

        file_descriptor, temporary_name = tempfile.mkstemp(
            prefix=f”.{path.name}.”,
            suffix=“.tmp”,
            dir=path.parent,
            text=True,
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

        except Exception:
            temporary_path.unlink(missing_ok=True)
            raise

    def ensure_directory(self, relative: str) -> None:
        path = self.safe_path(relative)

        if path.exists():
            if not path.is_dir():
                self.error(f”Expected directory but found file: {relative}”)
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

        try:
            path.mkdir(parents=True, exist_ok=True)
            self.result.created.append(relative)
            self.log(f”Created directory: {relative}”)
        except OSError as exc:
            self.error(f”Cannot create directory {relative}: {exc}”)

    def ensure_file(self, relative: str, content: str) -> None:
        path = self.safe_path(relative)

        if path.exists():
            if not path.is_file():
                self.error(f”Expected file but found another object: {relative}”)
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

        try:
            self.atomic_write(path, content)
            self.result.created.append(relative)
            self.log(f”Created file: {relative}”)
        except OSError as exc:
            self.error(f”Cannot create {relative}: {exc}”)

    def validate_repository(self) -> bool:
        self.log(“Inspecting repository structure.”)

        if not self.root.is_dir():
            self.error(f”Repository root does not exist: {self.root}”)
            return False

        if not (self.root / “.git”).exists():
            self.warning(
                “No .git directory found. Git operations may be unavailable.”
            )

        required = (
            “package.json”,
            “.gitignore”,
        )

        for relative in required:
            if not self.safe_path(relative).is_file():
                self.error(f”Required repository file is missing: {relative}”)

        package_path = self.safe_path(“package.json”)

        if package_path.is_file():
            self.validate_package_json(package_path)

        return self.result.successful

    def validate_package_json(self, path: Path) -> None:
        try:
            with path.open(“r”, encoding=“utf-8-sig”) as handle:
                package = json.load(handle)
        except (OSError, UnicodeError, json.JSONDecodeError) as exc:
            self.error(f”Invalid package.json: {exc}”)
            return

        if not isinstance(package, dict):
            self.error(“package.json must contain a JSON object.”)
            return

        if not isinstance(package.get(“name”), str) or not package[“name”].strip():
            self.error(“package.json must define a non-empty name.”)

        if not isinstance(package.get(“version”), str) or not package[“version”].strip():
            self.error(“package.json must define a non-empty version.”)

        engines = package.get(“engines”, {})

        if engines is not None and not isinstance(engines, dict):
            self.error(“package.json engines must be an object.”)

        scripts = package.get(“scripts”, {})

        if scripts is not None and not isinstance(scripts, dict):
            self.error(“package.json scripts must be an object.”)

        self.log(“package.json validation completed.”)

    def ensure_support_directories(self) -> None:
        directories = (
            “.github”,
            “.github/workflows”,
            “.github/scripts”,
            “.github/reports”,
        )

        for directory in directories:
            self.ensure_directory(directory)

    def create_support_files(self) -> None:
        for relative, content in SUPPORT_FILES.items():
            self.ensure_file(relative, content)

    def update_gitignore(self) -> None:
        path = self.safe_path(“.gitignore”)

        if not path.is_file():
            self.error(“.gitignore is missing.”)
            return

        try:
            original = path.read_text(encoding=“utf-8-sig”)
        except (OSError, UnicodeError) as exc:
            self.error(f”Cannot read .gitignore: {exc}”)
            return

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
            self.result.unchanged.append(“.gitignore”)
            self.log(“.gitignore already contains standard rules.”)
            return

        if self.check_only:
            self.error(
                f”.gitignore is missing {len(missing)} standard ignore rules.”
            )
            return

        updated = original

        if updated and not updated.endswith(“\n”):
            updated += “\n”

        updated += “\n# Standard generated and temporary files\n”
        updated += “”.join(f”{rule}\n” for rule in missing)

        if self.dry_run:
            self.log(
                f”Would add {len(missing)} entries to .gitignore.”
            )
            self.result.updated.append(“.gitignore”)
            return

        try:
            self.atomic_write(path, updated)
            self.result.updated.append(“.gitignore”)
            self.log(f”Added {len(missing)} .gitignore entries.”)
        except OSError as exc:
            self.error(f”Cannot update .gitignore: {exc}”)

    def synchronize_lockfile(self) -> None:
        if not self.sync_lockfile:
            return

        if self.check_only:
            self.warning(
                “Lockfile synchronization is disabled in check-only mode.”
            )
            return

        npm = shutil.which(“npm”)

        if not npm:
            self.error(“npm executable was not found.”)
            return

        package_path = self.safe_path(“package.json”)
        lock_path = self.safe_path(“package-lock.json”)

        if not package_path.is_file():
            self.error(“Cannot synchronize lockfile without package.json.”)
            return

        command = [
            npm,
            “install”,
            “—package-lock-only”,
            “—ignore-scripts”,
            “—no-audit”,
            “—no-fund”,
        ]

        self.log(“Synchronizing package-lock.json.”)

        if self.dry_run:
            self.log(“Dry-run: npm lockfile synchronization skipped.”)
            return

        try:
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

        if completed.returncode != 0:
            # Avoid dumping arbitrary npm output into CI logs.
            self.error(
                “npm lockfile synchronization failed. “
                “Review the npm execution logs locally.”
            )
            return

        if not lock_path.is_file():
            self.error(“npm did not produce package-lock.json.”)
            return

        self.result.updated.append(“package-lock.json”)
        self.log(“package-lock.json synchronization completed.”)

    def validate_lockfile(self) -> None:
        package_path = self.safe_path(“package.json”)
        lock_path = self.safe_path(“package-lock.json”)

        if not lock_path.is_file():
            self.warning(“package-lock.json is not present.”)
            return

        try:
            with package_path.open(“r”, encoding=“utf-8-sig”) as handle:
                package = json.load(handle)

            with lock_path.open(“r”, encoding=“utf-8-sig”) as handle:
                lock = json.load(handle)
        except (OSError, UnicodeError, json.JSONDecodeError) as exc:
            self.error(f”Cannot validate package lockfile: {exc}”)
            return

        if not isinstance(lock, dict):
            self.error(“package-lock.json must contain a JSON object.”)
            return

        if lock.get(“lockfileVersion”) not in (2, 3):
            self.error(
                “package-lock.json must use lockfile version 2 or 3.”
            )

        if lock.get(“name”) and lock[“name”] != package.get(“name”):
            self.error(“package-lock.json package name mismatch.”)

        if lock.get(“version”) and lock[“version”] != package.get(“version”):
            self.error(“package-lock.json version mismatch.”)

        root_package = lock.get(“packages”, {}).get(“”)

        if isinstance(root_package, dict):
            if (
                root_package.get(“name”)
                and root_package[“name”] != package.get(“name”)
            ):
                self.error(“Root lockfile package name mismatch.”)

            if (
                root_package.get(“version”)
                and root_package[“version”] != package.get(“version”)
            ):
                self.error(“Root lockfile version mismatch.”)

        self.log(“Lockfile metadata validation completed.”)

    def generate_report(self) -> None:
        if not self.generate_report or self.check_only:
            return

        report_path = self.safe_path(
            “.github/reports/repository-repair.md”
        )

        if self.dry_run:
            self.log(“Would generate repository repair report.”)
            self.result.created.append(
                “.github/reports/repository-repair.md”
            )
            return

        timestamp = datetime.now(timezone.utc).isoformat()

        def render_items(items: Sequence[str]) -> str:
            if not items:
                return “- None”

            return “\n”.join(f”- `{item}`” for item in items)

        status = “PASSED” if self.result.successful else “FAILED”

        report = f”””# MedOrbits Repository Repair Report

## Execution

- Version: `{VERSION}`
- Timestamp: `{timestamp}`
- Repository: `{self.root}`
- Status: **{status}**

## Created files and directories

{render_items(self.result.created)}

## Updated files

{render_items(self.result.updated)}

## Preserved files

{render_items(self.result.unchanged)}

## Warnings

{render_items(self.result.warnings)}

## Errors

{render_items(self.result.errors)}

## Safety policy

- Existing support files are preserved.
- Application source code is not automatically rewritten.
- No credentials or secret values are generated.
- No repository files are deleted.
- This script does not commit, push, merge, or deploy.

## Completion

Review all generated changes before publishing them.
“””

        try:
            self.atomic_write(report_path, report)
            self.result.created.append(
                “.github/reports/repository-repair.md”
            )
            self.log(“Repository repair report generated.”)
        except OSError as exc:
            self.error(f”Unable to generate repair report: {exc}”)

    def run(self) -> int:
        self.log(f”MedOrbits Repository Repair v{VERSION}”)
        self.log(f”Root: {self.root}”)

        if not self.validate_repository():
            return 1

        self.ensure_support_directories()
        self.create_support_files()
        self.update_gitignore()
        self.synchronize_lockfile()
        self.validate_lockfile()
        self.generate_report()

        self.print_summary()

        if self.result.errors:
            return 1

        if self.check_only:
            self.log(“Check completed successfully.”)
            return 0

        self.log(“Repository maintenance completed successfully.”)
        return 0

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

        if self.result.successful:
            print(“RESULT: SUCCESS”)
        else:
            print(“RESULT: FAILED”)

        print(“=“ * 60)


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
        description=(
            “MedOrbits repository repair and maintenance automation.”
        )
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
            “Error: —dry-run and —check cannot be used together.”,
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
