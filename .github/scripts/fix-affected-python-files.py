#!/usr/bin/env python3
# ============================================================
# MedOrbits - Recursive Python and Related Code Repair Engine
# File: .github/scripts/fix-affected-python-files.py
# Version: 1.0.0
#
# Scope:
#   - One Python file
#   - One directory
#   - Multiple files and directories
#   - Entire repository, recursively
#
# Python correction:
#   - Ruff lint autofixes
#   - Ruff formatting
#   - Python syntax validation
#   - Python bytecode compilation
#   - Missing final newline correction
#   - Empty Python file detection
#   - Incomplete or invalid syntax detection
#
# Related correction:
#   - JavaScript syntax validation
#   - ESLint autofixes when available
#   - Prettier formatting when available
#   - package.json structural validation
#   - package.json formatting
#   - package-lock metadata consistency checks
#
# Git:
#   - Detect changed files
#   - Stage only files modified by this script
#   - Create an automated commit
#   - Push the commit to the current upstream branch
#
# Important:
#   - Does not invent missing application logic.
#   - Does not replace incomplete functions with fabricated code.
#   - Does not automatically create arbitrary source files.
#   - Does not modify dependency versions or scripts automatically.
#   - Automatic Git publishing requires a clean initial worktree.
#
# Exit codes:
#   0 = completed successfully
#   1 = repair or validation failure
#   2 = configuration or execution failure
# 130 = interrupted
# ============================================================

from __future__ import annotations

import argparse
import ast
import hashlib
import json
import os
import py_compile
import re
import shutil
import subprocess
import sys
import tempfile

from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


VERSION = “1.0.0”

MAX_FILE_SIZE = 5 * 1024 * 1024
MAX_OUTPUT_SIZE = 100_000

COMMAND_TIMEOUT = 900
GIT_TIMEOUT = 120

DEFAULT_COMMIT_MESSAGE = (
    “chore(automation): repair Python and related source files”
)

EXCLUDED_DIRECTORIES = {
    “.git”,
    “.venv”,
    “venv”,
    “env”,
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
    “.terraform”,
    “.gradle”,
    “.github-backups”,
    “.tox”,
    “.nox”,
    “site-packages”,
}

SECRET_NAMES = {
    “.env”,
    “.npmrc”,
    “credentials.json”,
    “secrets.json”,
    “service-account.json”,
    “id_rsa”,
    “id_ed25519”,
    “id_ecdsa”,
}

SECRET_SUFFIXES = {
    “.pem”,
    “.key”,
    “.p12”,
    “.pfx”,
    “.keystore”,
}

PYTHON_SUFFIXES = {
    “.py”,
    “.pyi”,
}

JAVASCRIPT_SUFFIXES = {
    “.js”,
    “.mjs”,
    “.cjs”,
    “.jsx”,
}

NODE_CHECK_SUFFIXES = {
    “.js”,
    “.mjs”,
    “.cjs”,
}

TYPESCRIPT_SUFFIXES = {
    “.ts”,
    “.tsx”,
    “.mts”,
    “.cts”,
}

PRETTIER_SUFFIXES = {
    “.js”,
    “.mjs”,
    “.cjs”,
    “.jsx”,
    “.ts”,
    “.tsx”,
    “.mts”,
    “.cts”,
    “.json”,
    “.jsonc”,
    “.yml”,
    “.yaml”,
    “.css”,
    “.scss”,
    “.html”,
    “.md”,
    “.mdx”,
}

CONFLICT_START = re.compile(rb”^\s*<<<<<<<(?:\s|$)”)
CONFLICT_SEPARATOR = re.compile(rb”^\s*=======$”)
CONFLICT_END = re.compile(rb”^\s*>>>>>>>(?:\s|$)”)


@dataclass
class FileRecord:
    path: Path
    original_hash: str | None = None
    current_hash: str | None = None
    status: str = “discovered”
    issues: list[str] = field(default_factory=list)


@dataclass
class RepairResult:
    discovered: int = 0
    python_files: int = 0
    javascript_files: int = 0
    typescript_files: int = 0

    checked: int = 0
    modified: list[str] = field(default_factory=list)
    created: list[str] = field(default_factory=list)
    deleted: list[str] = field(default_factory=list)
    unchanged: list[str] = field(default_factory=list)
    skipped: list[str] = field(default_factory=list)

    warnings: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)

    commands: list[dict[str, Any]] = field(default_factory=list)
    validation: dict[str, dict[str, int]] = field(
        default_factory=dict
    )

    backup_directory: str | None = None
    report_json: str | None = None
    report_markdown: str | None = None

    commit: str | None = None
    pushed: bool = False

    @property
    def successful(self) -> bool:
        return not self.errors


