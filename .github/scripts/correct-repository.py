#!/usr/bin/env python3
# ============================================================
# MedOrbits — Automated Repository Correction Engine
# File: .github/scripts/correct-repository.py
# Version: 3.0.0
#
# Pipeline:
#   DISCOVER → BACKUP → CORRECT → VALIDATE → REPORT
#
# Automatic corrections:
#   - Ruff safe and unsafe Python autofixes
#   - Ruff Python formatting
#   - ESLint JavaScript autofixes
#   - Prettier formatting
#   - JSON and YAML formatting through Prettier
#
# Validation:
#   - JSON syntax and duplicate keys
#   - YAML syntax and duplicate keys
#   - Python AST syntax
#   - JavaScript syntax using Node.js
#   - TypeScript validation using tsc
#   - Java validation using javac
#   - Package and lockfile metadata
#   - Merge-conflict markers
#   - Git whitespace errors
#
# No automatic commit, push, merge or deployment.
# ============================================================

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

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


VERSION = “3.0.0”

EXCLUDED_DIRECTORIES = {
    “.git”, “.venv”, “venv”, “node_modules”,
    “__pycache__”, “.pytest_cache”, “.mypy_cache”,
    “.ruff_cache”, “.next”, “.nuxt”, “.turbo”,
    “.cache”, “coverage”, “dist”, “build”,
    “vendor”, “.idea”, “.vscode”, “.terraform”,
    “target”, “out”, “.gradle”,
    “.github-backups”,
}

SECRET_FILENAMES = {
    “.env”, “id_rsa”, “id_ed25519”, “id_ecdsa”,
    “credentials.json”, “service-account.json”,
}

SECRET_SUFFIXES = {“.pem”, “.p12”, “.pfx”, “.key”}

PYTHON_SUFFIXES = {“.py”, “.pyi”}

JAVASCRIPT_SUFFIXES = {“.js”, “.mjs”, “.cjs”, “.jsx”}

TYPESCRIPT_SUFFIXES = {“.ts”, “.tsx”, “.mts”, “.cts”}

JAVA_SUFFIXES = {“.java”}

JSON_SUFFIXES = {“.json”}

YAML_SUFFIXES = {“.yml”, “.yaml”}

PRETTIER_SUFFIXES = {
    “.js”, “.mjs”, “.cjs”, “.jsx”,
    “.ts”, “.tsx”, “.mts”, “.cts”,
    “.json”, “.jsonc”, “.yml”, “.yaml”,
    “.css”, “.scss”, “.html”, “.md”, “.mdx”,
}

TEXT_SUFFIXES = (
    PYTHON_SUFFIXES
    | JAVASCRIPT_SUFFIXES
    | TYPESCRIPT_SUFFIXES
    | JAVA_SUFFIXES
    | JSON_SUFFIXES
    | YAML_SUFFIXES
    | PRETTIER_SUFFIXES
    | {“.txt”, “.xml”, “.toml”, “.ini”, “.cfg”, “.sh”, “.sql”}
)

CONFLICT_MARKERS = (
    b”<<<<<<< “,
    b”=======“,
    b”>>>>>>> “,
)

MAX_TEXT_FILE_SIZE = 5 * 1024 * 1024
COMMAND_TIMEOUT = 1200

BACKUP_DIRECTORY = Path(“.github-backups/repository-correction”)


@dataclass
class CorrectionResult:
    discovered: int = 0
    checked: int = 0
    modified: list[str] = field(default_factory=list)
    unchanged: list[str] = field(default_factory=list)
    skipped: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)
    commands: list[dict[str, Any]] = field(default_factory=list)
    validation: dict[str, dict[str, int]] = field(default_factory=dict)
    backup_directory: str | None = None

    @property
    def successful(self) -> bool:
        return not self.errors


