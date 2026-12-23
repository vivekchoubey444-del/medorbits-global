#!/usr/bin/env python3
# =============================================================================
# MEDORBITS GLOBAL | UNIVERSAL PACKAGE AND LOCKFILE GENERATOR
#
# File: .github/scripts/generate-lockfiles.py
# Version: 5.0.0
# Policy: MO-DEPENDENCY-LOCK-001
#
# Supported ecosystems:
#   JavaScript : npm, pnpm, Yarn, Bun
#   Python     : uv, Poetry, pip-tools, Pipenv
#   Rust       : Cargo
#   PHP        : Composer
#   Ruby       : Bundler
#   Go         : Go modules
#   .NET       : NuGet
#
# Features:
#   - Recursive manifest discovery.
#   - Native package manager lockfile generation.
#   - Automatic package manager detection.
#   - Configurable parallel execution.
#   - Per-directory operation serialization.
#   - Configurable command timeout; zero means unlimited.
#   - JSON and CSV reports.
#   - SHA-256 lockfile integrity reporting.
#   - Repair-only execution mode.
#   - Optional Git commit and push.
#   - Targeted Git staging of generated lockfiles.
#   - Atomic report writes.
#   - Symlink-aware repository and report path validation.
#   - No artificial manifest-count or lockfile-size limits.
#
# Runtime:
#   Python >= 3.11
#
# Exit codes:
#   0 - Successful execution, or non-strict execution with failures.
#   1 - Strict mode detected package operation failures.
#   2 - Configuration, report, or execution error.
#   130 - Interrupted.
# =============================================================================

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time

from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


VERSION = "5.0.0"
TOOL_NAME = "MedOrbits Universal Lockfile Generator"
POLICY = "MO-DEPENDENCY-LOCK-001"

IGNORED_DIRS = {
    ".git",
    ".hg",
    ".svn",
    "node_modules",
    "vendor",
    ".venv",
    "venv",
    "__pycache__",
    "dist",
    "build",
    "target",
    "coverage",
    ".next",
    ".nuxt",
    ".turbo",
    ".cache",
    ".npm",
    ".pnpm-store",
    ".yarn",
    ".tox",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".gradle",
    "bin",
    "obj",
    ".bundle",
    "Pods",
}

JAVASCRIPT_MANAGERS = {"npm", "pnpm", "yarn", "bun"}

MANAGERS = {
    "npm": "npm",
    "pnpm": "pnpm",
    "yarn": "yarn",
    "bun": "bun",
    "uv": "uv",
    "poetry": "poetry",
    "pip-tools": "pip-compile",
    "pipenv": "pipenv",
    "cargo": "cargo",
    "composer": "composer",
    "bundler": "bundle",
    "go": "go",
    "dotnet": "dotnet",
}

EXPECTED_LOCKFILES = {
    "npm": ("package-lock.json",),
    "pnpm": ("pnpm-lock.yaml",),
    "yarn": ("yarn.lock",),
    "bun": ("bun.lock", "bun.lockb"),
    "uv": ("uv.lock",),
    "poetry": ("poetry.lock",),
    "pip-tools": ("requirements.txt",),
    "pipenv": ("Pipfile.lock",),
    "cargo": ("Cargo.lock",),
    "composer": ("composer.lock",),
    "bundler": ("Gemfile.lock",),
    "go": ("go.sum",),
    "dotnet": ("packages.lock.json",),
}

MANIFEST_NAMES = {
    "package.json",
    "pyproject.toml",
    "requirements.in",
    "Pipfile",
    "Cargo.toml",
    "composer.json",
    "Gemfile",
    "go.mod",
}

PROJECT_SUFFIXES = (".csproj", ".fsproj", ".vbproj")

PRINT_LOCK = threading.Lock()
DIRECTORY_LOCKS: dict[str, threading.Lock] = {}
DIRECTORY_LOCKS_GUARD = threading.Lock()


class GeneratorError(Exception):
    """Raised when generation cannot safely continue."""


