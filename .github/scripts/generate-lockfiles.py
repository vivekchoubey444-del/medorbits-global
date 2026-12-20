
#!/usr/bin/env python3
#
# MedOrbits Global | Automated npm Lockfile Generator
#
# Version: 3.0.0
# Policy: MO-DEPENDENCY-LOCK-001
#
# Features:
#   - Recursive package.json discovery.
#   - npm workspace root detection.
#   - Workspace exclusion pattern support.
#   - Independent package lockfile generation.
#   - Configurable parallel execution.
#   - npm runtime identification.
#   - Lockfile JSON and metadata validation.
#   - SHA-256 integrity reporting.
#   - Dry-run execution.
#   - Atomic JSON reporting.
#   - Strict and non-strict execution modes.
#   - Detailed execution statistics.
#

from __future__ import annotations

import argparse
import fnmatch
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time

from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


VERSION = "3.0.0"
TOOL_NAME = "MedOrbits Lockfile Generator"
POLICY = "MO-DEPENDENCY-LOCK-001"

MAX_MANIFEST_SIZE = 5 * 1024 * 1024
MAX_LOCKFILE_SIZE = 100 * 1024 * 1024

DEFAULT_MAX_MANIFESTS = 1000
DEFAULT_TIMEOUT = 600
DEFAULT_WORKERS = 2

IGNORED_DIRS = {
    ".git",
    ".venv",
    "venv",
    "__pycache__",
    "node_modules",
    "dist",
    "build",
    "coverage",
    ".next",
    ".nuxt",
    ".turbo",
    ".cache",
    ".repair-backups",
    ".npm",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".tox",
    ".output",
    ".vercel",
    ".netlify",
    "playwright-report",
    "test-results",
}

NPM_ARGUMENTS = [
    "install",
    "--package-lock-only",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
    "--no-progress",
    "--no-update-notifier",
]

LOCKFILE_VERSIONS = {1, 2, 3}


class LockfileError(Exception):
    """Raised when lockfile processing cannot continue."""


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def elapsed_seconds(start: float) -> float:
    return round(time.monotonic() - start, 3)


def print_heading(value: str) -> None:
    print()
    print("=" * 76)
    print(value)
    print("=" * 76)


def print_status(label: str, value: Any) -> None:
    print(f"{label:<28}: {value}")


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open("rb") as handle:
        for chunk in iter(
            lambda: handle.read(1024 * 1024),
            b"",
        ):
            digest.update(chunk)

    return digest.hexdigest()


def validate_root(path: Path) -> Path:
    root = path.expanduser()

    if root.is_symlink():
        raise LockfileError(
            "Repository root cannot be a symbolic link."
        )

    try:
        root = root.resolve(strict=True)
    except OSError as exc:
        raise LockfileError(
            f"Cannot resolve repository root: {exc}"
        ) from exc

    if not root.is_dir():
        raise LockfileError(
            f"Repository root is not a directory: {root}"
        )

    return root


def find_npm() -> str:
    npm = shutil.which("npm")

    if not npm:
        raise LockfileError(
            "npm was not found. Install Node.js and npm."
        )

    return str(Path(npm).resolve())


def run_command(
    command: list[str],
    cwd: Path | None = None,
    timeout: int = 30,
    environment: dict[str, str] | None = None,
) -> tuple[int, str]:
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
            timeout=timeout,
            check=False,
            shell=False,
        )

        return result.returncode, result.stdout or ""

    except subprocess.TimeoutExpired as exc:
        output = exc.stdout or ""

        if isinstance(output, bytes):
            output = output.decode(
                "utf-8",
                errors="replace",
            )

        return 124, (
            f"Command timed out after {timeout} seconds.\n"
            f"{output}"
        )

    except OSError as exc:
        return 1, f"Command execution failed: {exc}"


def get_runtime_information(
    npm: str,
) -> dict[str, Any]:
    node = shutil.which("node")

    npm_code, npm_output = run_command(
        [npm, "--version"],
    )

    node_version = None

    if node:
        node_code, node_output = run_command(
            [node, "--version"],
        )

        if node_code == 0:
            node_version = node_output.strip()

    return {
        "npm_executable": npm,
        "npm_version": (
            npm_output.strip()
            if npm_code == 0
            else None
        ),
        "node_executable": node,
        "node_version": node_version,
    }


