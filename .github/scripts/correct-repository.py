#!/usr/bin/env python3
“””
MedOrbits - Automated Repository Correction Engine
File: .github/scripts/correct-repository.py
Version: 2.0.0

Purpose:
    Perform aggressive, best-effort repository corrections and validation.

Automatic corrections:
    - Ruff safe and unsafe Python autofixes.
    - Ruff Python formatting.
    - ESLint JavaScript autofixes.
    - Prettier formatting for supported source/configuration files.

Validation:
    - Python syntax using AST.
    - JSON syntax and duplicate keys.
    - YAML syntax and duplicate keys.
    - JavaScript syntax using Node.js.
    - package.json and package-lock.json metadata.
    - Git merge-conflict markers.
    - Git whitespace errors.

Important:
    No automated tool can guarantee correction of arbitrary syntax errors
    or reconstruct missing application logic. Unsupported errors are
    reported rather than concealed.

Requirements:
    Python 3.10+
    Node.js 22+
    Ruff (recommended)
    ESLint (optional)
    Prettier (optional)
    PyYAML (optional)

Usage:
    python .github/scripts/correct-repository.py
    python .github/scripts/correct-repository.py —root .
    python .github/scripts/correct-repository.py —dry-run
    python .github/scripts/correct-repository.py —check
    python .github/scripts/correct-repository.py —no-report
“””

from __future__ import annotations

import argparse
import ast
import hashlib
import json
import os
import shutil
import subprocess
import sys

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


VERSION = “2.0.0”

ROOT = Path(__file__).resolve().parents[2]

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

JAVASCRIPT_SUFFIXES = {
    “.js”,
    “.mjs”,
    “.cjs”,
}

JSON_SUFFIXES = {
    “.json”,
}

YAML_SUFFIXES = {
    “.yml”,
    “.yaml”,
}

