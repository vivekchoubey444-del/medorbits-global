#!/usr/bin/env python3
# =============================================================================
# MEDORBITS GLOBAL | AUTOMATED REPOSITORY CORRECTION ENGINE
#
# File: .github/scripts/correct-repository.py
# Version: 7.0.0
# Policy: MO-REPOSITORY-CORRECTION-001
#
# Pipeline:
# DISCOVER -> SNAPSHOT -> BACKUP -> CORRECT -> VALIDATE -> REPORT
#
# Corrections:
#   - Python: Ruff safe autofixes and formatting.
#   - JavaScript/JSX: ESLint autofixes and Prettier formatting.
#   - TypeScript: ESLint autofixes and Prettier formatting.
#   - JSON/JSONC/YAML: Prettier formatting when available.
#   - Java: google-java-format when installed.
#   - package-lock.json: npm lockfile-only synchronization.
#   - Text files: line endings, trailing whitespace, final newline.
#
# Validation:
#   - JSON syntax, duplicate keys and non-standard constants.
#   - YAML syntax and duplicate explicit mapping keys.
#   - Python AST syntax.
#   - JavaScript syntax using Node.js.
#   - JSX syntax through ESLint when available.
#   - TypeScript compiler.
#   - Java compiler.
#   - Root package.json/package-lock.json consistency.
#   - Merge-conflict markers.
#   - Staged and unstaged Git whitespace errors.
#
# Safety:
#   - No shell execution.
#   - No commit, push, merge or deployment.
#   - Repository boundary and symlink checks.
#   - Backups before source edits.
#   - Secret files excluded from correction and backup.
#   - Backup failures block edits to affected files.
#   - File-size and command time limits.
#   - Atomic writes for text corrections and reports.
#   - Dry-run and check-only modes.
#   - Ruff unsafe fixes are never enabled.
#
# Runtime:
#   Python >= 3.10
#
# Exit codes:
#   0 - Success.
#   1 - Correction or validation failure.
#   2 - Configuration or execution failure.
#   130 - Interrupted.
# =============================================================================

from __future__ import annotations

import argparse
import ast
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


VERSION = "7.0.0"
POLICY = "MO-REPOSITORY-CORRECTION-001"
TOOL_NAME = "MedOrbits Automated Repository Correction Engine"

MAX_TEXT_FILE_SIZE = 5 * 1024 * 1024
MAX_COMMAND_OUTPUT = 100_000
DISCOVERY_TIMEOUT = 90
COMMAND_TIMEOUT = 1200
NODE_TIMEOUT = 120
VALIDATION_TIMEOUT = 900

BACKUP_DIRECTORY = Path(
    ".github-backups/repository-correction"
)

REPORT_DIRECTORY = Path(
    ".github/reports/repository-correction"
)

EXCLUDED_DIRECTORIES = {
    ".git",
    ".hg",
    ".svn",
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
    "target",
    "out",
    ".gradle",
    ".github-backups",
}

SECRET_FILENAMES = {
    ".env",
    ".npmrc",
    "id_rsa",
    "id_ed25519",
    "id_ecdsa",
    "credentials.json",
    "service-account.json",
    "secrets.json",
}

SECRET_SUFFIXES = {
    ".pem",
    ".p12",
    ".pfx",
    ".key",
}

PYTHON_SUFFIXES = {".py", ".pyi"}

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

JAVA_SUFFIXES = {".java"}
JSON_SUFFIXES = {".json"}
YAML_SUFFIXES = {".yml", ".yaml"}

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
    ".xml",
    ".toml",
    ".graphql",
    ".gql",
}

TEXT_SUFFIXES = (
    PYTHON_SUFFIXES
    | JAVASCRIPT_SUFFIXES
    | TYPESCRIPT_SUFFIXES
    | JAVA_SUFFIXES
    | JSON_SUFFIXES
    | YAML_SUFFIXES
    | PRETTIER_SUFFIXES
    | {
        ".txt",
        ".ini",
        ".cfg",
        ".sh",
        ".sql",
        ".properties",
        ".gradle",
        ".csv",
    }
)

SPECIAL_TEXT_FILENAMES = {
    ".gitignore",
    ".gitattributes",
    ".editorconfig",
    ".prettierrc",
    ".prettierignore",
    ".nvmrc",
    "Dockerfile",
    "Makefile",
}

CONFLICT_START = re.compile(
    rb"^\s*<<<<<<<(?:\s|$)"
)

CONFLICT_BASE = re.compile(
    rb"^\s*\|\|\|\|\|\|(?:\s|$)"
)

CONFLICT_SEPARATOR = re.compile(
    rb"^\s*=======$"
)

CONFLICT_END = re.compile(
    rb"^\s*>>>>>>>(?:\s|$)"
)


@dataclass
class CorrectionResult:
    discovered: int = 0
    checked: int = 0

    modified: list[str] = field(default_factory=list)
    created: list[str] = field(default_factory=list)
    deleted: list[str] = field(default_factory=list)
    unchanged: list[str] = field(default_factory=list)
    skipped: list[str] = field(default_factory=list)

    warnings: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)

    commands: list[dict[str, Any]] = field(default_factory=list)

    backup_directory: str | None = None
    report_json: str | None = None
    report_markdown: str | None = None

    @property
    def successful(self) -> bool:
        return not self.errors