def validate_manifest(
    path: Path,
) -> dict[str, Any]:
    if path.is_symlink():
        raise LockfileError(
            f"package.json cannot be a symlink: {path}"
        )

    try:
        if path.stat().st_size > MAX_MANIFEST_SIZE:
            raise LockfileError(
                f"package.json exceeds size limit: {path}"
            )

        with path.open(
            "r",
            encoding="utf-8-sig",
        ) as handle:
            data = json.load(handle)

    except json.JSONDecodeError as exc:
        raise LockfileError(
            f"Invalid JSON in {path}: {exc}"
        ) from exc

    except OSError as exc:
        raise LockfileError(
            f"Cannot read {path}: {exc}"
        ) from exc

    if not isinstance(data, dict):
        raise LockfileError(
            f"package.json must contain a JSON object: {path}"
        )

    for field in ("name", "version", "packageManager"):
        value = data.get(field)

        if value is not None and not isinstance(value, str):
            raise LockfileError(
                f"Invalid {field} field in {path}"
            )

    for field in (
        "dependencies",
        "devDependencies",
        "peerDependencies",
        "optionalDependencies",
    ):
        value = data.get(field, {})

        if not isinstance(value, dict):
            raise LockfileError(
                f"{field} must be a JSON object in {path}"
            )

    return data


def get_workspace_patterns(
    package_data: dict[str, Any],
) -> list[str]:
    workspaces = package_data.get(
        "workspaces",
        [],
    )

    if isinstance(workspaces, dict):
        patterns = workspaces.get(
            "packages",
            [],
        )
    else:
        patterns = workspaces

    if not isinstance(patterns, list):
        return []

    return [
        item.strip().replace("\\", "/")
        for item in patterns
        if isinstance(item, str) and item.strip()
    ]


def discover_manifests(
    root: Path,
    max_manifests: int,
) -> tuple[list[Path], bool]:
    manifests: list[Path] = []
    incomplete = False

    def on_error(error: OSError) -> None:
        raise LockfileError(
            f"Repository traversal failed: {error}"
        ) from error

    for current, directories, filenames in os.walk(
        root,
        topdown=True,
        followlinks=False,
        onerror=on_error,
    ):
        current_path = Path(current)

        directories[:] = sorted(
            name
            for name in directories
            if name not in IGNORED_DIRS
            and not (current_path / name).is_symlink()
        )

        if "package.json" not in filenames:
            continue

        manifest = current_path / "package.json"

        if manifest.is_symlink() or not manifest.is_file():
            continue

        manifests.append(manifest)

        if len(manifests) > max_manifests:
            incomplete = True
            manifests = manifests[:max_manifests]
            break

    manifests.sort(
        key=lambda item: (
            len(item.relative_to(root).parts),
            item.as_posix(),
        )
    )

    return manifests, incomplete


def matches_workspace_pattern(
    relative_path: str,
    pattern: str,
) -> bool:
    relative_path = relative_path.strip("/")
    pattern = pattern.strip("/")

    if not relative_path or not pattern:
        return False

    if fnmatch.fnmatchcase(relative_path, pattern):
        return True

    if pattern.endswith("/**"):
        prefix = pattern[:-3].rstrip("/")

        return (
            relative_path == prefix
            or relative_path.startswith(prefix + "/")
        )

    return False


def identify_workspace_roots(
    manifests: list[Path],
    root: Path,
) -> tuple[list[Path], dict[str, list[str]]]:
    workspace_roots: dict[str, list[str]] = {}

    for manifest in manifests:
        try:
            package_data = validate_manifest(manifest)
        except LockfileError:
            continue

        patterns = get_workspace_patterns(package_data)

        if patterns:
            workspace_roots[
                manifest.parent.relative_to(root).as_posix()
                or "."
            ] = patterns

    workspace_members: set[Path] = set()

    for workspace_root_relative, patterns in workspace_roots.items():
        workspace_root = (
            root
            if workspace_root_relative == "."
            else root / workspace_root_relative
        )

        included: set[Path] = set()
        excluded: set[Path] = set()

        for raw_pattern in patterns:
            is_exclusion = raw_pattern.startswith("!")

            pattern = (
                raw_pattern[1:]
                if is_exclusion
                else raw_pattern
            )

            if not pattern:
                continue

            try:
                matches = workspace_root.glob(pattern)
            except (ValueError, OSError):
                continue

            for match in matches:
                if not match.is_dir() or match.is_symlink():
                    continue

                package_manifest = match / "package.json"

                if (
                    not package_manifest.is_file()
                    or package_manifest.is_symlink()
                ):
                    continue

                resolved = match.resolve()

                try:
                    resolved.relative_to(root)
                except ValueError:
                    continue

                if is_exclusion:
                    excluded.add(resolved)
                else:
                    included.add(resolved)

        workspace_members.update(
            included - excluded
        )

    selected = []

    for manifest in manifests:
        directory = manifest.parent.resolve()

        if directory in workspace_members:
            continue

        selected.append(manifest)

    return selected, workspace_roots


