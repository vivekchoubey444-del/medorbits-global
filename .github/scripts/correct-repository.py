#!/usr/bin/env python3
“””
MedOrbits — Automated Repository Correction Engine
File: .github/scripts/correct-repository.py
Version: 1.0.0

Purpose:
    - Discover repository source and configuration files.
    - Apply safe Python lint corrections using Ruff.
    - Format Python files using Ruff.
    - Apply JavaScript fixes using ESLint when installed.
    - Format supported files using Prettier when installed.
    - Validate JSON syntax and duplicate keys.
    - Validate YAML syntax and duplicate keys.
    - Validate JavaScript syntax using Node.js.
    - Validate Python syntax using AST.
    - Validate package.json and package-lock.json.
    - Generate a correction report.
    - Support dry-run and check-only modes.

Safety:
    - Never deletes repository files.
    - Never invents application business logic.
    - Never modifies credentials or secret files intentionally.
    - Never suppresses unresolved validation errors.
    - Never commits, pushes, merges, or deploys.
    - Uses safe autofixes only by default.
    - Supports explicit unsafe-fix opt-in.
    - Preserves existing repository configuration.

Dependencies:
    Python 3.12+
    Ruff
    PyYAML (optional but recommended)
    Node.js 22+
    npm 10.8+
    ESLint (optional)
    Prettier (optional)

Usage:
    python .github/scripts/correct-repository.py
    python .github/scripts/correct-repository.py —dry-run
    python .github/scripts/correct-repository.py —check
    python .github/scripts/correct-repository.py —no-report
    python .github/scripts/correct-repository.py —unsafe-fixes
    python .github/scripts/correct-repository.py —root /path/to/repository
“””

from __future__ import annotations

import argparse
import ast
import json
import os
import shutil
import subprocess
import sys
import tempfile

from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Sequence


VERSION = “1.0.0”

EXCLUDED_DIRECTORIES = {
    “.git”,
    “.venv”,
    “venv”,
    “node_modules”,
    “__pycache__”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “.next”,
    “.nuxt”,
    “.turbo”,
    “.cache”,
    “coverage”,
    “dist”,
    “build”,
    “vendor”,
    “.idea”,
    “.vscode”,
}

SECRET_FILENAMES = {
    “.env”,
    “id_rsa”,
    “id_ed25519”,
    “id_ecdsa”,
    “credentials.json”,
    “service-account.json”,
}

SECRET_SUFFIXES = {
    “.pem”,
    “.p12”,
    “.pfx”,
    “.key”,
}

PYTHON_SUFFIXES = {“.py”, “.pyi”}
JAVASCRIPT_SUFFIXES = {“.js”, “.mjs”, “.cjs”}

JSON_SUFFIXES = {“.json”}
YAML_SUFFIXES = {“.yml”, “.yaml”}

PRETTIER_SUFFIXES = {
    “.js”,
    “.mjs”,
    “.cjs”,
    “.jsx”,
    “.ts”,
    “.tsx”,
    “.json”,
    “.yml”,
    “.yaml”,
    “.css”,
    “.scss”,
    “.html”,
    “.md”,
}

CONFLICT_MARKERS = (
    b”<<<<<<< “,
    b”=======“,
    b”>>>>>>> “,
)


@dataclass
class CorrectionResult:
    discovered: int = 0
    checked: int = 0
    created: list[str] = field(default_factory=list)
    modified: list[str] = field(default_factory=list)
    unchanged: list[str] = field(default_factory=list)
    skipped: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)

    @property
    def successful(self) -> bool:
        return not self.errors

    @property
    def changed(self) -> bool:
        return bool(self.created or self.modified)