class RepositoryCorrector:
    """Repository-wide deterministic correction and validation."""

    def __init__(
        self,
        root: Path,
        *,
        dry_run: bool = False,
        check_only: bool = False,
        strict: bool = False,
        generate_report: bool = True,
        use_eslint: bool = True,
        use_prettier: bool = True,
        use_ruff: bool = True,
        use_java: bool = True,
        use_typescript: bool = True,
        sync_lockfile: bool = True,
    ) -> None:
        if root.is_symlink():
            raise ValueError(
                "Repository root cannot be a symbolic link."
            )

        self.root = root.expanduser().resolve(strict=True)

        if not self.root.is_dir():
            raise ValueError(
                f"Repository root is not a directory: {self.root}"
            )

        self.dry_run = dry_run
        self.check_only = check_only
        self.strict = strict
        self.generate_report_enabled = generate_report

        self.use_eslint = use_eslint
        self.use_prettier = use_prettier
        self.use_ruff = use_ruff
        self.use_java = use_java
        self.use_typescript = use_typescript
        self.sync_lockfile = sync_lockfile

        self.result = CorrectionResult()

        self.files: list[Path] = []
        self.initial_hashes: dict[str, str] = {}

        self.backup_root: Path | None = None
        self.backup_failures: set[str] = set()

        self.validation_counts: dict[
            str, dict[str, int]
        ] = {}

        self.correction_blocked = False

    # -------------------------------------------------------------------------
    # Logging and result accounting
    # -------------------------------------------------------------------------

    @staticmethod
    def log(message: str) -> None:
        print(
            f"[correct-repository] {message}",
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

    def count_validation(
        self,
        category: str,
        status: str,
    ) -> None:
        if status not in {
            "passed",
            "failed",
            "skipped",
        }:
            raise ValueError(
                f"Invalid validation status: {status}"
            )

        counts = self.validation_counts.setdefault(
            category,
            {
                "passed": 0,
                "failed": 0,
                "skipped": 0,
            },
        )

        counts[status] += 1

    # -------------------------------------------------------------------------
    # Path safety
    # -------------------------------------------------------------------------

    def safe_path(
        self,
        path: Path | str,
    ) -> Path:
        candidate = Path(path)

        if not candidate.is_absolute():
            candidate = self.root / candidate

        lexical = Path(os.path.abspath(candidate))

        try:
            relative = lexical.relative_to(self.root)
        except ValueError as exc:
            raise ValueError(
                f"Path outside repository root: {path}"
            ) from exc

        current = self.root

        for component in relative.parts:
            current = current / component

            if current.is_symlink():
                raise ValueError(
                    f"Refusing symbolic-link path: {current}"
                )

        resolved = lexical.resolve(strict=False)

        try:
            resolved.relative_to(self.root)
        except ValueError as exc:
            raise ValueError(
                f"Resolved path outside repository root: {path}"
            ) from exc

        return resolved

    def is_excluded(self, path: Path) -> bool:
        try:
            relative = path.relative_to(self.root)
        except ValueError:
            return True

        if any(
            component in EXCLUDED_DIRECTORIES
            for component in relative.parts
        ):
            return True

        report_relative = REPORT_DIRECTORY

        try:
            relative.relative_to(report_relative)
            return True
        except ValueError:
            pass

        return False

    def is_secret_file(self, path: Path) -> bool:
        name = path.name.lower()

        return (
            name in SECRET_FILENAMES
            or name.startswith(".env.")
            or name.endswith(".secret")
            or path.suffix.lower() in SECRET_SUFFIXES
        )

    def is_safe_regular_file(self, path: Path) -> bool:
        try:
            safe = self.safe_path(path)

            if safe.is_symlink():
                return False

            if not safe.is_file():
                return False

            if self.is_excluded(safe):
                return False

            return True

        except (OSError, ValueError):
            return False

    def is_text_candidate(self, path: Path) -> bool:
        return (
            path.suffix.lower() in TEXT_SUFFIXES
            or path.name in SPECIAL_TEXT_FILENAMES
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
            and not self.is_excluded(path)
            and not (
                exclude_secrets
                and self.is_secret_file(path)
            )
            and self.is_safe_regular_file(path)
        ]

    # -------------------------------------------------------------------------
    # Discovery and snapshots
    # -------------------------------------------------------------------------

    def git_available(self) -> bool:
        git_directory = self.root / ".git"

        return bool(
            shutil.which("git")
            and (
                git_directory.is_dir()
                or git_directory.is_file()
            )
        )

    def discover_files(self) -> None:
        self.log("Discovering repository files.")

        paths: set[Path] = set()

        if self.git_available():
            git = shutil.which("git")

            if not git:
                self.error("Git executable disappeared.")
                return

            try:
                completed = subprocess.run(
                    [
                        git,
                        "ls-files",
                        "-co",
                        "--exclude-standard",
                        "-z",
                    ],
                    cwd=self.root,
                    capture_output=True,
                    timeout=DISCOVERY_TIMEOUT,
                    check=False,
                    shell=False,
                )

                if completed.returncode != 0:
                    message = completed.stderr.decode(
                        "utf-8",
                        "replace",
                    ).strip()

                    raise RuntimeError(
                        message or "Git discovery failed."
                    )

                for item in completed.stdout.split(b"\0"):
                    if not item:
                        continue

                    relative = item.decode(
                        "utf-8",
                        "surrogateescape",
                    )

                    try:
                        candidate = self.safe_path(
                            self.root / relative
                        )
                    except (ValueError, OSError):
                        self.result.skipped.append(relative)
                        continue

                    if (
                        candidate.is_file()
                        and not candidate.is_symlink()
                        and not self.is_excluded(candidate)
                    ):
                        paths.add(candidate)

            except (
                OSError,
                RuntimeError,
                subprocess.SubprocessError,
            ) as exc:
                self.error(
                    f"Git discovery failed: {exc}"
                )
                return

        else:
            self.warning(
                "Git metadata unavailable; using filesystem discovery."
            )

            for current, directories, filenames in os.walk(
                self.root,
                topdown=True,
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
                    candidate = current_path / filename

                    try:
                        candidate = self.safe_path(candidate)
                    except (ValueError, OSError):
                        self.result.skipped.append(
                            self.relative(
                                current_path / filename
                            )
                        )
                        continue

                    if (
                        candidate.is_file()
                        and not candidate.is_symlink()
                        and not self.is_excluded(candidate)
                    ):
                        paths.add(candidate)

        self.files = sorted(
            paths,
            key=lambda item: item.as_posix(),
        )

        self.result.discovered = len(self.files)

        self.log(
            f"Discovered {self.result.discovered} repository files."
        )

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
                self.warning(
                    f"Unable to fingerprint "
                    f"{self.relative(path)}: {exc}"
                )

    # -------------------------------------------------------------------------
    # Atomic file operations
    # -------------------------------------------------------------------------

    def atomic_write_bytes(
        self,
        path: Path,
        content: bytes,
    ) -> None:
        self.safe_path(path)

        if path.is_symlink():
            raise ValueError(
                f"Refusing to overwrite symlink: {path}"
            )

        if path.exists() and not path.is_file():
            raise ValueError(
                f"Target is not a regular file: {path}"
            )

        temporary: Path | None = None

        try:
            with tempfile.NamedTemporaryFile(
                mode="wb",
                dir=path.parent,
                prefix=f".{path.name}.",
                suffix=".tmp",
                delete=False,
            ) as handle:
                temporary = Path(handle.name)

                handle.write(content)
                handle.flush()
                os.fsync(handle.fileno())

            if path.is_symlink():
                raise ValueError(
                    f"Target became a symlink: {path}"
                )

            if path.exists():
                original_stat = path.stat()
                os.chmod(
                    temporary,
                    original_stat.st_mode,
                )

            os.replace(temporary, path)
            temporary = None

        finally:
            if temporary is not None:
                temporary.unlink(missing_ok=True)

    # -------------------------------------------------------------------------
    # Backups
    # -------------------------------------------------------------------------

    def prepare_backups(self) -> None:
        if self.dry_run or self.check_only:
            return

        timestamp = datetime.now(
            timezone.utc
        ).strftime("%Y%m%dT%H%M%SZ")

        requested = self.root / BACKUP_DIRECTORY / timestamp

        try:
            backup_root = self.safe_path(requested)

            backup_root.mkdir(
                parents=True,
                exist_ok=False,
            )

            self.backup_root = backup_root

        except (OSError, ValueError) as exc:
            self.error(
                f"Cannot create backup directory: {exc}"
            )

            for path in self.files:
                if (
                    self.is_text_candidate(path)
                    and not self.is_secret_file(path)
                ):
                    self.backup_failures.add(
                        self.relative(path)
                    )

            return

        backed_up = 0

        for path in self.files:
            relative = self.relative(path)

            if self.is_secret_file(path):
                continue

            if not self.is_text_candidate(path):
                continue

            try:
                if not self.is_safe_regular_file(path):
                    raise ValueError(
                        "File is not a safe regular file."
                    )

                if path.stat().st_size > MAX_TEXT_FILE_SIZE:
                    raise ValueError(
                        "File exceeds backup size limit."
                    )

                destination = (
                    self.backup_root
                    / path.relative_to(self.root)
                )

                self.safe_path(destination)

                destination.parent.mkdir(
                    parents=True,
                    exist_ok=True,
                )

                if destination.is_symlink():
                    raise ValueError(
                        "Backup destination is a symlink."
                    )

                shutil.copy2(path, destination)

                if (
                    self.file_hash(path)
                    != self.file_hash(destination)
                ):
                    raise ValueError(
                        "Backup hash verification failed."
                    )

                backed_up += 1

            except (OSError, ValueError) as exc:
                self.backup_failures.add(relative)

                self.warning(
                    f"Backup failed for {relative}: {exc}. "
                    "The file will not be modified."
                )

        if backed_up:
            self.result.backup_directory = self.relative(
                self.backup_root
            )

        self.log(
            f"Created and verified {backed_up} source backups."
        )

    def modifiable_files(
        self,
        files: list[Path],
    ) -> list[Path]:
        return [
            path
            for path in files
            if self.relative(path) not in self.backup_failures
            and self.is_safe_regular_file(path)
            and not self.is_secret_file(path)
        ]

    # -------------------------------------------------------------------------
    # External command execution
    # -------------------------------------------------------------------------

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
        record_output: bool = False,
    ) -> subprocess.CompletedProcess[str] | None:
        display = " ".join(command)

        self.log(f"Running: {display}")

        if self.dry_run:
            self.log("Dry-run: command not executed.")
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

            self.result.commands.append({
                "command": display,
                "exit_code": 124,
                "timeout": timeout,
            })

            return None

        except OSError as exc:
            message = (
                f"Cannot execute {display}: {exc}"
            )

            if allow_failure:
                self.warning(message)
            else:
                self.error(message)

            return None

        stdout = completed.stdout or ""
        stderr = completed.stderr or ""

        record: dict[str, Any] = {
            "command": display,
            "exit_code": completed.returncode,
        }

        if record_output:
            record["stdout"] = stdout[:MAX_COMMAND_OUTPUT]
            record["stderr"] = stderr[:MAX_COMMAND_OUTPUT]

        self.result.commands.append(record)

        if stdout.strip():
            print(
                stdout[:MAX_COMMAND_OUTPUT].rstrip()
            )

        if stderr.strip():
            print(
                stderr[:MAX_COMMAND_OUTPUT].rstrip(),
                file=sys.stderr,
            )

        if completed.returncode:
            message = (
                f"Command failed with exit code "
                f"{completed.returncode}: {display}"
            )

            if allow_failure:
                self.warning(message)
            else:
                self.error(message)

        return completed

    # -------------------------------------------------------------------------
    # Generic text corrections
    # -------------------------------------------------------------------------

    def correct_whitespace(self) -> None:
        candidates = [
            path
            for path in self.files
            if self.is_text_candidate(path)
        ]

        for path in self.modifiable_files(candidates):
            relative = self.relative(path)

            try:
                if path.stat().st_size > MAX_TEXT_FILE_SIZE:
                    self.warning(
                        f"Whitespace correction skipped for oversized file: "
                        f"{relative}"
                    )
                    continue

                original = path.read_bytes()

                if b"\0" in original:
                    continue

                bom = (
                    b"\xef\xbb\xbf"
                    if original.startswith(b"\xef\xbb\xbf")
                    else b""
                )

                text = original.decode("utf-8-sig")

                text = (
                    text.replace("\r\n", "\n")
                    .replace("\r", "\n")
                )

                text = "\n".join(
                    line.rstrip(" \t")
                    for line in text.split("\n")
                )

                text = text.rstrip("\n") + "\n"

                corrected = bom + text.encode("utf-8")

                if corrected == original:
                    continue

                if self.check_only or self.dry_run:
                    self.warning(
                        f"Whitespace correction required: {relative}"
                    )
                    continue

                self.atomic_write_bytes(
                    path,
                    corrected,
                )

            except (OSError, UnicodeError, ValueError) as exc:
                self.error(
                    f"Whitespace correction failed for "
                    f"{relative}: {exc}"
                )

    # -------------------------------------------------------------------------
    # Python corrections
    # -------------------------------------------------------------------------

    def correct_python(self) -> None:
        files = self.modifiable_files(
            self.files_with_suffixes(PYTHON_SUFFIXES)
        )

        if not files:
            return

        if not self.use_ruff:
            self.warning("Ruff correction disabled.")
            return

        ruff = self.executable("ruff")

        if not ruff:
            self.warning(
                "Ruff unavailable; Python corrections skipped."
            )
            return

        paths = [
            self.relative(path)
            for path in files
        ]

        if self.check_only:
            self.run_command([
                ruff,
                "check",
                "--output-format",
                "concise",
                *paths,
            ])

            self.run_command([
                ruff,
                "format",
                "--check",
                *paths,
            ])

        elif self.dry_run:
            self.run_command(
                [
                    ruff,
                    "check",
                    "--diff",
                    *paths,
                ],
                allow_failure=True,
            )

            self.run_command(
                [
                    ruff,
                    "format",
                    "--check",
                    *paths,
                ],
                allow_failure=True,
            )

        else:
            self.run_command(
                [
                    ruff,
                    "check",
                    "--fix",
                    *paths,
                ],
                timeout=900,
            )

            self.run_command(
                [
                    ruff,
                    "format",
                    *paths,
                ],
                timeout=900,
            )

    # -------------------------------------------------------------------------
    # JavaScript and TypeScript corrections
    # -------------------------------------------------------------------------

    def correct_eslint_files(
        self,
        suffixes: set[str],
        label: str,
    ) -> None:
        files = self.modifiable_files(
            self.files_with_suffixes(suffixes)
        )

        if not files:
            return

        if not self.use_eslint:
            self.warning(
                f"ESLint {label} corrections disabled."
            )
            return

        eslint = self.executable("eslint")

        if not eslint:
            self.warning(
                f"ESLint unavailable; {label} autofixes skipped."
            )
            return

        paths = [
            self.relative(path)
            for path in files
        ]

        if self.check_only:
            self.run_command(
                [eslint, *paths],
                timeout=900,
            )

        elif self.dry_run:
            self.warning(
                f"ESLint {label} autofix preview is not "
                "available in dry-run mode."
            )

        else:
            self.run_command(
                [
                    eslint,
                    "--fix",
                    *paths,
                ],
                timeout=900,
            )

    def correct_prettier(
        self,
        suffixes: set[str] | None = None,
    ) -> None:
        if not self.use_prettier:
            self.warning("Prettier formatting disabled.")
            return

        prettier = self.executable("prettier")

        if not prettier:
            self.warning(
                "Prettier unavailable; formatting skipped."
            )
            return

        selected = suffixes or PRETTIER_SUFFIXES

        files = self.modifiable_files([
            path
            for path in self.files
            if path.suffix.lower() in selected
            and not self.is_secret_file(path)
        ])

        paths = [
            self.relative(path)
            for path in files
        ]

        if not paths:
            return

        if self.check_only or self.dry_run:
            self.run_command(
                [
                    prettier,
                    "--check",
                    "--ignore-unknown",
                    *paths,
                ],
                timeout=1200,
                allow_failure=self.dry_run,
            )

        else:
            self.run_command(
                [
                    prettier,
                    "--write",
                    "--ignore-unknown",
                    *paths,
                ],
                timeout=1200,
            )

    # -------------------------------------------------------------------------
    # Java corrections
    # -------------------------------------------------------------------------

    def correct_java(self) -> None:
        if not self.use_java:
            return

        files = self.modifiable_files(
            self.files_with_suffixes(JAVA_SUFFIXES)
        )

        if not files:
            return

        formatter = shutil.which("google-java-format")

        if not formatter:
            self.warning(
                "google-java-format unavailable; Java formatting skipped."
            )
            return

        paths = [str(path) for path in files]

        if self.check_only or self.dry_run:
            self.run_command(
                [
                    formatter,
                    "--dry-run",
                    "--set-exit-if-changed",
                    *paths,
                ],
                timeout=900,
                allow_failure=self.dry_run,
            )

        else:
            self.run_command(
                [
                    formatter,
                    "--replace",
                    *paths,
                ],
                timeout=900,
            )

    # -------------------------------------------------------------------------
    # Package lockfile synchronization
    # -------------------------------------------------------------------------

    def correct_package_lock(self) -> None:
        if not self.sync_lockfile:
            return

        package = self.root / "package.json"
        lock = self.root / "package-lock.json"

        if not package.is_file() or package.is_symlink():
            return

        if not lock.exists():
            self.warning(
                "Root package-lock.json is missing; "
                "automatic synchronization skipped."
            )
            return

        if lock.is_symlink() or not lock.is_file():
            self.error(
                "package-lock.json is not a safe regular file."
            )
            return

        if self.relative(lock) in self.backup_failures:
            self.error(
                "package-lock.json backup failed; "
                "synchronization blocked."
            )
            return

        npm = shutil.which("npm")

        if not npm:
            self.warning(
                "npm unavailable; package-lock synchronization skipped."
            )
            return

        if self.check_only:
            self.warning(
                "Check-only mode: package-lock synchronization skipped."
            )
            return

        if self.dry_run:
            self.log(
                "Dry-run: package-lock synchronization not executed."
            )
            return

        self.run_command(
            [
                npm,
                "install",
                "--package-lock-only",
                "--ignore-scripts",
                "--no-audit",
                "--no-fund",
            ],
            timeout=1200,
        )

    # -------------------------------------------------------------------------
    # Merge conflict marker detection
    # -------------------------------------------------------------------------

    def scan_conflict_markers(self) -> list[str]:
        found: list[str] = []

        for path in self.files:
            if self.is_secret_file(path):
                continue

            try:
                if path.stat().st_size > MAX_TEXT_FILE_SIZE:
                    continue

                content = path.read_bytes()

                if b"\0" in content:
                    continue

                active = False
                start = 0
                separator = False

                for number, line in enumerate(
                    content.splitlines(),
                    1,
                ):
                    if CONFLICT_START.match(line):
                        if active:
                            found.append(
                                f"{self.relative(path)}:{number}: "
                                "nested conflict marker"
                            )
                        else:
                            active = True
                            start = number
                            separator = False

                        continue

                    if not active:
                        continue

                    if CONFLICT_BASE.match(line):
                        continue

                    if CONFLICT_SEPARATOR.match(line):
                        if separator:
                            found.append(
                                f"{self.relative(path)}:{number}: "
                                "duplicate conflict separator"
                            )

                        separator = True

                    elif CONFLICT_END.match(line):
                        detail = (
                            "unresolved conflict block"
                            if separator
                            else "conflict block missing separator"
                        )

                        found.append(
                            f"{self.relative(path)}:{start}: {detail}"
                        )

                        active = False
                        separator = False

                if active:
                    found.append(
                        f"{self.relative(path)}:{start}: "
                        "incomplete conflict block"
                    )

            except OSError as exc:
                self.warning(
                    f"Cannot inspect {self.relative(path)}: {exc}"
                )

        return found

    # -------------------------------------------------------------------------
    # JSON validation
    # -------------------------------------------------------------------------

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
            f"Non-standard JSON constant is not permitted: {value}"
        )

    def validate_json(self) -> None:
        for path in self.files_with_suffixes(JSON_SUFFIXES):
            self.result.checked += 1

            try:
                if path.stat().st_size > MAX_TEXT_FILE_SIZE:
                    self.warning(
                        f"JSON file too large: {self.relative(path)}"
                    )

                    self.count_validation("json", "skipped")
                    continue

                with path.open(
                    "r",
                    encoding="utf-8-sig",
                ) as handle:
                    json.load(
                        handle,
                        object_pairs_hook=self.reject_duplicate_json_keys,
                        parse_constant=self.reject_json_constant,
                    )

                self.count_validation("json", "passed")

            except (
                OSError,
                UnicodeError,
                json.JSONDecodeError,
                ValueError,
            ) as exc:
                self.error(
                    f"{self.relative(path)}: "
                    f"JSON validation failed: {exc}"
                )

                self.count_validation("json", "failed")

    # -------------------------------------------------------------------------
    # YAML validation
    # -------------------------------------------------------------------------

    def validate_yaml(self) -> None:
        files = self.files_with_suffixes(YAML_SUFFIXES)

        if not files:
            return

        try:
            import yaml

        except ImportError:
            self.warning(
                "PyYAML unavailable; YAML validation skipped."
            )

            self.count_validation("yaml", "skipped")
            return

        class UniqueKeyLoader(yaml.SafeLoader):
            pass

        UniqueKeyLoader.yaml_implicit_resolvers = {
            key: list(value)
            for key, value
            in yaml.SafeLoader.yaml_implicit_resolvers.items()
        }

        # YAML 1.2-style boolean handling: only true and false
        # are interpreted as booleans.
        for initial, resolvers in list(
            UniqueKeyLoader.yaml_implicit_resolvers.items()
        ):
            UniqueKeyLoader.yaml_implicit_resolvers[initial] = [
                (tag, pattern)
                for tag, pattern in resolvers
                if tag != "tag:yaml.org,2002:bool"
            ]

        UniqueKeyLoader.add_implicit_resolver(
            "tag:yaml.org,2002:bool",
            re.compile(
                r"^(?:true|false)$",
                re.IGNORECASE,
            ),
            list("tTfF"),
        )

        original_construct_mapping = (
            UniqueKeyLoader.construct_mapping
        )

        def construct_unique_mapping(
            loader: Any,
            node: Any,
            deep: bool = False,
        ) -> dict[Any, Any]:
            explicit_keys: set[Any] = set()

            for key_node, _ in node.value:
                if key_node.tag == "tag:yaml.org,2002:merge":
                    continue

                key = loader.construct_object(
                    key_node,
                    deep=deep,
                )

                try:
                    duplicate = key in explicit_keys
                    explicit_keys.add(key)

                except TypeError as exc:
                    raise yaml.constructor.ConstructorError(
                        "while constructing a mapping",
                        node.start_mark,
                        "unhashable mapping key",
                        key_node.start_mark,
                    ) from exc

                if duplicate:
                    raise yaml.constructor.ConstructorError(
                        "while constructing a mapping",
                        node.start_mark,
                        f"duplicate key {key!r}",
                        key_node.start_mark,
                    )

            return original_construct_mapping(
                loader,
                node,
                deep=deep,
            )

        UniqueKeyLoader.construct_mapping = (
            construct_unique_mapping
        )

        for path in files:
            self.result.checked += 1

            try:
                if path.stat().st_size > MAX_TEXT_FILE_SIZE:
                    self.warning(
                        f"YAML file too large: {self.relative(path)}"
                    )

                    self.count_validation("yaml", "skipped")
                    continue

                with path.open(
                    "r",
                    encoding="utf-8-sig",
                ) as handle:
                    list(
                        yaml.load_all(
                            handle,
                            Loader=UniqueKeyLoader,
                        )
                    )

                self.count_validation("yaml", "passed")

            except Exception as exc:
                mark = getattr(exc, "problem_mark", None)

                location = (
                    f":{mark.line + 1}"
                    if mark is not None
                    else ""
                )

                self.error(
                    f"{self.relative(path)}{location}: "
                    f"YAML validation failed: {exc}"
                )

                self.count_validation("yaml", "failed")

    # -------------------------------------------------------------------------
    # Python AST validation
    # -------------------------------------------------------------------------

    def validate_python(self) -> None:
        for path in self.files_with_suffixes(PYTHON_SUFFIXES):
            self.result.checked += 1

            try:
                if path.stat().st_size > MAX_TEXT_FILE_SIZE:
                    self.warning(
                        f"Python file too large: {self.relative(path)}"
                    )

                    self.count_validation("python", "skipped")
                    continue

                source = path.read_text(
                    encoding="utf-8-sig"
                )

                ast.parse(
                    source,
                    filename=self.relative(path),
                )

                self.count_validation("python", "passed")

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

                self.count_validation("python", "failed")

    # -------------------------------------------------------------------------
    # JavaScript and JSX validation
    # -------------------------------------------------------------------------

    def validate_javascript(self) -> None:
        files = self.files_with_suffixes(
            JAVASCRIPT_SUFFIXES
        )

        if not files:
            return

        node_files = [
            path
            for path in files
            if path.suffix.lower() in NODE_CHECK_SUFFIXES
        ]

        jsx_files = [
            path
            for path in files
            if path.suffix.lower() == ".jsx"
        ]

        node = shutil.which("node")

        if node_files and not node:
            self.warning(
                "Node.js unavailable; JavaScript syntax validation skipped."
            )

            self.count_validation("javascript", "skipped")

        for path in node_files:
            self.result.checked += 1

            try:
                if path.stat().st_size > MAX_TEXT_FILE_SIZE:
                    self.warning(
                        f"JavaScript file too large: {self.relative(path)}"
                    )

                    self.count_validation(
                        "javascript",
                        "skipped",
                    )
                    continue

                completed = subprocess.run(
                    [
                        node,
                        "--check",
                        str(path),
                    ],
                    cwd=self.root,
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    timeout=NODE_TIMEOUT,
                    check=False,
                    shell=False,
                )

                if completed.returncode:
                    message = (
                        completed.stderr.strip()
                        or completed.stdout.strip()
                    )

                    self.error(
                        f"{self.relative(path)}: "
                        f"{message or 'JavaScript syntax error.'}"
                    )

                    self.count_validation(
                        "javascript",
                        "failed",
                    )

                else:
                    self.count_validation(
                        "javascript",
                        "passed",
                    )

            except (
                OSError,
                subprocess.SubprocessError,
            ) as exc:
                self.error(
                    f"{self.relative(path)}: "
                    f"JavaScript validation failed: {exc}"
                )

                self.count_validation(
                    "javascript",
                    "failed",
                )

        if jsx_files:
            eslint = self.executable("eslint")

            if not eslint:
                self.warning(
                    "JSX files found but ESLint is unavailable; "
                    "JSX syntax validation skipped."
                )

                self.count_validation(
                    "javascript",
                    "skipped",
                )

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
                    self.count_validation(
                        "javascript",
                        "skipped",
                    )

                else:
                    self.count_validation(
                        "javascript",
                        "passed"
                        if completed.returncode == 0
                        else "failed",
                    )

    # -------------------------------------------------------------------------
    # TypeScript validation
    # -------------------------------------------------------------------------

    def validate_typescript(self) -> None:
        files = self.files_with_suffixes(
            TYPESCRIPT_SUFFIXES
        )

        if not files or not self.use_typescript:
            self.count_validation(
                "typescript",
                "skipped",
            )
            return

        tsc = self.executable("tsc")

        if not tsc:
            self.warning(
                "TypeScript compiler unavailable; validation skipped."
            )

            self.count_validation(
                "typescript",
                "skipped",
            )
            return

        config = self.root / "tsconfig.json"

        if config.is_symlink():
            self.error(
                "Root tsconfig.json cannot be a symlink."
            )

            self.count_validation(
                "typescript",
                "failed",
            )
            return

        if config.is_file():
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
            timeout=VALIDATION_TIMEOUT,
            allow_failure=True,
        )

        if completed is None:
            self.count_validation(
                "typescript",
                "skipped",
            )

        else:
            self.count_validation(
                "typescript",
                "passed"
                if completed.returncode == 0
                else "failed",
            )

    # -------------------------------------------------------------------------
    # Java validation
    # -------------------------------------------------------------------------

    def validate_java(self) -> None:
        files = self.files_with_suffixes(JAVA_SUFFIXES)

        if not files or not self.use_java:
            self.count_validation("java", "skipped")
            return

        javac = shutil.which("javac")

        if not javac:
            self.warning(
                "javac unavailable; Java validation skipped."
            )

            self.count_validation("java", "skipped")
            return

        oversized = [
            path
            for path in files
            if path.stat().st_size > MAX_TEXT_FILE_SIZE
        ]

        if oversized:
            self.warning(
                "Java validation skipped because at least one "
                "source file exceeds the size limit."
            )

            self.count_validation("java", "skipped")
            return

        try:
            with tempfile.TemporaryDirectory(
                prefix="medorbits-java-check-"
            ) as temporary:
                completed = self.run_command(
                    [
                        javac,
                        "-proc:none",
                        "-Xmaxerrs",
                        "1000",
                        "-d",
                        temporary,
                        *[
                            str(path)
                            for path in files
                        ],
                    ],
                    timeout=VALIDATION_TIMEOUT,
                    allow_failure=True,
                )

        except OSError as exc:
            self.error(
                f"Java validation temporary directory failed: {exc}"
            )

            self.count_validation("java", "failed")
            return

        if completed is None:
            self.count_validation("java", "skipped")

        else:
            self.count_validation(
                "java",
                "passed"
                if completed.returncode == 0
                else "failed",
            )

    # -------------------------------------------------------------------------
    # Package metadata validation
    # -------------------------------------------------------------------------

    def load_json_object(
        self,
        path: Path,
    ) -> dict[str, Any] | None:
        try:
            self.safe_path(path)

            if path.is_symlink() or not path.is_file():
                raise ValueError(
                    "Expected a regular non-symlink file."
                )

            if path.stat().st_size > MAX_TEXT_FILE_SIZE:
                raise ValueError(
                    "File exceeds validation size limit."
                )

            value = json.loads(
                path.read_text(encoding="utf-8-sig"),
                object_pairs_hook=self.reject_duplicate_json_keys,
                parse_constant=self.reject_json_constant,
            )

        except Exception as exc:
            self.error(
                f"{self.relative(path)} is invalid: {exc}"
            )
            return None

        if not isinstance(value, dict):
            self.error(
                f"{self.relative(path)} must contain a JSON object."
            )
            return None

        return value

    def validate_package_metadata(self) -> None:
        package_path = self.root / "package.json"
        lock_path = self.root / "package-lock.json"

        if not package_path.exists():
            self.count_validation("package", "skipped")
            return

        if package_path.is_symlink() or not package_path.is_file():
            self.error(
                "Root package.json is not a safe regular file."
            )

            self.count_validation("package", "failed")
            return

        errors_before = len(self.result.errors)

        package = self.load_json_object(package_path)

        if package is None:
            self.count_validation("package", "failed")
            return

        for field_name in ("name", "version"):
            value = package.get(field_name)

            if value is not None and (
                not isinstance(value, str)
                or not value.strip()
            ):
                self.error(
                    f"package.json field {field_name!r} "
                    "must be a non-empty string."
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
                self.error(
                    f"package.json field {field_name!r} "
                    "must be an object."
                )

        if not lock_path.exists():
            self.warning(
                "package-lock.json missing; "
                "lockfile consistency check skipped."
            )

        elif lock_path.is_symlink() or not lock_path.is_file():
            self.error(
                "package-lock.json must be a regular non-symlink file."
            )

        else:
            lock = self.load_json_object(lock_path)

            if lock is None:
                self.count_validation("package", "failed")
                return

            lock_version = lock.get("lockfileVersion")

            if (
                isinstance(lock_version, bool)
                or lock_version not in (1, 2, 3)
            ):
                self.error(
                    "Unsupported package-lock lockfileVersion; "
                    "expected 1, 2 or 3."
                )

            else:
                for field_name in ("name", "version"):
                    lock_value = lock.get(field_name)
                    package_value = package.get(field_name)

                    if (
                        lock_value is not None
                        and package_value is not None
                        and lock_value != package_value
                    ):
                        self.error(
                            f"package-lock {field_name} "
                            "does not match package.json."
                        )

                if lock_version in (2, 3):
                    packages = lock.get("packages")

                    root_package = (
                        packages.get("")
                        if isinstance(packages, dict)
                        else None
                    )

                    if not isinstance(root_package, dict):
                        self.error(
                            "Lockfile root package metadata is missing."
                        )

                    else:
                        for field_name in ("name", "version"):
                            lock_value = root_package.get(field_name)
                            package_value = package.get(field_name)

                            if (
                                lock_value is not None
                                and package_value is not None
                                and lock_value != package_value
                            ):
                                self.error(
                                    f"Lockfile root {field_name} mismatch."
                                )

                        for field_name in (
                            "dependencies",
                            "devDependencies",
                            "optionalDependencies",
                        ):
                            package_deps = package.get(
                                field_name,
                                {},
                            )

                            lock_deps = root_package.get(
                                field_name,
                                {},
                            )

                            if not isinstance(package_deps, dict):
                                self.error(
                                    f"package.json {field_name} "
                                    "must be an object."
                                )
                                continue

                            if not isinstance(lock_deps, dict):
                                if package_deps:
                                    self.error(
                                        f"Lockfile root {field_name} "
                                        "must be an object."
                                    )
                                continue

                            for dependency, required in package_deps.items():
                                entry = lock_deps.get(dependency)

                                if not isinstance(entry, dict):
                                    self.error(
                                        f"Lockfile missing "
                                        f"{dependency!r} in {field_name}."
                                    )

                                elif (
                                    entry.get("version") is not None
                                    and entry["version"] != required
                                ):
                                    self.error(
                                        f"Lockfile requirement mismatch "
                                        f"for {dependency!r} in {field_name}."
                                    )

        self.count_validation(
            "package",
            "failed"
            if len(self.result.errors) > errors_before
            else "passed",
        )

    # -------------------------------------------------------------------------
    # Conflict and Git whitespace validation
    # -------------------------------------------------------------------------

    def validate_conflict_markers(self) -> None:
        found = self.scan_conflict_markers()

        if found:
            for item in found:
                self.error(item)

            self.count_validation("conflicts", "failed")

        else:
            self.count_validation("conflicts", "passed")

    def validate_git_diff(self) -> None:
        if not self.git_available():
            self.warning(
                "Git whitespace validation unavailable."
            )

            self.count_validation("git", "skipped")
            return

        git = shutil.which("git")

        if not git:
            self.count_validation("git", "skipped")
            return

        failed = False
        skipped = False

        commands = [
            [git, "diff", "--check"],
            [git, "diff", "--cached", "--check"],
        ]

        for command in commands:
            completed = self.run_command(
                command,
                timeout=120,
                allow_failure=True,
            )

            if completed is None:
                skipped = True

            elif completed.returncode:
                failed = True

        if failed:
            self.error(
                "Staged or unstaged Git whitespace validation failed."
            )

            self.count_validation("git", "failed")

        elif skipped:
            self.count_validation("git", "skipped")

        else:
            self.count_validation("git", "passed")

    # -------------------------------------------------------------------------
    # Correction orchestration
    # -------------------------------------------------------------------------

    def run_corrections(self) -> None:
        self.log(
            "Scanning for merge conflicts before applying formatters."
        )

        conflicts = self.scan_conflict_markers()

        if conflicts:
            self.correction_blocked = True

            for item in conflicts:
                self.error(item)

            self.warning(
                "Automatic formatting stopped because unresolved "
                "merge conflicts exist."
            )

            return

        self.correct_whitespace()
        self.correct_python()

        self.correct_eslint_files(
            JAVASCRIPT_SUFFIXES,
            "JavaScript",
        )

        self.correct_eslint_files(
            TYPESCRIPT_SUFFIXES,
            "TypeScript",
        )

        self.correct_prettier()
        self.correct_java()
        self.correct_package_lock()

    def run_validations(self) -> None:
        self.validate_json()
        self.validate_yaml()
        self.validate_python()
        self.validate_javascript()
        self.validate_typescript()
        self.validate_java()
        self.validate_package_metadata()
        self.validate_conflict_markers()
        self.validate_git_diff()

    # -------------------------------------------------------------------------
    # Change collection
    # -------------------------------------------------------------------------

    def collect_changes(self) -> None:
        current = {
            self.relative(path): path
            for path in self.files
        }

        original_names = set(self.initial_hashes)
        current_names = set(current)

        self.result.deleted = sorted(
            original_names - current_names
        )

        self.result.created = sorted(
            current_names - original_names
        )

        modified: list[str] = []
        unchanged: list[str] = []

        for name in sorted(
            original_names & current_names
        ):
            path = current[name]

            try:
                if (
                    self.file_hash(path)
                    != self.initial_hashes[name]
                ):
                    modified.append(name)

                else:
                    unchanged.append(name)

            except OSError as exc:
                self.warning(
                    f"Unable to compare {name}: {exc}"
                )

        self.result.modified = modified
        self.result.unchanged = unchanged

    # -------------------------------------------------------------------------
    # Report generation
    # -------------------------------------------------------------------------

    def validate_report_target(
        self,
        path: Path,
    ) -> None:
        self.safe_path(path)

        if path.is_symlink():
            raise ValueError(
                f"Report target cannot be a symlink: {path}"
            )

        if path.exists() and not path.is_file():
            raise ValueError(
                f"Report target is not a regular file: {path}"
            )

    @staticmethod
    def atomic_write_text(
        path: Path,
        content: str,
    ) -> None:
        if path.is_symlink():
            raise ValueError(
                f"Refusing report symlink: {path}"
            )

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

            if path.is_symlink():
                raise ValueError(
                    f"Report target became a symlink: {path}"
                )

            os.replace(
                temporary_path,
                path,
            )

        except Exception:
            try:
                temporary_path.unlink(missing_ok=True)
            except OSError:
                pass

            raise

    def generate_report(self) -> None:
        if (
            not self.generate_report_enabled
            or self.check_only
            or self.dry_run
        ):
            return

        directory = self.root / REPORT_DIRECTORY

        json_path = (
            directory / "repository-correction.json"
        )

        markdown_path = (
            directory / "repository-correction.md"
        )

        timestamp = datetime.now(
            timezone.utc
        ).isoformat()

        strict_failure = (
            self.strict
            and bool(self.result.warnings)
        )

        status = (
            "passed"
            if self.result.successful and not strict_failure
            else "failed"
        )

        data = {
            "tool": TOOL_NAME,
            "version": VERSION,
            "policy": POLICY,
            "timestamp": timestamp,
            "repository": str(self.root),
            "status": status,
            "mode": {
                "dry_run": self.dry_run,
                "check_only": self.check_only,
                "strict": self.strict,
            },
            "summary": {
                "discovered": self.result.discovered,
                "checked": self.result.checked,
                "modified": len(self.result.modified),
                "created": len(self.result.created),
                "deleted": len(self.result.deleted),
                "unchanged": len(self.result.unchanged),
                "skipped": len(self.result.skipped),
                "warnings": len(self.result.warnings),
                "errors": len(self.result.errors),
            },
            "validation_counts": self.validation_counts,
            "backup_directory": self.result.backup_directory,
            "modified_files": self.result.modified,
            "created_files": self.result.created,
            "deleted_files": self.result.deleted,
            "unchanged_files": self.result.unchanged,
            "skipped_files": self.result.skipped,
            "warnings": self.result.warnings,
            "errors": self.result.errors,
            "commands": self.result.commands,
        }

        def render(items: list[str]) -> str:
            if not items:
                return "- None"

            return "\n".join(
                f"- `{item}`"
                for item in items
            )

        report = f"""# MedOrbits Repository Correction Report

- Version: `{VERSION}`
- Policy: `{POLICY}`
- Timestamp: `{timestamp}`
- Repository: `{self.root}`
- Status: **{status.upper()}**

## Summary

| Metric | Result |
|---|---:|
| Discovered | {self.result.discovered} |
| Checked | {self.result.checked} |
| Modified | {len(self.result.modified)} |
| Created | {len(self.result.created)} |
| Deleted | {len(self.result.deleted)} |
| Unchanged | {len(self.result.unchanged)} |
| Skipped | {len(self.result.skipped)} |
| Warnings | {len(self.result.warnings)} |
| Errors | {len(self.result.errors)} |

## Modified files

{render(self.result.modified)}

## Created files

{render(self.result.created)}

## Deleted files

{render(self.result.deleted)}

## Unchanged files

{render(self.result.unchanged)}

## Skipped files

{render(self.result.skipped)}

## Warnings

{render(self.result.warnings)}

## Errors

{render(self.result.errors)}

## Validation counts

```json
{json.dumps(self.validation_counts, indent=2)}
```

## Backup

`{self.result.backup_directory or "Not created"}`

## Commands

```json
{json.dumps(self.result.commands, indent=2, ensure_ascii=False)}
```

Formatting and syntax repair are best-effort. Review all changes and run
project tests and builds before release.
"""

        try:
            self.validate_report_target(json_path)
            self.validate_report_target(markdown_path)

            directory.mkdir(
                parents=True,
                exist_ok=True,
            )

            # Revalidate after directory creation.
            self.validate_report_target(json_path)
            self.validate_report_target(markdown_path)

            self.atomic_write_text(
                json_path,
                json.dumps(
                    data,
                    indent=2,
                    ensure_ascii=False,
                ) + "\n",
            )

            self.atomic_write_text(
                markdown_path,
                report,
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

    # -------------------------------------------------------------------------
    # Summary
    # -------------------------------------------------------------------------

    def print_summary(self) -> None:
        print("\n" + "=" * 68)
        print("MEDORBITS REPOSITORY CORRECTION SUMMARY")
        print("=" * 68)

        values = (
            ("Version", VERSION),
            ("Discovered", self.result.discovered),
            ("Checked", self.result.checked),
            ("Modified", len(self.result.modified)),
            ("Created", len(self.result.created)),
            ("Deleted", len(self.result.deleted)),
            ("Unchanged", len(self.result.unchanged)),
            ("Skipped", len(self.result.skipped)),
            ("Warnings", len(self.result.warnings)),
            ("Errors", len(self.result.errors)),
        )

        for label, value in values:
            print(f"{label:15} {value}")

        print("-" * 68)

        for category, counts in sorted(
            self.validation_counts.items()
        ):
            print(
                f"{category:15} "
                f"PASS={counts['passed']} "
                f"FAIL={counts['failed']} "
                f"SKIP={counts['skipped']}"
            )

        success = (
            self.result.successful
            and not (
                self.strict
                and self.result.warnings
            )
        )

        print("-" * 68)

        print(
            "RESULT: "
            + ("PASSED" if success else "FAILED")
        )

        print("=" * 68)

    # -------------------------------------------------------------------------
    # Main pipeline
    # -------------------------------------------------------------------------

    def run(self) -> int:
        self.log(
            f"Starting correction engine v{VERSION}."
        )

        self.log(
            f"Repository root: {self.root}"
        )

        self.discover_files()

        if self.result.errors:
            self.print_summary()
            return 2

        self.capture_initial_state()

        if not self.files:
            self.warning(
                "No repository files discovered."
            )

        if not self.check_only:
            self.prepare_backups()

            if self.result.errors:
                self.print_summary()
                return 2

            self.run_corrections()

            # Refresh discovery to include generated files and
            # reflect files removed by correction tools.
            self.discover_files()

        self.log(
            "Starting post-correction validation."
        )

        self.run_validations()
        self.collect_changes()
        self.generate_report()
        self.print_summary()

        if self.strict and self.result.warnings:
            return 1

        return (
            0
            if self.result.successful
            else 1
        )


# =============================================================================
# CLI
# =============================================================================

def discover_repository_root() -> Path:
    script = Path(__file__).resolve()

    if len(script.parents) >= 3:
        candidate = script.parents[2]

        if (
            (candidate / "package.json").is_file()
            or (candidate / ".git").exists()
        ):
            return candidate

    current = Path.cwd().resolve()

    for candidate in (current, *current.parents):
        if (
            (candidate / "package.json").is_file()
            or (candidate / ".git").exists()
        ):
            return candidate

    return current


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog="correct-repository",
        description=(
            "MedOrbits automated repository correction "
            "and validation engine."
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
        help="Preview supported corrections without modifying files.",
    )

    parser.add_argument(
        "--check",
        action="store_true",
        help="Validate without corrections or backups.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Treat warnings as a failed result.",
    )

    parser.add_argument(
        "--no-report",
        action="store_true",
        help="Disable JSON and Markdown reports.",
    )

    parser.add_argument(
        "--no-eslint",
        action="store_true",
        help="Disable ESLint autofixes.",
    )

    parser.add_argument(
        "--no-prettier",
        action="store_true",
        help="Disable Prettier formatting.",
    )

    parser.add_argument(
        "--no-ruff",
        action="store_true",
        help="Disable Ruff corrections.",
    )

    parser.add_argument(
        "--no-java",
        action="store_true",
        help="Disable Java formatting and compiler validation.",
    )

    parser.add_argument(
        "--no-typescript",
        action="store_true",
        help="Disable TypeScript compiler validation.",
    )

    parser.add_argument(
        "--no-lockfile-sync",
        action="store_true",
        help="Do not synchronize package-lock.json.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=(
            f"MedOrbits Repository Corrector {VERSION}"
        ),
    )

    args = parser.parse_args()

    if args.dry_run and args.check:
        parser.error(
            "--dry-run and --check cannot be combined."
        )

    return args


def main() -> int:
    try:
        args = parse_arguments()

        root = (
            args.root.expanduser()
            if args.root is not None
            else discover_repository_root()
        )

        corrector = RepositoryCorrector(
            root,
            dry_run=args.dry_run,
            check_only=args.check,
            strict=args.strict,
            generate_report=not args.no_report,
            use_eslint=not args.no_eslint,
            use_prettier=not args.no_prettier,
            use_ruff=not args.no_ruff,
            use_java=not args.no_java,
            use_typescript=not args.no_typescript,
            sync_lockfile=not args.no_lockfile_sync,
        )

        return corrector.run()

    except KeyboardInterrupt:
        print(
            "\nOperation cancelled.",
            file=sys.stderr,
        )
        return 130

    except (OSError, ValueError) as exc:
        print(
            f"[FATAL] {type(exc).__name__}: {exc}",
            file=sys.stderr,
        )
        return 2

    except Exception as exc:
        print(
            f"[FATAL] {type(exc).__name__}: {exc}",
            file=sys.stderr,
        )
        return 2


if __name__ == "__main__":
    raise SystemExit(main())

# =============================================================================
# END OF FILE
# =============================================================================