class RepositoryRepair:
    “””Recursive Python and related source-code repair engine.”””

    def __init__(
        self,
        root: Path,
        targets: list[str],
        *,
        dry_run: bool = False,
        check_only: bool = False,
        strict: bool = False,
        use_ruff: bool = True,
        use_eslint: bool = True,
        use_prettier: bool = True,
        fix_javascript: bool = True,
        fix_package: bool = True,
        compile_python: bool = True,
        commit_push: bool = True,
        commit_message: str = DEFAULT_COMMIT_MESSAGE,
        no_report: bool = False,
    ) -> None:

        self.root = root.expanduser().resolve()
        self.targets = targets or [“.”]

        self.dry_run = dry_run
        self.check_only = check_only
        self.strict = strict

        self.use_ruff = use_ruff
        self.use_eslint = use_eslint
        self.use_prettier = use_prettier

        self.fix_javascript = fix_javascript
        self.fix_package = fix_package
        self.compile_python = compile_python

        self.commit_push = commit_push
        self.commit_message = commit_message
        self.no_report = no_report

        self.result = RepairResult()

        self.records: dict[str, FileRecord] = {}
        self.files: list[Path] = []

        self.initial_hashes: dict[str, str] = {}
        self.initial_git_status: str | None = None

        self.backup_root: Path | None = None
        self.backup_failures: set[str] = set()

        self.validation: dict[str, dict[str, int]] = {}

        self.git = shutil.which(“git”)

    # ========================================================
    # LOGGING
    # ========================================================

    @staticmethod
    def log(message: str) -> None:
        print(
            f”[repair-engine] {message}”,
            flush=True,
        )

    def warning(self, message: str) -> None:
        self.result.warnings.append(message)
        print(f”[WARNING] {message}”, flush=True)

    def error(self, message: str) -> None:
        self.result.errors.append(message)
        print(
            f”[ERROR] {message}”,
            file=sys.stderr,
            flush=True,
        )

    def relative(self, path: Path) -> str:
        try:
            return path.relative_to(self.root).as_posix()
        except ValueError:
            return str(path)

    def count(
        self,
        category: str,
        status: str,
    ) -> None:

        counts = self.validation.setdefault(
            category,
            {
                “passed”: 0,
                “failed”: 0,
                “skipped”: 0,
            },
        )

        if status not in counts:
            raise ValueError(
                f”Invalid validation status: {status}”
            )

        counts[status] += 1

    # ========================================================
    # PATH SAFETY
    # ========================================================

    def is_excluded(self, path: Path) -> bool:
        try:
            relative = path.relative_to(self.root)
        except ValueError:
            return True

        return any(
            part in EXCLUDED_DIRECTORIES
            for part in relative.parts
        )

    def is_secret(self, path: Path) -> bool:
        name = path.name.lower()

        if name in SECRET_NAMES:
            return True

        if name.startswith(“.env.”):
            return True

        if name.endswith(“.secret”):
            return True

        return path.suffix.lower() in SECRET_SUFFIXES

    def safe_path(self, path: Path | str) -> Path:
        candidate = Path(path)

        if not candidate.is_absolute():
            candidate = self.root / candidate

        lexical = Path(os.path.abspath(candidate))

        try:
            relative = lexical.relative_to(self.root)
        except ValueError as exc:
            raise ValueError(
                f”Path escapes repository root: {path}”
            ) from exc

        current = self.root

        for part in relative.parts:
            current = current / part

            if current.is_symlink():
                raise ValueError(
                    f”Symbolic links are not supported: {current}”
                )

        resolved = lexical.resolve(strict=False)

        try:
            resolved.relative_to(self.root)
        except ValueError as exc:
            raise ValueError(
                f”Resolved path escapes repository: {path}”
            ) from exc

        return resolved

    def is_regular_file(self, path: Path) -> bool:
        try:
            safe = self.safe_path(path)

            return (
                safe.is_file()
                and not safe.is_symlink()
                and not self.is_excluded(safe)
            )

        except (OSError, ValueError):
            return False

    # ========================================================
    # FILE DISCOVERY
    # ========================================================

    def resolve_targets(self) -> list[Path]:
        resolved: list[Path] = []

        for target in self.targets:
            candidate = Path(target)

            if not candidate.is_absolute():
                candidate = self.root / candidate

            try:
                candidate = self.safe_path(candidate)
            except (OSError, ValueError) as exc:
                self.error(
                    f”Invalid target {target}: {exc}”
                )
                continue

            if not candidate.exists():
                self.error(
                    f”Target does not exist: {target}”
                )
                continue

            if candidate.is_file():
                resolved.append(candidate)
            elif candidate.is_dir():
                resolved.append(candidate)
            else:
                self.warning(
                    f”Unsupported target type: {target}”
                )

        return resolved

    def discover_files(self) -> None:
        self.log(“Discovering target files recursively.”)

        targets = self.resolve_targets()

        found: set[Path] = set()

        for target in targets:
            if target.is_file():
                if (
                    target.suffix.lower() in PYTHON_SUFFIXES
                    | JAVASCRIPT_SUFFIXES
                    | TYPESCRIPT_SUFFIXES
                    | PRETTIER_SUFFIXES
                    or target.name == “package.json”
                ):
                    found.add(target)
                else:
                    self.warning(
                        f”Unsupported source file: {self.relative(target)}”
                    )

                continue

            for current, directories, filenames in os.walk(
                target,
                followlinks=False,
            ):

                current_path = Path(current)

                directories[:] = [
                    name
                    for name in directories
                    if name not in EXCLUDED_DIRECTORIES
                    and not (
                        current_path / name
                    ).is_symlink()
                ]

                for filename in filenames:
                    path = current_path / filename

                    if path.is_symlink():
                        self.result.skipped.append(
                            self.relative(path)
                        )
                        continue

                    if not self.is_regular_file(path):
                        continue

                    suffix = path.suffix.lower()

                    if (
                        suffix in PYTHON_SUFFIXES
                        or suffix in JAVASCRIPT_SUFFIXES
                        or suffix in TYPESCRIPT_SUFFIXES
                        or suffix in PRETTIER_SUFFIXES
                        or path.name == “package.json”
                    ):
                        found.add(path)

        self.files = sorted(found)

        self.result.discovered = len(self.files)

        self.result.python_files = sum(
            path.suffix.lower() in PYTHON_SUFFIXES
            for path in self.files
        )

        self.result.javascript_files = sum(
            path.suffix.lower() in JAVASCRIPT_SUFFIXES
            for path in self.files
        )

        self.result.typescript_files = sum(
            path.suffix.lower() in TYPESCRIPT_SUFFIXES
            for path in self.files
        )

        self.log(
            f”Discovered {self.result.discovered} supported files.”
        )

        self.log(
            f”Python: {self.result.python_files}; “
            f”JavaScript: {self.result.javascript_files}; “
            f”TypeScript: {self.result.typescript_files}.”
        )

    # ========================================================
    # FILE HASHES AND SNAPSHOTS
    # ========================================================

    @staticmethod
    def file_hash(path: Path) -> str:
        digest = hashlib.sha256()

        with path.open(“rb”) as handle:
            for chunk in iter(
                lambda: handle.read(1024 * 1024),
                b””,
            ):
                digest.update(chunk)

        return digest.hexdigest()

    def capture_initial_state(self) -> None:
        self.initial_hashes.clear()

        for path in self.files:
            try:
                self.initial_hashes[self.relative(path)] = (
                    self.file_hash(path)
                )
            except OSError as exc:
                self.warning(
                    f”Cannot fingerprint {self.relative(path)}: {exc}”
                )

    # ========================================================
    # GIT STATUS SNAPSHOT
    # ========================================================

    def git_command(
        self,
        arguments: list[str],
        *,
        allow_failure: bool = False,
        timeout: int = GIT_TIMEOUT,
    ) -> subprocess.CompletedProcess[str] | None:

        if not self.git:
            self.warning(“Git executable is unavailable.”)
            return None

        command = [
            self.git,
            *arguments,
        ]

        try:
            completed = subprocess.run(
                command,
                cwd=self.root,
                capture_output=True,
                text=True,
                encoding=“utf-8”,
                errors=“replace”,
                timeout=timeout,
                check=False,
                shell=False,
            )

        except (
            OSError,
            subprocess.SubprocessError,
        ) as exc:

            if allow_failure:
                self.warning(
                    f”Git command could not execute: {exc}”
                )
            else:
                self.error(
                    f”Git command could not execute: {exc}”
                )

            return None

        if completed.returncode != 0:
            message = (
                f”Git command failed: {‘ ‘.join(arguments)}: “
                f”{completed.stderr.strip()}”
            )

            if allow_failure:
                self.warning(message)
            else:
                self.error(message)

        return completed

    def capture_git_status(self) -> None:
        if not self.git or not (self.root / “.git”).exists():
            self.initial_git_status = None
            return

        completed = self.git_command(
            [
                “status”,
                “—porcelain”,
                “—untracked-files=all”,
            ],
            allow_failure=True,
        )

        if completed is not None:
            self.initial_git_status = completed.stdout

    def git_worktree_was_clean(self) -> bool:
        return self.initial_git_status == “”

    # ========================================================
    # BACKUPS
    # ========================================================

    def prepare_backups(self) -> None:
        if self.dry_run or self.check_only:
            return

        timestamp = datetime.now(
            timezone.utc
        ).strftime(“%Y%m%dT%H%M%SZ”)

        self.backup_root = (
            self.root
            / “.github-backups”
            / “affected-code”
            / timestamp
        )

        backed_up = 0

        for path in self.files:
            relative = self.relative(path)

            if self.is_secret(path):
                continue

            try:
                if not self.is_regular_file(path):
                    self.backup_failures.add(relative)
                    continue

                size = path.stat().st_size

                if size > MAX_FILE_SIZE:
                    self.warning(
                        f”Backup skipped for oversized file: {relative}”
                    )
                    self.backup_failures.add(relative)
                    continue

                destination = (
                    self.backup_root
                    / path.relative_to(self.root)
                )

                destination.parent.mkdir(
                    parents=True,
                    exist_ok=True,
                )

                shutil.copy2(path, destination)

                backed_up += 1

            except OSError as exc:
                self.backup_failures.add(relative)

                self.warning(
                    f”Backup failed for {relative}: {exc}. “
                    “Automatic modification disabled for this file.”
                )

        if backed_up:
            self.result.backup_directory = self.relative(
                self.backup_root
            )

        self.log(
            f”Backed up {backed_up} source files.”
        )

    def can_modify(self, path: Path) -> bool:
        relative = self.relative(path)

        return (
            relative not in self.backup_failures
            and self.is_regular_file(path)
            and not self.is_secret(path)
        )

    # ========================================================
    # COMMAND EXECUTION
    # ========================================================

    def executable(self, name: str) -> str | None:
        local = (
            self.root
            / “node_modules”
            / “.bin”
            / name
        )

        if os.name == “nt”:
            windows_local = local.with_suffix(“.cmd”)

            if windows_local.is_file():
                return str(windows_local)

        if local.is_file():
            return str(local)

        return shutil.which(name)

    def run_command(
        self,
        command: list[str],
        *,
        timeout: int = COMMAND_TIMEOUT,
        allow_failure: bool = False,
    ) -> subprocess.CompletedProcess[str] | None:

        display = “ “.join(command)

        self.log(f”Running: {display}”)

        if self.dry_run:
            self.log(“Dry-run: command not executed.”)
            return None

        try:
            completed = subprocess.run(
                command,
                cwd=self.root,
                capture_output=True,
                text=True,
                encoding=“utf-8”,
                errors=“replace”,
                timeout=timeout,
                check=False,
                shell=False,
            )

        except subprocess.TimeoutExpired:
            message = (
                f”Command timed out after {timeout}s: {display}”
            )

            if allow_failure:
                self.warning(message)
            else:
                self.error(message)

            return None

        except OSError as exc:
            message = f”Cannot execute {display}: {exc}”

            if allow_failure:
                self.warning(message)
            else:
                self.error(message)

            return None

        self.result.commands.append(
            {
                “command”: display,
                “exit_code”: completed.returncode,
                “stdout”: (
                    completed.stdout or “”
                )[:MAX_OUTPUT_SIZE],
                “stderr”: (
                    completed.stderr or “”
                )[:MAX_OUTPUT_SIZE],
            }
        )

        if completed.stdout.strip():
            print(
                completed.stdout[:MAX_OUTPUT_SIZE].rstrip()
            )

        if completed.stderr.strip():
            print(
                completed.stderr[:MAX_OUTPUT_SIZE].rstrip(),
                file=sys.stderr,
            )

        if completed.returncode != 0:
            message = (
                f”Command failed ({completed.returncode}): “
                f”{display}”
            )

            if allow_failure:
                self.warning(message)
            else:
                self.error(message)

        return completed

    # ========================================================
    # PYTHON CORRECTION
    # ========================================================

    def correct_python(self) -> None:
        files = [
            path
            for path in self.files
            if path.suffix.lower() in PYTHON_SUFFIXES
            and self.can_modify(path)
        ]

        if not files:
            return

        if not self.use_ruff:
            self.warning(“Ruff correction is disabled.”)
            return

        ruff = self.executable(“ruff”)

        if not ruff:
            self.warning(
                “Ruff is unavailable; Python autofixes skipped.”
            )
            return

        paths = [
            self.relative(path)
            for path in files
        ]

        if self.check_only:
            self.run_command(
                [
                    ruff,
                    “check”,
                    “—output-format”,
                    “concise”,
                    *paths,
                ],
                allow_failure=False,
            )

            self.run_command(
                [
                    ruff,
                    “format”,
                    “—check”,
                    *paths,
                ],
                allow_failure=False,
            )

            return

        if self.dry_run:
            self.run_command(
                [
                    ruff,
                    “check”,
                    “—diff”,
                    *paths,
                ],
                allow_failure=True,
            )

            self.run_command(
                [
                    ruff,
                    “format”,
                    “—check”,
                    *paths,
                ],
                allow_failure=True,
            )

            return

        self.run_command(
            [
                ruff,
                “check”,
                “—fix”,
                *paths,
            ],
            timeout=900,
        )

        self.run_command(
            [
                ruff,
                “format”,
                *paths,
            ],
            timeout=900,
        )

    # ========================================================
    # PYTHON FILE NORMALIZATION
    # ========================================================

    def normalize_python_files(self) -> None:
        for path in self.files:
            if path.suffix.lower() not in PYTHON_SUFFIXES:
                continue

            if not self.can_modify(path):
                continue

            try:
                if path.stat().st_size > MAX_FILE_SIZE:
                    self.warning(
                        f”Python file exceeds size limit: “
                        f”{self.relative(path)}”
                    )
                    continue

                raw = path.read_bytes()

                if not raw:
                    self.warning(
                        f”Empty Python file retained: “
                        f”{self.relative(path)}. “
                        “No application logic was invented.”
                    )
                    continue

                if b”\0” in raw:
                    self.warning(
                        f”Binary content in Python file: “
                        f”{self.relative(path)}”
                    )
                    continue

                text = raw.decode(“utf-8”)

                normalized = text.replace(“\r\n”, “\n”)
                normalized = normalized.replace(“\r”, “\n”)

                if not normalized.endswith(“\n”):
                    normalized += “\n”

                if normalized != text:
                    if self.check_only or self.dry_run:
                        self.warning(
                            f”Python newline normalization needed: “
                            f”{self.relative(path)}”
                        )
                    else:
                        path.write_text(
                            normalized,
                            encoding=“utf-8”,
                            newline=“\n”,
                        )

            except (
                OSError,
                UnicodeError,
            ) as exc:

                self.error(
                    f”Cannot normalize {self.relative(path)}: {exc}”
                )

    # ========================================================
    # PYTHON VALIDATION
    # ========================================================

    def validate_python(self) -> None:
        files = [
            path
            for path in self.files
            if path.suffix.lower() in PYTHON_SUFFIXES
        ]

        for path in files:
            self.result.checked += 1

            try:
                if path.stat().st_size > MAX_FILE_SIZE:
                    self.warning(
                        f”Python file too large: {self.relative(path)}”
                    )

                    self.count(“python”, “skipped”)
                    continue

                source = path.read_text(
                    encoding=“utf-8-sig”
                )

                if not source.strip():
                    self.warning(
                        f”Empty Python source file: {self.relative(path)}”
                    )

                    self.count(“python”, “skipped”)
                    continue

                ast.parse(
                    source,
                    filename=self.relative(path),
                )

                self.count(“python”, “passed”)

            except (
                OSError,
                UnicodeError,
                SyntaxError,
                ValueError,
            ) as exc:

                self.error(
                    f”{self.relative(path)}: “
                    f”Python syntax validation failed: {exc}”
                )

                self.count(“python”, “failed”)

        self.log(
            f”Python syntax validation completed: {len(files)} files.”
        )

    # ========================================================
    # PYTHON BYTECODE COMPILATION
    # ========================================================

    def compile_python_files(self) -> None:
        if not self.compile_python:
            self.count(“python_compile”, “skipped”)
            return

        files = [
            path
            for path in self.files
            if path.suffix.lower() in PYTHON_SUFFIXES
        ]

        failed = False
        passed = 0
        skipped = 0

        with tempfile.TemporaryDirectory(
            prefix=“medorbits-pycompile-“
        ) as temporary:

            for path in files:
                if path.suffix.lower() != “.py”:
                    skipped += 1
                    continue

                try:
                    if path.stat().st_size > MAX_FILE_SIZE:
                        skipped += 1
                        continue

                    if not path.read_text(
                        encoding=“utf-8-sig”
                    ).strip():
                        skipped += 1
                        continue

                    output = (
                        Path(temporary)
                        / f”{hashlib.sha256(str(path).encode()).hexdigest()}.pyc”
                    )

                    py_compile.compile(
                        str(path),
                        cfile=str(output),
                        doraise=True,
                    )

                    passed += 1

                except (
                    OSError,
                    py_compile.PyCompileError,
                    SyntaxError,
                ) as exc:

                    failed = True

                    self.error(
                        f”Python compilation failed for “
                        f”{self.relative(path)}: {exc}”
                    )

        if passed:
            self.count(“python_compile”, “passed”)

        if skipped:
            self.count(“python_compile”, “skipped”)

        if failed:
            self.count(“python_compile”, “failed”)

        if not passed and not skipped and not failed:
            self.count(“python_compile”, “skipped”)

    # ========================================================
    # JAVASCRIPT CORRECTION
    # ========================================================

    def correct_javascript(self) -> None:
        if not self.fix_javascript:
            return

        files = [
            path
            for path in self.files
            if path.suffix.lower() in JAVASCRIPT_SUFFIXES
            and self.can_modify(path)
        ]

        if not files:
            return

        if not self.use_eslint:
            self.warning(“ESLint correction disabled.”)
            return

        eslint = self.executable(“eslint”)

        if not eslint:
            self.warning(
                “ESLint unavailable; JavaScript autofixes skipped.”
            )
            return

        paths = [
            self.relative(path)
            for path in files
        ]

        if self.check_only:
            self.run_command(
                [
                    eslint,
                    *paths,
                ],
                timeout=900,
                allow_failure=False,
            )

        elif self.dry_run:
            self.warning(
                “ESLint dry-run does not apply autofixes.”
            )

        else:
            self.run_command(
                [
                    eslint,
                    “—fix”,
                    *paths,
                ],
                timeout=900,
            )

    # ========================================================
    # JAVASCRIPT VALIDATION
    # ========================================================

    def validate_javascript(self) -> None:
        files = [
            path
            for path in self.files
            if path.suffix.lower() in JAVASCRIPT_SUFFIXES
        ]

        if not files:
            self.count(“javascript”, “skipped”)
            return

        node = shutil.which(“node”)

        if not node:
            self.warning(“Node.js unavailable.”)
            self.count(“javascript”, “skipped”)
            return

        for path in files:
            suffix = path.suffix.lower()

            if suffix not in NODE_CHECK_SUFFIXES:
                continue

            self.result.checked += 1

            try:
                if path.stat().st_size > MAX_FILE_SIZE:
                    self.count(“javascript”, “skipped”)
                    continue

                completed = subprocess.run(
                    [
                        node,
                        “—check”,
                        str(path),
                    ],
                    cwd=self.root,
                    capture_output=True,
                    text=True,
                    encoding=“utf-8”,
                    errors=“replace”,
                    timeout=60,
                    check=False,
                    shell=False,
                )

                if completed.returncode != 0:
                    self.error(
                        f”{self.relative(path)}: “
                        f”{completed.stderr.strip() or completed.stdout.strip()}”
                    )

                    self.count(“javascript”, “failed”)

                else:
                    self.count(“javascript”, “passed”)

            except (
                OSError,
                subprocess.SubprocessError,
            ) as exc:

                self.error(
                    f”JavaScript validation failed for “
                    f”{self.relative(path)}: {exc}”
                )

                self.count(“javascript”, “failed”)

        jsx_files = [
            path
            for path in files
            if path.suffix.lower() == “.jsx”
        ]

        if jsx_files:
            eslint = self.executable(“eslint”)

            if not eslint:
                self.warning(
                    “JSX validation requires ESLint or another “
                    “JSX-aware parser.”
                )

                self.count(“javascript”, “skipped”)

            else:
                completed = self.run_command(
                    [
                        eslint,
                        *[
                            self.relative(path)
                            for path in jsx_files
                        ],
                    ],
                    timeout=900,
                    allow_failure=True,
                )

                if completed is None:
                    self.count(“javascript”, “skipped”)
                elif completed.returncode == 0:
                    self.count(“javascript”, “passed”)
                else:
                    self.count(“javascript”, “failed”)

    # ========================================================
    # TYPESCRIPT VALIDATION
    # ========================================================

    def validate_typescript(self) -> None:
        files = [
            path
            for path in self.files
            if path.suffix.lower() in TYPESCRIPT_SUFFIXES
        ]

        if not files:
            self.count(“typescript”, “skipped”)
            return

        tsc = self.executable(“tsc”)

        if not tsc:
            self.warning(
                “TypeScript compiler unavailable.”
            )

            self.count(“typescript”, “skipped”)
            return

        config = self.root / “tsconfig.json”

        if config.is_file() and not config.is_symlink():
            command = [
                tsc,
                “—noEmit”,
                “—pretty”,
                “false”,
            ]

        else:
            command = [
                tsc,
                “—noEmit”,
                “—pretty”,
                “false”,
                “—target”,
                “ES2022”,
                “—module”,
                “NodeNext”,
                “—moduleResolution”,
                “NodeNext”,
                *[
                    self.relative(path)
                    for path in files
                ],
            ]

        completed = self.run_command(
            command,
            timeout=900,
            allow_failure=True,
        )

        if completed is None:
            self.count(“typescript”, “skipped”)

        elif completed.returncode == 0:
            self.count(“typescript”, “passed”)

        else:
            self.count(“typescript”, “failed”)
            self.error(“TypeScript validation failed.”)

    # ========================================================
    # PACKAGE.JSON CORRECTION AND VALIDATION
    # ========================================================

    def validate_package_json(self) -> None:
        package_path = self.root / “package.json”

        if not package_path.is_file():
            self.count(“package”, “skipped”)
            return

        if package_path.is_symlink():
            self.error(“Root package.json is a symbolic link.”)
            self.count(“package”, “failed”)
            return

        try:
            if package_path.stat().st_size > MAX_FILE_SIZE:
                self.error(“package.json exceeds the size limit.”)
                self.count(“package”, “failed”)
                return

            package = json.loads(
                package_path.read_text(encoding=“utf-8-sig”),
                object_pairs_hook=self.reject_duplicate_keys,
                parse_constant=self.reject_json_constant,
            )

            if not isinstance(package, dict):
                raise ValueError(
                    “package.json must contain a JSON object.”
                )

            for field_name in (
                “scripts”,
                “dependencies”,
                “devDependencies”,
                “optionalDependencies”,
                “peerDependencies”,
                “engines”,
            ):
                value = package.get(field_name)

                if value is not None and not isinstance(value, dict):
                    raise ValueError(
                        f”package.json field {field_name!r} “
                        “must be an object.”
                    )

            for field_name in (“name”, “version”):
                value = package.get(field_name)

                if value is not None and not isinstance(value, str):
                    raise ValueError(
                        f”package.json {field_name} must be a string.”
                    )

            self.count(“package”, “passed”)

        except (
            OSError,
            UnicodeError,
            json.JSONDecodeError,
            ValueError,
        ) as exc:

            self.error(
                f”package.json validation failed: {exc}”
            )

            self.count(“package”, “failed”)

    @staticmethod
    def reject_duplicate_keys(
        pairs: list[tuple[str, Any]],
    ) -> dict[str, Any]:

        result: dict[str, Any] = {}

        for key, value in pairs:
            if key in result:
                raise ValueError(
                    f”Duplicate JSON key: {key!r}”
                )

            result[key] = value

        return result

    @staticmethod
    def reject_json_constant(value: str) -> None:
        raise ValueError(
            f”Invalid JSON constant: {value}”
        )

    def format_related_files(self) -> None:
        if not self.use_prettier:
            self.warning(“Prettier formatting disabled.”)
            return

        prettier = self.executable(“prettier”)

        if not prettier:
            self.warning(
                “Prettier unavailable; related formatting skipped.”
            )
            return

        files = [
            path
            for path in self.files
            if (
                path.suffix.lower() in PRETTIER_SUFFIXES
                or path.name == “package.json”
            )
            and self.can_modify(path)
        ]

        if not files:
            return

        paths = [
            self.relative(path)
            for path in files
        ]

        if self.check_only or self.dry_run:
            self.run_command(
                [
                    prettier,
                    “—check”,
                    “—ignore-unknown”,
                    *paths,
                ],
                timeout=1200,
                allow_failure=not self.check_only,
            )

        else:
            self.run_command(
                [
                    prettier,
                    “—write”,
                    “—ignore-unknown”,
                    *paths,
                ],
                timeout=1200,
            )

    def validate_package_lock(self) -> None:
        package_path = self.root / “package.json”
        lock_path = self.root / “package-lock.json”

        if not package_path.is_file() or not lock_path.is_file():
            self.count(“package_lock”, “skipped”)
            return

        try:
            package = json.loads(
                package_path.read_text(encoding=“utf-8-sig”),
                object_pairs_hook=self.reject_duplicate_keys,
                parse_constant=self.reject_json_constant,
            )

            lock = json.loads(
                lock_path.read_text(encoding=“utf-8-sig”),
                object_pairs_hook=self.reject_duplicate_keys,
                parse_constant=self.reject_json_constant,
            )

            if not isinstance(package, dict):
                raise ValueError(“package.json must be an object.”)

            if not isinstance(lock, dict):
                raise ValueError(“package-lock.json must be an object.”)

            lock_version = lock.get(“lockfileVersion”)

            if (
                isinstance(lock_version, bool)
                or lock_version not in (1, 2, 3)
            ):
                raise ValueError(
                    “Unsupported package-lock lockfileVersion.”
                )

            for field_name in (“name”, “version”):
                package_value = package.get(field_name)
                lock_value = lock.get(field_name)

                if (
                    package_value is not None
                    and lock_value is not None
                    and package_value != lock_value
                ):
                    raise ValueError(
                        f”package-lock {field_name} mismatch.”
                    )

            if lock_version in (2, 3):
                packages = lock.get(“packages”)

                if not isinstance(packages, dict):
                    raise ValueError(
                        “Lockfile packages field is missing.”
                    )

                root_package = packages.get(“”)

                if not isinstance(root_package, dict):
                    raise ValueError(
                        “Lockfile root package metadata is missing.”
                    )

                for field_name in (
                    “name”,
                    “version”,
                ):
                    expected = package.get(field_name)
                    actual = root_package.get(field_name)

                    if (
                        expected is not None
                        and actual is not None
                        and expected != actual
                    ):
                        raise ValueError(
                            f”Lockfile root {field_name} mismatch.”
                        )

                for field_name in (
                    “dependencies”,
                    “devDependencies”,
                    “optionalDependencies”,
                ):
                    declared = package.get(field_name, {})
                    locked = root_package.get(field_name, {})

                    if not isinstance(declared, dict):
                        continue

                    if not isinstance(locked, dict):
                        raise ValueError(
                            f”Lockfile {field_name} must be an object.”
                        )

                    for dependency, requirement in declared.items():
                        entry = locked.get(dependency)

                        if not isinstance(entry, dict):
                            raise ValueError(
                                f”Lockfile missing {dependency!r} “
                                f”from {field_name}.”
                            )

                        locked_requirement = entry.get(“version”)

                        if (
                            locked_requirement is not None
                            and locked_requirement != requirement
                        ):
                            raise ValueError(
                                f”Lockfile requirement mismatch: “
                                f”{dependency!r}.”
                            )

            self.count(“package_lock”, “passed”)

        except (
            OSError,
            UnicodeError,
            json.JSONDecodeError,
            ValueError,
        ) as exc:

            self.error(
                f”package-lock validation failed: {exc}”
            )

            self.count(“package_lock”, “failed”)

    # ========================================================
    # MERGE-CONFLICT DETECTION
    # ========================================================

    def validate_conflicts(self) -> None:
        for path in self.files:
            if self.is_secret(path):
                continue

            try:
                if path.stat().st_size > MAX_FILE_SIZE:
                    continue

                content = path.read_bytes()

                if b”\0” in content:
                    continue

                active = False
                start_line = 0
                separator_found = False

                for line_number, line in enumerate(
                    content.splitlines(),
                    start=1,
                ):

                    if CONFLICT_START.match(line):
                        if active:
                            self.error(
                                f”{self.relative(path)}:{line_number}: “
                                “Nested conflict marker.”
                            )
                        else:
                            active = True
                            start_line = line_number
                            separator_found = False

                        continue

                    if not active:
                        continue

                    if CONFLICT_SEPARATOR.match(line):
                        if separator_found:
                            self.error(
                                f”{self.relative(path)}:{line_number}: “
                                “Duplicate conflict separator.”
                            )

                        separator_found = True
                        continue

                    if CONFLICT_END.match(line):
                        self.error(
                            f”{self.relative(path)}:{start_line}: “
                            “Unresolved merge conflict.”
                        )

                        active = False
                        separator_found = False

                if active:
                    self.error(
                        f”{self.relative(path)}:{start_line}: “
                        “Incomplete merge conflict.”
                    )

            except OSError as exc:
                self.warning(
                    f”Cannot inspect {self.relative(path)}: {exc}”
                )

    # ========================================================
    # CHANGE DETECTION
    # ========================================================

    def collect_changes(self) -> None:
        current: dict[str, Path] = {
            self.relative(path): path
            for path in self.files
            if path.exists()
        }

        original = set(self.initial_hashes)
        current_names = set(current)

        self.result.created = sorted(
            current_names - original
        )

        self.result.deleted = sorted(
            original - current_names
        )

        modified: list[str] = []
        unchanged: list[str] = []

        for relative in sorted(original & current_names):
            path = current[relative]

            try:
                current_hash = self.file_hash(path)
            except OSError:
                continue

            if current_hash != self.initial_hashes[relative]:
                modified.append(relative)
            else:
                unchanged.append(relative)

        self.result.modified = modified
        self.result.unchanged = unchanged

    # ========================================================
    # GIT COMMIT AND PUSH
    # ========================================================

    def commit_and_push(self) -> None:
        if not self.commit_push:
            self.log(“Automatic commit and push disabled.”)
            return

        if self.dry_run or self.check_only:
            self.log(
                “Commit and push skipped in dry-run/check mode.”
            )
            return

        if not self.git or not (self.root / “.git”).exists():
            self.error(
                “Cannot commit or push: Git repository unavailable.”
            )
            return

        if not self.git_worktree_was_clean():
            self.error(
                “Automatic publishing stopped because the “
                “Git worktree was not clean at startup. “
                “Existing user changes will not be committed.”
            )
            return

        changed_files = sorted(
            set(
                self.result.modified
                + self.result.created
                + self.result.deleted
            )
        )

        # Only files that this repair engine changed are staged.
        # Backups and generated reports are deliberately excluded.
        changed_files = [
            path
            for path in changed_files
            if not path.startswith(“.github-backups/“)
            and not path.startswith(“.github/reports/“)
        ]

        if not changed_files:
            self.log(
                “No source changes to commit or push.”
            )
            return

        add_command = [
            “add”,
            “—“,
            *changed_files,
        ]

        added = self.git_command(add_command)

        if added is None or added.returncode != 0:
            self.error(
                “Unable to stage repaired source files.”
            )
            return

        staged = self.git_command(
            [
                “diff”,
                “—cached”,
                “—check”,
            ],
            allow_failure=True,
        )

        if staged is None or staged.returncode != 0:
            self.error(
                “Staged changes failed Git whitespace validation.”
            )
            return

        staged_files = self.git_command(
            [
                “diff”,
                “—cached”,
                “—name-only”,
                “-z”,
            ],
            allow_failure=True,
        )

        if staged_files is None:
            self.error(
                “Unable to inspect staged files.”
            )
            return

        allowed = set(changed_files)

        actual = {
            item
            for item in staged_files.stdout.split(“\0”)
            if item
        }

        if not actual.issubset(allowed):
            self.error(
                “Unexpected staged files detected. “
                “Commit cancelled.”
            )
            return

        committed = self.git_command(
            [
                “commit”,
                “-m”,
                self.commit_message,
            ],
            allow_failure=True,
        )

        if committed is None or committed.returncode != 0:
            self.error(
                “Git commit failed.”
            )
            return

        self.result.commit = (
            committed.stdout.strip()
            or self.commit_message
        )

        branch = self.git_command(
            [
                “branch”,
                “—show-current”,
            ],
            allow_failure=True,
        )

        if branch is None:
            self.error(
                “Commit created, but current branch could not be detected.”
            )
            return

        branch_name = branch.stdout.strip()

        if not branch_name:
            self.error(
                “Commit created, but repository is in detached HEAD state. “
                “Push skipped.”
            )
            return

        upstream = self.git_command(
            [
                “rev-parse”,
                “—abbrev-ref”,
                “—symbolic-full-name”,
                “@{upstream}”,
            ],
            allow_failure=True,
        )

        if upstream is not None and upstream.returncode == 0:
            push_command = [
                “push”,
            ]
        else:
            remote = self.git_command(
                [
                    “remote”,
                ],
                allow_failure=True,
            )

            if remote is None:
                self.error(
                    “Commit created, but remote lookup failed.”
                )
                return

            remotes = [
                item.strip()
                for item in remote.stdout.splitlines()
                if item.strip()
            ]

            if not remotes:
                self.error(
                    “Commit created, but no Git remote exists.”
                )
                return

            preferred = (
                “origin”
                if “origin” in remotes
                else remotes[0]
            )

            push_command = [
                “push”,
                “—set-upstream”,
                preferred,
                branch_name,
            ]

        pushed = self.git_command(
            push_command,
            allow_failure=True,
            timeout=300,
        )

        if pushed is None or pushed.returncode != 0:
            self.error(
                “Commit created, but Git push failed.”
            )
            return

        self.result.pushed = True

        self.log(
            f”Committed and pushed branch {branch_name}.”
        )

    # ========================================================
    # REPORTING
    # ========================================================

    @staticmethod
    def atomic_write(
        path: Path,
        content: str,
    ) -> None:

        path.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        descriptor, temporary_name = tempfile.mkstemp(
            prefix=f”.{path.name}.”,
            suffix=“.tmp”,
            dir=path.parent,
        )

        temporary_path = Path(temporary_name)

        try:
            with os.fdopen(
                descriptor,
                “w”,
                encoding=“utf-8”,
                newline=“\n”,
            ) as handle:

                handle.write(content)
                handle.flush()
                os.fsync(handle.fileno())

            os.replace(
                temporary_path,
                path,
            )

        except Exception:
            temporary_path.unlink(missing_ok=True)
            raise

    def generate_report(self) -> None:
        if self.no_report:
            return

        if self.dry_run or self.check_only:
            return

        directory = (
            self.root
            / “.github”
            / “reports”
            / “affected-python-files”
        )

        json_path = (
            directory
            / “repair-report.json”
        )

        markdown_path = (
            directory
            / “repair-report.md”
        )

        timestamp = datetime.now(
            timezone.utc
        ).isoformat()

        strict_failure = (
            self.strict
            and bool(self.result.warnings)
        )

        status = (
            “failed”
            if not self.result.successful or strict_failure
            else “passed”
        )

        data = {
            “version”: VERSION,
            “timestamp”: timestamp,
            “repository”: str(self.root),
            “status”: status,
            “summary”: {
                “discovered”: self.result.discovered,
                “python_files”: self.result.python_files,
                “javascript_files”: self.result.javascript_files,
                “typescript_files”: self.result.typescript_files,
                “checked”: self.result.checked,
                “modified”: len(self.result.modified),
                “created”: len(self.result.created),
                “deleted”: len(self.result.deleted),
                “unchanged”: len(self.result.unchanged),
                “skipped”: len(self.result.skipped),
                “warnings”: len(self.result.warnings),
                “errors”: len(self.result.errors),
            },
            “validation”: self.validation,
            “modified_files”: self.result.modified,
            “created_files”: self.result.created,
            “deleted_files”: self.result.deleted,
            “unchanged_files”: self.result.unchanged,
            “warnings”: self.result.warnings,
            “errors”: self.result.errors,
            “backup_directory”: self.result.backup_directory,
            “commit”: self.result.commit,
            “pushed”: self.result.pushed,
            “commands”: self.result.commands,
        }

        def render(items: list[str]) -> str:
            if not items:
                return “- None”

            return “\n”.join(
                f”- `{item}`”
                for item in items
            )

        markdown = f”””# MedOrbits Affected Python Files Repair Report