def log(message: str) -> None:
    with PRINT_LOCK:
        print(message, flush=True)


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def elapsed(start: float) -> float:
    return round(time.monotonic() - start, 3)


def find_executable(name: str) -> str | None:
    return shutil.which(name)


def is_within(path: Path, parent: Path) -> bool:
    try:
        path.relative_to(parent)
        return True
    except ValueError:
        return False


def validate_root(path: Path) -> Path:
    expanded = path.expanduser()

    if expanded.is_symlink():
        raise GeneratorError("Repository root cannot be a symlink.")

    try:
        root = expanded.resolve(strict=True)
    except OSError as exc:
        raise GeneratorError(
            f"Cannot resolve repository root: {exc}"
        ) from exc

    if not root.is_dir():
        raise GeneratorError(f"Not a directory: {root}")

    return root


def validate_regular_file(path: Path, description: str) -> None:
    try:
        metadata = path.lstat()
    except OSError as exc:
        raise GeneratorError(
            f"Cannot inspect {description} {path}: {exc}"
        ) from exc

    if path.is_symlink():
        raise GeneratorError(
            f"{description} cannot be a symlink: {path}"
        )

    if not path.is_file():
        raise GeneratorError(
            f"{description} is not a regular file: {path}"
        )

    if not metadata:
        raise GeneratorError(f"Invalid file metadata: {path}")


def validate_repository_file(root: Path, path: Path) -> Path:
    try:
        resolved = path.resolve(strict=True)
    except OSError as exc:
        raise GeneratorError(
            f"Cannot resolve repository file {path}: {exc}"
        ) from exc

    if not is_within(resolved, root):
        raise GeneratorError(
            f"Repository file escapes repository root: {path}"
        )

    validate_regular_file(path, "Repository file")
    return resolved


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open("rb") as handle:
        for chunk in iter(
            lambda: handle.read(1024 * 1024),
            b"",
        ):
            digest.update(chunk)

    return digest.hexdigest()


def run_command(
    command: list[str],
    cwd: Path,
    timeout: int = 0,
    environment: dict[str, str] | None = None,
) -> dict[str, Any]:
    started = time.monotonic()

    try:
        completed = subprocess.run(
            command,
            cwd=cwd,
            env=environment,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout if timeout > 0 else None,
            check=False,
            shell=False,
        )

        return {
            "return_code": completed.returncode,
            "output": completed.stdout or "",
            "duration": elapsed(started),
        }

    except subprocess.TimeoutExpired as exc:
        output = exc.stdout or ""

        if isinstance(output, bytes):
            output = output.decode("utf-8", errors="replace")

        return {
            "return_code": 124,
            "output": f"Command timed out.\n{output}",
            "duration": elapsed(started),
        }

    except OSError as exc:
        return {
            "return_code": 1,
            "output": str(exc),
            "duration": elapsed(started),
        }


def load_json(path: Path) -> dict[str, Any]:
    validate_regular_file(path, "JSON manifest")

    try:
        with path.open(
            "r",
            encoding="utf-8-sig",
        ) as handle:
            data = json.load(handle)

    except (OSError, UnicodeError, json.JSONDecodeError) as exc:
        raise GeneratorError(
            f"Cannot read JSON manifest {path}: {exc}"
        ) from exc

    if not isinstance(data, dict):
        raise GeneratorError(
            f"Expected a JSON object in {path}"
        )

    return data


def discover_manifests(root: Path) -> list[Path]:
    discovered: list[Path] = []

    for current, directories, filenames in os.walk(
        root,
        topdown=True,
        followlinks=False,
    ):
        current_path = Path(current)

        directories[:] = sorted(
            name
            for name in directories
            if name not in IGNORED_DIRS
            and not (current_path / name).is_symlink()
        )

        for filename in filenames:
            if (
                filename not in MANIFEST_NAMES
                and not filename.endswith(PROJECT_SUFFIXES)
            ):
                continue

            path = current_path / filename

            if path.is_symlink():
                continue

            try:
                if not path.is_file():
                    continue

                resolved = path.resolve(strict=True)

                if not is_within(resolved, root):
                    continue

            except OSError:
                continue

            discovered.append(path)

    return sorted(
        discovered,
        key=lambda item: item.relative_to(root).as_posix(),
    )


