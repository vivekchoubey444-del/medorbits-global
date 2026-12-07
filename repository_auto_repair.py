
#!/usr/bin/env python3
“””
MEDORBITS - REPOSITORY AUTO REPAIR ENGINE
Version: 1.0.0

Purpose:
    Scan, diagnose, safely repair and revalidate a repository.

Features:
    - Repository-wide inspection
    - JSON and Python syntax validation
    - package.json validation
    - GitHub Actions YAML inspection
    - Explicit ESLint / Prettier autofix support
    - Backup before modifications
    - npm workflow execution
    - Failure logs and repair reports
    - Final Git change summary

Usage:
    python repository_auto_repair.py
    python repository_auto_repair.py —apply
    python repository_auto_repair.py —apply —timeout 300

Important:
    Does not disable tests, security checks, or CI requirements.
“””

from __future__ import annotations

import argparse
import ast
import datetime as dt
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

VERSION = “1.0.0”

ROOT = Path(__file__).resolve().parent

EXCLUDED_DIRS = {
    “.git”, “node_modules”, “.venv”, “venv”,
    “__pycache__”, “.next”, “dist”, “build”,
    “coverage”, “.repair-backups”, “.pytest_cache”,
    “.mypy_cache”, “.ruff_cache”
}

CHECK_NAMES = (
    “lint”,
    “typecheck”,
    “test”,
    “build”,
    “validate”,
    “security:audit”,
    “audit”,
    “format:check”,
)

FIX_NAMES = (
    “lint:fix”,
    “format:write”,
    “fix”,
)

REPORT: dict[str, Any] = {
    “version”: VERSION,
    “started”: None,
    “finished”: None,
    “mode”: None,
    “scanned”: 0,
    “errors”: [],
    “warnings”: [],
    “repairs”: [],
    “checks”: [],
}


def log(message: str) -> None:
    print(f”[MEDORBITS] {message}”, flush=True)


def relative(path: Path) -> str:
    try:
        return str(path.relative_to(ROOT))
    except ValueError:
        return str(path)


def excluded(path: Path) -> bool:
    return any(part in EXCLUDED_DIRS for part in path.parts)


def run_command(
    command: list[str],
    timeout: int,
    description: str,
) -> tuple[bool, str]:
    log(f”RUN: {description}”)

    try:
        result = subprocess.run(
            command,
            cwd=ROOT,
            capture_output=True,
            text=True,
            timeout=timeout,
            shell=False,
        )

        output = (result.stdout or “”) + “\n” + (result.stderr or “”)
        success = result.returncode == 0

        REPORT[“checks”].append({
            “name”: description,
            “command”: command,
            “returncode”: result.returncode,
            “success”: success,
            “output”: output[-15000:],
        })

        if success:
            log(f”PASS: {description}”)
        else:
            log(f”FAIL: {description}”)

        return success, output

    except subprocess.TimeoutExpired:
        message = f”Timed out: {description}”
        REPORT[“errors”].append(message)
        log(message)
        return False, message

    except FileNotFoundError:
        message = f”Command unavailable: {command[0]}”
        REPORT[“warnings”].append(message)
        log(message)
        return False, message

    except OSError as exc:
        message = f”{description}: {exc}”
        REPORT[“errors”].append(message)
        log(message)
        return False, message


def collect_files() -> list[Path]:
    files = []

    for current, directories, filenames in os.walk(ROOT):
        directories[:] = [
            name for name in directories
            if name not in EXCLUDED_DIRS
        ]

        for filename in filenames:
            path = Path(current) / filename

            if path.is_file() and not excluded(path.relative_to(ROOT)):
                files.append(path)

    return files