def build_npm_environment() -> dict[str, str]:
    environment = os.environ.copy()

    environment.update({
        "CI": "true",
        "NPM_CONFIG_IGNORE_SCRIPTS": "true",
        "NPM_CONFIG_AUDIT": "false",
        "NPM_CONFIG_FUND": "false",
        "NPM_CONFIG_PROGRESS": "false",
        "NPM_CONFIG_UPDATE_NOTIFIER": "false",
        "NPM_CONFIG_PACKAGE_LOCK": "true",
        "NPM_CONFIG_LOGLEVEL": "warn",
    })

    return environment


def run_npm(
    npm: str,
    directory: Path,
    timeout: int,
) -> tuple[int, str]:
    return run_command(
        [
            npm,
            *NPM_ARGUMENTS,
        ],
        cwd=directory,
        timeout=timeout,
        environment=build_npm_environment(),
    )


def validate_lockfile(
    manifest: Path,
    lockfile: Path,
) -> dict[str, Any]:
    if lockfile.is_symlink():
        raise LockfileError(
            f"package-lock.json cannot be a symlink: {lockfile}"
        )

    if not lockfile.is_file():
        raise LockfileError(
            f"npm did not generate package-lock.json: {lockfile}"
        )

    try:
        size = lockfile.stat().st_size

        if size > MAX_LOCKFILE_SIZE:
            raise LockfileError(
                f"Lockfile exceeds size limit: {lockfile}"
            )

        with lockfile.open(
            "r",
            encoding="utf-8-sig",
        ) as handle:
            data = json.load(handle)

    except json.JSONDecodeError as exc:
        raise LockfileError(
            f"Invalid generated lockfile JSON: {exc}"
        ) from exc

    except OSError as exc:
        raise LockfileError(
            f"Cannot read generated lockfile: {exc}"
        ) from exc

    if not isinstance(data, dict):
        raise LockfileError(
            "Lockfile root must be a JSON object."
        )

    lockfile_version = data.get(
        "lockfileVersion"
    )

    if (
        not isinstance(lockfile_version, int)
        or isinstance(lockfile_version, bool)
        or lockfile_version not in LOCKFILE_VERSIONS
    ):
        raise LockfileError(
            f"Unsupported lockfile version: {lockfile_version}"
        )

    packages = data.get(
        "packages",
        {},
    )

    if not isinstance(packages, dict):
        raise LockfileError(
            "Lockfile packages field must be an object."
        )

    dependencies = data.get(
        "dependencies",
        {},
    )

    if not isinstance(dependencies, dict):
        raise LockfileError(
            "Lockfile dependencies field must be an object."
        )

    manifest_data = validate_manifest(manifest)

    root_package = packages.get("")

    if isinstance(root_package, dict):
        for field in ("name", "version"):
            manifest_value = manifest_data.get(field)
            lock_value = root_package.get(field)

            if (
                manifest_value
                and lock_value
                and manifest_value != lock_value
            ):
                raise LockfileError(
                    f"Lockfile {field} does not match package.json."
                )

    direct_dependencies = sum(
        len(manifest_data.get(field, {}))
        for field in (
            "dependencies",
            "devDependencies",
            "optionalDependencies",
            "peerDependencies",
        )
    )

    package_count = max(
        0,
        len(packages) - 1,
    )

    dependency_count = len(dependencies)

    return {
        "lockfile_version": lockfile_version,
        "package_count": package_count,
        "dependency_count": dependency_count,
        "direct_dependency_count": direct_dependencies,
        "size": size,
        "size_kb": round(size / 1024, 2),
        "sha256": sha256_file(lockfile),
    }