def parse_package_manager_field(value: Any) -> str | None:
    if not isinstance(value, str):
        return None

    value = value.strip()

    if not value:
        return None

    manager = value.split("@", 1)[0].lower()

    if manager in JAVASCRIPT_MANAGERS:
        return manager

    raise GeneratorError(
        f"Unsupported packageManager declaration: {value}"
    )


def detect_javascript_manager(directory: Path) -> str:
    manifest = load_json(directory / "package.json")

    package_manager = parse_package_manager_field(
        manifest.get("packageManager")
    )

    if package_manager:
        return package_manager

    indicators = [
        ("pnpm-lock.yaml", "pnpm"),
        ("yarn.lock", "yarn"),
        ("bun.lock", "bun"),
        ("bun.lockb", "bun"),
        ("package-lock.json", "npm"),
    ]

    detected = [
        manager
        for filename, manager in indicators
        if (directory / filename).is_file()
    ]

    unique = sorted(set(detected))

    if len(unique) > 1:
        raise GeneratorError(
            "Multiple JavaScript lockfile types found. "
            "Set packageManager in package.json to select one."
        )

    return unique[0] if unique else "npm"


def detect_python_manager(manifest: Path) -> str:
    directory = manifest.parent

    try:
        import tomllib

        validate_regular_file(manifest, "Python manifest")

        with manifest.open("rb") as handle:
            data = tomllib.load(handle)

    except (OSError, ValueError) as exc:
        raise GeneratorError(
            f"Cannot parse Python project manifest {manifest}: {exc}"
        ) from exc

    tool = data.get("tool", {})

    if not isinstance(tool, dict):
        tool = {}

    poetry_configured = isinstance(tool.get("poetry"), dict)
    uv_configured = isinstance(tool.get("uv"), dict)

    if poetry_configured and uv_configured:
        raise GeneratorError(
            "Both Poetry and uv configuration were found. "
            "Use an existing lockfile or remove the ambiguity."
        )

    if poetry_configured:
        return "poetry"

    if uv_configured:
        return "uv"

    if (directory / "poetry.lock").is_file():
        return "poetry"

    if (directory / "uv.lock").is_file():
        return "uv"

    return "uv"


def detect_manager(manifest: Path) -> str:
    name = manifest.name

    if name == "package.json":
        return detect_javascript_manager(manifest.parent)

    if name == "pyproject.toml":
        return detect_python_manager(manifest)

    if name == "requirements.in":
        return "pip-tools"

    if name == "Pipfile":
        return "pipenv"

    if name == "Cargo.toml":
        return "cargo"

    if name == "composer.json":
        return "composer"

    if name == "Gemfile":
        return "bundler"

    if name == "go.mod":
        return "go"

    if name.endswith(PROJECT_SUFFIXES):
        return "dotnet"

    raise GeneratorError(f"Unsupported manifest: {manifest}")


