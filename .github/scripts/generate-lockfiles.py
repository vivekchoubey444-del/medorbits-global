
#!/usr/bin/env python3
# =============================================================================
# MEDORBITS GLOBAL | UNIVERSAL PACKAGE AND LOCKFILE GENERATOR
#
# File: .github/scripts/generate-lockfiles.py
# Version: 4.0.0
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
#   - Native package-manager lockfile generation.
#   - Package-manager detection.
#   - Existing lockfile preservation where supported.
#   - Workspace-aware JavaScript manager selection.
#   - Parallel independent package processing.
#   - Configurable command timeout; zero means unlimited.
#   - JSON and CSV reporting.
#   - SHA-256 integrity reporting.
#   - Optional Git staging, commit and push.
#   - Configurable Git remote and branch.
#   - No fixed manifest-count or lockfile-size limits.
#
# IMPORTANT:
#   - Package managers must be installed in the execution environment.
#   - Native package-manager commands may access package registries.
#   - Generated files are written directly to the repository.
#   - Git push requires appropriate credentials and repository permissions.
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


VERSION = "4.0.0"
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
    "packages",
    ".bundle",
    "Pods",
}

MANAGERS = {
    "npm": {
        "executable": "npm",
        "manifests": {"package.json"},
    },
    "pnpm": {
        "executable": "pnpm",
        "manifests": {"package.json"},
    },
    "yarn": {
        "executable": "yarn",
        "manifests": {"package.json"},
    },
    "bun": {
        "executable": "bun",
        "manifests": {"package.json"},
    },
    "uv": {
        "executable": "uv",
        "manifests": {"pyproject.toml"},
    },
    "poetry": {
        "executable": "poetry",
        "manifests": {"pyproject.toml"},
    },
    "pip-tools": {
        "executable": "pip-compile",
        "manifests": {"requirements.in"},
    },
    "pipenv": {
        "executable": "pipenv",
        "manifests": {"Pipfile"},
    },
    "cargo": {
        "executable": "cargo",
        "manifests": {"Cargo.toml"},
    },
    "composer": {
        "executable": "composer",
        "manifests": {"composer.json"},
    },
    "bundler": {
        "executable": "bundle",
        "manifests": {"Gemfile"},
    },
    "go": {
        "executable": "go",
        "manifests": {"go.mod"},
    },
    "dotnet": {
        "executable": "dotnet",
        "manifests": {".csproj", ".fsproj", ".vbproj"},
    },
}


class GeneratorError(Exception):
    """Raised when lockfile generation cannot continue."""


PRINT_LOCK = threading.Lock()


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)

    return digest.hexdigest()


def log(message: str) -> None:
    with PRINT_LOCK:
        print(message, flush=True)


def find_executable(name: str) -> str | None:
    return shutil.which(name)


def validate_root(path: Path) -> Path:
    if path.is_symlink():
        raise GeneratorError("Repository root cannot be a symlink.")

    root = path.expanduser().resolve(strict=True)

    if not root.is_dir():
        raise GeneratorError(f"Not a directory: {root}")

    return root


def run_command(
    command: list[str],
    cwd: Path,
    timeout: int = 0,
    environment: dict[str, str] | None = None,
) -> dict[str, Any]:
    started = time.monotonic()

    try:
        result = subprocess.run(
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
            "return_code": result.returncode,
            "output": result.stdout or "",
            "duration": round(time.monotonic() - started, 3),
        }

    except subprocess.TimeoutExpired as exc:
        output = exc.stdout or ""

        if isinstance(output, bytes):
            output = output.decode("utf-8", errors="replace")

        return {
            "return_code": 124,
            "output": f"Command timed out.\n{output}",
            "duration": round(time.monotonic() - started, 3),
        }

    except OSError as exc:
        return {
            "return_code": 1,
            "output": str(exc),
            "duration": round(time.monotonic() - started, 3),
        }