class RepositoryCorrector:
    “””Automated repository correction and validation engine.”””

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
    ) -> None:
        self.root = root.resolve()
        self.dry_run = dry_run
        self.check_only = check_only
        self.strict = strict
        self.generate_report_enabled = generate_report

        self.use_eslint = use_eslint
        self.use_prettier = use_prettier
        self.use_ruff = use_ruff
        self.use_java = use_java
        self.use_typescript = use_typescript

        self.result = CorrectionResult()
        self.files: list[Path] = []
        self.initial_hashes: dict[str, str] = {}
        self.backup_root: Path | None = None
        self.validation_counts: dict[str, dict[str, int]] = {}

    # ———————————————————
    # Logging
    # ———————————————————

    @staticmethod
    def log(message: str) -> None:
        print(f”[correct-repository] {message}”, flush=True)

    def warning(self, message: str) -> None:
        self.result.warnings.append(message)
        print(f”[WARNING] {message}”, flush=True)

    def error(self, message: str) -> None:
        self.result.errors.append(message)
        print(f”[ERROR] {message}”, file=sys.stderr, flush=True)

    def relative(self, path: Path) -> str:
        try:
            return path.relative_to(self.root).as_posix()
        except ValueError:
            return str(path)

    def count_validation(self, category: str, result: str) -> None:
        counts = self.validation_counts.setdefault(
            category,
            {“passed”: 0, “failed”: 0, “skipped”: 0},
        )
        counts[result] += 1

    # ———————————————————
    # Path safety
    # ———————————————————

    def is_secret_file(self, path: Path) -> bool:
        name = path.name.lower()

        if name in SECRET_FILENAMES:
            return True

        if name.startswith(“.env.”):
            return True

        return path.suffix.lower() in SECRET_SUFFIXES

    def is_excluded(self, path: Path) -> bool:
        try:
            relative = path.relative_to(self.root)
        except ValueError:
            return True

        return any(
            part in EXCLUDED_DIRECTORIES
            for part in relative.parts
        )

    def safe_path(self, path: Path | str) -> Path:
        candidate = Path(path)

        if not candidate.is_absolute():
            candidate = self.root / candidate

        if candidate.is_symlink():
            raise ValueError(f”Refusing symbolic link: {candidate}”)

        resolved = candidate.resolve()

        try:
            resolved.relative_to(self.root)
        except ValueError as exc:
            raise ValueError(
                f”Path outside repository root: {path}”
            ) from exc

        return resolved

    def files_with_suffixes(
        self,
        suffixes: set[str],
        *,
        exclude_secrets: bool = True,
    ) -> list[Path]:
        return [
            path for path in self.files
            if path.suffix.lower() in suffixes
            and not self.is_excluded(path)
            and not (
                exclude_secrets and self.is_secret_file(path)
            )
        ]

    # ———————————————————
    # Discovery
    # ———————————————————

    def discover_files(self) -> None:
        self.log(“Discovering repository files.”)

        if not self.root.is_dir():
            self.error(f”Repository root does not exist: {self.root}”)
            return

        git = shutil.which(“git”)
        git_directory = self.root / “.git”

        if git and git_directory.exists():
            try:
                completed = subprocess.run(
                    [
                        git,
                        “ls-files”,
                        “-co”,
                        “—exclude-standard”,
                        “-z”,
                    ],
                    cwd=self.root,
                    capture_output=True,
                    timeout=60,
                    check=False,
                )

                if completed.returncode != 0:
                    raise RuntimeError(
                        completed.stderr.decode(
                            “utf-8”,
                            errors=“replace”,
                        )
                    )

                paths = []

                for item in completed.stdout.split(b”\0”):
                    if not item:
                        continue

                    relative = item.decode(
                        “utf-8”,
                        errors=“surrogateescape”,
                    )

                    candidate = self.root / relative

                    if candidate.is_symlink():
                        self.result.skipped.append(relative)
                        continue

                    try:
                        resolved = self.safe_path(candidate)
                    except (ValueError, OSError):
                        self.result.skipped.append(relative)
                        continue

                    if (
                        resolved.is_file()
                        and not self.is_excluded(resolved)
                    ):
                        paths.append(resolved)

                self.files = sorted(set(paths))

            except (
                OSError,
                RuntimeError,
                subprocess.SubprocessError,
            ) as exc:
                self.error(f”Git discovery failed: {exc}”)
                return

        else:
            self.warning(
                “Git metadata unavailable; using filesystem discovery.”
            )

            paths = []

            for current, directories, filenames in os.walk(
                self.root,
                followlinks=False,
            ):
                current_path = Path(current)

                directories[:] = [
                    name for name in directories
                    if name not in EXCLUDED_DIRECTORIES
                    and not (current_path / name).is_symlink()
                ]

                for filename in filenames:
                    candidate = current_path / filename

                    if candidate.is_symlink():
                        continue

                    if candidate.is_file():
                        paths.append(candidate.resolve())

            self.files = sorted(set(paths))

        self.result.discovered = len(self.files)
        self.log(f”Discovered {len(self.files)} files.”)

    # ———————————————————
    # Hashes and backups
    # ———————————————————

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
        self.initial_hashes = {}

        for path in self.files:
            try:
                self.initial_hashes[self.relative(path)] = (
                    self.file_hash(path)
                )
            except OSError as exc:
                self.warning(
                    f”Unable to fingerprint {self.relative(path)}: {exc}”
                )

    def prepare_backups(self) -> None:
        if self.dry_run or self.check_only:
            return

        timestamp = datetime.now(
            timezone.utc
        ).strftime(“%Y%m%dT%H%M%SZ”)

        self.backup_root = (
            self.root / BACKUP_DIRECTORY / timestamp
        )

        count = 0

        for path in self.files:
            if self.is_secret_file(path):
                continue

            if path.suffix.lower() not in TEXT_SUFFIXES:
                continue

            try:
                if path.stat().st_size > MAX_TEXT_FILE_SIZE:
                    continue

                destination = (
                    self.backup_root / path.relative_to(self.root)
                )

                destination.parent.mkdir(
                    parents=True,
                    exist_ok=True,
                )

                shutil.copy2(path, destination)
                count += 1

            except OSError as exc:
                self.warning(
                    f”Backup failed for {self.relative(path)}: {exc}”
                )

        if count:
            self.result.backup_directory = self.relative(
                self.backup_root
            )

        self.log(f”Created {count} source backups.”)

    def collect_changes(self) -> None:
        modified = []
        unchanged = []

        for path in self.files:
            relative = self.relative(path)

            if not path.exists() or path.is_symlink():
                continue

            previous = self.initial_hashes.get(relative)

            if previous is None:
                continue

            try:
                current = self.file_hash(path)
            except OSError:
                continue

            if current != previous:
                modified.append(relative)
            else:
                unchanged.append(relative)

        self.result.modified = sorted(set(modified))
        self.result.unchanged = sorted(set(unchanged))

    # ———————————————————
    # Executables and commands
    # ———————————————————

    def executable(self, name: str) -> str | None:
        local = self.root / “node_modules” / “.bin” / name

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
            self.error(f”Command timed out: {display}”)
            return None

        except OSError as exc:
            self.error(f”Cannot execute {display}: {exc}”)
            return None

        self.result.commands.append({
            “command”: display,
            “exit_code”: completed.returncode,
        })

        if completed.stdout.strip():
            print(completed.stdout.rstrip())

        if completed.stderr.strip():
            print(completed.stderr.rstrip(), file=sys.stderr)

        if completed.returncode != 0:
            message = (
                f”Command failed with exit code “
                f”{completed.returncode}: {display}”
            )

            if allow_failure:
                self.warning(message)
            else:
                self.error(message)

        return completed

    # ========================================================
    # CORRECTION
    # ========================================================

    def correct_python(self) -> None:
        files = self.files_with_suffixes(PYTHON_SUFFIXES)

        if not files:
            return

        if not self.use_ruff:
            self.warning(“Ruff correction disabled.”)
            return

        ruff = self.executable(“ruff”)

        if not ruff:
            self.warning(“Ruff unavailable; Python corrections skipped.”)
            return

        paths = [self.relative(path) for path in files]

        if self.check_only:
            self.run_command(
                [ruff, “check”, “—output-format”, “concise”, *paths],
                allow_failure=True,
            )
            self.run_command(
                [ruff, “format”, “—check”, *paths],
                allow_failure=True,
            )
            return

        if self.dry_run:
            self.run_command(
                [ruff, “check”, “—diff”, “—unsafe-fixes”, *paths],
                allow_failure=True,
            )
            self.run_command(
                [ruff, “format”, “—check”, *paths],
                allow_failure=True,
            )
            return

        self.run_command(
            [
                ruff, “check”, “—fix”, “—unsafe-fixes”, *paths
            ],
            timeout=900,
            allow_failure=True,
        )

        self.run_command(
            [ruff, “format”, *paths],
            timeout=900,
            allow_failure=True,
        )

    def correct_javascript(self) -> None:
        files = self.files_with_suffixes(JAVASCRIPT_SUFFIXES)

        if not files:
            return

        if not self.use_eslint:
            self.warning(“ESLint correction disabled.”)
            return

        eslint = self.executable(“eslint”)

        if not eslint:
            self.warning(“ESLint unavailable; autofixes skipped.”)
            return

        paths = [self.relative(path) for path in files]

        if self.check_only:
            self.run_command(
                [eslint, *paths],
                timeout=900,
                allow_failure=True,
            )
        elif self.dry_run:
            self.warning(
                “ESLint autofix preview skipped in dry-run mode.”
            )
        else:
            self.run_command(
                [eslint, “—fix”, *paths],
                timeout=900,
                allow_failure=True,
            )

    def correct_prettier_files(self) -> None:
        if not self.use_prettier:
            self.warning(“Prettier formatting disabled.”)
            return

        prettier = self.executable(“prettier”)

        if not prettier:
            self.warning(“Prettier unavailable; formatting skipped.”)
            return

        files = [
            path for path in self.files
            if path.suffix.lower() in PRETTIER_SUFFIXES
            and not self.is_secret_file(path)
        ]

        paths = [self.relative(path) for path in files]

        if not paths:
            return

        if self.check_only or self.dry_run:
            self.run_command(
                [
                    prettier,
                    “—check”,
                    “—ignore-unknown”,
                    *paths,
                ],
                timeout=1200,
                allow_failure=True,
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
                allow_failure=True,
            )

    # ========================================================
    # JSON VALIDATION
    # ========================================================

    @staticmethod
    def reject_duplicate_json_keys(
        pairs: list[tuple[str, Any]],
    ) -> dict[str, Any]:
        result = {}

        for key, value in pairs:
            if key in result:
                raise ValueError(f”Duplicate JSON key: {key!r}”)
            result[key] = value

        return result

    @staticmethod
    def reject_json_constant(value: str) -> None:
        raise ValueError(f”Invalid JSON constant: {value}”)

    def validate_json_file(self, path: Path) -> bool:
        self.result.checked += 1

        try:
            if path.stat().st_size > MAX_TEXT_FILE_SIZE:
                self.warning(
                    f”JSON file too large: {self.relative(path)}”
                )
                self.count_validation(“json”, “skipped”)
                return True

            with path.open(“r”, encoding=“utf-8-sig”) as handle:
                json.load(
                    handle,
                    object_pairs_hook=self.reject_duplicate_json_keys,
                    parse_constant=self.reject_json_constant,
                )

            self.count_validation(“json”, “passed”)
            return True

        except Exception as exc:
            self.error(
                f”{self.relative(path)}: JSON validation failed: {exc}”
            )
            self.count_validation(“json”, “failed”)
            return False

    def validate_json(self) -> None:
        files = self.files_with_suffixes(JSON_SUFFIXES)

        for path in files:
            self.validate_json_file(path)

        self.log(f”JSON validation completed: {len(files)} files.”)

    # ========================================================
    # YAML VALIDATION
    # ========================================================

    def validate_yaml(self) -> None:
        files = self.files_with_suffixes(YAML_SUFFIXES)

        if not files:
            return

        try:
            import yaml
        except ImportError:
            self.warning(
                “PyYAML unavailable. Install with “
                “python -m pip install PyYAML.”
            )
            self.count_validation(“yaml”, “skipped”)
            return

        class UniqueKeyLoader(yaml.SafeLoader):
            pass

        UniqueKeyLoader.yaml_implicit_resolvers = {
            key: list(resolvers)
            for key, resolvers
            in yaml.SafeLoader.yaml_implicit_resolvers.items()
        }

        for initial, resolvers in list(
            UniqueKeyLoader.yaml_implicit_resolvers.items()
        ):
            UniqueKeyLoader.yaml_implicit_resolvers[initial] = [
                (tag, pattern)
                for tag, pattern in resolvers
                if tag != “tag:yaml.org,2002:bool”
            ]

        UniqueKeyLoader.add_implicit_resolver(
            “tag:yaml.org,2002:bool”,
            re.compile(r”^(?:true|false)$”, re.IGNORECASE),
            list(“tTfF”),
        )

        def construct_unique_mapping(loader, node, deep=False):
            mapping = {}

            for key_node, value_node in node.value:
                key = loader.construct_object(key_node, deep=deep)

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
            construct_unique_mapping,
        )

        for path in files:
            self.result.checked += 1

            try:
                if path.stat().st_size > MAX_TEXT_FILE_SIZE:
                    self.warning(
                        f”YAML file too large: {self.relative(path)}”
                    )
                    self.count_validation(“yaml”, “skipped”)
                    continue

                with path.open(“r”, encoding=“utf-8-sig”) as handle:
                    list(yaml.load_all(
                        handle,
                        Loader=UniqueKeyLoader,
                    ))

                self.count_validation(“yaml”, “passed”)

            except Exception as exc:
                mark = getattr(exc, “problem_mark”, None)
                location = (
                    f”:{mark.line + 1}”
                    if mark is not None else “”
                )

                self.error(
                    f”{self.relative(path)}{location}: “
                    f”YAML validation failed: {exc}”
                )
                self.count_validation(“yaml”, “failed”)

        self.log(f”YAML validation completed: {len(files)} files.”)

    # ========================================================
    # PYTHON SYNTAX
    # ========================================================

    def validate_python(self) -> None:
        files = self.files_with_suffixes(PYTHON_SUFFIXES)

        for path in files:
            self.result.checked += 1

            try:
                source = path.read_text(encoding=“utf-8-sig”)

                ast.parse(
                    source,
                    filename=self.relative(path),
                )

                self.count_validation(“python”, “passed”)

            except (
                OSError,
                UnicodeError,
                SyntaxError,
                ValueError,
            ) as exc:
                self.error(
                    f”{self.relative(path)}: Python syntax error: {exc}”
                )
                self.count_validation(“python”, “failed”)

        self.log(
            f”Python AST validation completed: {len(files)} files.”
        )

    # ========================================================
    # JAVASCRIPT SYNTAX
    # ========================================================

    def validate_javascript(self) -> None:
        files = self.files_with_suffixes(JAVASCRIPT_SUFFIXES)
        node = shutil.which(“node”)

        if not node:
            if files:
                self.warning(“Node.js unavailable.”)
            self.count_validation(“javascript”, “skipped”)
            return

        for path in files:
            self.result.checked += 1

            try:
                completed = subprocess.run(
                    [node, “—check”, str(path)],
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
                    message = (
                        completed.stderr.strip()
                        or completed.stdout.strip()
                        or “JavaScript syntax error.”
                    )

                    self.error(
                        f”{self.relative(path)}: {message}”
                    )
                    self.count_validation(“javascript”, “failed”)
                else:
                    self.count_validation(“javascript”, “passed”)

            except (
                OSError,
                subprocess.SubprocessError,
            ) as exc:
                self.error(
                    f”{self.relative(path)}: JavaScript validation failed: {exc}”
                )
                self.count_validation(“javascript”, “failed”)

        self.log(
            f”Node.js syntax validation completed: {len(files)} files.”
        )

    # ========================================================
    # TYPESCRIPT
    # ========================================================

    def validate_typescript(self) -> None:
        files = self.files_with_suffixes(TYPESCRIPT_SUFFIXES)

        if not files or not self.use_typescript:
            self.count_validation(“typescript”, “skipped”)
            return

        tsc = self.executable(“tsc”)

        if not tsc:
            self.warning(“TypeScript compiler unavailable.”)
            self.count_validation(“typescript”, “skipped”)
            return

        config = self.root / “tsconfig.json”

        if config.is_file():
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
                *[self.relative(path) for path in files],
            ]

        completed = self.run_command(
            command,
            timeout=900,
            allow_failure=True,
        )

        if completed is None:
            self.count_validation(“typescript”, “skipped”)
        elif completed.returncode == 0:
            self.count_validation(“typescript”, “passed”)
        else:
            self.count_validation(“typescript”, “failed”)
            self.error(“TypeScript validation failed.”)

    # ========================================================
    # JAVA
    # ========================================================

    def validate_java(self) -> None:
        files = self.files_with_suffixes(JAVA_SUFFIXES)

        if not files or not self.use_java:
            self.count_validation(“java”, “skipped”)
            return

        javac = shutil.which(“javac”)

        if not javac:
            self.warning(“javac unavailable.”)
            self.count_validation(“java”, “skipped”)
            return

        with tempfile.TemporaryDirectory(
            prefix=“medorbits-java-check-“
        ) as temporary:
            command = [
                javac,
                “-proc:none”,
                “-Xmaxerrs”,
                “1000”,
                “-d”,
                temporary,
                *[str(path) for path in files],
            ]

            completed = self.run_command(
                command,
                timeout=900,
                allow_failure=True,
            )

        if completed is None:
            self.count_validation(“java”, “skipped”)
        elif completed.returncode == 0:
            self.count_validation(“java”, “passed”)
        else:
            self.count_validation(“java”, “failed”)
            self.error(
                “Java compilation validation failed. “
                “Review syntax, imports, types and classpath.”
            )

    # ========================================================
    # PACKAGE AND LOCKFILE
    # ========================================================

    def validate_package_metadata(self) -> None:
        package_path = self.root / “package.json”
        lock_path = self.root / “package-lock.json”

        if not package_path.is_file():
            self.error(“Root package.json is missing.”)
            return

        try:
            package = json.loads(
                package_path.read_text(encoding=“utf-8-sig”),
                object_pairs_hook=self.reject_duplicate_json_keys,
                parse_constant=self.reject_json_constant,
            )
        except Exception as exc:
            self.error(f”package.json is invalid: {exc}”)
            return

        if not isinstance(package, dict):
            self.error(“package.json must contain a JSON object.”)
            return

        if (
            not isinstance(package.get(“name”), str)
            or not package[“name”].strip()
        ):
            self.error(“package.json requires a package name.”)

        if (
            not isinstance(package.get(“version”), str)
            or not package[“version”].strip()
        ):
            self.error(“package.json requires a version.”)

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
                self.error(
                    f”package.json field {field_name!r} must be an object.”
                )

        if not lock_path.exists():
            self.warning(
                “package-lock.json is missing; lockfile validation skipped.”
            )
            return

        if lock_path.is_symlink():
            self.error(“package-lock.json must not be a symbolic link.”)
            return

        try:
            lock = json.loads(
                lock_path.read_text(encoding=“utf-8-sig”),
                object_pairs_hook=self.reject_duplicate_json_keys,
                parse_constant=self.reject_json_constant,
            )
        except Exception as exc:
            self.error(f”package-lock.json is invalid: {exc}”)
            return

        if not isinstance(lock, dict):
            self.error(“package-lock.json must contain a JSON object.”)
            return

        lock_version = lock.get(“lockfileVersion”)

        if lock_version not in (1, 2, 3):
            self.error(
                “Unsupported lockfileVersion. Expected 1, 2 or 3.”
            )

        for field_name in (“name”, “version”):
            if (
                lock.get(field_name)
                and lock[field_name] != package.get(field_name)
            ):
                self.error(
                    f”package-lock {field_name} does not match package.json.”
                )

        if lock_version in (2, 3):
            packages = lock.get(“packages”)

            if not isinstance(packages, dict):
                self.error(“package-lock requires a packages object.”)
                return

            root_package = packages.get(“”)

            if not isinstance(root_package, dict):
                self.error(“Lockfile root package metadata is missing.”)
                return

            for field_name in (“name”, “version”):
                if (
                    root_package.get(field_name)
                    and root_package[field_name] != package.get(field_name)
                ):
                    self.error(
                        f”Lockfile root {field_name} mismatch.”
                    )

        self.log(“Package metadata validation completed.”)

    # ========================================================
    # CONFLICT MARKERS
    # ========================================================

    def validate_conflict_markers(self) -> None:
        for path in self.files:
            if self.is_secret_file(path):
                continue

            try:
                if path.stat().st_size > MAX_TEXT_FILE_SIZE:
                    continue

                content = path.read_bytes()

                if b”\0” in content:
                    continue

                for line_number, line in enumerate(
                    content.splitlines(),
                    start=1,
                ):
                    if any(
                        line.startswith(marker)
                        for marker in CONFLICT_MARKERS
                    ):
                        self.error(
                            f”{self.relative(path)}:{line_number}: “
                            “Possible unresolved merge-conflict marker.”
                        )

            except OSError as exc:
                self.warning(
                    f”Cannot inspect {self.relative(path)}: {exc}”
                )

    # ========================================================
    # GIT WHITESPACE
    # ========================================================

    def validate_git_diff(self) -> None:
        git = shutil.which(“git”)

        if not git or not (self.root / “.git”).exists():
            self.warning(“Git diff validation unavailable.”)
            return

        completed = self.run_command(
            [git, “diff”, “—check”],
            timeout=120,
            allow_failure=True,
        )

        if completed is not None and completed.returncode != 0:
            self.error(“Git whitespace validation failed.”)

    # ========================================================
    # REPORT
    # ========================================================

    def generate_report(self) -> None:
        if not self.generate_report_enabled or self.check_only:
            return

        if self.dry_run:
            self.log(“Dry-run: report not written.”)
            return

        report_directory = self.root / REPORT_DIRECTORY

        report_json = report_directory / “repository-correction.json”
        report_markdown = report_directory / “repository-correction.md”

        timestamp = datetime.now(timezone.utc).isoformat()

        data = {
            “version”: VERSION,
            “timestamp”: timestamp,
            “repository”: str(self.root),
            “status”: “passed” if self.result.successful else “failed”,
            “summary”: {
                “discovered”: self.result.discovered,
                “checked”: self.result.checked,
                “modified”: len(self.result.modified),
                “unchanged”: len(self.result.unchanged),
                “skipped”: len(self.result.skipped),
                “warnings”: len(self.result.warnings),
                “errors”: len(self.result.errors),
            },
            “validation”: self.validation_counts,
            “backup_directory”: self.result.backup_directory,
            “modified_files”: self.result.modified,
            “unchanged_files”: self.result.unchanged,
            “skipped_files”: self.result.skipped,
            “warnings”: self.result.warnings,
            “errors”: self.result.errors,
            “commands”: self.result.commands,
        }

        try:
            report_directory.mkdir(
                parents=True,
                exist_ok=True,
            )

            report_json.write_text(
                json.dumps(data, indent=2) + “\n”,
                encoding=“utf-8”,
            )

            def render(items: list[str]) -> str:
                return (
                    “\n”.join(f”- `{item}`” for item in items)
                    if items else “- None”
                )

            report = f”””# MedOrbits Repository Correction Report