def get_command(
    manager: str,
    directory: Path,
    manifest: Path,
) -> list[str]:
    executable = MANAGERS.get(manager)

    if not executable:
        raise GeneratorError(
            f"Unknown package manager: {manager}"
        )

    tool = find_executable(executable)

    if not tool:
        raise GeneratorError(
            f"Required package manager not installed: {executable}"
        )

    commands = {
        "npm": [
            tool,
            "install",
            "--package-lock-only",
            "--ignore-scripts",
            "--no-audit",
            "--no-fund",
        ],
        "pnpm": [
            tool,
            "install",
            "--lockfile-only",
            "--ignore-scripts",
        ],
        "yarn": [
            tool,
            "install",
            "--mode=skip-builds",
        ],
        "bun": [
            tool,
            "install",
            "--lockfile-only",
            "--ignore-scripts",
        ],
        "uv": [
            tool,
            "lock",
        ],
        "poetry": [
            tool,
            "lock",
        ],
        "pip-tools": [
            tool,
            str(manifest),
            "--output-file",
            str(directory / "requirements.txt"),
        ],
        "pipenv": [
            tool,
            "lock",
        ],
        "cargo": [
            tool,
            "generate-lockfile",
        ],
        "composer": [
            tool,
            "update",
            "--lock",
            "--no-install",
            "--no-scripts",
            "--no-interaction",
        ],
        "bundler": [
            tool,
            "lock",
        ],
        "go": [
            tool,
            "mod",
            "tidy",
        ],
        "dotnet": [
            tool,
            "restore",
            str(manifest),
            "--use-lock-file",
        ],
    }

    return commands[manager]


def expected_lockfiles(
    manager: str,
    directory: Path,
) -> list[Path]:
    names = EXPECTED_LOCKFILES.get(manager)

    if names is None:
        raise GeneratorError(
            f"No expected lockfile definition for {manager}"
        )

    return [directory / name for name in names]


def validate_generated_files(
    manager: str,
    files: list[Path],
) -> dict[str, Any]:
    existing: list[Path] = []

    for path in files:
        if not path.exists() and not path.is_symlink():
            continue

        validate_regular_file(path, "Generated lockfile")
        existing.append(path)

    if not existing:
        raise GeneratorError(
            f"{manager} did not generate its expected lockfile."
        )

    details = []

    for path in existing:
        metadata = path.stat()

        details.append({
            "file": path.name,
            "size": metadata.st_size,
            "sha256": sha256_file(path),
        })

    return {
        "lockfiles": details,
        "lockfile_count": len(details),
        "total_size": sum(
            item["size"] for item in details
        ),
    }


def get_directory_lock(directory: Path) -> threading.Lock:
    key = str(directory.resolve())

    with DIRECTORY_LOCKS_GUARD:
        lock = DIRECTORY_LOCKS.get(key)

        if lock is None:
            lock = threading.Lock()
            DIRECTORY_LOCKS[key] = lock

        return lock


def process_manifest(
    root: Path,
    manifest: Path,
    timeout: int,
) -> dict[str, Any]:
    started = time.monotonic()

    result: dict[str, Any] = {
        "manifest": manifest.relative_to(root).as_posix(),
        "manager": None,
        "status": "FAILED",
        "return_code": None,
        "lockfiles": [],
        "lockfile_count": 0,
        "total_size": 0,
        "duration_seconds": 0,
        "message": "",
        "output": "",
    }

    try:
        validate_repository_file(root, manifest)

        directory = manifest.parent
        lock = get_directory_lock(directory)

        with lock:
            manager = detect_manager(manifest)
            result["manager"] = manager

            command = get_command(
                manager,
                directory,
                manifest,
            )

            environment = os.environ.copy()

            environment.update({
                "CI": "true",
                "NPM_CONFIG_IGNORE_SCRIPTS": "true",
                "NPM_CONFIG_AUDIT": "false",
                "NPM_CONFIG_FUND": "false",
                "PIP_DISABLE_PIP_VERSION_CHECK": "1",
                "PIP_NO_INPUT": "1",
                "COMPOSER_NO_INTERACTION": "1",
                "GIT_TERMINAL_PROMPT": "0",
            })

            log(
                f"[RUN] {manager}: "
                f"{result['manifest']}"
            )

            execution = run_command(
                command,
                directory,
                timeout,
                environment,
            )

            result["return_code"] = execution["return_code"]
            result["output"] = execution["output"][-20000:]

            if execution["return_code"] != 0:
                result["message"] = (
                    "Package manager exited unsuccessfully."
                )
                return result

            details = validate_generated_files(
                manager,
                expected_lockfiles(manager, directory),
            )

            result.update(details)
            result["status"] = "SUCCESS"
            result["message"] = (
                "Lockfiles generated and validated successfully."
            )

    except Exception as exc:
        result["message"] = (
            f"{type(exc).__name__}: {exc}"
        )

    finally:
        result["duration_seconds"] = elapsed(started)

    return result