def process_manifest(
    root: Path,
    manifest: Path,
    npm: str,
    timeout: int,
    dry_run: bool = False,
) -> dict[str, Any]:
    started = time.monotonic()

    lockfile = (
        manifest.parent
        / "package-lock.json"
    )

    result: dict[str, Any] = {
        "manifest": manifest.relative_to(root).as_posix(),
        "lockfile": lockfile.relative_to(root).as_posix(),
        "status": "FAILED",
        "return_code": None,
        "lockfile_version": None,
        "package_count": 0,
        "dependency_count": 0,
        "direct_dependency_count": 0,
        "size": 0,
        "size_kb": 0,
        "sha256": None,
        "duration_seconds": 0,
        "message": "",
    }

    try:
        validate_manifest(manifest)

        if dry_run:
            result["status"] = "SKIPPED"
            result["message"] = (
                "Dry-run: lockfile generation was not executed."
            )
            return result

        original_manifest_hash = sha256_file(
            manifest
        )

        return_code, output = run_npm(
            npm,
            manifest.parent,
            timeout,
        )

        result["return_code"] = return_code

        if return_code != 0:
            result["message"] = (
                output[-12000:]
                if output
                else "npm returned a non-zero exit code."
            )
            return result

        if (
            not manifest.is_file()
            or manifest.is_symlink()
        ):
            raise LockfileError(
                "package.json disappeared or became a symlink."
            )

        if sha256_file(manifest) != original_manifest_hash:
            raise LockfileError(
                "package.json changed during lockfile generation."
            )

        details = validate_lockfile(
            manifest,
            lockfile,
        )

        result.update(details)
        result["status"] = "SUCCESS"
        result["message"] = (
            "Lockfile generated and validated successfully."
        )

    except (
        LockfileError,
        OSError,
    ) as exc:
        result["message"] = str(exc)

    finally:
        result["duration_seconds"] = elapsed_seconds(
            started
        )

    return result


def build_summary(
    results: list[dict[str, Any]],
    incomplete: bool,
    dry_run: bool,
    duration: float,
) -> dict[str, Any]:
    successful = sum(
        item["status"] == "SUCCESS"
        for item in results
    )

    failed = sum(
        item["status"] == "FAILED"
        for item in results
    )

    skipped = sum(
        item["status"] == "SKIPPED"
        for item in results
    )

    return {
        "total_manifests": len(results),
        "successful": successful,
        "failed": failed,
        "skipped": skipped,
        "incomplete_discovery": incomplete,
        "dry_run": dry_run,
        "duration_seconds": round(duration, 3),
        "status": (
            "FAILED"
            if failed or incomplete
            else "DRY_RUN"
            if dry_run
            else "SUCCESS"
        ),
    }


def write_report(
    output_directory: Path,
    report: dict[str, Any],
) -> Path:
    if output_directory.is_symlink():
        raise LockfileError(
            "Report directory cannot be a symlink."
        )

    output_directory.mkdir(
        parents=True,
        exist_ok=True,
    )

    report_path = (
        output_directory
        / "generate-lockfiles-report.json"
    )

    if report_path.is_symlink():
        raise LockfileError(
            "Report file cannot be a symlink."
        )

    temporary: Path | None = None

    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            newline="\n",
            dir=output_directory,
            prefix=".lockfiles-",
            suffix=".tmp",
            delete=False,
        ) as handle:
            temporary = Path(handle.name)

            json.dump(
                report,
                handle,
                indent=2,
                ensure_ascii=True,
            )

            handle.write("\n")
            handle.flush()
            os.fsync(handle.fileno())

        os.replace(
            temporary,
            report_path,
        )

        temporary = None

    finally:
        if temporary is not None:
            temporary.unlink(
                missing_ok=True
            )

    return report_path


def write_csv_report(
    output_directory: Path,
    results: list[dict[str, Any]],
) -> Path:
    output_directory.mkdir(
        parents=True,
        exist_ok=True,
    )

    report_path = (
        output_directory
        / "generate-lockfiles-report.csv"
    )

    import csv

    fields = [
        "manifest",
        "lockfile",
        "status",
        "return_code",
        "lockfile_version",
        "package_count",
        "dependency_count",
        "direct_dependency_count",
        "size",
        "size_kb",
        "sha256",
        "duration_seconds",
        "message",
    ]

    temporary: Path | None = None

    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            newline="",
            dir=output_directory,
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

        os.replace(
            temporary,
            report_path,
        )

        temporary = None

    finally:
        if temporary is not None:
            temporary.unlink(
                missing_ok=True
            )

    return report_path