class RepositoryCorrector:
    “””Safe repository correction and validation engine.”””

    def __init__(
        self,
        root: Path,
        *,
        dry_run: bool = False,
        check_only: bool = False,
        unsafe_fixes: bool = False,
        generate_report: bool = True,
        use_eslint: bool = True,
        use_prettier: bool = True,
        use_ruff: bool = True,
    ) -> None:
        self.root = root.resolve()
        self.dry_run = dry_run
        self.check_only = check_only
        self.unsafe_fixes = unsafe_fixes
        self.generate_report = generate_report
        self.use_eslint = use_eslint
        self.use_prettier = use_prettier
        self.use_ruff = use_ruff

        self.result = CorrectionResult()
        self.files: list[Path] = []

    # ———————————————————
    # LOGGING
    # ———————————————————

    @staticmethod
    def log(message: str) -> None:
        print(f”[correct-repository] {message}”)

    def warning(self, message: str) -> None:
        self.result.warnings.append(message)
        print(f”[WARNING] {message}”)

    def error(self, message: str) -> None:
        self.result.errors.append(message)
        print(f”[ERROR] {message}”, file=sys.stderr)

    # ———————————————————
    # SAFE PATH HANDLING
    # ———————————————————

    def safe_path(self, path: Path | str) -> Path:
        candidate = Path(path)

        if not candidate.is_absolute():
            candidate = self.root / candidate

        resolved = candidate.resolve()

        try:
            resolved.relative_to(self.root)
        except ValueError as exc:
            raise ValueError(
                f”Path is outside repository root: {path}”
            ) from exc

        return resolved

    @staticmethod
    def is_secret_file(path: Path) -> bool:
        name = path.name.lower()

        if name in SECRET_FILENAMES:
            return True

        if name.startswith(“.env.”):
            return True

        if path.suffix.lower() in SECRET_SUFFIXES:
            return True

        return False

    # ———————————————————
    # ATOMIC FILE WRITING
    # ———————————————————

    def atomic_write(
        self,
        path: Path,
        content: str | bytes,
    ) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)

        binary = isinstance(content, bytes)

        descriptor, temporary_name = tempfile.mkstemp(
            prefix=f”.{path.name}.”,
            suffix=“.tmp”,
            dir=path.parent,
        )

        temporary_path = Path(temporary_name)

        try:
            mode = “wb” if binary else “w”

            with os.fdopen(
                descriptor,
                mode,
                encoding=None if binary else “utf-8”,
                newline=None if binary else “\n”,
            ) as handle:
                handle.write(content)
                handle.flush()
                os.fsync(handle.fileno())

            if path.exists():
                os.chmod(temporary_path, path.stat().st_mode)

            os.replace(temporary_path, path)

        except Exception:
            temporary_path.unlink(missing_ok=True)
            raise

    # ———————————————————
    # FILE DISCOVERY
    # ———————————————————

    def discover_files(self) -> None:
        self.log(“Discovering repository files.”)

        if not self.root.is_dir():
            self.error(f”Repository root does not exist: {self.root}”)
            return

        git = shutil.which(“git”)

        if git and (self.root / “.git”).exists():
            command = [
                git,
                “ls-files”,
                “-co”,
                “—exclude-standard”,
                “-z”,
            ]

            try:
                result = subprocess.run(
                    command,
                    cwd=self.root,
                    check=True,
                    capture_output=True,
                    timeout=60,
                )

                paths = [
                    self.safe_path(
                        item.decode(
                            “utf-8”,
                            errors=“surrogateescape”,
                        )
                    )
                    for item in result.stdout.split(b”\0”)
                    if item
                ]

                self.files = sorted(
                    {
                        path
                        for path in paths
                        if path.is_file()
                        and not self.is_excluded(path)
                    }
                )

            except (OSError, subprocess.SubprocessError, ValueError) as exc:
                self.error(f”Git file discovery failed: {exc}”)
                return

        else:
            self.warning(
                “Git metadata unavailable; using filesystem discovery.”
            )

            self.files = sorted(
                path
                for path in self.root.rglob(“*”)
                if path.is_file()
                and not self.is_excluded(path)
            )

        self.result.discovered = len(self.files)

        self.log(f”Discovered {len(self.files)} files.”)

    def is_excluded(self, path: Path) -> bool:
        try:
            relative = path.relative_to(self.root)
        except ValueError:
            return True

        return any(
            part in EXCLUDED_DIRECTORIES
            for part in relative.parts
        )

    def files_with_suffixes(
        self,
        suffixes: set[str],
        *,
        exclude_secrets: bool = True,
    ) -> list[Path]:
        return [
            path
            for path in self.files
            if path.suffix.lower() in suffixes
            and not (
                exclude_secrets
                and self.is_secret_file(path)
            )
        ]

    # ———————————————————
    # COMMAND EXECUTION
    # ———————————————————

    def executable(self, name: str) -> str | None:
        local = self.root / “node_modules” / “.bin” / name

        if os.name == “nt”:
            local = local.with_suffix(“.cmd”)

        if local.is_file():
            return str(local)

        return shutil.which(name)

    def run_command(
        self,
        command: Sequence[str],
        *,
        timeout: int = 600,
        allow_failure: bool = False,
    ) -> subprocess.CompletedProcess[str] | None:
        self.log(f”Running: {Path(command[0]).name}”)

        if self.dry_run:
            self.log(“Dry-run: command not executed.”)
            return None

        try:
            completed = subprocess.run(
                list(command),
                cwd=self.root,
                capture_output=True,
                text=True,
                encoding=“utf-8”,
                errors=“replace”,
                timeout=timeout,
                check=False,
            )
        except subprocess.TimeoutExpired:
            self.error(
                f”Command timed out: {Path(command[0]).name}”
            )
            return None
        except OSError as exc:
            self.error(
                f”Cannot execute {Path(command[0]).name}: {exc}”
            )
            return None

        if completed.returncode != 0:
            if allow_failure:
                self.warning(
                    f”{Path(command[0]).name} reported unresolved issues.”
                )
            else:
                self.error(
                    f”{Path(command[0]).name} failed with exit code “
                    f”{completed.returncode}.”
                )

        return completed

    # ———————————————————
    # PYTHON CORRECTION
    # ———————————————————

    def correct_python(self) -> None:
        files = self.files_with_suffixes(PYTHON_SUFFIXES)

        if not files:
            self.log(“No Python files found.”)
            return

        if not self.use_ruff:
            self.warning(“Ruff correction disabled.”)
            return

        ruff = self.executable(“ruff”)

        if not ruff:
            self.warning(
                “Ruff not installed. Python autofixes skipped.”
            )
            return

        paths = [
            str(path.relative_to(self.root))
            for path in files
        ]

        self.log(f”Correcting {len(paths)} Python files.”)

        if self.check_only:
            self.log(“Check-only mode: Python corrections skipped.”)
            return

        if self.unsafe_fixes:
            command = [
                ruff,
                “check”,
                “—fix”,
                “—unsafe-fixes”,
                *paths,
            ]
        else:
            command = [
                ruff,
                “check”,
                “—fix”,
                *paths,
            ]

        self.run_command(
            command,
            timeout=900,
            allow_failure=True,
        )

        self.run_command(
            [
                ruff,
                “format”,
                *paths,
            ],
            timeout=900,
            allow_failure=False,
        )

    # ———————————————————
    # JAVASCRIPT CORRECTION
    # ———————————————————

    def correct_javascript(self) -> None:
        files = self.files_with_suffixes(JAVASCRIPT_SUFFIXES)

        if not files:
            self.log(“No JavaScript files found.”)
            return

        if not self.use_eslint:
            self.warning(“ESLint correction disabled.”)
            return

        eslint = self.executable(“eslint”)

        if not eslint:
            self.warning(
                “ESLint not installed. JavaScript autofixes skipped.”
            )
            return

        paths = [
            str(path.relative_to(self.root))
            for path in files
        ]

        if self.check_only:
            self.log(“Check-only mode: ESLint fixes skipped.”)
            return

        self.log(f”Correcting {len(paths)} JavaScript files.”)

        self.run_command(
            [
                eslint,
                “—fix”,
                *paths,
            ],
            timeout=900,
            allow_failure=True,
        )

    # ———————————————————
    # PRETTIER FORMATTING
    # ———————————————————

    def correct_prettier_files(self) -> None:
        if not self.use_prettier:
            return

        prettier = self.executable(“prettier”)

        if not prettier:
            self.warning(
                “Prettier not installed. General formatting skipped.”
            )
            return

        files = [
            path
            for path in self.files
            if path.suffix.lower() in PRETTIER_SUFFIXES
            and not self.is_secret_file(path)
        ]

        if not files:
            return

        paths = [
            str(path.relative_to(self.root))
            for path in files
        ]

        if self.check_only:
            self.log(“Check-only mode: Prettier formatting skipped.”)
            return

        self.log(f”Formatting {len(paths)} supported files.”)

        self.run_command(
            [
                prettier,
                “—write”,
                “—ignore-unknown”,
                *paths,
            ],
            timeout=1200,
            allow_failure=False,
        )

    # ———————————————————
    # JSON VALIDATION
    # ———————————————————

    @staticmethod
    def reject_duplicate_json_keys(
        pairs: list[tuple[str, Any]],
    ) -> dict[str, Any]:
        output: dict[str, Any] = {}

        for key, value in pairs:
            if key in output:
                raise ValueError(f”Duplicate JSON key: {key}”)

            output[key] = value

        return output

    def validate_json(self) -> None:
        files = self.files_with_suffixes(JSON_SUFFIXES)

        errors: list[str] = []

        for path in files:
            self.result.checked += 1

            try:
                with path.open(
                    “r”,
                    encoding=“utf-8-sig”,
                ) as handle:
                    json.load(
                        handle,
                        object_pairs_hook=self.reject_duplicate_json_keys,
                    )
            except Exception as exc:
                errors.append(
                    f”{path.relative_to(self.root)}: {exc}”
                )

        for message in errors:
            self.error(message)

        self.log(f”JSON validation completed: {len(files)} files.”)

    # ———————————————————
    # YAML VALIDATION
    # ———————————————————

    def validate_yaml(self) -> None:
        files = self.files_with_suffixes(YAML_SUFFIXES)

        if not files:
            return

        try:
            import yaml
        except ImportError:
            self.warning(
                “PyYAML unavailable. YAML validation skipped.”
            )
            return

        class UniqueKeyLoader(yaml.BaseLoader):
            pass

        def construct_mapping(loader, node, deep=False):
            mapping = {}

            for key_node, value_node in node.value:
                key = loader.construct_object(
                    key_node,
                    deep=deep,
                )

                try:
                    duplicate = key in mapping
                except TypeError as exc:
                    raise yaml.constructor.ConstructorError(
                        “while constructing a mapping”,
                        node.start_mark,
                        “unhashable mapping key”,
                        key_node.start_mark,
                    ) from exc

                if duplicate:
                    raise yaml.constructor.ConstructorError(
                        “while constructing a mapping”,
                        node.start_mark,
                        f”duplicate key {key!r}”,
                        key_node.start_mark,
                    )

                mapping[key] = loader.construct_object(
                    value_node,
                    deep=deep,
                )

            return mapping

        UniqueKeyLoader.add_constructor(
            yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG,
            construct_mapping,
        )

        errors: list[str] = []

        for path in files:
            self.result.checked += 1

            try:
                with path.open(
                    “r”,
                    encoding=“utf-8-sig”,
                ) as handle:
                    yaml.load(handle, Loader=UniqueKeyLoader)
            except Exception as exc:
                errors.append(
                    f”{path.relative_to(self.root)}: {exc}”
                )

        for message in errors:
            self.error(message)

        self.log(f”YAML validation completed: {len(files)} files.”)

    # ———————————————————
    # JAVASCRIPT SYNTAX VALIDATION
    # ———————————————————

    def validate_javascript(self) -> None:
        files = self.files_with_suffixes(JAVASCRIPT_SUFFIXES)

        node = shutil.which(“node”)

        if not node:
            self.warning(
                “Node.js unavailable. JavaScript syntax validation skipped.”
            )
            return

        errors: list[str] = []

        for path in files:
            self.result.checked += 1

            try:
                completed = subprocess.run(
                    [node, “—check”, str(path)],
                    cwd=self.root,
                    capture_output=True,
                    text=True,
                    timeout=60,
                    check=False,
                )

                if completed.returncode != 0:
                    message = (
                        completed.stderr.strip()
                        or “JavaScript syntax error.”
                    )

                    errors.append(
                        f”{path.relative_to(self.root)}: {message}”
                    )

            except (OSError, subprocess.SubprocessError) as exc:
                errors.append(
                    f”{path.relative_to(self.root)}: {exc}”
                )

        for message in errors:
            self.error(message)

        self.log(
            f”JavaScript validation completed: {len(files)} files.”
        )

    # ———————————————————
    # PYTHON SYNTAX VALIDATION
    # ———————————————————

    def validate_python(self) -> None:
        files = self.files_with_suffixes(PYTHON_SUFFIXES)

        errors: list[str] = []

        for path in files:
            self.result.checked += 1

            try:
                source = path.read_text(encoding=“utf-8-sig”)
                ast.parse(
                    source,
                    filename=str(path.relative_to(self.root)),
                )
            except (OSError, UnicodeError, SyntaxError, ValueError) as exc:
                errors.append(
                    f”{path.relative_to(self.root)}: {exc}”
                )

        for message in errors:
            self.error(message)

        self.log(
            f”Python syntax validation completed: {len(files)} files.”
        )

    # ———————————————————
    # PACKAGE METADATA VALIDATION
    # ———————————————————

    def validate_package_metadata(self) -> None:
        package_path = self.safe_path(“package.json”)
        lock_path = self.safe_path(“package-lock.json”)

        if not package_path.is_file():
            self.error(“package.json is missing.”)
            return

        try:
            package = json.loads(
                package_path.read_text(encoding=“utf-8-sig”),
                object_pairs_hook=self.reject_duplicate_json_keys,
            )
        except Exception as exc:
            self.error(f”package.json is invalid: {exc}”)
            return

        if not isinstance(package, dict):
            self.error(“package.json must be a JSON object.”)
            return

        if not isinstance(package.get(“name”), str):
            self.error(“package.json must define a string name.”)

        if not isinstance(package.get(“version”), str):
            self.error(“package.json must define a string version.”)

        scripts = package.get(“scripts”, {})

        if not isinstance(scripts, dict):
            self.error(“package.json scripts must be an object.”)

        if not lock_path.is_file():
            self.warning(“package-lock.json is missing.”)
            return

        try:
            lock = json.loads(
                lock_path.read_text(encoding=“utf-8-sig”),
                object_pairs_hook=self.reject_duplicate_json_keys,
            )
        except Exception as exc:
            self.error(f”package-lock.json is invalid: {exc}”)
            return

        if not isinstance(lock, dict):
            self.error(“package-lock.json must be a JSON object.”)
            return

        if lock.get(“lockfileVersion”) not in (2, 3):
            self.error(
                “Unsupported package-lock version. Expected 2 or 3.”
            )

        if lock.get(“name”) and package.get(“name”):
            if lock[“name”] != package[“name”]:
                self.error(“package-lock name mismatch.”)

        if lock.get(“version”) and package.get(“version”):
            if lock[“version”] != package[“version”]:
                self.error(“package-lock version mismatch.”)

        root_package = lock.get(“packages”, {}).get(“”)

        if isinstance(root_package, dict):
            if (
                root_package.get(“name”)
                and root_package[“name”] != package.get(“name”)
            ):
                self.error(“Root package name mismatch.”)

            if (
                root_package.get(“version”)
                and root_package[“version”] != package.get(“version”)
            ):
                self.error(“Root package version mismatch.”)

        self.log(“Package metadata validation completed.”)

    # ———————————————————
    # GIT CONFLICT MARKER VALIDATION
    # ———————————————————

    def validate_conflict_markers(self) -> None:
        errors: list[str] = []

        for path in self.files:
            if self.is_secret_file(path):
                continue

            try:
                if path.stat().st_size > 5 * 1024 * 1024:
                    continue

                content = path.read_bytes()

                if b”\0” in content:
                    continue

                for number, line in enumerate(
                    content.splitlines(),
                    start=1,
                ):
                    if any(
                        line.startswith(marker)
                        for marker in CONFLICT_MARKERS
                    ):
                        errors.append(
                            f”{path.relative_to(self.root)}:{number}”
                        )
                        break

            except OSError as exc:
                self.warning(f”Cannot inspect {path}: {exc}”)

        for item in errors:
            self.error(f”Possible merge conflict marker: {item}”)

    # ———————————————————
    # FINAL GIT WHITESPACE CHECK
    # ———————————————————

    def validate_git_diff(self) -> None:
        git = shutil.which(“git”)

        if not git or not (self.root / “.git”).exists():
            self.warning(“Git diff validation unavailable.”)
            return

        completed = self.run_command(
            [
                git,
                “diff”,
                “—check”,
            ],
            timeout=120,
            allow_failure=False,
        )

        if completed is None and self.dry_run:
            return

        if completed and completed.returncode == 0:
            self.log(“Git whitespace validation passed.”)

    # ———————————————————
    # CORRECTION REPORT
    # ———————————————————

    def generate_report(self) -> None:
        if not self.generate_report or self.check_only:
            return

        path = self.safe_path(
            “.github/reports/repository-correction.md”
        )

        def render(items: Sequence[str]) -> str:
            if not items:
                return “- None”

            return “\n”.join(
                f”- `{item}`”
                for item in items
            )

        timestamp = datetime.now(timezone.utc).isoformat()

        status = “PASSED” if self.result.successful else “FAILED”

        report = f”””# MedOrbits Repository Correction Report