def validate_report_directory(
    root: Path,
    directory: Path,
) -> Path:
    expanded = directory.expanduser()

    if not expanded.is_absolute():
        expanded = root / expanded

    normalized = Path(os.path.abspath(expanded))

    if not is_within(normalized, root):
        raise GeneratorError(
            "Report directory must be inside the repository root."
        )

    current = root

    try:
        relative = normalized.relative_to(root)
    except ValueError as exc:
        raise GeneratorError(
            "Invalid report directory."
        ) from exc

    for component in relative.parts:
        current = current / component

        if current.is_symlink():
            raise GeneratorError(
                f"Report directory cannot contain symlink components: {current}"
            )

        if current.exists() and not current.is_dir():
            raise GeneratorError(
                f"Report path component is not a directory: {current}"
            )

    normalized.mkdir(parents=True, exist_ok=True)

    resolved = normalized.resolve(strict=True)

    if not is_within(resolved, root):
        raise GeneratorError(
            "Resolved report directory escapes repository root."
        )

    return resolved


def atomic_write(
    target: Path,
    writer,
) -> Path:
    if target.is_symlink():
        raise GeneratorError(
            f"Report target cannot be a symlink: {target}"
        )

    temporary: Path | None = None

    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            newline="",
            dir=target.parent,
            prefix=f".{target.name}.",
            suffix=".tmp",
            delete=False,
        ) as handle:
            temporary = Path(handle.name)

            writer(handle)

            handle.flush()
            os.fsync(handle.fileno())

        if target.is_symlink():
            raise GeneratorError(
                f"Report target became a symlink: {target}"
            )

        os.replace(temporary, target)
        temporary = None

        return target

    finally:
        if temporary is not None:
            try:
                temporary.unlink(missing_ok=True)
            except OSError:
                pass


def write_json_report(
    directory: Path,
    report: dict[str, Any],
) -> Path:
    target = directory / "generate-lockfiles-report.json"

    def writer(handle) -> None:
        json.dump(
            report,
            handle,
            indent=2,
            ensure_ascii=False,
        )
        handle.write("\n")

    return atomic_write(target, writer)


def write_csv_report(
    directory: Path,
    results: list[dict[str, Any]],
) -> Path:
    target = directory / "generate-lockfiles-report.csv"

    fields = [
        "manifest",
        "manager",
        "status",
        "return_code",
        "lockfile_count",
        "total_size",
        "duration_seconds",
        "message",
    ]

    def writer(handle) -> None:
        output = csv.DictWriter(
            handle,
            fieldnames=fields,
            extrasaction="ignore",
        )

        output.writeheader()
        output.writerows(results)

    return atomic_write(target, writer)


def git_execute(
    git: str,
    root: Path,
    arguments: list[str],
) -> dict[str, Any]:
    return run_command(
        [git, *arguments],
        root,
        timeout=120,
    )