PRETTIER_SUFFIXES = {
    “.js”,
    “.mjs”,
    “.cjs”,
    “.jsx”,
    “.ts”,
    “.tsx”,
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

CONFLICT_MARKERS = (
    b”<<<<<<< “,
    b”=======“,
    b”>>>>>>> “,
)

MAX_TEXT_FILE_SIZE = 5 * 1024 * 1024
COMMAND_TIMEOUT = 1200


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

    @property
    def successful(self) -> bool:
        return not self.errors


class RepositoryCorrector:
    “””Aggressive best-effort correction and validation engine.”””

    def __init__(
        self,
        root: Path,
        *,
        dry_run: bool = False,
        check_only: bool = False,
        generate_report: bool = True,
        use_eslint: bool = True,
        use_prettier: bool = True,
        use_ruff: bool = True,
    ) -> None:
        self.root = root.resolve()
        self.dry_run = dry_run
        self.check_only = check_only
        self.generate_report_enabled = generate_report
        self.use_eslint = use_eslint
        self.use_prettier = use_prettier
        self.use_ruff = use_ruff

        self.result = CorrectionResult()
        self.files: list[Path] = []
        self.initial_hashes: dict[str, str] = {}

    # ———————————————————
    # Logging and results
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

    # ———————————————————
    # Paths and file classification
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
            raise ValueError(
                f”Refusing to use symbolic link: {candidate}”
            )

        resolved = candidate.resolve()

        try:
            resolved.relative_to(self.root)
        except ValueError as error:
            raise ValueError(
                f”Path is outside repository root: {path}”
            ) from error

        return resolved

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
    # Discovery
    # ———————————————————

    def discover_files(self) -> None:
        self.log(“Discovering repository files.”)

        if not self.root.is_dir():
            self.error(
                f”Repository root does not exist: {self.root}”
            )
            return

        git = shutil.which(“git”)
        git_directory = self.root / “.git”

        if git and git_directory.exists():
            command = [
                git,
                “ls-files”,
                “-co”,
                “—exclude-standard”,
                “-z”,
            ]

            try:
                completed = subprocess.run(
                    command,
                    cwd=self.root,
                    capture_output=True,
                    timeout=60,
                    check=False,
                )

                if completed.returncode != 0:
                    message = completed.stderr.decode(
                        “utf-8”,
                        errors=“replace”,
                    )
                    raise RuntimeError(message.strip())

                paths: list[Path] = []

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
            ) as error:
                self.error(f”Git discovery failed: {error}”)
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
                    name
                    for name in directories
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
    # Change tracking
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
            except OSError as error:
                self.warning(
                    f”Unable to fingerprint {self.relative(path)}: {error}”
                )

    def collect_changes(self) -> None:
        modified: list[str] = []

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

        self.result.modified = sorted(set(modified))

    # ———————————————————
    # Executables and subprocesses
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
        dry_run_command: list[str] | None = None,
    ) -> subprocess.CompletedProcess[str] | None:
        “””Run a command and retain its output and exit status.”””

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
            )

        except subprocess.TimeoutExpired:
            self.error(f”Command timed out: {display}”)
            return None

        except OSError as error:
            self.error(f”Cannot execute {display}: {error}”)
            return None

        self.result.commands.append({
            “command”: display,
            “exit_code”: completed.returncode,
        })

        if completed.stdout.strip():
            print(completed.stdout.rstrip())

        if completed.stderr.strip():
            print(
                completed.stderr.rstrip(),
                file=sys.stderr,
            )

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

    # ———————————————————
    # Python correction
    # ———————————————————

    def correct_python(self) -> None:
        files = self.files_with_suffixes(
            PYTHON_SUFFIXES,
        )

        if not files:
            self.log(“No Python files found.”)
            return

        if not self.use_ruff:
            self.warning(“Ruff corrections disabled.”)
            return

        ruff = self.executable(“ruff”)

        if not ruff:
            self.warning(
                “Ruff is not installed. Python autofixes skipped.”
            )
            return

        paths = [
            self.relative(path)
            for path in files
        ]

        self.log(
            f”Running aggressive Ruff corrections on {len(paths)} files.”
        )

        if self.check_only:
            self.run_command(
                [
                    ruff,
                    “check”,
                    “—output-format”,
                    “concise”,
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

        if self.dry_run:
            self.run_command(
                [
                    ruff,
                    “check”,
                    “—diff”,
                    “—unsafe-fixes”,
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
                “—unsafe-fixes”,
                *paths,
            ],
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
            allow_failure=True,
        )

    # ———————————————————
    # JavaScript correction
    # ———————————————————

    def correct_javascript(self) -> None:
        files = self.files_with_suffixes(
            JAVASCRIPT_SUFFIXES,
        )

        if not files:
            self.log(“No JavaScript files found.”)
            return

        if not self.use_eslint:
            self.warning(“ESLint corrections disabled.”)
            return

        eslint = self.executable(“eslint”)

        if not eslint:
            self.warning(
                “ESLint is not installed. JavaScript autofixes skipped.”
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
                allow_failure=True,
            )
            return

        if self.dry_run:
            self.warning(
                “ESLint dry-run autofix preview is not enabled; “
                “use —check to run ESLint without modifying files.”
            )
            return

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
    # Prettier correction
    # ———————————————————

    def correct_prettier_files(self) -> None:
        if not self.use_prettier:
            self.warning(“Prettier formatting disabled.”)
            return

        prettier = self.executable(“prettier”)

        if not prettier:
            self.warning(
                “Prettier is not installed. Formatting skipped.”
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
                allow_failure=True,
            )
            return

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

    # ———————————————————
    # JSON validation
    # ———————————————————

    @staticmethod
    def reject_duplicate_json_keys(
        pairs: list[tuple[str, Any]],
    ) -> dict[str, Any]:
        output: dict[str, Any] = {}

        for key, value in pairs:
            if key in output:
                raise ValueError(
                    f”Duplicate JSON key: {key!r}”
                )

            output[key] = value

        return output

    def validate_json_file(self, path: Path) -> None:
        self.result.checked += 1

        try:
            if path.stat().st_size > MAX_TEXT_FILE_SIZE:
                self.warning(
                    f”JSON file too large to validate: {self.relative(path)}”
                )
                return

            with path.open(
                “r”,
                encoding=“utf-8-sig”,
            ) as handle:
                json.load(
                    handle,
                    object_pairs_hook=self.reject_duplicate_json_keys,
                    parse_constant=lambda value: (
                        (_ for _ in ()).throw(
                            ValueError(
                                f”Invalid JSON numeric constant: {value}”
                            )
                        )
                    ),
                )

        except Exception as error:
            self.error(
                f”{self.relative(path)}: JSON validation failed: {error}”
            )

    def validate_json(self) -> None:
        files = self.files_with_suffixes(JSON_SUFFIXES)

        for path in files:
            self.validate_json_file(path)

        self.log(
            f”JSON validation completed: {len(files)} files.”
        )

    # ———————————————————
    # YAML validation
    # ———————————————————

    def validate_yaml(self) -> None:
        files = self.files_with_suffixes(YAML_SUFFIXES)

        if not files:
            return

        try:
            import yaml
        except ImportError:
            self.warning(
                “PyYAML unavailable. YAML validation skipped. “
                “Install with: python -m pip install PyYAML”
            )
            return

        class UniqueKeyLoader(yaml.SafeLoader):
            pass

        # Preserve GitHub Actions’ “on” key as a string.
        UniqueKeyLoader.yaml_implicit_resolvers = {
            key: list(resolvers)
            for key, resolvers in yaml.SafeLoader.yaml_implicit_resolvers.items()
        }

        for initial, resolvers in list(
            UniqueKeyLoader.yaml_implicit_resolvers.items()
        ):
            UniqueKeyLoader.yaml_implicit_resolvers[initial] = [
                (tag, regexp)
                for tag, regexp in resolvers
                if tag != “tag:yaml.org,2002:bool”
            ]

        UniqueKeyLoader.add_implicit_resolver(
            “tag:yaml.org,2002:bool”,
            __import__(“re”).compile(
                r”^(?:true|false)$”,
                __import__(“re”).IGNORECASE,
            ),
            list(“tTfF”),
        )

        def construct_unique_mapping(loader, node, deep=False):
            mapping = {}

            for key_node, value_node in node.value:
                key = loader.construct_object(
                    key_node,
                    deep=deep,
                )

                try:
                    duplicate = key in mapping
                except TypeError as error:
                    raise yaml.constructor.ConstructorError(
                        “while constructing a mapping”,
                        node.start_mark,
                        “unhashable mapping key”,
                        key_node.start_mark,
                    ) from error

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
                        f”YAML file too large to validate: {self.relative(path)}”
                    )
                    continue

                with path.open(
                    “r”,
                    encoding=“utf-8-sig”,
                ) as handle:
                    list(
                        yaml.load_all(
                            handle,
                            Loader=UniqueKeyLoader,
                        )
                    )

            except Exception as error:
                mark = getattr(error, “problem_mark”, None)
                location = “”

                if mark is not None:
                    location = f”:{mark.line + 1}”

                self.error(
                    f”{self.relative(path)}{location}: “
                    f”YAML validation failed: {error}”
                )

        self.log(
            f”YAML validation completed: {len(files)} files.”
        )

    # ———————————————————
    # Python syntax validation
    # ———————————————————

    def validate_python(self) -> None:
        files = self.files_with_suffixes(
            PYTHON_SUFFIXES,
        )

        for path in files:
            self.result.checked += 1

            try:
                source = path.read_text(
                    encoding=“utf-8-sig”,
                )

                ast.parse(
                    source,
                    filename=self.relative(path),
                )

            except (
                OSError,
                UnicodeError,
                SyntaxError,
                ValueError,
            ) as error:
                self.error(
                    f”{self.relative(path)}: Python syntax error: {error}”
                )

        self.log(
            f”Python syntax validation completed: {len(files)} files.”
        )

    # ———————————————————
    # JavaScript syntax validation
    # ———————————————————

    def validate_javascript(self) -> None:
        files = self.files_with_suffixes(
            JAVASCRIPT_SUFFIXES,
        )

        node = shutil.which(“node”)

        if not node:
            if files:
                self.warning(
                    “Node.js unavailable. JavaScript syntax validation skipped.”
                )
            return

        for path in files:
            self.result.checked += 1

            try:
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

            except (
                OSError,
                subprocess.SubprocessError,
            ) as error:
                self.error(
                    f”{self.relative(path)}: “
                    f”JavaScript validation failed: {error}”
                )

        self.log(
            f”JavaScript syntax validation completed: {len(files)} files.”
        )

    # ———————————————————
    # Package metadata validation
    # ———————————————————

    def validate_package_metadata(self) -> None:
        package_path = self.root / “package.json”
        lock_path = self.root / “package-lock.json”

        if package_path.is_symlink():
            self.error(“package.json must not be a symbolic link.”)
            return

        if not package_path.is_file():
            self.error(“Root package.json is missing.”)
            return

        try:
            package = json.loads(
                package_path.read_text(encoding=“utf-8-sig”),
                object_pairs_hook=self.reject_duplicate_json_keys,
            )
        except Exception as error:
            self.error(f”package.json is invalid: {error}”)
            return

        if not isinstance(package, dict):
            self.error(“package.json must contain a JSON object.”)
            return

        if not isinstance(package.get(“name”), str) or not package[“name”].strip():
            self.error(“package.json must define a non-empty string name.”)

        if not isinstance(package.get(“version”), str) or not package[“version”].strip():
            self.error(“package.json must define a non-empty string version.”)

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
            self.warning(“Root package-lock.json is missing.”)
            return

        if lock_path.is_symlink():
            self.error(“package-lock.json must not be a symbolic link.”)
            return

        try:
            lock = json.loads(
                lock_path.read_text(encoding=“utf-8-sig”),
                object_pairs_hook=self.reject_duplicate_json_keys,
            )
        except Exception as error:
            self.error(f”package-lock.json is invalid: {error}”)
            return

        if not isinstance(lock, dict):
            self.error(“package-lock.json must contain a JSON object.”)
            return

        lock_version = lock.get(“lockfileVersion”)

        if lock_version not in (1, 2, 3):
            self.error(
                “Unsupported package-lock version. Expected 1, 2, or 3.”
            )

        if lock.get(“name”) and lock[“name”] != package.get(“name”):
            self.error(“package-lock name does not match package.json.”)

        if (
            lock.get(“version”)
            and lock[“version”] != package.get(“version”)
        ):
            self.error(“package-lock version does not match package.json.”)

        packages = lock.get(“packages”)

        if lock_version in (2, 3):
            if not isinstance(packages, dict):
                self.error(
                    “package-lock.json must contain a packages object.”
                )
            else:
                root_package = packages.get(“”)

                if not isinstance(root_package, dict):
                    self.error(
                        “package-lock.json is missing root package metadata.”
                    )
                else:
                    if (
                        root_package.get(“name”)
                        and root_package[“name”] != package.get(“name”)
                    ):
                        self.error(“Lockfile root package name mismatch.”)

                    if (
                        root_package.get(“version”)
                        and root_package[“version”] != package.get(“version”)
                    ):
                        self.error(“Lockfile root package version mismatch.”)

        self.log(“Package metadata validation completed.”)

    # ———————————————————
    # Merge conflict marker validation
    # ———————————————————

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
                            “Possible unresolved Git merge-conflict marker.”
                        )

            except OSError as error:
                self.warning(
                    f”Cannot inspect {self.relative(path)}: {error}”
                )

    # ———————————————————
    # Git whitespace validation
    # ———————————————————

    def validate_git_diff(self) -> None:
        git = shutil.which(“git”)

        if not git or not (self.root / “.git”).exists():
            self.warning(“Git diff validation unavailable.”)
            return

        self.run_command(
            [
                git,
                “diff”,
                “—check”,
            ],
            timeout=120,
            allow_failure=True,
        )

    # ———————————————————
    # Report generation
    # ———————————————————

    def generate_report(self) -> None:
        if not self.generate_report_enabled or self.check_only:
            return

        if self.dry_run:
            self.log(“Dry-run: correction report not written.”)
            return

        report_path = (
            self.root
            / “.github”
            / “reports”
            / “repository-correction.md”
        )

        def render(items: list[str]) -> str:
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