def load_json(path: Path) -> dict[str, Any]:
    try:
        with path.open("r", encoding="utf-8-sig") as handle:
            data = json.load(handle)

        if not isinstance(data, dict):
            raise GeneratorError(f"Expected JSON object: {path}")

        return data

    except (OSError, json.JSONDecodeError) as exc:
        raise GeneratorError(f"Cannot read {path}: {exc}") from exc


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
            path = current_path / filename

            if path.is_symlink() or not path.is_file():
                continue

            if (
                filename in {
                    "package.json",
                    "pyproject.toml",
                    "requirements.in",
                    "Pipfile",
                    "Cargo.toml",
                    "composer.json",
                    "Gemfile",
                    "go.mod",
                }
                or filename.endswith((".csproj", ".fsproj", ".vbproj"))
            ):
                discovered.append(path)

    return sorted(discovered)


def detect_javascript_manager(directory: Path) -> str:
    manifest = load_json(directory / "package.json")

    package_manager = manifest.get("packageManager", "")

    if isinstance(package_manager, str):
        manager = package_manager.split("@", 1)[0].lower()

        if manager in {"npm", "pnpm", "yarn", "bun"}:
            return manager

    if (directory / "pnpm-lock.yaml").exists():
        return "pnpm"

    if (directory / "yarn.lock").exists():
        return "yarn"

    if (directory / "bun.lock").exists() or (
        directory / "bun.lockb"
    ).exists():
        return "bun"

    if (directory / "package-lock.json").exists():
        return "npm"

    return "npm"


def detect_python_manager(manifest: Path) -> str:
    directory = manifest.parent

    try:
        import tomllib

        with manifest.open("rb") as handle:
            data = tomllib.load(handle)

        tool = data.get("tool", {})

        if "poetry" in tool:
            return "poetry"

        if "uv" in tool or (directory / "uv.lock").exists():
            return "uv"

        if (directory / "poetry.lock").exists():
            return "poetry"

    except (ImportError, OSError, ValueError):
        pass

    if (directory / "uv.lock").exists():
        return "uv"

    if (directory / "poetry.lock").exists():
        return "poetry"

    return "uv"


def detect_manager(manifest: Path) -> str:
    name = manifest.name
    directory = manifest.parent

    if name == "package.json":
        return detect_javascript_manager(directory)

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

    if name.endswith((".csproj", ".fsproj", ".vbproj")):
        return "dotnet"

    raise GeneratorError(f"Unsupported manifest: {manifest}")