def git_publish(
    root: Path,
    generated_paths: list[str],
    remote: str,
    branch: str | None,
    commit_message: str,
    push: bool,
) -> dict[str, Any]:
    git = find_executable("git")

    if not git:
        raise GeneratorError("Git is not installed.")

    if not generated_paths:
        return {
            "status": "UNCHANGED",
            "commit": None,
            "push": "NOT_REQUIRED",
            "message": "No generated lockfile paths to publish.",
        }

    repository_check = git_execute(
        git,
        root,
        ["rev-parse", "--show-toplevel"],
    )

    if repository_check["return_code"] != 0:
        raise GeneratorError(
            "Repository is not a valid Git working tree: "
            + repository_check["output"]
        )

    git_root = Path(
        repository_check["output"].strip()
    ).resolve()

    if git_root != root:
        raise GeneratorError(
            "Git repository root does not match the selected root."
        )

    staged_check = git_execute(
        git,
        root,
        ["diff", "--cached", "--quiet"],
    )

    if staged_check["return_code"] == 1:
        raise GeneratorError(
            "Git index already contains staged changes. "
            "Commit or unstage them before publishing."
        )

    if staged_check["return_code"] != 0:
        raise GeneratorError(
            "Cannot inspect Git index: "
            + staged_check["output"]
        )

    status = git_execute(
        git,
        root,
        ["status", "--short"],
    )

    if status["return_code"] != 0:
        raise GeneratorError(status["output"])

    if not status["output"].strip():
        return {
            "status": "UNCHANGED",
            "commit": None,
            "push": "NOT_REQUIRED",
            "message": "Working tree has no changes.",
        }

    unique_paths = sorted(set(generated_paths))

    for relative in unique_paths:
        candidate = root / relative

        if candidate.is_symlink():
            raise GeneratorError(
                f"Refusing to stage symlink: {relative}"
            )

        if not candidate.is_file():
            raise GeneratorError(
                f"Generated lockfile is missing: {relative}"
            )

    added = git_execute(
        git,
        root,
        ["add", "--", *unique_paths],
    )

    if added["return_code"] != 0:
        raise GeneratorError(
            "Git staging failed: " + added["output"]
        )

    staged = git_execute(
        git,
        root,
        ["diff", "--cached", "--quiet"],
    )

    if staged["return_code"] == 0:
        return {
            "status": "UNCHANGED",
            "commit": None,
            "push": "NOT_REQUIRED",
            "message": "No lockfile changes were staged.",
        }

    if staged["return_code"] != 1:
        raise GeneratorError(
            "Cannot inspect staged changes: "
            + staged["output"]
        )

    committed = git_execute(
        git,
        root,
        [
            "commit",
            "-m",
            commit_message,
        ],
    )

    if committed["return_code"] != 0:
        raise GeneratorError(
            "Git commit failed: " + committed["output"]
        )

    revision = git_execute(
        git,
        root,
        ["rev-parse", "HEAD"],
    )

    if revision["return_code"] != 0:
        raise GeneratorError(revision["output"])

    result: dict[str, Any] = {
        "status": "COMMITTED",
        "commit": revision["output"].strip(),
        "push": "NOT_REQUESTED",
    }

    if push:
        if not remote.strip():
            raise GeneratorError(
                "Git remote cannot be empty."
            )

        if not branch:
            current = git_execute(
                git,
                root,
                ["branch", "--show-current"],
            )

            if current["return_code"] != 0:
                raise GeneratorError(current["output"])

            branch = current["output"].strip()

        if not branch:
            raise GeneratorError(
                "Cannot determine Git branch. Use --branch."
            )

        pushed = git_execute(
            git,
            root,
            [
                "push",
                remote,
                f"HEAD:refs/heads/{branch}",
            ],
        )

        if pushed["return_code"] != 0:
            raise GeneratorError(
                "Git push failed: " + pushed["output"]
            )

        result.update({
            "push": "SUCCESS",
            "branch": branch,
            "remote": remote,
        })

    return result


def build_generated_paths(
    results: list[dict[str, Any]],
) -> list[str]:
    paths: list[str] = []

    for result in results:
        if result["status"] != "SUCCESS":
            continue

        manifest = Path(result["manifest"])
        directory = manifest.parent

        for lockfile in result["lockfiles"]:
            paths.append(
                (directory / lockfile["file"]).as_posix()
            )

    return sorted(set(paths))