## Execution

- Version: `{VERSION}`
- Timestamp: `{timestamp}`
- Repository: `{self.root}`
- Status: **{status.upper()}**

## File inventory

| Category | Count |
|—|—:|
| Discovered | {self.result.discovered} |
| Python | {self.result.python_files} |
| JavaScript | {self.result.javascript_files} |
| TypeScript | {self.result.typescript_files} |
| Checked | {self.result.checked} |

## Changes

| Metric | Count |
|—|—:|
| Modified | {len(self.result.modified)} |
| Created | {len(self.result.created)} |
| Deleted | {len(self.result.deleted)} |
| Unchanged | {len(self.result.unchanged)} |
| Skipped | {len(self.result.skipped)} |
| Warnings | {len(self.result.warnings)} |
| Errors | {len(self.result.errors)} |

## Validation

```json
{json.dumps(self.validation, indent=2)}
```

## Modified files

{render(self.result.modified)}

## Created files

{render(self.result.created)}

## Deleted files

{render(self.result.deleted)}

## Warnings

{render(self.result.warnings)}

## Errors

{render(self.result.errors)}

## Git

- Commit: `{self.result.commit or “Not created”}`
- Pushed: `{self.result.pushed}`

## Backup

`{self.result.backup_directory or “Not created”}`

