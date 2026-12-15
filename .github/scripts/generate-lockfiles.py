#!/usr/bin/env python3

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

from datetime import datetime, timezone
from pathlib import Path
from typing import Any


VERSION = "2.1.0"
TOOL_NAME = "MedOrbits Lockfile Generator"

MAX_MANIFEST_SIZE = 5 * 1024 * 1024
MAX_LOCKFILE_SIZE = 100 * 1024 * 1024
DEFAULT_MAX_MANIFESTS = 1000
NPM_TIMEOUT = 600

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


class LockfileError(Exception):
    pass


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def print_heading(value: str) -> None:
    print()
    print("=" * 72)
    print(value)
    print("=" * 72)


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)

    return digest.hexdigest()


def validate_root(path: Path) -> Path:
    root = path.expanduser()

    if root.is_symlink():
        raise LockfileError("Repository root cannot be a symlink.")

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

    return npm


def validate_manifest(path: Path) -> dict[str, Any]:
    if path.is_symlink():
        raise LockfileError(
            f"package.json cannot be a symlink: {path}"
        )

    try:
        if path.stat().st_size > MAX_MANIFEST_SIZE:
            raise LockfileError(
                f"package.json exceeds the size limit: {path}"
            )

        with path.open("r", encoding="utf-8-sig") as handle:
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

    for field in ("name", "version"):
        value = data.get(field)

        if value is not None and not isinstance(value, str):
            raise LockfileError(
                f"Invalid {field} in {path}"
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
                f"{field} must be an object in {path}"
            )

    return data


def get_workspace_patterns(
    package_data: dict[str, Any],
) -> list[str]:
    workspaces = package_data.get("workspaces", [])

    if isinstance(workspaces, dict):
        patterns = workspaces.get("packages", [])
    else:
        patterns = workspaces

    if not isinstance(patterns, list):
        return []

    return [
        item.strip()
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

    manifests.sort(key=lambda item: (
        len(item.relative_to(root).parts),
        item.as_posix(),
    ))

    return manifests, incomplete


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
            workspace_roots[manifest.parent.as_posix()] = patterns

    workspace_members: set[Path] = set()

    for workspace_root_string, patterns in workspace_roots.items():
        workspace_root = Path(workspace_root_string)
        included: set[Path] = set()
        excluded: set[Path] = set()

        for pattern in patterns:
            is_exclusion = pattern.startswith("!")
            clean_pattern = pattern[1:] if is_exclusion else pattern

            if not clean_pattern:
                continue

            try:
                matches = workspace_root.glob(clean_pattern)
            except (ValueError, OSError):
                continue

            for match in matches:
                if not match.is_dir():
                    continue

                package_manifest = match / "package.json"

                if not package_manifest.is_file():
                    continue

                if package_manifest.is_symlink():
                    continue

                if is_exclusion:
                    excluded.add(match.resolve())
                else:
                    included.add(match.resolve())

        workspace_members.update(included - excluded)

    selected = []

    for manifest in manifests:
        directory = manifest.parent.resolve()

        if directory in workspace_members:
            continue

        selected.append(manifest)

    return selected, workspace_roots


def run_npm(
    npm: str,
    directory: Path,
    timeout: int,
) -> tuple[int, str]:
    command = [
        npm,
        *NPM_ARGUMENTS,
    ]

    environment = os.environ.copy()

    environment.update({
        "CI": "true",
        "NPM_CONFIG_IGNORE_SCRIPTS": "true",
        "NPM_CONFIG_AUDIT": "false",
        "NPM_CONFIG_FUND": "false",
        "NPM_CONFIG_PROGRESS": "false",
        "NPM_CONFIG_UPDATE_NOTIFIER": "false",
    })

    try:
        result = subprocess.run(
            command,
            cwd=directory,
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
            f"npm timed out after {timeout} seconds.\n{output}"
        )

    except OSError as exc:
        return 1, f"Unable to execute npm: {exc}"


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
        if lockfile.stat().st_size > MAX_LOCKFILE_SIZE:
            raise LockfileError(
                f"Lockfile exceeds size limit: {lockfile}"
            )

        with lockfile.open("r", encoding="utf-8-sig") as handle:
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

    lockfile_version = data.get("lockfileVersion")

    if (
        not isinstance(lockfile_version, int)
        or isinstance(lockfile_version, bool)
        or lockfile_version not in {1, 2, 3}
    ):
        raise LockfileError(
            f"Unsupported lockfile version: {lockfile_version}"
        )

    packages = data.get("packages", {})

    if not isinstance(packages, dict):
        raise LockfileError(
            "Lockfile packages field must be an object."
        )

    manifest_data = validate_manifest(manifest)

    root_package = packages.get("")

    if isinstance(root_package, dict):
        lock_name = root_package.get("name")
        lock_version = root_package.get("version")

        manifest_name = manifest_data.get("name")
        manifest_version = manifest_data.get("version")

        if (
            lock_name
            and manifest_name
            and lock_name != manifest_name
        ):
            raise LockfileError(
                "Lockfile package name does not match package.json."
            )

        if (
            lock_version
            and manifest_version
            and lock_version != manifest_version
        ):
            raise LockfileError(
                "Lockfile package version does not match package.json."
            )

    return {
        "lockfile_version": lockfile_version,
        "package_count": max(0, len(packages) - 1),
        "size": lockfile.stat().st_size,
        "sha256": sha256_file(lockfile),
    }


def process_manifest(
    root: Path,
    manifest: Path,
    npm: str,
    timeout: int,
) -> dict[str, Any]:
    lockfile = manifest.parent / "package-lock.json"

    result = {
        "manifest": manifest.relative_to(root).as_posix(),
        "lockfile": lockfile.relative_to(root).as_posix(),
        "status": "FAILED",
        "return_code": None,
        "lockfile_version": None,
        "package_count": 0,
        "size": 0,
        "sha256": None,
        "message": "",
    }

    try:
        validate_manifest(manifest)

        original_manifest_hash = sha256_file(manifest)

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

        if not manifest.is_file() or manifest.is_symlink():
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
        result["message"] = "Lockfile generated and validated."

    except (LockfileError, OSError) as exc:
        result["message"] = str(exc)

    return result


def build_summary(
    results: list[dict[str, Any]],
    incomplete: bool,
) -> dict[str, Any]:
    successful = sum(
        item["status"] == "SUCCESS"
        for item in results
    )

    failed = sum(
        item["status"] == "FAILED"
        for item in results
    )

    return {
        "total_manifests": len(results),
        "successful": successful,
        "failed": failed,
        "incomplete_discovery": incomplete,
        "status": (
            "FAILED"
            if failed or incomplete
            else "SUCCESS"
        ),
    }


def write_report(
    root: Path,
    report: dict[str, Any],
) -> Path:
    directory = root / "repository-reports"

    if directory.is_symlink():
        raise LockfileError(
            "Report directory cannot be a symlink."
        )

    directory.mkdir(
        parents=True,
        exist_ok=True,
    )

    report_path = directory / "generate-lockfiles-report.json"

    if report_path.is_symlink():
        raise LockfileError(
            "Report file cannot be a symlink."
        )

    temporary = None

    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            newline="\n",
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
                ensure_ascii=True,
            )

            handle.write("\n")
            handle.flush()
            os.fsync(handle.fileno())

        os.replace(temporary, report_path)
        temporary = None

    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)

    return report_path


