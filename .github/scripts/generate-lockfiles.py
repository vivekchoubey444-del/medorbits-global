
#!/usr/bin/env python3

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys

from datetime import datetime, timezone
from pathlib import Path
from typing import Any


VERSION = “2.0.0”

IGNORED_DIRS = {
    “.git”,
    “.venv”,
    “venv”,
    “__pycache__”,
    “node_modules”,
    “dist”,
    “build”,
    “coverage”,
    “.next”,
    “.nuxt”,
    “.turbo”,
    “.cache”,
    “.repair-backups”,
    “.npm”,
}

MAX_MANIFEST_SIZE = 5 * 1024 * 1024
NPM_TIMEOUT = 600

NPM_ARGUMENTS = [
    “install”,
    “—package-lock-only”,
    “—ignore-scripts”,
    “—no-audit”,
    “—no-fund”,
    “—no-progress”,
    “—no-update-notifier”,
]


class LockfileError(Exception):
    pass


def timestamp() -> str:
    return datetime.now(timezone.utc).isoformat()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open(“rb”) as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b””):
            digest.update(chunk)

    return digest.hexdigest()


def validate_root(path: Path) -> Path:
    root = path.expanduser()

    if root.is_symlink():
        raise LockfileError(“Repository root cannot be a symlink.”)

    try:
        root = root.resolve(strict=True)
    except OSError as exc:
        raise LockfileError(
            f”Cannot resolve repository root: {exc}”
        ) from exc

    if not root.is_dir():
        raise LockfileError(“Repository root is not a directory.”)

    return root


def find_npm() -> str:
    npm = shutil.which(“npm”)

    if not npm:
        raise LockfileError(
            “npm was not found. Install Node.js and npm before running this script.”
        )

    return npm


def validate_manifest(path: Path) -> dict[str, Any]:
    if path.is_symlink():
        raise LockfileError(
            f”Symlinked package.json is not supported: {path}”
        )

    try:
        if path.stat().st_size > MAX_MANIFEST_SIZE:
            raise LockfileError(
                f”package.json exceeds the size limit: {path}”
            )

        with path.open(“r”, encoding=“utf-8-sig”) as handle:
            data = json.load(handle)

    except json.JSONDecodeError as exc:
        raise LockfileError(
            f”Invalid package.json at {path}: {exc}”
        ) from exc

    except OSError as exc:
        raise LockfileError(
            f”Cannot read package.json at {path}: {exc}”
        ) from exc

    if not isinstance(data, dict):
        raise LockfileError(
            f”package.json must contain a JSON object: {path}”
        )

    if not isinstance(data.get(“name”, “”), str):
        raise LockfileError(
            f”Invalid package name in {path}”
        )

    if not isinstance(data.get(“version”, “”), str):
        raise LockfileError(
            f”Invalid package version in {path}”
        )

    for field in (
        “dependencies”,
        “devDependencies”,
        “peerDependencies”,
        “optionalDependencies”,
    ):
        value = data.get(field, {})

        if not isinstance(value, dict):
            raise LockfileError(
                f”{field} must be a JSON object in {path}”
            )

    return data


def discover_manifests(
    root: Path,
    max_manifests: int,
) -> tuple[list[Path], bool]:
    manifests = []
    incomplete = False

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

        if “package.json” not in filenames:
            continue

        manifest = current_path / “package.json”

        if manifest.is_symlink() or not manifest.is_file():
            continue

        manifests.append(manifest)

        if len(manifests) >= max_manifests:
            incomplete = True
            break

    return sorted(manifests), incomplete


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

    environment[“CI”] = “true”
    environment[“npm_config_audit”] = “false”
    environment[“npm_config_fund”] = “false”
    environment[“npm_config_progress”] = “false”
    environment[“npm_config_update_notifier”] = “false”

    try:
        result = subprocess.run(
            command,
            cwd=directory,
            env=environment,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding=“utf-8”,
            errors=“replace”,
            timeout=timeout,
            check=False,
            shell=False,
        )

        output = result.stdout or “”

        return result.returncode, output

    except subprocess.TimeoutExpired as exc:
        output = exc.stdout or “”

        if isinstance(output, bytes):
            output = output.decode(
                “utf-8”,
                errors=“replace”,
            )

        return 124, f”npm timed out after {timeout} seconds.\n{output}”

    except OSError as exc:
        return 1, f”Unable to execute npm: {exc}”