def get_command(
    manager: str,
    directory: Path,
    manifest: Path,
    npm: str | None = None,
) -> list[str]:
    executable = MANAGERS[manager]["executable"]
    tool = find_executable(executable)

    if manager == "npm" and npm:
        tool = npm

    if not tool:
        raise GeneratorError(
            f"Required package manager is unavailable: {executable}"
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
    names = {
        "npm": ["package-lock.json"],
        "pnpm": ["pnpm-lock.yaml"],
        "yarn": ["yarn.lock"],
        "bun": ["bun.lock", "bun.lockb"],
        "uv": ["uv.lock"],
        "poetry": ["poetry.lock"],
        "pip-tools": ["requirements.txt"],
        "pipenv": ["Pipfile.lock"],
        "cargo": ["Cargo.lock"],
        "composer": ["composer.lock"],
        "bundler": ["Gemfile.lock"],
        "go": ["go.sum"],
        "dotnet": ["packages.lock.json"],
    }

    return [directory / name for name in names[manager]]


def validate_generated_files(
    manager: str,
    files: list[Path],
) -> dict[str, Any]:
    existing = [
        path
        for path in files
        if path.is_file() and not path.is_symlink()
    ]

    if not existing:
        raise GeneratorError(
            f"{manager} did not generate its expected lockfile."
        )

    details = []

    for path in existing:
        details.append({
            "file": path.name,
            "size": path.stat().st_size,
            "sha256": sha256_file(path),
        })

    return {
        "lockfiles": details,
        "lockfile_count": len(details),
        "total_size": sum(item["size"] for item in details),
    }


def process_manifest(
    root: Path,
    manifest: Path,
    timeout: int,
    npm: str | None,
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
        manager = detect_manager(manifest)
        result["manager"] = manager

        command = get_command(
            manager,
            manifest.parent,
            manifest,
            npm,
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
            "BUNDLE_WITHOUT": "",
        })

        log(
            f"[RUN] {manager}: "
            f"{manifest.relative_to(root)}"
        )

        execution = run_command(
            command,
            manifest.parent,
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

        files = expected_lockfiles(
            manager,
            manifest.parent,
        )

        details = validate_generated_files(
            manager,
            files,
        )

        result.update(details)
        result["status"] = "SUCCESS"
        result["message"] = "Lockfiles generated successfully."

    except Exception as exc:
        result["message"] = (
            f"{type(exc).__name__}: {exc}"
        )

    finally:
        result["duration_seconds"] = round(
            time.monotonic() - started,
            3,
        )

    return result


def write_json_report(
    directory: Path,
    report: dict[str, Any],
) -> Path:
    directory.mkdir(parents=True, exist_ok=True)

    target = directory / "generate-lockfiles-report.json"

    with tempfile.NamedTemporaryFile(
        mode="w",
        encoding="utf-8",
        dir=directory,
        prefix=".lockfiles-",
        suffix=".tmp",
        delete=False,
    ) as handle:
        temporary = Path(handle.name)

        json.dump(
            report,
            handle,
            indent=2,
            ensure_ascii=False,
        )

        handle.write("\n")
        handle.flush()
        os.fsync(handle.fileno())

    os.replace(temporary, target)

    return target


def write_csv_report(
    directory: Path,
    results: list[dict[str, Any]],
) -> Path:
    directory.mkdir(parents=True, exist_ok=True)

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

    with tempfile.NamedTemporaryFile(
        mode="w",
        encoding="utf-8",
        newline="",
        dir=directory,
        prefix=".lockfiles-",
        suffix=".tmp",
        delete=False,
    ) as handle:
        temporary = Path(handle.name)

        writer = csv.DictWriter(
            handle,
            fieldnames=fields,
            extrasaction="ignore",
        )

        writer.writeheader()
        writer.writerows(results)

        handle.flush()
        os.fsync(handle.fileno())

    os.replace(temporary, target)

    return target


def git_publish(
    root: Path,
    remote: str,
    branch: str | None,
    commit_message: str,
    push: bool,
) -> dict[str, Any]:
    git = find_executable("git")

    if not git:
        raise GeneratorError("Git is not installed.")

    def git_command(
        arguments: list[str],
    ) -> dict[str, Any]:
        return run_command(
            [git, *arguments],
            root,
            0,
        )

    status = git_command(["status", "--short"])

    if status["return_code"] != 0:
        raise GeneratorError(status["output"])

    if not status["output"].strip():
        return {
            "status": "UNCHANGED",
            "commit": None,
            "push": "NOT_REQUIRED",
        }

    add = git_command(["add", "-A"])

    if add["return_code"] != 0:
        raise GeneratorError(add["output"])

    staged = git_command([
        "diff",
        "--cached",
        "--quiet",
    ])

    if staged["return_code"] == 0:
        return {
            "status": "UNCHANGED",
            "commit": None,
            "push": "NOT_REQUIRED",
        }

    if staged["return_code"] != 1:
        raise GeneratorError(staged["output"])

    commit = git_command([
        "commit",
        "-m",
        commit_message,
    ])

    if commit["return_code"] != 0:
        raise GeneratorError(commit["output"])

    revision = git_command([
        "rev-parse",
        "HEAD",
    ])

    if revision["return_code"] != 0:
        raise GeneratorError(revision["output"])

    result = {
        "status": "COMMITTED",
        "commit": revision["output"].strip(),
        "push": "NOT_REQUESTED",
    }

    if push:
        if not branch:
            current = git_command([
                "branch",
                "--show-current",
            ])

            if current["return_code"] != 0:
                raise GeneratorError(current["output"])

            branch = current["output"].strip()

        if not branch:
            raise GeneratorError(
                "Cannot determine Git branch. Specify --branch."
            )

        pushed = git_command([
            "push",
            remote,
            f"HEAD:refs/heads/{branch}",
        ])

        if pushed["return_code"] != 0:
            raise GeneratorError(pushed["output"])

        result["push"] = "SUCCESS"
        result["branch"] = branch
        result["remote"] = remote

    return result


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
        help="Report directory.",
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
        "--push",
        action="store_true",
        help="Commit all repository changes and push to Git remote.",
    )

    parser.add_argument(
        "--commit",
        action="store_true",
        help="Commit all repository changes without pushing.",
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

    return args


def main() -> int:
    started = time.monotonic()

    try:
        args = parse_args()
        root = validate_root(args.root)

        npm = find_executable("npm")

        print("=" * 78)
        print(f"{TOOL_NAME} v{VERSION}")
        print(f"Policy       : {POLICY}")
        print(f"Repository   : {root}")
        print(f"Workers      : {args.workers}")
        print(f"Timeout      : {args.timeout or 'Unlimited'}")
        print(f"Git push     : {args.push}")
        print(f"Git commit   : {args.commit or args.push}")
        print("=" * 78)

        manifests = discover_manifests(root)

        print(f"\nDiscovered manifests: {len(manifests)}")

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
                    npm,
                ): manifest
                for manifest in manifests
            }

            for future in as_completed(futures):
                manifest = futures[future]

                try:
                    result = future.result()

                except Exception as exc:
                    result = {
                        "manifest": manifest.relative_to(root).as_posix(),
                        "manager": None,
                        "status": "FAILED",
                        "return_code": None,
                        "lockfiles": [],
                        "lockfile_count": 0,
                        "total_size": 0,
                        "duration_seconds": 0,
                        "message": str(exc),
                        "output": "",
                    }

                results.append(result)

                log(
                    f"[{result['status']}] "
                    f"{result['manifest']} "
                    f"({result['manager'] or 'unknown'})"
                )

        results.sort(key=lambda item: item["manifest"])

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

        summary = {
            "total_manifests": len(results),
            "successful": successful,
            "failed": failed,
            "generated_lockfiles": total_lockfiles,
            "duration_seconds": round(
                time.monotonic() - started,
                3,
            ),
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
                "push": args.push,
                "commit": args.commit,
                "remote": args.remote,
                "branch": args.branch,
            },
            "summary": summary,
            "results": results,
        }

        print("\n" + "=" * 78)
        print("GENERATION SUMMARY")
        print("=" * 78)
        print(f"Manifests processed : {summary['total_manifests']}")
        print(f"Successful          : {summary['successful']}")
        print(f"Failed              : {summary['failed']}")
        print(f"Generated lockfiles : {summary['generated_lockfiles']}")
        print(f"Duration            : {summary['duration_seconds']} seconds")

        output_directory = (
            args.output_dir
            if args.output_dir
            else root / "repository-reports"
        )

        if not output_directory.is_absolute():
            output_directory = root / output_directory

        output_directory = output_directory.resolve()

        if not args.no_report:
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

        if args.push or args.commit:
            print("\nPublishing repository changes...")

            publication = git_publish(
                root=root,
                remote=args.remote,
                branch=args.branch,
                commit_message=args.commit_message,
                push=args.push,
            )

            report["git"] = publication

            print(f"Git status: {publication['status']}")
            print(f"Git push  : {publication['push']}")

            if not args.no_report:
                write_json_report(
                    output_directory,
                    report,
                )

        print("\nExecution completed.")

        if args.strict and failed:
            return 1

        return 0

    except GeneratorError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2

    except KeyboardInterrupt:
        print("\nExecution interrupted.", file=sys.stderr)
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