def backup_tracked_files() -> Path | None:
    “””Back up tracked Git files before applying modifications.”””

    git = shutil.which(“git”)
    if not git:
        REPORT[“warnings”].append(
            “Git unavailable; automatic modification is disabled.”
        )
        return None

    success, output = run_command(
        [git, “ls-files”, “-z”],
        60,
        “Collect tracked Git files”,
    )

    if not success:
        return None

    timestamp = dt.datetime.now().strftime(“%Y%m%d_%H%M%S”)
    backup_root = ROOT / “.repair-backups” / timestamp

    paths = [
        item for item in output.split(“\0”)
        if item
    ]

    try:
        for item in paths:
            source = ROOT / item

            if not source.is_file():
                continue

            destination = backup_root / item
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source, destination)

        log(f”Backup created: {backup_root}”)
        return backup_root

    except OSError as exc:
        REPORT[“errors”].append(f”Backup failed: {exc}”)
        log(f”BACKUP FAILURE: {exc}”)
        return None


def validate_json(path: Path) -> None:
    try:
        with path.open(“r”, encoding=“utf-8”) as file:
            json.load(file)

    except (json.JSONDecodeError, UnicodeDecodeError, OSError) as exc:
        REPORT[“errors”].append(
            f”Invalid JSON: {relative(path)}: {exc}”
        )


def validate_python(path: Path) -> None:
    try:
        source = path.read_text(encoding=“utf-8”)
        ast.parse(source, filename=str(path))

    except (SyntaxError, UnicodeDecodeError, OSError) as exc:
        REPORT[“errors”].append(
            f”Python error: {relative(path)}: {exc}”
        )


def validate_package(path: Path) -> dict[str, Any] | None:
    try:
        package = json.loads(path.read_text(encoding=“utf-8”))

        if not isinstance(package, dict):
            raise ValueError(“package.json must contain an object”)

        if not isinstance(package.get(“scripts”, {}), dict):
            raise ValueError(“scripts must be an object”)

        if not isinstance(package.get(“dependencies”, {}), dict):
            raise ValueError(“dependencies must be an object”)

        if not isinstance(package.get(“devDependencies”, {}), dict):
            raise ValueError(“devDependencies must be an object”)

        if not package.get(“name”):
            REPORT[“warnings”].append(
                “package.json has no package name”
            )

        if not package.get(“version”):
            REPORT[“warnings”].append(
                “package.json has no version”
            )

        return package

    except (ValueError, json.JSONDecodeError, OSError) as exc:
        REPORT[“errors”].append(
            f”package.json problem: {exc}”
        )
        return None


def inspect_yaml(path: Path) -> None:
    “””Use PyYAML if installed; otherwise report parser limitation.”””

    try:
        import yaml

        with path.open(“r”, encoding=“utf-8”) as file:
            yaml.safe_load(file)

    except ImportError:
        if path.name.endswith((“.yml”, “.yaml”)):
            REPORT[“warnings”].append(
                f”YAML not parser-validated (install PyYAML): “
                f”{relative(path)}”
            )

    except Exception as exc:
        REPORT[“errors”].append(
            f”YAML error: {relative(path)}: {exc}”
        )


def inspect_repository(files: list[Path]) -> dict[str, Any] | None:
    log(“Starting repository inspection...”)

    package = None

    for path in files:
        REPORT[“scanned”] += 1
        rel = relative(path)

        if path.name.endswith(“.json”):
            validate_json(path)

        if path.suffix == “.py”:
            validate_python(path)

        if path.name in (“package.json”,):
            package = validate_package(path)

        if (
            path.suffix in (“.yml”, “.yaml”)
            and “.github” in path.parts
        ):
            inspect_yaml(path)

        if path.name in (“package-lock.json”, “npm-shrinkwrap.json”):
            try:
                json.loads(path.read_text(encoding=“utf-8”))
            except Exception as exc:
                REPORT[“errors”].append(
                    f”Lockfile error: {rel}: {exc}”
                )

    log(f”Inspected {REPORT[‘scanned’]} files.”)
    return package


def apply_explicit_fixes(
    package: dict[str, Any],
    timeout: int,
) -> None:
    scripts = package.get(“scripts”, {})

    if not isinstance(scripts, dict):
        return

    for name in FIX_NAMES:
        if name not in scripts:
            continue

        success, output = run_command(
            [“npm”, “run”, name],
            timeout,
            f”Autofix: npm run {name}”,
        )

        if success:
            REPORT[“repairs”].append({
                “type”: “npm-autofix”,
                “script”: name,
                “success”: True,
            })
        else:
            REPORT[“warnings”].append(
                f”Autofix script failed: {name}”
            )

        if output:
            log(output[-2000:])