def validate_lockfile(
    manifest: Path,
    lockfile: Path,
) -> dict[str, Any]:
    if lockfile.is_symlink():
        raise LockfileError(
            f”Generated lockfile is a symlink: {lockfile}”
        )

    if not lockfile.is_file():
        raise LockfileError(
            f”npm did not generate package-lock.json: {lockfile}”
        )

    try:
        if lockfile.stat().st_size > MAX_MANIFEST_SIZE * 20:
            raise LockfileError(
                f”Generated lockfile exceeds size limit: {lockfile}”
            )

        with lockfile.open(“r”, encoding=“utf-8-sig”) as handle:
            data = json.load(handle)

    except json.JSONDecodeError as exc:
        raise LockfileError(
            f”Generated lockfile contains invalid JSON: {exc}”
        ) from exc

    except OSError as exc:
        raise LockfileError(
            f”Cannot read generated lockfile: {exc}”
        ) from exc

    if not isinstance(data, dict):
        raise LockfileError(
            f”Lockfile root must be a JSON object: {lockfile}”
        )

    lockfile_version = data.get(“lockfileVersion”)

    if not isinstance(lockfile_version, int):
        raise LockfileError(
            f”Invalid lockfileVersion in {lockfile}”
        )

    if lockfile_version not in {1, 2, 3}:
        raise LockfileError(
            f”Unsupported lockfile version {lockfile_version}: {lockfile}”
        )

    packages = data.get(“packages”, {})

    if not isinstance(packages, dict):
        raise LockfileError(
            f”Invalid packages section in {lockfile}”
        )

    manifest_data = validate_manifest(manifest)

    root_package = packages.get(“”)

    if isinstance(root_package, dict):
        lock_name = root_package.get(“name”)
        lock_version = root_package.get(“version”)

        if (
            lock_name
            and manifest_data.get(“name”)
            and lock_name != manifest_data[“name”]
        ):
            raise LockfileError(
                f”Lockfile package name does not match {manifest}”
            )

        if (
            lock_version
            and manifest_data.get(“version”)
            and lock_version != manifest_data[“version”]
        ):
            raise LockfileError(
                f”Lockfile package version does not match {manifest}”
            )

    return {
        “lockfile_version”: lockfile_version,
        “package_count”: max(0, len(packages) - 1),
        “size”: lockfile.stat().st_size,
        “sha256”: sha256_file(lockfile),
    }


def process_manifest(
    root: Path,
    manifest: Path,
    npm: str,
    timeout: int,
) -> dict[str, Any]:
    relative_directory = manifest.parent.relative_to(root)

    lockfile = manifest.parent / “package-lock.json”

    result = {
        “directory”: relative_directory.as_posix() or “.”,
        “manifest”: manifest.relative_to(root).as_posix(),
        “lockfile”: lockfile.relative_to(root).as_posix(),
        “status”: “FAILED”,
        “return_code”: None,
        “lockfile_version”: None,
        “package_count”: 0,
        “size”: 0,
        “sha256”: None,
        “message”: “”,
    }

    try:
        validate_manifest(manifest)

        original_manifest_hash = sha256_file(manifest)

        return_code, output = run_npm(
            npm,
            manifest.parent,
            timeout,
        )

        result[“return_code”] = return_code

        if return_code != 0:
            result[“message”] = (
                output[-12000:]
                if output
                else “npm returned a non-zero exit code.”
            )
            return result

        if not manifest.is_file():
            raise LockfileError(
                “package.json disappeared during npm execution.”
            )

        current_manifest_hash = sha256_file(manifest)

        if current_manifest_hash != original_manifest_hash:
            raise LockfileError(
                “package.json changed during lockfile generation.”
            )

        details = validate_lockfile(
            manifest,
            lockfile,
        )

        result.update(details)
        result[“status”] = “SUCCESS”
        result[“message”] = “Lockfile generated and validated.”

        return result

    except (LockfileError, OSError) as exc:
        result[“message”] = str(exc)
        return result


def build_summary(
    results: list[dict[str, Any]],
    incomplete: bool,
) -> dict[str, Any]:
    successful = sum(
        1 for result in results
        if result[“status”] == “SUCCESS”
    )

    failed = sum(
        1 for result in results
        if result[“status”] == “FAILED”
    )

    return {
        “total_manifests”: len(results),
        “successful”: successful,
        “failed”: failed,
        “incomplete_discovery”: incomplete,
        “status”: (
            “FAILED”
            if failed or incomplete
            else “SUCCESS”
        ),
    }