def print_summary(
    summary: dict[str, Any],
) -> None:
    print("\n" + "=" * 78)
    print("GENERATION SUMMARY")
    print("=" * 78)
    print(
        f"Manifests processed : {summary['total_manifests']}"
    )
    print(f"Successful          : {summary['successful']}")
    print(f"Failed              : {summary['failed']}")
    print(
        f"Generated lockfiles : {summary['generated_lockfiles']}"
    )
    print(
        f"Total lockfile size : {summary['total_lockfile_size']} bytes"
    )
    print(
        f"Duration            : {summary['duration_seconds']} seconds"
    )
    print(f"Final status        : {summary['status']}")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog="generate-lockfiles",
        description=TOOL_NAME,
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        "--root",
        type=Path,
        default=Path.cwd(),
        help="Repository root.",
    )

    parser.add_argument(
        "--workers",
        type=int,
        default=2,
        help="Number of concurrent package operations.",
    )

    parser.add_argument(
        "--timeout",
        type=int,
        default=0,
        help="Command timeout in seconds. Zero means unlimited.",
    )

    parser.add_argument(
        "--output-dir",
        type=Path,
        default=None,
        help="Report directory, relative to repository root.",
    )

    parser.add_argument(
        "--no-report",
        action="store_true",
        help="Disable JSON and CSV reports.",
    )

    parser.add_argument(
        "--json-only",
        action="store_true",
        help="Write only the JSON report.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Return non-zero if any package operation fails.",
    )

    parser.add_argument(
        "--repair-only",
        action="store_true",
        help="Generate lockfiles only. Skip reports and Git publishing.",
    )

    parser.add_argument(
        "--push",
        action="store_true",
        help="Commit generated lockfiles and push to Git remote.",
    )

    parser.add_argument(
        "--commit",
        action="store_true",
        help="Commit generated lockfiles without pushing.",
    )

    parser.add_argument(
        "--remote",
        default="origin",
        help="Git remote used for pushing.",
    )

    parser.add_argument(
        "--branch",
        default=None,
        help="Target Git branch. Defaults to current branch.",
    )

    parser.add_argument(
        "--commit-message",
        default="chore(dependencies): generate package lockfiles",
        help="Git commit message.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"{TOOL_NAME} {VERSION}",
    )

    args = parser.parse_args()

    if args.workers < 1:
        parser.error("--workers must be at least 1.")

    if args.timeout < 0:
        parser.error("--timeout cannot be negative.")

    if args.no_report and args.json_only:
        parser.error(
            "--no-report and --json-only cannot be combined."
        )

    if args.push and args.commit:
        parser.error(
            "Use --push or --commit, not both."
        )

    if args.repair_only and (args.push or args.commit):
        parser.error(
            "--repair-only cannot be combined with "
            "--push or --commit."
        )

    if not args.remote.strip():
        parser.error("--remote cannot be empty.")

    if not args.commit_message.strip():
        parser.error("--commit-message cannot be empty.")

    if args.branch is not None and (
        not args.branch.strip()
        or args.branch.startswith("-")
        or "\n" in args.branch
        or "\r" in args.branch
    ):
        parser.error("--branch is invalid.")

    if args.repair_only:
        args.no_report = True
        args.json_only = False

    return args