This report describes automated formatting and validation.
Missing application logic must be reviewed and implemented separately.
“””

        try:
            self.atomic_write(
                json_path,
                json.dumps(
                    data,
                    indent=2,
                    ensure_ascii=False,
                ) + “\n”,
            )

            self.atomic_write(
                markdown_path,
                markdown,
            )

            self.result.report_json = self.relative(
                json_path
            )

            self.result.report_markdown = self.relative(
                markdown_path
            )

            self.log(
                f”JSON report: {self.result.report_json}”
            )

            self.log(
                f”Markdown report: {self.result.report_markdown}”
            )

        except OSError as exc:
            self.error(
                f”Report generation failed: {exc}”
            )

    # ========================================================
    # SUMMARY
    # ========================================================

    def print_summary(self) -> None:
        print(“\n” + “=“ * 72)
        print(“MEDORBITS RECURSIVE CODE REPAIR SUMMARY”)
        print(“=“ * 72)

        print(f”Version:       {VERSION}”)
        print(f”Discovered:    {self.result.discovered}”)
        print(f”Python:        {self.result.python_files}”)
        print(f”JavaScript:    {self.result.javascript_files}”)
        print(f”TypeScript:    {self.result.typescript_files}”)
        print(f”Checked:       {self.result.checked}”)
        print(f”Modified:      {len(self.result.modified)}”)
        print(f”Created:       {len(self.result.created)}”)
        print(f”Deleted:       {len(self.result.deleted)}”)
        print(f”Unchanged:     {len(self.result.unchanged)}”)
        print(f”Skipped:       {len(self.result.skipped)}”)
        print(f”Warnings:      {len(self.result.warnings)}”)
        print(f”Errors:        {len(self.result.errors)}”)

        print(“-“ * 72)

        for category, counts in sorted(
            self.validation.items()
        ):
            print(
                f”{category:18} “
                f”PASS={counts[‘passed’]} “
                f”FAIL={counts[‘failed’]} “
                f”SKIP={counts[‘skipped’]}”
            )

        print(“-“ * 72)

        print(
            f”Commit:        {self.result.commit or ‘Not created’}”
        )

        print(
            f”Pushed:        {‘YES’ if self.result.pushed else ‘NO’}”
        )

        strict_failure = (
            self.strict
            and bool(self.result.warnings)
        )

        successful = (
            self.result.successful
            and not strict_failure
        )

        print(
            “RESULT:        “
            + (“PASSED” if successful else “FAILED”)
        )

        print(“=“ * 72)

    # ========================================================
    # MAIN PIPELINE
    # ========================================================

    def run(self) -> int:
        self.log(
            f”Starting repair engine v{VERSION}.”
        )

        self.log(
            f”Repository: {self.root}”
        )

        if not self.root.is_dir():
            self.error(
                “Repository root is not a directory.”
            )
            return 2

        self.capture_git_status()

        # 1. Discover all target files.
        self.discover_files()

        if self.result.errors:
            self.print_summary()
            return 2

        # 2. Capture original hashes.
        self.capture_initial_state()

        # 3. Back up original source files.
        if not self.check_only:
            self.prepare_backups()

            # 4. Normalize Python source.
            self.normalize_python_files()

            # 5. Correct Python.
            self.correct_python()

            # 6. Correct related JavaScript.
            self.correct_javascript()

            # 7. Format related files and package metadata.
            self.format_related_files()

        # 8. Refresh inventory after corrections.
        self.discover_files()

        # 9. Validate Python.
        self.validate_python()

        # 10. Compile Python without leaving __pycache__ artifacts.
        self.compile_python_files()

        # 11. Validate JavaScript.
        self.validate_javascript()

        # 12. Validate TypeScript.
        self.validate_typescript()

        # 13. Validate package.json.
        if self.fix_package:
            self.validate_package_json()
            self.validate_package_lock()
        else:
            self.count(“package”, “skipped”)
            self.count(“package_lock”, “skipped”)

        # 14. Detect unresolved merge conflicts.
        self.validate_conflicts()

        # 15. Collect source changes.
        self.collect_changes()

        # 16. Commit and push source changes.
        if not self.result.errors:
            self.commit_and_push()

        # 17. Generate reports.
        self.generate_report()

        # 18. Final summary.
        self.print_summary()

        if self.strict and self.result.warnings:
            return 1

        if not self.result.successful:
            return 1

        self.log(
            “Recursive repair process completed.”
        )

        return 0