def run_workflows(
    package: dict[str, Any],
    timeout: int,
) -> None:
    scripts = package.get(“scripts”, {})

    for name in CHECK_NAMES:
        if name not in scripts:
            continue

        run_command(
            [“npm”, “run”, name],
            timeout,
            f”Workflow: npm run {name}”,
        )


def git_summary() -> None:
    git = shutil.which(“git”)

    if not git:
        return

    success, output = run_command(
        [git, “status”, “—short”],
        60,
        “Final Git status”,
    )

    if success:
        log(“Changed files:”)
        print(output or “(No changes detected)”)


def write_report() -> None:
    REPORT[“finished”] = dt.datetime.now(
        dt.timezone.utc
    ).isoformat()

    report_path = ROOT / “repository-repair-report.json”

    try:
        report_path.write_text(
            json.dumps(REPORT, indent=2, ensure_ascii=False),
            encoding=“utf-8”,
        )
        log(f”Report saved: {report_path.name}”)

    except OSError as exc:
        log(f”Could not write report: {exc}”)


def main() -> int:
    parser = argparse.ArgumentParser(
        description=“MedOrbits Repository Auto Repair Engine”
    )

    parser.add_argument(
        “—apply”,
        action=“store_true”,
        help=“Enable explicitly configured autofix scripts.”,
    )

    parser.add_argument(
        “—timeout”,
        type=int,
        default=180,
        help=“Timeout in seconds for each command.”,
    )

    args = parser.parse_args()

    if args.timeout < 1:
        parser.error(“—timeout must be positive”)

    REPORT[“started”] = dt.datetime.now(
        dt.timezone.utc
    ).isoformat()

    REPORT[“mode”] = “APPLY” if args.apply else “AUDIT ONLY”

    log(“=“ * 65)
    log(“MEDORBITS REPOSITORY AUTO REPAIR ENGINE”)
    log(f”Version: {VERSION}”)
    log(f”Mode: {REPORT[‘mode’]}”)
    log(“=“ * 65)

    files = collect_files()

    if args.apply:
        backup = backup_tracked_files()

        if backup is None:
            log(“Cannot safely apply fixes without a Git backup.”)
            REPORT[“errors”].append(
                “Modification aborted: Git backup unavailable.”
            )
            write_report()
            return 2

    package = inspect_repository(files)

    if package is None:
        log(“Cannot continue npm validation without valid package.json.”)
        write_report()
        return 1

    if not shutil.which(“npm”):
        REPORT[“errors”].append(“npm is not installed.”)
        write_report()
        return 2

    if args.apply:
        apply_explicit_fixes(package, args.timeout)

        # Recheck the repository after autofixes.
        REPORT[“errors”] = []
        REPORT[“warnings”] = []

        inspect_repository(collect_files())

        # Reload package metadata after any changes.
        package = validate_package(ROOT / “package.json”)

        if package is None:
            write_report()
            return 1

    run_workflows(package, args.timeout)
    git_summary()

    failed = [
        check for check in REPORT[“checks”]
        if not check[“success”]
        and check[“name”].startswith(“Workflow:”)
    ]

    log(“=“ * 65)
    log(f”Files inspected: {REPORT[‘scanned’]}”)
    log(f”Repairs recorded: {len(REPORT[‘repairs’])}”)
    log(f”Workflow failures: {len(failed)}”)
    log(f”Diagnostic errors: {len(REPORT[‘errors’])}”)
    log(“=“ * 65)

    write_report()

    if failed or REPORT[“errors”]:
        log(“RESULT: REPOSITORY NEEDS FURTHER REPAIR.”)
        return 1

    log(“RESULT: ALL EXECUTED CHECKS PASSED.”)
    return 0


if __name__ == “__main__”:
    sys.exit(main())