## Execution

- Version: `{VERSION}`
- Timestamp: `{timestamp}`
- Repository: `{self.root}`
- Discovered files: `{self.result.discovered}`
- Checked files: `{self.result.checked}`
- Status: **{status}**

## Modified files

{render(self.result.modified)}

## Created files

{render(self.result.created)}

## Unchanged files

{render(self.result.unchanged)}

## Skipped files

{render(self.result.skipped)}

## Warnings

{render(self.result.warnings)}

## Errors

{render(self.result.errors)}

## Correction policy

- Safe autofixes are preferred.
- Unsafe fixes require explicit opt-in.
- Existing application logic is not arbitrarily replaced.
- Secret-bearing files are excluded from automatic formatting.
- Validation errors remain blocking.
- No automatic commit, push, merge or deployment is performed.

## Review

Review generated corrections and run project tests before publishing.
“””

        if self.dry_run:
            self.log(“Dry-run: report generation skipped.”)
            return

        try:
            self.atomic_write(path, report)
            self.result.created.append(
                “.github/reports/repository-correction.md”
            )
            self.log(“Correction report generated.”)
        except OSError as exc:
            self.error(f”Unable to generate correction report: {exc}”)

    # ———————————————————
    # SUMMARY
    # ———————————————————

    def print_summary(self) -> None:
        print(“\n” + “=“ * 64)
        print(“MEDORBITS REPOSITORY CORRECTION SUMMARY”)
        print(“=“ * 64)

        print(f”Version:       {VERSION}”)
        print(f”Discovered:    {self.result.discovered}”)
        print(f”Checked:       {self.result.checked}”)
        print(f”Modified:      {len(self.result.modified)}”)
        print(f”Created:       {len(self.result.created)}”)
        print(f”Unchanged:     {len(self.result.unchanged)}”)
        print(f”Skipped:       {len(self.result.skipped)}”)
        print(f”Warnings:      {len(self.result.warnings)}”)
        print(f”Errors:        {len(self.result.errors)}”)

        print(“-“ * 64)

        if self.result.successful:
            print(“RESULT: PASSED”)
        else:
            print(“RESULT: FAILED”)

        print(“=“ * 64)

    # ———————————————————
    # MAIN PIPELINE
    # ———————————————————

    def run(self) -> int:
        self.log(f”Starting correction engine v{VERSION}.”)
        self.log(f”Repository root: {self.root}”)

        if not self.root.is_dir():
            self.error(“Repository root is not a directory.”)
            self.print_summary()
            return 1

        self.discover_files()

        if self.result.errors:
            self.print_summary()
            return 1

        if not self.files:
            self.warning(“No repository files discovered.”)

        self.log(“Starting correction pipeline.”)

        if not self.check_only:
            self.correct_python()
            self.correct_javascript()
            self.correct_prettier_files()

            # Refresh the file list to include any newly generated
            # or modified files that are visible to Git.
            self.discover_files()

        self.validate_json()
        self.validate_yaml()
        self.validate_javascript()
        self.validate_python()
        self.validate_package_metadata()
        self.validate_conflict_markers()
        self.validate_git_diff()

        self.generate_report()
        self.print_summary()

        if not self.result.successful:
            self.log(
                “Unresolved errors remain. Review the error messages.”
            )
            return 1

        self.log(“Repository correction pipeline completed.”)
        return 0