# ============================================================
# REPOSITORY ROOT DISCOVERY
# ============================================================

def discover_repository_root() -> Path:
    script = Path(__file__).resolve()

    if len(script.parents) >= 3:
        candidate = script.parents[2]

        if (
            (candidate / “.git”).exists()
            or (candidate / “package.json”).is_file()
        ):
            return candidate

    current = Path.cwd().resolve()

    for candidate in (current, *current.parents):
        if (
            (candidate / “.git”).exists()
            or (candidate / “package.json”).is_file()
        ):
            return candidate

    return current


# ============================================================
# CLI
# ============================================================

def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            “Recursively repair Python files and validate “
            “related JavaScript and package metadata.”
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “targets”,
        nargs=“*”,
        help=(
            “Files or directories to process. “
            “Defaults to the complete repository.”
        ),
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
        help=“Preview operations without modifying source files.”,
    )

    parser.add_argument(
        “—check”,
        action=“store_true”,
        help=“Validate files without applying corrections.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Treat warnings as failures.”,
    )

    parser.add_argument(
        “—no-ruff”,
        action=“store_true”,
        help=“Disable Ruff correction.”,
    )

    parser.add_argument(
        “—no-eslint”,
        action=“store_true”,
        help=“Disable ESLint correction.”,
    )

    parser.add_argument(
        “—no-prettier”,
        action=“store_true”,
        help=“Disable Prettier formatting.”,
    )

    parser.add_argument(
        “—no-javascript-fix”,
        action=“store_true”,
        help=“Validate JavaScript without autofixing it.”,
    )

    parser.add_argument(
        “—no-package-fix”,
        action=“store_true”,
        help=“Skip package.json and lockfile validation.”,
    )

    parser.add_argument(
        “—no-python-compile”,
        action=“store_true”,
        help=“Disable Python bytecode compilation.”,
    )

    parser.add_argument(
        “—no-commit-push”,
        action=“store_true”,
        help=“Do not automatically commit or push changes.”,
    )

    parser.add_argument(
        “—commit-message”,
        default=DEFAULT_COMMIT_MESSAGE,
        help=“Automated Git commit message.”,
    )

    parser.add_argument(
        “—no-report”,
        action=“store_true”,
        help=“Disable JSON and Markdown reports.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits Code Repair Engine {VERSION}”,
    )

    return parser.parse_args()