## Unchanged files

{render(self.result.unchanged)}

## Skipped files

{render(self.result.skipped)}

## Warnings

{render(self.result.warnings)}

## Errors

{render(self.result.errors)}

## Executed commands

{render([item[“command”] + “ (exit “ + str(item[“exit_code”]) + “)” for item in self.result.commands])}

## Correction policy

- Ruff unsafe autofixes are enabled during correction mode.
- ESLint autofixes are enabled when ESLint is installed.
- Prettier formatting is enabled when Prettier is installed.
- Validation failures remain visible and blocking.
- No automatic commit, push, merge, or deployment is performed.

## Review

Automated correction is best-effort. Review changes and run the project’s
tests, type checks, security checks, and application build before release.
“””

        try:
            report_path.parent.mkdir(
                parents=True,
                exist_ok=True,
            )

            report_path.write_text(
                report,
                encoding=“utf-8”,
            )

            self.log(
                f”Correction report written: {self.relative(report_path)}”
            )

        except OSError as error:
            self.error(
                f”Unable to generate correction report: {error}”
            )

    # ———————————————————
    # Summary
    # ———————————————————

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

        if self.result.successful:
            print(“RESULT: PASSED”)
        else:
            print(“RESULT: FAILED”)

        print(“=“ * 68)

    # ———————————————————
    # Pipeline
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

        self.capture_initial_state()

        if not self.files:
            self.warning(“No repository files discovered.”)

        self.log(“Starting correction pipeline.”)

        if not self.check_only:
            self.correct_python()
            self.correct_javascript()
            self.correct_prettier_files()

            # Refresh discovery after formatters have changed files.
            self.discover_files()

        self.validate_json()
        self.validate_yaml()
        self.validate_javascript()
        self.validate_python()
        self.validate_package_metadata()
        self.validate_conflict_markers()
        self.validate_git_diff()

        self.collect_changes()
        self.generate_report()
        self.print_summary()

        if not self.result.successful:
            self.log(
                “Unresolved errors remain. Review the reported diagnostics.”
            )
            return 1

        self.log(“Repository correction pipeline completed.”)
        return 0


# -————————————————————
# Root discovery
# -————————————————————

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


# -————————————————————
# CLI
# -————————————————————

def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            “MedOrbits aggressive automated repository correction “
            “and validation engine.”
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
        help=“Preview formatter checks without modifying files.”,
    )

    parser.add_argument(
        “—check”,
        action=“store_true”,
        help=“Run validation only; do not apply corrections.”,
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

    except Exception as error:
        print(
            f”[FATAL] Repository correction failed: “
            f”{type(error).__name__}: {error}”,
            file=sys.stderr,
        )
        return 1


if __name__ == “__main__”:
    raise SystemExit(main())