def write_report(
    root: Path,
    report: dict[str, Any],
) -> Path:
    report_directory = root / “repository-reports”

    if report_directory.is_symlink():
        raise LockfileError(
            “Report directory cannot be a symlink.”
        )

    report_directory.mkdir(
        parents=True,
        exist_ok=True,
    )

    report_path = (
        report_directory
        / “generate-lockfiles-report.json”
    )

    if report_path.is_symlink():
        raise LockfileError(
            “Report file cannot be a symlink.”
        )

    temporary = None

    try:
        with tempfile.NamedTemporaryFile(
            mode=“w”,
            encoding=“utf-8”,
            newline=“\n”,
            dir=report_directory,
            prefix=“.lockfiles-“,
            suffix=“.tmp”,
            delete=False,
        ) as handle:
            temporary = Path(handle.name)

            json.dump(
                report,
                handle,
                indent=2,
                ensure_ascii=False,
            )

            handle.write(“\n”)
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
    print()
    print(“=“ * 72)
    print(“MEDORBITS PACKAGE LOCKFILE GENERATOR”)
    print(“=“ * 72)

    print(f”Total manifests : {summary[‘total_manifests’]}”)
    print(f”Successful      : {summary[‘successful’]}”)
    print(f”Failed          : {summary[‘failed’]}”)
    print(f”Status          : {summary[‘status’]}”)

    if summary[“incomplete_discovery”]:
        print(“WARNING: Manifest discovery reached its configured limit.”)

    print()
    print(“-“ * 72)

    for result in results:
        print(
            f”[{result[‘status’]}] “
            f”{result[‘manifest’]}”
        )

        if result[“status”] == “SUCCESS”:
            print(
                f”  Lockfile version: “
                f”{result[‘lockfile_version’]}”
            )
            print(
                f”  Packages        : “
                f”{result[‘package_count’]}”
            )
            print(
                f”  SHA-256         : “
                f”{result[‘sha256’]}”
            )
        else:
            print(f”  Error: {result[‘message’]}”)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog=“generate-lockfiles”,
        description=“Generate and validate MedOrbits npm package lockfiles.”,
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=Path.cwd(),
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Return exit code 1 if any manifest fails.”,
    )

    parser.add_argument(
        “—no-report”,
        action=“store_true”,
        help=“Do not write a JSON report.”,
    )

    parser.add_argument(
        “—max-manifests”,
        type=int,
        default=1000,
        help=“Maximum package.json files to process.”,
    )

    parser.add_argument(
        “—timeout”,
        type=int,
        default=NPM_TIMEOUT,
        help=“npm timeout in seconds for each manifest.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=VERSION,
    )

    args = parser.parse_args()

    if not 1 <= args.max_manifests <= 100000:
        parser.error(“—max-manifests must be between 1 and 100000.”)

    if not 1 <= args.timeout <= 3600:
        parser.error(“—timeout must be between 1 and 3600.”)

    return args


def main() -> int:
    try:
        args = parse_args()

        root = validate_root(args.root)
        npm = find_npm()

        print(f”MedOrbits Lockfile Generator {VERSION}”)
        print(f”Repository: {root}”)
        print(f”npm: {npm}”)

        manifests, incomplete = discover_manifests(
            root,
            args.max_manifests,
        )

        if not manifests:
            print(“No package.json files found.”)
            return 1 if args.strict else 0

        print(f”Discovered manifests: {len(manifests)}”)

        results = []

        for index, manifest in enumerate(manifests, start=1):
            print(
                f”[{index}/{len(manifests)}] “
                f”Processing {manifest.relative_to(root)}”
            )

            result = process_manifest(
                root,
                manifest,
                npm,
                args.timeout,
            )

            results.append(result)

            if result[“status”] == “SUCCESS”:
                print(“  Lockfile generated successfully.”)
            else:
                print(f”  Failed: {result[‘message’]}”)

        summary = build_summary(
            results,
            incomplete,
        )

        report = {
            “tool”: “MedOrbits Lockfile Generator”,
            “version”: VERSION,
            “timestamp”: timestamp(),
            “repository”: str(root),
            “npm_executable”: npm,
            “summary”: summary,
            “results”: results,
        }

        print_summary(results, summary)

        if not args.no_report:
            report_path = write_report(
                root,
                report,
            )
            print(f”\nReport: {report_path}”)

        if args.strict:
            if summary[“failed”] or summary[“incomplete_discovery”]:
                return 1

        return 0

    except LockfileError as exc:
        print(f”ERROR: {exc}”, file=sys.stderr)
        return 2

    except KeyboardInterrupt:
        print(“\nOperation interrupted.”, file=sys.stderr)
        return 130

    except OSError as exc:
        print(f”SYSTEM ERROR: {exc}”, file=sys.stderr)
        return 2


if __name__ == “__main__”:
    raise SystemExit(main())