def print_summary(
    results: list[dict[str, Any]],
    summary: dict[str, Any],
) -> None:
    print_heading("MEDORBITS LOCKFILE GENERATION SUMMARY")

    print_status(
        "Manifests processed",
        summary["total_manifests"],
    )

    print_status(
        "Successful",
        summary["successful"],
    )

    print_status(
        "Failed",
        summary["failed"],
    )

    print_status(
        "Skipped",
        summary["skipped"],
    )

    print_status(
        "Execution duration",
        f"{summary['duration_seconds']} seconds",
    )

    print_status(
        "Final status",
        summary["status"],
    )

    if summary["incomplete_discovery"]:
        print(
            "WARNING: Manifest discovery reached its configured limit."
        )

    for item in results:
        print()
        print(
            f"[{item['status']}] "
            f"{item['manifest']}"
        )

        if item["status"] == "SUCCESS":
            print(
                f"  Lockfile version : "
                f"{item['lockfile_version']}"
            )

            print(
                f"  Package count    : "
                f"{item['package_count']}"
            )

            print(
                f"  Dependencies     : "
                f"{item['dependency_count']}"
            )

            print(
                f"  Direct deps      : "
                f"{item['direct_dependency_count']}"
            )

            print(
                f"  File size        : "
                f"{item['size_kb']} KB"
            )

            print(
                f"  SHA-256          : "
                f"{item['sha256']}"
            )

        else:
            print(
                f"  Message: {item['message']}"
            )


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
        help="Repository root directory.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Return a failure exit code when any operation fails.",
    )

    parser.add_argument(
        "--no-report",
        action="store_true",
        help="Disable JSON and CSV report generation.",
    )

    parser.add_argument(
        "--json-only",
        action="store_true",
        help="Generate only the JSON report.",
    )

    parser.add_argument(
        "--max-manifests",
        type=int,
        default=DEFAULT_MAX_MANIFESTS,
        help="Maximum package manifests to discover.",
    )

    parser.add_argument(
        "--timeout",
        type=int,
        default=DEFAULT_TIMEOUT,
        help="npm execution timeout in seconds.",
    )

    parser.add_argument(
        "--workers",
        type=int,
        default=DEFAULT_WORKERS,
        help="Maximum concurrent npm operations.",
    )

    parser.add_argument(
        "--output-dir",
        type=Path,
        default=None,
        help="Report output directory. Defaults to repository-reports.",
    )

    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Discover and validate manifests without generating lockfiles.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"{TOOL_NAME} {VERSION}",
    )

    args = parser.parse_args()

    if not 1 <= args.max_manifests <= 100000:
        parser.error(
            "--max-manifests must be between 1 and 100000."
        )

    if not 1 <= args.timeout <= 3600:
        parser.error(
            "--timeout must be between 1 and 3600."
        )

    if not 1 <= args.workers <= 32:
        parser.error(
            "--workers must be between 1 and 32."
        )

    if args.no_report and args.json_only:
        parser.error(
            "--no-report and --json-only cannot be used together."
        )

    return args