## Execution

- Version: `{VERSION}`
- Timestamp: `{timestamp}`
- Repository: `{self.root}`
- Status: **{data[“status”].upper()}**

## Summary

| Metric | Result |
|—|—:|
| Discovered | {self.result.discovered} |
| Checked | {self.result.checked} |
| Modified | {len(self.result.modified)} |
| Unchanged | {len(self.result.unchanged)} |
| Skipped | {len(self.result.skipped)} |
| Warnings | {len(self.result.warnings)} |
| Errors | {len(self.result.errors)} |

## Validation

```json
{json.dumps(self.validation_counts, indent=2)}
```

## Modified files

{render(self.result.modified)}

## Unchanged files

{render(self.result.unchanged)}

## Skipped files

{render(self.result.skipped)}

## Warnings

{render(self.result.warnings)}

## Errors

{render(self.result.errors)}

## Backup

`{self.result.backup_directory or “Not created”}`

## Commands

```json
{json.dumps(self.result.commands, indent=2)}
```

Automated correction is best-effort. Review modifications and run the
application tests, security checks and production build before release.
“””

            report_markdown.write_text(
                report,
                encoding=“utf-8”,
            )

            self.log(
                f”JSON report: {self.relative(report_json)}”
            )
            self.log(
                f”Markdown report: {self.relative(report_markdown)}”
            )

        except OSError as exc:
            self.error(f”Report generation failed: {exc}”)

    # ========================================================
    # SUMMARY
    # ========================================================

    def print_summary(self) -> None:
        print(“\n” + “=“ * 68)
        print(“MEDORBITS REPOSITORY CORRECTION SUMMARY”)
        print(“=“ * 68)

        print(f”Version:       {VERSION}”)
        print(f”Discovered:    {self.result.discovered}”)
        print(f”Checked:       {self.result.checked}”)
        print(f”Modified:      {len(self.result.modified)}”)
        print(f”Unchanged:     {len(self.result.unchanged)}”)
        print(f”Skipped:       {len(self.result.skipped)}”)
        print(f”Warnings:      {len(self.result.warnings)}”)
        print(f”Errors:        {len(self.result.errors)}”)

        print(“-“ * 68)

        for category, counts in self.validation_counts.items():
            print(
                f”{category:15} “
                f”PASS={counts[‘passed’]} “
                f”FAIL={counts[‘failed’]} “
                f”SKIP={counts[‘skipped’]}”
            )

        print(“-“ * 68)
        print(
            “RESULT: “
            + (“PASSED” if self.result.successful else “FAILED”)
        )
        print(“=“ * 68)

    # ========================================================
    # PIPELINE
    # ========================================================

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

        self.capture_initial_state()

        if not self.files:
            self.warning(“No repository files discovered.”)

        if not self.check_only:
            self.prepare_backups()

            self.log(“Starting correction pipeline.”)

            self.correct_python()
            self.correct_javascript()
            self.correct_prettier_files()

            # Rediscover files after formatters.
            self.discover_files()

        self.log(“Starting full validation pipeline.”)

        self.run_validations()

        self.collect_changes()

        self.generate_report()
        self.print_summary()

        if self.strict and self.result.warnings:
            self.log(“Strict mode: warnings cause a failed result.”)
            return 1

        if not self.result.successful:
            self.log(“Unresolved errors remain.”)
            return 1

        self.log(“Repository correction completed.”)
        return 0