def print_summary(
    results: list[dict[str, Any]],
    summary: dict[str, Any],
) -> None:
    print_heading("MEDORBITS LOCKFILE GENERATOR")

    print(f"Manifests discovered : {summary['total_manifests']}")
    print(f"Successful           : {summary['successful']}")
    print(f"Failed               : {summary['failed']}")
    print(f"Final status         : {summary['status']}")

    if summary["incomplete_discovery"]:
        print("WARNING: Manifest discovery reached its configured limit.")

    for item in results:
        print()
        print(f"[{item['status']}] {item['manifest']}")

        if item["status"] == "SUCCESS":
            print(f"  Lockfile version: {item['lockfile_version']}")
            print(f"  Package count   : {item['package_count']}")
            print(f"  File size       : {item['size']}")
            print(f"  SHA-256         : {item['sha256']}")
        else:
            print(f"  Error: {item['message']}")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog="generate-lockfiles",
        description=TOOL_NAME,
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
        help="Fail if any lockfile generation fails.",
    )

    parser.add_argument(
        "--no-report",
        action="store_true",
        help="Disable JSON report generation.",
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
        default=NPM_TIMEOUT,
        help="npm execution timeout in seconds.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=VERSION,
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

    return args


def main() -> int:
    try:
        args = parse_args()

        root = validate_root(args.root)
        npm = find_npm()

        print_heading(f"{TOOL_NAME} v{VERSION}")

        print(f"Repository: {root}")
        print(f"npm: {npm}")

        manifests, incomplete = discover_manifests(
            root,
            args.max_manifests,
        )

        if incomplete:
            print(
                "WARNING: Manifest discovery reached the configured limit."
            )

        if not manifests:
            print("No package.json files found.")
            return 1 if args.strict else 0

        selected, workspace_roots = identify_workspace_roots(
            manifests,
            root,
        )

        print(f"Package manifests found: {len(manifests)}")
        print(f"Workspace roots found: {len(workspace_roots)}")
        print(f"Lockfile operations: {len(selected)}")

        if not selected:
            print("No independent package roots require lockfile generation.")
            return 1 if args.strict else 0

        results = []

        for index, manifest in enumerate(selected, start=1):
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
            )

            results.append(result)

            if result["status"] == "SUCCESS":
                print("Lockfile generated successfully.")
            else:
                print(f"Generation failed: {result['message']}")

        summary = build_summary(
            results,
            incomplete,
        )

        report = {
            "tool": TOOL_NAME,
            "version": VERSION,
            "timestamp": utc_now(),
            "repository": str(root),
            "npm_executable": npm,
            "workspace_roots": [
                {
                    "directory": str(Path(directory).relative_to(root)),
                    "patterns": patterns,
                }
                for directory, patterns in workspace_roots.items()
            ],
            "summary": summary,
            "results": results,
        }

        print_summary(
            results,
            summary,
        )

        if not args.no_report:
            report_path = write_report(
                root,
                report,
            )
            print(f"\nReport generated: {report_path}")

        if args.strict and (
            summary["failed"] > 0
            or summary["incomplete_discovery"]
        ):
            return 1

        return 0

    except LockfileError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2

    except KeyboardInterrupt:
        print("\nOperation interrupted.", file=sys.stderr)
        return 130

    except OSError as exc:
        print(f"SYSTEM ERROR: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