# ————————————————————
# ROOT DISCOVERY
# ————————————————————

def discover_repository_root() -> Path:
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


# ————————————————————
# CLI
# ————————————————————

def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            “MedOrbits automated repository correction and validation.”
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
        help=“Preview corrections without changing repository files.”,
    )

    parser.add_argument(
        “—check”,
        action=“store_true”,
        help=“Run validation only. Do not apply corrections.”,
    )

    parser.add_argument(
        “—unsafe-fixes”,
        action=“store_true”,
        help=“Enable Ruff unsafe autofixes explicitly.”,
    )

    parser.add_argument(
        “—no-report”,
        action=“store_true”,
        help=“Do not generate a correction report.”,
    )

    parser.add_argument(
        “—no-eslint”,
        action=“store_true”,
        help=“Disable ESLint autofixes.”,
    )

    parser.add_argument(
        “—no-prettier”,
        action=“store_true”,
        help=“Disable Prettier formatting.”,
    )

    parser.add_argument(
        “—no-ruff”,
        action=“store_true”,
        help=“Disable Ruff corrections.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits Repository Corrector {VERSION}”,
    )

    return parser.parse_args()


def main() -> int:
    args = parse_arguments()

    if args.dry_run and args.check:
        print(
            “Error: —dry-run and —check cannot be combined.”,
            file=sys.stderr,
        )
        return 2

    root = (
        args.root.expanduser().resolve()
        if args.root
        else discover_repository_root()
    )

    corrector = RepositoryCorrector(
        root,
        dry_run=args.dry_run,
        check_only=args.check,
        unsafe_fixes=args.unsafe_fixes,
        generate_report=not args.no_report,
        use_eslint=not args.no_eslint,
        use_prettier=not args.no_prettier,
        use_ruff=not args.no_ruff,
    )

    try:
        return corrector.run()

    except KeyboardInterrupt:
        print(
            “\nOperation cancelled by user.”,
            file=sys.stderr,
        )
        return 130

    except Exception as exc:
        print(
            f”[FATAL] Repository correction failed: {exc}”,
            file=sys.stderr,
        )
        return 1


if __name__ == “__main__”:
    raise SystemExit(main())
