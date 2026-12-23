#!/usr/bin/env python3
#
# =============================================================================
# MEDORBITS GLOBAL
# RECURSIVE PYTHON AND RELATED CODE REPAIR ENGINE
# =============================================================================
#
# File           : .github/scripts/fix-affected-python-files.py
# Version        : 2.0.0
# Policy         : MO-CODE-REPAIR-001
# Status         : ACTIVE
#
# PURPOSE
#   Repair and validate selected Python and related source files.
#
# SCOPE
#   - One Python or related source file.
#   - One directory.
#   - Multiple files and directories.
#   - Entire repository recursively.
#
# PYTHON
#   - Ruff lint autofixes.
#   - Ruff formatting.
#   - Syntax validation.
#   - Bytecode compilation in temporary storage.
#   - Final newline normalization.
#   - Empty-file detection.
#
# JAVASCRIPT / TYPESCRIPT
#   - ESLint autofixes when available.
#   - Prettier formatting when available.
#   - Node.js syntax validation for supported JavaScript files.
#   - TypeScript compiler validation when available.
#
# PACKAGE METADATA
#   - package.json structural validation.
#   - Duplicate JSON key detection.
#   - package-lock.json structural validation.
#   - Root package metadata consistency checks.
#
# GIT
#   - Initial worktree cleanliness verification.
#   - Modified-file detection.
#   - Explicit-path staging.
#   - Staged-file verification.
#   - Optional automated commit and push.
#
# SECURITY
#   - No shell command execution.
#   - No automatic dependency version changes.
#   - No fabricated application logic.
#   - No automatic creation of arbitrary source files.
#   - Secret-like files excluded from repair and backup.
#   - Symbolic-link paths rejected.
#   - File size limits enforced.
#   - Automatic publishing requires an initially clean worktree.
#
# REQUIREMENTS
#   Python >= 3.10
#   Optional: Git, Ruff, Node.js, ESLint, Prettier, TypeScript
#
# EXIT CODES
#   0   = Completed successfully.
#   1   = Repair or validation failure.
#   2   = Configuration or execution failure.
#   130 = Interrupted.
#
# =============================================================================

from __future__ import annotations

import argparse
import ast
import hashlib
import json
import os
import py_compile
import re
import shutil
import stat
import subprocess
import sys
import tempfile

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


# =============================================================================
# 01. CONFIGURATION
# =============================================================================

VERSION = "2.0.0"

POLICY = "MO-CODE-REPAIR-001"

MAX_FILE_SIZE = 5 * 1024 * 1024

MAX_TOTAL_SOURCE_SIZE = 250 * 1024 * 1024

MAX_OUTPUT_SIZE = 100_000

COMMAND_TIMEOUT = 900

GIT_TIMEOUT = 120

DEFAULT_COMMIT_MESSAGE = (
    "chore(automation): repair Python and related source files"
)

EXCLUDED_DIRECTORIES = {
    ".git",
    ".venv",
    "venv",
    "env",
    "node_modules",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".next",
    ".nuxt",
    ".turbo",
    ".cache",
    "coverage",
    "dist",
    "build",
    "vendor",
    ".idea",
    ".vscode",
    ".terraform",
    ".gradle",
    ".github-backups",
    ".tox",
    ".nox",
    "site-packages",
}

SECRET_NAMES = {
    ".env",
    ".npmrc",
    "credentials.json",
    "secrets.json",
    "service-account.json",
    "id_rsa",
    "id_ed25519",
    "id_ecdsa",
}

SECRET_SUFFIXES = {
    ".pem",
    ".key",
    ".p12",
    ".pfx",
    ".keystore",
}

PYTHON_SUFFIXES = {
    ".py",
    ".pyi",
}

JAVASCRIPT_SUFFIXES = {
    ".js",
    ".mjs",
    ".cjs",
    ".jsx",
}

NODE_CHECK_SUFFIXES = {
    ".js",
    ".mjs",
    ".cjs",
}

TYPESCRIPT_SUFFIXES = {
    ".ts",
    ".tsx",
    ".mts",
    ".cts",
}

PRETTIER_SUFFIXES = {
    ".js",
    ".mjs",
    ".cjs",
    ".jsx",
    ".ts",
    ".tsx",
    ".mts",
    ".cts",
    ".json",
    ".jsonc",
    ".yml",
    ".yaml",
    ".css",
    ".scss",
    ".html",
    ".md",
    ".mdx",
}

SOURCE_SUFFIXES = (
    PYTHON_SUFFIXES
    | JAVASCRIPT_SUFFIXES
    | TYPESCRIPT_SUFFIXES
    | PRETTIER_SUFFIXES
)

CONFLICT_START = re.compile(
    rb"^\s*<<<<<<<(?:\s|$)"
)

CONFLICT_SEPARATOR = re.compile(
    rb"^\s*=======$"
)

CONFLICT_END = re.compile(
    rb"^\s*>>>>>>>(?:\s|$)"
)

EXIT_SUCCESS = 0
EXIT_VALIDATION_FAILURE = 1
EXIT_CONFIGURATION_ERROR = 2
EXIT_INTERRUPTED = 130


# =============================================================================
# 02. DATA MODELS
# =============================================================================

@dataclass
class FileRecord:
    path: Path
    original_hash: str | None = None
    current_hash: str | None = None
    status: str = "discovered"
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


# =============================================================================
# 03. REPOSITORY REPAIR ENGINE
# =============================================================================