def main() -> int:
    started = time.monotonic()

    try:
        args = parse_args()
        root = validate_root(args.root)

        print("=" * 78)
        print(f"{TOOL_NAME} v{VERSION}")
        print(f"Policy       : {POLICY}")
        print(f"Repository   : {root}")
        print(f"Workers      : {args.workers}")
        print(
            f"Timeout      : {args.timeout or 'Unlimited'}"
        )
        print(f"Repair only  : {args.repair_only}")
        print(f"Git commit   : {args.commit}")
        print(f"Git push     : {args.push}")
        print("=" * 78)

        manifests = discover_manifests(root)

        print(
            f"\nDiscovered manifests: {len(manifests)}"
        )

        if not manifests:
            print("No supported package manifests found.")
            return 1

        results: list[dict[str, Any]] = []

        with ThreadPoolExecutor(
            max_workers=args.workers,
            thread_name_prefix="medorbits-lockfiles",
        ) as executor:
            futures = {
                executor.submit(
                    process_manifest,
                    root,
                    manifest,
                    args.timeout,
                ): manifest
                for manifest in manifests
            }

            for future in as_completed(futures):
                manifest = futures[future]

                try:
                    result = future.result()

                except Exception as exc:
                    result = {
                        "manifest": manifest.relative_to(
                            root
                        ).as_posix(),
                        "manager": None,
                        "status": "FAILED",
                        "return_code": None,
                        "lockfiles": [],
                        "lockfile_count": 0,
                        "total_size": 0,
                        "duration_seconds": 0,
                        "message": (
                            f"{type(exc).__name__}: {exc}"
                        ),
                        "output": "",
                    }

                results.append(result)

                log(
                    f"[{result['status']}] "
                    f"{result['manifest']} "
                    f"({result['manager'] or 'unknown'})"
                )

        results.sort(
            key=lambda item: item["manifest"]
        )

        successful = sum(
            item["status"] == "SUCCESS"
            for item in results
        )

        failed = sum(
            item["status"] == "FAILED"
            for item in results
        )

        total_lockfiles = sum(
            item["lockfile_count"]
            for item in results
        )

        total_size = sum(
            item["total_size"]
            for item in results
        )

        summary: dict[str, Any] = {
            "total_manifests": len(results),
            "successful": successful,
            "failed": failed,
            "generated_lockfiles": total_lockfiles,
            "total_lockfile_size": total_size,
            "duration_seconds": elapsed(started),
            "status": "FAILED" if failed else "SUCCESS",
        }

        report: dict[str, Any] = {
            "tool": TOOL_NAME,
            "version": VERSION,
            "policy": POLICY,
            "timestamp": utc_now(),
            "repository": str(root),
            "configuration": {
                "workers": args.workers,
                "timeout": args.timeout,
                "strict": args.strict,
                "repair_only": args.repair_only,
                "push": args.push,
                "commit": args.commit,
                "remote": args.remote,
                "branch": args.branch,
            },
            "summary": summary,
            "results": results,
        }

        print_summary(summary)

        output_directory: Path | None = None

        if not args.repair_only and not args.no_report:
            requested_directory = (
                args.output_dir
                if args.output_dir is not None
                else Path("repository-reports")
            )

            output_directory = validate_report_directory(
                root,
                requested_directory,
            )

            json_path = write_json_report(
                output_directory,
                report,
            )

            print(f"\nJSON report: {json_path}")

            if not args.json_only:
                csv_path = write_csv_report(
                    output_directory,
                    results,
                )

                print(f"CSV report : {csv_path}")

        if failed:
            print(
                f"\nWARNING: {failed} package operation(s) failed.",
                file=sys.stderr,
            )

        # Do not publish a partial generation.
        if not failed and not args.repair_only and (
            args.push or args.commit
        ):
            print("\nPublishing generated lockfiles...")

            generated_paths = build_generated_paths(results)

            publication = git_publish(
                root=root,
                generated_paths=generated_paths,
                remote=args.remote,
                branch=args.branch,
                commit_message=args.commit_message,
                push=args.push,
            )

            report["git"] = publication

            print(f"Git status: {publication['status']}")
            print(f"Git push  : {publication['push']}")

            if output_directory is not None:
                updated_json = write_json_report(
                    output_directory,
                    report,
                )

                print(
                    f"Updated JSON report: {updated_json}"
                )

        if args.repair_only:
            print("\nRepair-only mode completed.")
            print("Reports skipped.")
            print("Git commit skipped.")
            print("Git push skipped.")

        if args.strict and failed:
            return 1

        return 0

    except GeneratorError as exc:
        print(
            f"ERROR: {exc}",
            file=sys.stderr,
        )
        return 2

    except KeyboardInterrupt:
        print(
            "\nExecution interrupted.",
            file=sys.stderr,
        )
        return 130

    except Exception as exc:
        print(
            f"UNEXPECTED ERROR: {type(exc).__name__}: {exc}",
            file=sys.stderr,
        )
        return 2


if __name__ == "__main__":
    raise SystemExit(main())

# =============================================================================
# END OF FILE
# =============================================================================