# ============================================================
# ROOT DISCOVERY
# ============================================================

def discover_repository_root() -> Path:
    script = Path(__file__).resolve()

    if len(script.parents) >= 3:
        candidate = script.parents[2]

        if (
            (candidate / “package.json”).is_file()
            or (candidate / “.git”).exists()
        ):
            return candidate

    current = Path.cwd().resolve()

    for candidate in (current, *current.parents):
        if (
            (candidate / “package.json”).is_file()
            or (candidate / “.git”).exists()
        ):
            return candidate

    return current


# ============================================================
# CLI
# ============================================================

def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            “MedOrbits automated repository correction “
            “and validation engine.”
        )
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=None,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
    )

    parser.add_argument(
        “—check”,
        action=“store_true”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
    )

    parser.add_argument(
        “—no-report”,
        action=“store_true”,
    )

    parser.add_argument(
        “—no-eslint”,
        action=“store_true”,
    )

    parser.add_argument(
        “—no-prettier”,
        action=“store_true”,
    )

    parser.add_argument(
        “—no-ruff”,
        action=“store_true”,
    )

    parser.add_argument(
        “—no-java”,
        action=“store_true”,
    )

    parser.add_argument(
        “—no-typescript”,
        action=“store_true”,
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
            “ERROR: —dry-run and —check cannot be combined.”,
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
        strict=args.strict,
        generate_report=not args.no_report,
        use_eslint=not args.no_eslint,
        use_prettier=not args.no_prettier,
        use_ruff=not args.no_ruff,
        use_java=not args.no_java,
        use_typescript=not args.no_typescript,
    )

    try:
        return corrector.run()

    except KeyboardInterrupt:
        print(“\nOperation cancelled.”, file=sys.stderr)
        return 130

    except Exception as exc:
        print(
            f”[FATAL] {type(exc).__name__}: {exc}”,
            file=sys.stderr,
        )
        return 2


if __name__ == “__main__”:
    raise SystemExit(main())