# ============================================================
# APPLICATION ENTRY POINT
# ============================================================

def main() -> int:
    args = parse_arguments()

    if args.dry_run and args.check:
        print(
            “ERROR: —dry-run and —check cannot be combined.”,
            file=sys.stderr,
        )
        return 2

    root = (
        args.root.expanduser().resolve()
        if args.root
        else discover_repository_root()
    )

    repair = RepositoryRepair(
        root,
        args.targets,
        dry_run=args.dry_run,
        check_only=args.check,
        strict=args.strict,
        use_ruff=not args.no_ruff,
        use_eslint=not args.no_eslint,
        use_prettier=not args.no_prettier,
        fix_javascript=not args.no_javascript_fix,
        fix_package=not args.no_package_fix,
        compile_python=not args.no_python_compile,
        commit_push=not args.no_commit_push,
        commit_message=args.commit_message,
        no_report=args.no_report,
    )

    try:
        return repair.run()

    except KeyboardInterrupt:
        print(
            “\nRepair operation interrupted.”,
            file=sys.stderr,
        )
        return 130

    except Exception as exc:
        print(
            f”[FATAL] {type(exc).__name__}: {exc}”,
            file=sys.stderr,
        )
        return 2


if __name__ == “__main__”:
    raise SystemExit(main())