class RepositoryRepair:
    """Recursive Python and related source-code repair engine."""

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

        self.root = root.expanduser().resolve(strict=True)

        if not self.root.is_dir():
            raise ValueError(
                "Repository root must be a directory."
            )

        self.targets = targets or ["."]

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

        if not commit_message.strip():
            raise ValueError(
                "Commit message cannot be empty."
            )

        self.result = RepairResult()

        self.files: list[Path] = []

        self.initial_hashes: dict[str, str] = {}

        self.initial_git_status: str | None = None

        self.backup_root: Path | None = None

        self.backup_failures: set[str] = set()

        self.git = shutil.which("git")

        self.node = shutil.which("node")

    # =========================================================================
    # 03.01. LOGGING
    # =========================================================================

    @staticmethod
    def log(message: str) -> None:
        print(
            f"[repair-engine] {message}",
            flush=True,
        )

    def warning(self, message: str) -> None:
        self.result.warnings.append(message)

        print(
            f"[WARNING] {message}",
            flush=True,
        )

    def error(self, message: str) -> None:
        self.result.errors.append(message)

        print(
            f"[ERROR] {message}",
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
        amount: int = 1,
    ) -> None:

        if status not in {
            "passed",
            "failed",
            "skipped",
        }:
            raise ValueError(
                f"Invalid validation status: {status}"
            )

        counts = self.result.validation.setdefault(
            category,
            {
                "passed": 0,
                "failed": 0,
                "skipped": 0,
            },
        )

        counts[status] += amount

    # =========================================================================
    # 03.02. PATH SAFETY
    # =========================================================================

    def is_excluded(self, path: Path) -> bool:
        try:
            relative = path.relative_to(self.root)

        except ValueError:
            return True

        return any(
            component in EXCLUDED_DIRECTORIES
            for component in relative.parts
        )

    def is_secret(self, path: Path) -> bool:
        name = path.name.lower()

        if name in SECRET_NAMES:
            return True

        if name.startswith(".env."):
            return True

        if name.endswith(".secret"):
            return True

        return path.suffix.lower() in SECRET_SUFFIXES

    def safe_path(
        self,
        path: Path | str,
    ) -> Path:
        """Resolve a repository path without accepting symlink components."""

        candidate = Path(path).expanduser()

        if not candidate.is_absolute():
            candidate = self.root / candidate

        lexical = Path(
            os.path.abspath(candidate)
        )

        try:
            relative = lexical.relative_to(self.root)

        except ValueError as exc:
            raise ValueError(
                f"Path escapes repository root: {path}"
            ) from exc

        current = self.root

        for component in relative.parts:
            current = current / component

            try:
                information = current.lstat()

            except FileNotFoundError:
                break

            if stat.S_ISLNK(information.st_mode):
                raise ValueError(
                    f"Symbolic links are not supported: {current}"
                )

        resolved = lexical.resolve(strict=False)

        try:
            resolved.relative_to(self.root)

        except ValueError as exc:
            raise ValueError(
                f"Resolved path escapes repository: {path}"
            ) from exc

        return resolved

    def is_regular_file(self, path: Path) -> bool:
        try:
            safe = self.safe_path(path)
            information = safe.lstat()

            return (
                stat.S_ISREG(information.st_mode)
                and not self.is_excluded(safe)
                and not self.is_secret(safe)
            )

        except (OSError, ValueError):
            return False

    def verify_file_size(self, path: Path) -> int:
        information = path.stat()

        if information.st_size > MAX_FILE_SIZE:
            raise ValueError(
                f"File exceeds the {MAX_FILE_SIZE}-byte limit."
            )

        return information.st_size

    # =========================================================================
    # 03.03. TARGET RESOLUTION AND DISCOVERY
    # =========================================================================

    def resolve_targets(self) -> list[Path]:
        resolved: list[Path] = []

        for target in self.targets:
            try:
                candidate = self.safe_path(target)

            except (OSError, ValueError) as exc:
                self.error(
                    f"Invalid target {target}: {exc}"
                )
                continue

            if not candidate.exists():
                self.error(
                    f"Target does not exist: {target}"
                )
                continue

            if candidate.is_file():
                resolved.append(candidate)

            elif candidate.is_dir():
                resolved.append(candidate)

            else:
                self.warning(
                    f"Unsupported target type: {target}"
                )

        return resolved

    def discover_files(self) -> None:
        """Discover supported files recursively without following symlinks."""

        self.log(
            "Discovering target files recursively."
        )

        targets = self.resolve_targets()

        found: set[Path] = set()

        total_size = 0

        for target in targets:
            candidates: list[Path] = []

            if target.is_file():
                candidates.append(target)

            else:
                for current, directories, filenames in os.walk(
                    target,
                    topdown=True,
                    followlinks=False,
                ):
                    current_path = Path(current)

                    retained: list[str] = []

                    for name in sorted(directories):
                        directory = current_path / name

                        if name in EXCLUDED_DIRECTORIES:
                            continue

                        if directory.is_symlink():
                            self.result.skipped.append(
                                self.relative(directory)
                            )
                            continue

                        retained.append(name)

                    directories[:] = retained

                    for filename in filenames:
                        candidates.append(
                            current_path / filename
                        )

            for path in candidates:
                if path.is_symlink():
                    self.result.skipped.append(
                        self.relative(path)
                    )
                    continue

                if not self.is_regular_file(path):
                    continue

                suffix = path.suffix.lower()

                if (
                    suffix not in SOURCE_SUFFIXES
                    and path.name != "package.json"
                    and path.name != "package-lock.json"
                ):
                    continue

                try:
                    size = self.verify_file_size(path)

                except (OSError, ValueError) as exc:
                    self.warning(
                        f"Skipped {self.relative(path)}: {exc}"
                    )
                    continue

                total_size += size

                if total_size > MAX_TOTAL_SOURCE_SIZE:
                    self.error(
                        "Combined source file size exceeds "
                        f"the {MAX_TOTAL_SOURCE_SIZE}-byte limit."
                    )
                    break

                found.add(path)

            if self.result.errors:
                break

        self.files = sorted(
            found,
            key=lambda item: self.relative(item),
        )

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
            f"Discovered {self.result.discovered} supported files."
        )

        self.log(
            f"Python: {self.result.python_files}; "
            f"JavaScript: {self.result.javascript_files}; "
            f"TypeScript: {self.result.typescript_files}."
        )

    # =========================================================================
    # 03.04. HASHING AND CHANGE TRACKING
    # =========================================================================

    @staticmethod
    def file_hash(path: Path) -> str:
        digest = hashlib.sha256()

        with path.open("rb") as handle:
            for chunk in iter(
                lambda: handle.read(1024 * 1024),
                b"",
            ):
                digest.update(chunk)

        return digest.hexdigest()

    def capture_initial_state(self) -> None:
        self.initial_hashes.clear()

        for path in self.files:
            try:
                self.initial_hashes[
                    self.relative(path)
                ] = self.file_hash(path)

            except OSError as exc:
                self.error(
                    f"Cannot fingerprint {self.relative(path)}: {exc}"
                )

    # =========================================================================
    # 03.05. GIT OPERATIONS
    # =========================================================================

    def git_command(
        self,
        arguments: list[str],
        *,
        allow_failure: bool = False,
        timeout: int = GIT_TIMEOUT,
    ) -> subprocess.CompletedProcess[str] | None:

        if not self.git:
            message = "Git executable is unavailable."

            if allow_failure:
                self.warning(message)
            else:
                self.error(message)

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
                encoding="utf-8",
                errors="replace",
                timeout=timeout,
                check=False,
                shell=False,
            )

        except (
            OSError,
            subprocess.SubprocessError,
        ) as exc:

            message = f"Git command execution failed: {exc}"

            if allow_failure:
                self.warning(message)
            else:
                self.error(message)

            return None

        if completed.returncode != 0:
            message = (
                f"Git command failed: {' '.join(arguments)}: "
                f"{completed.stderr.strip()}"
            )

            if allow_failure:
                self.warning(message)
            else:
                self.error(message)

        return completed

    def capture_git_status(self) -> None:
        if not self.git:
            self.initial_git_status = None
            return

        if not (self.root / ".git").exists():
            self.initial_git_status = None
            return

        completed = self.git_command(
            [
                "status",
                "--porcelain",
                "--untracked-files=all",
            ],
            allow_failure=True,
        )

        if completed is not None and completed.returncode == 0:
            self.initial_git_status = completed.stdout

    def git_worktree_was_clean(self) -> bool:
        return self.initial_git_status == ""

    # =========================================================================
    # 03.06. BACKUPS
    # =========================================================================

    def prepare_backups(self) -> None:
        if self.dry_run or self.check_only:
            return

        timestamp = datetime.now(
            timezone.utc
        ).strftime("%Y%m%dT%H%M%SZ")

        self.backup_root = (
            self.root
            / ".github-backups"
            / "affected-code"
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

                self.verify_file_size(path)

                destination = (
                    self.backup_root
                    / path.relative_to(self.root)
                )

                destination.parent.mkdir(
                    parents=True,
                    exist_ok=True,
                )

                if destination.exists() or destination.is_symlink():
                    raise FileExistsError(
                        f"Backup destination already exists: {destination}"
                    )

                shutil.copy2(
                    path,
                    destination,
                )

                if self.file_hash(path) != self.file_hash(destination):
                    raise OSError(
                        "Backup integrity verification failed."
                    )

                backed_up += 1

            except (OSError, ValueError) as exc:
                self.backup_failures.add(relative)

                self.warning(
                    f"Backup failed for {relative}: {exc}. "
                    "Automatic modification disabled for this file."
                )

        if backed_up:
            self.result.backup_directory = self.relative(
                self.backup_root
            )

        self.log(
            f"Backed up {backed_up} source files."
        )

    def can_modify(self, path: Path) -> bool:
        relative = self.relative(path)

        return (
            relative not in self.backup_failures
            and self.is_regular_file(path)
        )

    # =========================================================================
    # 03.07. TOOL DISCOVERY AND COMMAND EXECUTION
    # =========================================================================

    def executable(self, name: str) -> str | None:
        local = (
            self.root
            / "node_modules"
            / ".bin"
            / name
        )

        if os.name == "nt":
            windows_local = local.with_suffix(".cmd")

            if windows_local.is_file():
                return str(windows_local)

        if local.is_file() and not local.is_symlink():
            return str(local)

        return shutil.which(name)

    def run_command(
        self,
        command: list[str],
        *,
        timeout: int = COMMAND_TIMEOUT,
        allow_failure: bool = False,
    ) -> subprocess.CompletedProcess[str] | None:

        display = " ".join(command)

        self.log(
            f"Running: {display}"
        )

        if self.dry_run:
            self.log(
                "Dry-run: command not executed."
            )
            return None

        try:
            completed = subprocess.run(
                command,
                cwd=self.root,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=timeout,
                check=False,
                shell=False,
            )

        except subprocess.TimeoutExpired:
            message = (
                f"Command timed out after {timeout}s: {display}"
            )

            if allow_failure:
                self.warning(message)
            else:
                self.error(message)

            return None

        except OSError as exc:
            message = (
                f"Cannot execute command {display}: {exc}"
            )

            if allow_failure:
                self.warning(message)
            else:
                self.error(message)

            return None

        self.result.commands.append(
            {
                "command": display,
                "exit_code": completed.returncode,
                "stdout": (
                    completed.stdout or ""
                )[:MAX_OUTPUT_SIZE],
                "stderr": (
                    completed.stderr or ""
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
                f"Command failed ({completed.returncode}): {display}"
            )

            if allow_failure:
                self.warning(message)
            else:
                self.error(message)

        return completed

    # =========================================================================
    # 03.08. PYTHON NORMALIZATION
    # =========================================================================

    def normalize_python_files(self) -> None:
        for path in self.files:
            if path.suffix.lower() not in PYTHON_SUFFIXES:
                continue

            if not self.can_modify(path):
                continue

            try:
                self.verify_file_size(path)

                raw = path.read_bytes()

                if not raw:
                    self.warning(
                        f"Empty Python file retained: {self.relative(path)}"
                    )
                    continue

                if b"\x00" in raw:
                    self.warning(
                        f"Binary content detected: {self.relative(path)}"
                    )
                    continue

                # Preserve UTF-8 BOM when present.
                has_bom = raw.startswith(b"\xef\xbb\xbf")

                if has_bom:
                    raw = raw[3:]

                source = raw.decode("utf-8")

                normalized = source.replace(
                    "\r\n",
                    "\n",
                ).replace(
                    "\r",
                    "\n",
                )

                if not normalized.endswith("\n"):
                    normalized += "\n"

                output = normalized.encode("utf-8")

                if has_bom:
                    output = b"\xef\xbb\xbf" + output

                if output == path.read_bytes():
                    continue

                if self.dry_run or self.check_only:
                    self.warning(
                        f"Python newline normalization needed: "
                        f"{self.relative(path)}"
                    )
                    continue

                # Syntax-check the normalized source before writing.
                ast.parse(
                    normalized,
                    filename=self.relative(path),
                )

                path.write_bytes(output)

            except (
                OSError,
                UnicodeError,
                SyntaxError,
                ValueError,
            ) as exc:
                self.error(
                    f"Cannot normalize {self.relative(path)}: {exc}"
                )

    # =========================================================================
    # 03.09. PYTHON REPAIR
    # =========================================================================

    def correct_python(self) -> None:
        files = [
            path
            for path in self.files
            if (
                path.suffix.lower() in PYTHON_SUFFIXES
                and self.can_modify(path)
            )
        ]

        if not files:
            return

        if not self.use_ruff:
            self.count("ruff", "skipped")
            return

        ruff = self.executable("ruff")

        if not ruff:
            self.warning(
                "Ruff is unavailable; Python autofixes skipped."
            )
            self.count("ruff", "skipped")
            return

        paths = [
            self.relative(path)
            for path in files
        ]

        if self.check_only:
            lint = self.run_command(
                [
                    ruff,
                    "check",
                    "--output-format",
                    "concise",
                    *paths,
                ],
                allow_failure=True,
            )

            formatting = self.run_command(
                [
                    ruff,
                    "format",
                    "--check",
                    *paths,
                ],
                allow_failure=True,
            )

        elif self.dry_run:
            lint = self.run_command(
                [
                    ruff,
                    "check",
                    "--diff",
                    paths[0],
                    *paths[1:],
                ],
                allow_failure=True,
            )

            formatting = self.run_command(
                [
                    ruff,
                    "format",
                    "--check",
                    *paths,
                ],
                allow_failure=True,
            )

        else:
            lint = self.run_command(
                [
                    ruff,
                    "check",
                    "--fix",
                    *paths,
                ],
                allow_failure=True,
            )

            formatting = self.run_command(
                [
                    ruff,
                    "format",
                    *paths,
                ],
                allow_failure=True,
            )

        for result in (lint, formatting):
            if result is None:
                self.count("ruff", "skipped")

            elif result.returncode == 0:
                self.count("ruff", "passed")

            else:
                self.count("ruff", "failed")

    # =========================================================================
    # 03.10. PYTHON SYNTAX VALIDATION
    # =========================================================================

    def validate_python(self) -> None:
        files = [
            path
            for path in self.files
            if path.suffix.lower() in PYTHON_SUFFIXES
        ]

        for path in files:
            self.result.checked += 1

            try:
                self.verify_file_size(path)

                source = path.read_text(
                    encoding="utf-8-sig"
                )

                if not source.strip():
                    self.warning(
                        f"Empty Python source file: {self.relative(path)}"
                    )
                    self.count("python_syntax", "skipped")
                    continue

                ast.parse(
                    source,
                    filename=self.relative(path),
                    type_comments=True,
                )

                self.count("python_syntax", "passed")

            except (
                OSError,
                UnicodeError,
                SyntaxError,
                ValueError,
            ) as exc:
                self.error(
                    f"{self.relative(path)}: "
                    f"Python syntax validation failed: {exc}"
                )
                self.count("python_syntax", "failed")

    # =========================================================================
    # 03.11. PYTHON BYTECODE COMPILATION
    # =========================================================================

    def compile_python_files(self) -> None:
        if not self.compile_python:
            self.count("python_compile", "skipped")
            return

        files = [
            path
            for path in self.files
            if path.suffix.lower() == ".py"
        ]

        if not files:
            self.count("python_compile", "skipped")
            return

        passed = 0
        failed = 0
        skipped = 0

        with tempfile.TemporaryDirectory(
            prefix="medorbits-pycompile-"
        ) as temporary:

            for path in files:
                try:
                    self.verify_file_size(path)

                    if not path.read_text(
                        encoding="utf-8-sig"
                    ).strip():
                        skipped += 1
                        continue

                    output_name = hashlib.sha256(
                        self.relative(path).encode("utf-8")
                    ).hexdigest() + ".pyc"

                    output = (
                        Path(temporary)
                        / output_name
                    )

                    py_compile.compile(
                        str(path),
                        cfile=str(output),
                        doraise=True,
                    )

                    passed += 1

                except (
                    OSError,
                    UnicodeError,
                    py_compile.PyCompileError,
                    SyntaxError,
                    ValueError,
                ) as exc:
                    failed += 1

                    self.error(
                        f"Python compilation failed for "
                        f"{self.relative(path)}: {exc}"
                    )

        self.count("python_compile", "passed", passed)
        self.count("python_compile", "failed", failed)
        self.count("python_compile", "skipped", skipped)

    # =========================================================================
    # 03.12. JAVASCRIPT REPAIR
    # =========================================================================

    def correct_javascript(self) -> None:
        if not self.fix_javascript:
            self.count("eslint", "skipped")
            return

        files = [
            path
            for path in self.files
            if (
                path.suffix.lower() in JAVASCRIPT_SUFFIXES
                and self.can_modify(path)
            )
        ]

        if not files:
            return

        if not self.use_eslint:
            self.count("eslint", "skipped")
            return

        eslint = self.executable("eslint")

        if not eslint:
            self.warning(
                "ESLint unavailable; JavaScript autofixes skipped."
            )
            self.count("eslint", "skipped")
            return

        paths = [
            self.relative(path)
            for path in files
        ]

        if self.check_only:
            completed = self.run_command(
                [
                    eslint,
                    *paths,
                ],
                timeout=900,
                allow_failure=True,
            )

        elif self.dry_run:
            self.warning(
                "ESLint dry-run does not apply autofixes."
            )
            self.count("eslint", "skipped")
            return

        else:
            completed = self.run_command(
                [
                    eslint,
                    "--fix",
                    *paths,
                ],
                timeout=900,
                allow_failure=True,
            )

        if completed is None:
            self.count("eslint", "skipped")

        elif completed.returncode == 0:
            self.count("eslint", "passed")

        else:
            self.count("eslint", "failed")

    # =========================================================================
    # 03.13. JAVASCRIPT SYNTAX VALIDATION
    # =========================================================================

    def validate_javascript(self) -> None:
        files = [
            path
            for path in self.files
            if path.suffix.lower() in JAVASCRIPT_SUFFIXES
        ]

        node_files = [
            path
            for path in files
            if path.suffix.lower() in NODE_CHECK_SUFFIXES
        ]

        if not files:
            self.count("javascript", "skipped")
            return

        if not self.node:
            self.warning(
                "Node.js unavailable; JavaScript validation skipped."
            )
            self.count("javascript", "skipped")
            return

        for path in node_files:
            self.result.checked += 1

            try:
                self.verify_file_size(path)

                completed = subprocess.run(
                    [
                        self.node,
                        "--check",
                        str(path),
                    ],
                    cwd=self.root,
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    timeout=60,
                    check=False,
                    shell=False,
                )

                if completed.returncode != 0:
                    self.error(
                        f"{self.relative(path)}: "
                        f"{completed.stderr.strip() or completed.stdout.strip()}"
                    )
                    self.count("javascript", "failed")

                else:
                    self.count("javascript", "passed")

            except (
                OSError,
                subprocess.SubprocessError,
                ValueError,
            ) as exc:
                self.error(
                    f"JavaScript validation failed for "
                    f"{self.relative(path)}: {exc}"
                )
                self.count("javascript", "failed")

        jsx_files = [
            path
            for path in files
            if path.suffix.lower() == ".jsx"
        ]

        if jsx_files:
            eslint = self.executable("eslint")

            if not eslint:
                self.warning(
                    "JSX requires a JSX-aware parser such as ESLint. "
                    "Node --check cannot validate JSX."
                )
                self.count("jsx", "skipped")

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
                    self.count("jsx", "skipped")

                elif completed.returncode == 0:
                    self.count("jsx", "passed")

                else:
                    self.count("jsx", "failed")

    # =========================================================================
    # 03.14. TYPESCRIPT VALIDATION
    # =========================================================================

    def validate_typescript(self) -> None:
        files = [
            path
            for path in self.files
            if path.suffix.lower() in TYPESCRIPT_SUFFIXES
        ]

        if not files:
            self.count("typescript", "skipped")
            return

        tsc = self.executable("tsc")

        if not tsc:
            self.warning(
                "TypeScript compiler unavailable."
            )
            self.count("typescript", "skipped")
            return

        config = self.root / "tsconfig.json"

        if config.is_file() and not config.is_symlink():
            command = [
                tsc,
                "--noEmit",
                "--pretty",
                "false",
                "--project",
                str(config),
            ]

        else:
            command = [
                tsc,
                "--noEmit",
                "--pretty",
                "false",
                "--target",
                "ES2022",
                "--module",
                "NodeNext",
                "--moduleResolution",
                "NodeNext",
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
            self.count("typescript", "skipped")

        elif completed.returncode == 0:
            self.count("typescript", "passed")

        else:
            self.count("typescript", "failed")

    # =========================================================================
    # 03.15. JSON VALIDATION
    # =========================================================================

    @staticmethod
    def reject_duplicate_json_keys(
        pairs: list[tuple[str, Any]],
    ) -> dict[str, Any]:
        result: dict[str, Any] = {}

        for key, value in pairs:
            if key in result:
                raise ValueError(
                    f"Duplicate JSON key: {key!r}"
                )

            result[key] = value

        return result

    @staticmethod
    def reject_json_constant(value: str) -> None:
        raise ValueError(
            f"Invalid JSON constant: {value}"
        )

    def load_json_object(
        self,
        path: Path,
    ) -> dict[str, Any]:
        self.verify_file_size(path)

        data = json.loads(
            path.read_text(encoding="utf-8-sig"),
            object_pairs_hook=self.reject_duplicate_json_keys,
            parse_constant=self.reject_json_constant,
        )

        if not isinstance(data, dict):
            raise ValueError(
                "JSON root must be an object."
            )

        return data

    # =========================================================================
    # 03.16. PACKAGE.JSON VALIDATION
    # =========================================================================

    def validate_package_json(self) -> None:
        package_path = self.root / "package.json"

        if not package_path.exists():
            self.count("package", "skipped")
            return

        try:
            self.safe_path(package_path)

            package = self.load_json_object(
                package_path
            )

            for field_name in (
                "scripts",
                "dependencies",
                "devDependencies",
                "optionalDependencies",
                "peerDependencies",
                "engines",
            ):
                value = package.get(field_name)

                if value is not None and not isinstance(value, dict):
                    raise ValueError(
                        f"package.json field {field_name!r} "
                        "must be an object."
                    )

            for field_name in (
                "name",
                "version",
                "description",
                "type",
            ):
                value = package.get(field_name)

                if value is not None and not isinstance(value, str):
                    raise ValueError(
                        f"package.json field {field_name!r} "
                        "must be a string."
                    )

            scripts = package.get("scripts", {})

            for name, command in scripts.items():
                if not isinstance(name, str) or not isinstance(command, str):
                    raise ValueError(
                        "Every package.json script must have "
                        "a string name and string command."
                    )

            self.count("package", "passed")

        except (
            OSError,
            UnicodeError,
            json.JSONDecodeError,
            ValueError,
        ) as exc:
            self.error(
                f"package.json validation failed: {exc}"
            )
            self.count("package", "failed")

    # =========================================================================
    # 03.17. PACKAGE-LOCK VALIDATION
    # =========================================================================

    def validate_package_lock(self) -> None:
        package_path = self.root / "package.json"
        lock_path = self.root / "package-lock.json"

        if not package_path.exists() or not lock_path.exists():
            self.count("package_lock", "skipped")
            return

        try:
            package = self.load_json_object(
                package_path
            )

            lock = self.load_json_object(
                lock_path
            )

            lock_version = lock.get("lockfileVersion")

            if (
                isinstance(lock_version, bool)
                or not isinstance(lock_version, int)
                or lock_version not in (1, 2, 3)
            ):
                raise ValueError(
                    "Unsupported package-lock lockfileVersion."
                )

            for field_name in ("name", "version"):
                expected = package.get(field_name)
                actual = lock.get(field_name)

                if (
                    expected is not None
                    and actual is not None
                    and expected != actual
                ):
                    raise ValueError(
                        f"package-lock {field_name} mismatch."
                    )

            if lock_version in (2, 3):
                packages = lock.get("packages")

                if not isinstance(packages, dict):
                    raise ValueError(
                        "Lockfile packages field is missing."
                    )

                root_package = packages.get("")

                if not isinstance(root_package, dict):
                    raise ValueError(
                        "Lockfile root package metadata is missing."
                    )

                for field_name in ("name", "version"):
                    expected = package.get(field_name)
                    actual = root_package.get(field_name)

                    if (
                        expected is not None
                        and actual is not None
                        and expected != actual
                    ):
                        raise ValueError(
                            f"Lockfile root {field_name} mismatch."
                        )

                for field_name in (
                    "dependencies",
                    "devDependencies",
                    "optionalDependencies",
                ):
                    declared = package.get(field_name, {})
                    locked = root_package.get(field_name, {})

                    if not isinstance(declared, dict):
                        continue

                    if not isinstance(locked, dict):
                        raise ValueError(
                            f"Lockfile {field_name} must be an object."
                        )

                    missing = sorted(
                        set(declared) - set(locked)
                    )

                    if missing:
                        raise ValueError(
                            f"Lockfile is missing {field_name}: "
                            f"{', '.join(missing[:20])}"
                        )

            # Deliberately do not compare dependency range strings
            # with resolved lockfile versions. For example, "^1.2.0"
            # is a package requirement, not a resolved version.
            self.count("package_lock", "passed")

        except (
            OSError,
            UnicodeError,
            json.JSONDecodeError,
            ValueError,
        ) as exc:
            self.error(
                f"package-lock validation failed: {exc}"
            )
            self.count("package_lock", "failed")

    # =========================================================================
    # 03.18. PRETTIER FORMATTING
    # =========================================================================

    def format_related_files(self) -> None:
        if not self.use_prettier:
            self.count("prettier", "skipped")
            return

        prettier = self.executable("prettier")

        if not prettier:
            self.warning(
                "Prettier unavailable; related formatting skipped."
            )
            self.count("prettier", "skipped")
            return

        files = [
            path
            for path in self.files
            if (
                path.suffix.lower() in PRETTIER_SUFFIXES
                or path.name == "package.json"
            )
            and self.can_modify(path)
        ]

        if not files:
            self.count("prettier", "skipped")
            return

        paths = [
            self.relative(path)
            for path in files
        ]

        if self.check_only or self.dry_run:
            completed = self.run_command(
                [
                    prettier,
                    "--check",
                    "--ignore-unknown",
                    *paths,
                ],
                timeout=1200,
                allow_failure=True,
            )

        else:
            completed = self.run_command(
                [
                    prettier,
                    "--write",
                    "--ignore-unknown",
                    *paths,
                ],
                timeout=1200,
                allow_failure=True,
            )

        if completed is None:
            self.count("prettier", "skipped")

        elif completed.returncode == 0:
            self.count("prettier", "passed")

        else:
            self.count("prettier", "failed")

    # =========================================================================
    # 03.19. MERGE-CONFLICT DETECTION
    # =========================================================================

    def validate_conflicts(self) -> None:
        for path in self.files:
            try:
                self.verify_file_size(path)

                content = path.read_bytes()

                if b"\x00" in content:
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
                                f"{self.relative(path)}:{line_number}: "
                                "Nested conflict marker."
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
                                f"{self.relative(path)}:{line_number}: "
                                "Duplicate conflict separator."
                            )

                        separator_found = True
                        continue

                    if CONFLICT_END.match(line):
                        if not separator_found:
                            self.error(
                                f"{self.relative(path)}:{start_line}: "
                                "Conflict marker has no separator."
                            )
                        else:
                            self.error(
                                f"{self.relative(path)}:{start_line}: "
                                "Unresolved merge conflict."
                            )

                        active = False
                        separator_found = False

                if active:
                    self.error(
                        f"{self.relative(path)}:{start_line}: "
                        "Incomplete merge conflict."
                    )

            except (OSError, ValueError) as exc:
                self.warning(
                    f"Cannot inspect {self.relative(path)}: {exc}"
                )

    # =========================================================================
    # 03.20. CHANGE COLLECTION
    # =========================================================================

    def collect_changes(self) -> None:
        original_names = set(self.initial_hashes)

        current: dict[str, Path] = {}

        for path in self.files:
            if path.exists() and path.is_file() and not path.is_symlink():
                current[self.relative(path)] = path

        current_names = set(current)

        self.result.created = sorted(
            current_names - original_names
        )

        self.result.deleted = sorted(
            original_names - current_names
        )

        modified: list[str] = []
        unchanged: list[str] = []

        for relative in sorted(original_names & current_names):
            try:
                current_hash = self.file_hash(
                    current[relative]
                )

            except OSError as exc:
                self.error(
                    f"Cannot calculate final hash for {relative}: {exc}"
                )
                continue

            if current_hash != self.initial_hashes[relative]:
                modified.append(relative)

            else:
                unchanged.append(relative)

        self.result.modified = modified
        self.result.unchanged = unchanged

    # =========================================================================
    # 03.21. GIT PUBLISHING
    # =========================================================================

    def commit_and_push(self) -> None:
        if not self.commit_push:
            self.log(
                "Automatic commit and push disabled."
            )
            return

        if self.dry_run or self.check_only:
            self.log(
                "Commit and push skipped in dry-run/check mode."
            )
            return

        if not self.git or not (self.root / ".git").exists():
            self.error(
                "Cannot publish: Git repository unavailable."
            )
            return

        if not self.git_worktree_was_clean():
            self.error(
                "Automatic publishing stopped because the Git "
                "worktree was not clean at startup."
            )
            return

        changed_files = sorted(
            set(
                self.result.modified
                + self.result.created
                + self.result.deleted
            )
        )

        # Reports and backups are never included in automated commits.
        changed_files = [
            name
            for name in changed_files
            if not name.startswith(".github-backups/")
            and not name.startswith(".github/reports/")
        ]

        if not changed_files:
            self.log(
                "No source changes to commit or push."
            )
            return

        staged = self.git_command(
            [
                "add",
                "--",
                *changed_files,
            ],
            allow_failure=True,
        )

        if staged is None or staged.returncode != 0:
            self.error(
                "Unable to stage repaired source files."
            )
            return

        staged_check = self.git_command(
            [
                "diff",
                "--cached",
                "--check",
            ],
            allow_failure=True,
        )

        if staged_check is None or staged_check.returncode != 0:
            self.error(
                "Staged changes failed Git whitespace validation."
            )
            return

        staged_files = self.git_command(
            [
                "diff",
                "--cached",
                "--name-only",
                "-z",
            ],
            allow_failure=True,
        )

        if staged_files is None:
            self.error(
                "Unable to inspect staged files."
            )
            return

        allowed = set(changed_files)

        actual = {
            item
            for item in staged_files.stdout.split("\0")
            if item
        }

        if actual != allowed:
            self.error(
                "Staged file set does not match the repair engine's "
                "change set. Commit cancelled."
            )
            return

        committed = self.git_command(
            [
                "commit",
                "-m",
                self.commit_message,
            ],
            allow_failure=True,
        )

        if committed is None or committed.returncode != 0:
            self.error(
                "Git commit failed."
            )
            return

        commit_id = self.git_command(
            [
                "rev-parse",
                "--short",
                "HEAD",
            ],
            allow_failure=True,
        )

        if commit_id is not None and commit_id.returncode == 0:
            self.result.commit = commit_id.stdout.strip()

        branch = self.git_command(
            [
                "branch",
                "--show-current",
            ],
            allow_failure=True,
        )

        if branch is None or branch.returncode != 0:
            self.error(
                "Commit created, but current branch could not be detected."
            )
            return

        branch_name = branch.stdout.strip()

        if not branch_name:
            self.error(
                "Commit created, but repository is in detached HEAD state. "
                "Push skipped."
            )
            return

        upstream = self.git_command(
            [
                "rev-parse",
                "--abbrev-ref",
                "--symbolic-full-name",
                "@{upstream}",
            ],
            allow_failure=True,
        )

        if upstream is not None and upstream.returncode == 0:
            push_command = [
                "push",
            ]

        else:
            remote = self.git_command(
                [
                    "remote",
                ],
                allow_failure=True,
            )

            if remote is None:
                self.error(
                    "Commit created, but remote lookup failed."
                )
                return

            remotes = [
                item.strip()
                for item in remote.stdout.splitlines()
                if item.strip()
            ]

            if not remotes:
                self.error(
                    "Commit created, but no Git remote exists."
                )
                return

            preferred = (
                "origin"
                if "origin" in remotes
                else remotes[0]
            )

            push_command = [
                "push",
                "--set-upstream",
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
                "Commit created, but Git push failed."
            )
            return

        self.result.pushed = True

        self.log(
            f"Committed and pushed branch {branch_name}."
        )

    # =========================================================================
    # 03.22. REPORT GENERATION
    # =========================================================================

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
            prefix=f".{path.name}.",
            suffix=".tmp",
            dir=path.parent,
        )

        temporary_path = Path(temporary_name)

        try:
            with os.fdopen(
                descriptor,
                "w",
                encoding="utf-8",
                newline="\n",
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
        if self.no_report or self.dry_run or self.check_only:
            return

        directory = (
            self.root
            / ".github"
            / "reports"
            / "affected-python-files"
        )

        json_path = directory / "repair-report.json"
        markdown_path = directory / "repair-report.md"

        timestamp = datetime.now(
            timezone.utc
        ).isoformat()

        strict_failure = (
            self.strict
            and bool(self.result.warnings)
        )

        status = (
            "failed"
            if not self.result.successful or strict_failure
            else "passed"
        )

        data = {
            "schema_version": "1.0.0",
            "version": VERSION,
            "policy": POLICY,
            "timestamp": timestamp,
            "repository": str(self.root),
            "status": status,
            "summary": {
                "discovered": self.result.discovered,
                "python_files": self.result.python_files,
                "javascript_files": self.result.javascript_files,
                "typescript_files": self.result.typescript_files,
                "checked": self.result.checked,
                "modified": len(self.result.modified),
                "created": len(self.result.created),
                "deleted": len(self.result.deleted),
                "unchanged": len(self.result.unchanged),
                "skipped": len(self.result.skipped),
                "warnings": len(self.result.warnings),
                "errors": len(self.result.errors),
            },
            "validation": self.result.validation,
            "modified_files": self.result.modified,
            "created_files": self.result.created,
            "deleted_files": self.result.deleted,
            "unchanged_files": self.result.unchanged,
            "warnings": self.result.warnings,
            "errors": self.result.errors,
            "backup_directory": self.result.backup_directory,
            "commit": self.result.commit,
            "pushed": self.result.pushed,
            "commands": self.result.commands,
        }

        def render(items: list[str]) -> str:
            if not items:
                return "- None"

            return "\n".join(
                f"- `{item}`"
                for item in items
            )

        markdown = f"""# MedOrbits Recursive Code Repair Report

## Execution

- Version: `{VERSION}`
- Policy: `{POLICY}`
- Timestamp: `{timestamp}`
- Repository: `{self.root}`
- Status: **{status.upper()}**

## File inventory

| Category | Count |
|---|---:|
| Discovered | {self.result.discovered} |
| Python | {self.result.python_files} |
| JavaScript | {self.result.javascript_files} |
| TypeScript | {self.result.typescript_files} |
| Checked | {self.result.checked} |

## Changes

| Metric | Count |
|---|---:|
| Modified | {len(self.result.modified)} |
| Created | {len(self.result.created)} |
| Deleted | {len(self.result.deleted)} |
| Unchanged | {len(self.result.unchanged)} |
| Skipped | {len(self.result.skipped)} |
| Warnings | {len(self.result.warnings)} |
| Errors | {len(self.result.errors)} |

## Validation

```json
{json.dumps(self.result.validation, indent=2)}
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

- Commit: `{self.result.commit or "Not created"}`
- Pushed: `{self.result.pushed}`

## Backup

`{self.result.backup_directory or "Not created"}`

This report describes automated formatting and validation.
Missing application logic must be reviewed and implemented separately.
"""

        try:
            self.safe_path(json_path)
            self.safe_path(markdown_path)

            self.atomic_write(
                json_path,
                json.dumps(
                    data,
                    indent=2,
                    ensure_ascii=False,
                ) + "\n",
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
                f"JSON report: {self.result.report_json}"
            )

            self.log(
                f"Markdown report: {self.result.report_markdown}"
            )

        except (OSError, ValueError) as exc:
            self.error(
                f"Report generation failed: {exc}"
            )

    # =========================================================================
    # 03.23. SUMMARY
    # =========================================================================

    def print_summary(self) -> None:
        print("\n" + "=" * 72)
        print("MEDORBITS RECURSIVE CODE REPAIR SUMMARY")
        print("=" * 72)

        print(f"Version:       {VERSION}")
        print(f"Discovered:    {self.result.discovered}")
        print(f"Python:        {self.result.python_files}")
        print(f"JavaScript:    {self.result.javascript_files}")
        print(f"TypeScript:    {self.result.typescript_files}")
        print(f"Checked:       {self.result.checked}")
        print(f"Modified:      {len(self.result.modified)}")
        print(f"Created:       {len(self.result.created)}")
        print(f"Deleted:       {len(self.result.deleted)}")
        print(f"Unchanged:     {len(self.result.unchanged)}")
        print(f"Skipped:       {len(self.result.skipped)}")
        print(f"Warnings:      {len(self.result.warnings)}")
        print(f"Errors:        {len(self.result.errors)}")

        print("-" * 72)

        for category, counts in sorted(
            self.result.validation.items()
        ):
            print(
                f"{category:18} "
                f"PASS={counts['passed']} "
                f"FAIL={counts['failed']} "
                f"SKIP={counts['skipped']}"
            )

        print("-" * 72)

        print(
            f"Commit:        {self.result.commit or 'Not created'}"
        )

        print(
            f"Pushed:        {'YES' if self.result.pushed else 'NO'}"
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
            "RESULT:        "
            + ("PASSED" if successful else "FAILED")
        )

        print("=" * 72)

    # =========================================================================
    # 03.24. MAIN PIPELINE
    # =========================================================================

    def run(self) -> int:
        self.log(
            f"Starting repair engine v{VERSION}."
        )

        self.log(
            f"Repository: {self.root}"
        )

        # Capture Git state before touching repository files.
        self.capture_git_status()

        self.discover_files()

        if self.result.errors:
            self.print_summary()
            return EXIT_CONFIGURATION_ERROR

        self.capture_initial_state()

        if self.result.errors:
            self.print_summary()
            return EXIT_CONFIGURATION_ERROR

        # Repair operations are disabled in check-only mode.
        if not self.check_only:
            self.prepare_backups()

            self.normalize_python_files()

            self.correct_python()

            self.correct_javascript()

            self.format_related_files()

        # Refresh source inventory after repair.
        self.discover_files()

        if self.result.errors:
            self.print_summary()
            return EXIT_CONFIGURATION_ERROR

        # Validation.
        self.validate_python()

        self.compile_python_files()

        self.validate_javascript()

        self.validate_typescript()

        if self.fix_package:
            self.validate_package_json()
            self.validate_package_lock()

        else:
            self.count("package", "skipped")
            self.count("package_lock", "skipped")

        self.validate_conflicts()

        # Compare final files with initial fingerprints.
        self.collect_changes()

        # Do not publish failed validation results.
        if not self.result.errors:
            self.commit_and_push()

        self.generate_report()

        self.print_summary()

        if self.strict and self.result.warnings:
            return EXIT_VALIDATION_FAILURE

        if not self.result.successful:
            return EXIT_VALIDATION_FAILURE

        self.log(
            "Recursive repair process completed."
        )

        return EXIT_SUCCESS


# =============================================================================
# 04. REPOSITORY ROOT DISCOVERY
# =============================================================================

def discover_repository_root() -> Path:
    """Locate the repository from the script path or current directory."""

    script = Path(__file__).resolve()

    for candidate in script.parents:
        if (
            (candidate / ".git").exists()
            or (candidate / "package.json").is_file()
        ):
            return candidate

    current = Path.cwd().resolve()

    for candidate in (current, *current.parents):
        if (
            (candidate / ".git").exists()
            or (candidate / "package.json").is_file()
        ):
            return candidate

    return current


# =============================================================================
# 05. COMMAND-LINE INTERFACE
# =============================================================================

def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Recursively repair Python files and validate "
            "related JavaScript, TypeScript and package metadata."
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        "targets",
        nargs="*",
        help=(
            "Files or directories to process. "
            "Defaults to the complete repository."
        ),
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
        help="Preview operations without modifying source files.",
    )

    parser.add_argument(
        "--check",
        action="store_true",
        help="Validate files without applying corrections.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Treat warnings as failures.",
    )

    parser.add_argument(
        "--no-ruff",
        action="store_true",
        help="Disable Ruff correction.",
    )

    parser.add_argument(
        "--no-eslint",
        action="store_true",
        help="Disable ESLint correction.",
    )

    parser.add_argument(
        "--no-prettier",
        action="store_true",
        help="Disable Prettier formatting.",
    )

    parser.add_argument(
        "--no-javascript-fix",
        action="store_true",
        help="Validate JavaScript without applying ESLint fixes.",
    )

    parser.add_argument(
        "--no-package-fix",
        action="store_true",
        help="Skip package.json and lockfile validation.",
    )

    parser.add_argument(
        "--no-python-compile",
        action="store_true",
        help="Disable Python bytecode compilation.",
    )

    parser.add_argument(
        "--no-commit-push",
        action="store_true",
        help="Do not automatically commit or push changes.",
    )

    parser.add_argument(
        "--commit-message",
        default=DEFAULT_COMMIT_MESSAGE,
        help="Automated Git commit message.",
    )

    parser.add_argument(
        "--no-report",
        action="store_true",
        help="Disable JSON and Markdown reports.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"MedOrbits Code Repair Engine {VERSION}",
    )

    return parser.parse_args()


# =============================================================================
# 06. APPLICATION ENTRY POINT
# =============================================================================

def main() -> int:
    args = parse_arguments()

    if args.dry_run and args.check:
        print(
            "ERROR: --dry-run and --check cannot be combined.",
            file=sys.stderr,
        )
        return EXIT_CONFIGURATION_ERROR

    try:
        root = (
            args.root.expanduser().resolve(strict=True)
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

        return repair.run()

    except KeyboardInterrupt:
        print(
            "\nRepair operation interrupted.",
            file=sys.stderr,
        )
        return EXIT_INTERRUPTED

    except (OSError, RuntimeError, ValueError) as exc:
        print(
            f"[FATAL] {type(exc).__name__}: {exc}",
            file=sys.stderr,
        )
        return EXIT_CONFIGURATION_ERROR

    except Exception as exc:
        print(
            f"[FATAL] Unexpected {type(exc).__name__}: {exc}",
            file=sys.stderr,
        )
        return EXIT_CONFIGURATION_ERROR


# =============================================================================
# 07. PROCESS ENTRY POINT
# =============================================================================

if __name__ == "__main__":
    raise SystemExit(main())


# =============================================================================
# END OF MEDORBITS RECURSIVE CODE REPAIR ENGINE
# POLICY  : MO-CODE-REPAIR-001
# VERSION : 2.0.0
# =============================================================================