def main() -> int:
    started = time.monotonic()

    try:
        args = parse_args()

        root = validate_root(
            args.root
        )

        npm = find_npm()

        runtime = get_runtime_information(
            npm
        )

        print_heading(
            f"{TOOL_NAME} v{VERSION}"
        )

        print_status(
            "Policy",
            POLICY,
        )

        print_status(
            "Repository",
            root,
        )

        print_status(
            "npm executable",
            npm,
        )

        print_status(
            "npm version",
            runtime["npm_version"] or "Unknown",
        )

        print_status(
            "Node.js version",
            runtime["node_version"] or "Unknown",
        )

        print_status(
            "Workers",
            args.workers,
        )

        print_status(
            "Execution mode",
            "DRY RUN" if args.dry_run else "GENERATE",
        )

        manifests, incomplete = discover_manifests(
            root,
            args.max_manifests,
        )

        if incomplete:
            print(
                "WARNING: Manifest discovery reached its configured limit."
            )

        if not manifests:
            print(
                "No package.json files found."
            )

            return 1 if args.strict else 0

        selected, workspace_roots = identify_workspace_roots(
            manifests,
            root,
        )

        print_status(
            "Manifests discovered",
            len(manifests),
        )

        print_status(
            "Workspace roots",
            len(workspace_roots),
        )

        print_status(
            "Lockfile operations",
            len(selected),
        )

        if not selected:
            print(
                "No independent package roots require lockfile generation."
            )

            return 1 if args.strict else 0

        results: list[dict[str, Any]] = []

        if args.workers == 1 or len(selected) == 1:
            for index, manifest in enumerate(
                selected,
                start=1,
            ):
                print()
                print(
                    f"[{index}/{len(selected)}] "
                    f"Processing {manifest.relative_to(root)}"
                )

                result = process_manifest(
                    root,
                    manifest,
                    npm,
                    args.timeout,
                    args.dry_run,
                )

                results.append(result)

                print(
                    f"Result: {result['status']}"
                )

        else:
            indexed_results: dict[int, dict[str, Any]] = {}

            with ThreadPoolExecutor(
                max_workers=args.workers,
                thread_name_prefix="medorbits-lockfile",
            ) as executor:
                futures = {
                    executor.submit(
                        process_manifest,
                        root,
                        manifest,
                        npm,
                        args.timeout,
                        args.dry_run,
                    ): index
                    for index, manifest in enumerate(
                        selected
                    )
                }

                for future in as_completed(futures):
                    index = futures[future]

                    try:
                        result = future.result()

                    except Exception as exc:
                        manifest = selected[index]

                        result = {
                            "manifest": manifest.relative_to(root).as_posix(),
                            "lockfile": (
                                manifest.parent
                                / "package-lock.json"
                            ).relative_to(root).as_posix(),
                            "status": "FAILED",
                            "return_code": None,
                            "lockfile_version": None,
                            "package_count": 0,
                            "dependency_count": 0,
                            "direct_dependency_count": 0,
                            "size": 0,
                            "size_kb": 0,
                            "sha256": None,
                            "duration_seconds": 0,
                            "message": str(exc),
                        }

                    indexed_results[index] = result

                    print(
                        f"[{index + 1}/{len(selected)}] "
                        f"{result['status']} "
                        f"{result['manifest']}"
                    )

            results = [
                indexed_results[index]
                for index in sorted(indexed_results)
            ]

        duration = elapsed_seconds(
            started
        )

        summary = build_summary(
            results,
            incomplete,
            args.dry_run,
            duration,
        )

        report = {
            "tool": TOOL_NAME,
            "version": VERSION,
            "policy": POLICY,
            "timestamp": utc_now(),
            "repository": str(root),
            "runtime": runtime,
            "configuration": {
                "timeout": args.timeout,
                "workers": args.workers,
                "max_manifests": args.max_manifests,
                "strict": args.strict,
                "dry_run": args.dry_run,
            },
            "workspace_roots": [
                {
                    "directory": directory,
                    "patterns": patterns,
                }
                for directory, patterns in sorted(
                    workspace_roots.items()
                )
            ],
            "summary": summary,
            "results": results,
        }

        print_summary(
            results,
            summary,
        )

        if not args.no_report:
            output_directory = (
                args.output_dir
                if args.output_dir is not None
                else root / "repository-reports"
            )

            if not output_directory.is_absolute():
                output_directory = root / output_directory

            output_directory = output_directory.resolve()

            report_path = write_report(
                output_directory,
                report,
            )

            print(
                f"\nJSON report: {report_path}"
            )

            if not args.json_only:
                csv_path = write_csv_report(
                    output_directory,
                    results,
                )

                print(
                    f"CSV report : {csv_path}"
                )

        if args.strict and (
            summary["failed"] > 0
            or summary["incomplete_discovery"]
        ):
            return 1

        return 0

    except LockfileError as exc:
        print(
            f"ERROR: {exc}",
            file=sys.stderr,
        )
        return 2

    except KeyboardInterrupt:
        print(
            "\nOperation interrupted.",
            file=sys.stderr,
        )
        return 130

    except OSError as exc:
        print(
            f"SYSTEM ERROR: {exc}",
            file=sys.stderr,
        )
        return 2

    except Exception as exc:
        print(
            f"UNEXPECTED ERROR: {type(exc).__name__}: {exc}",
            file=sys.stderr,
        )
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
