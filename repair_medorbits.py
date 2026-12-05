#!/usr/bin/env python3
"""
MedOrbits repository repair assistant.

Run from the repository root:
    python repair_medorbits.py
    python repair_medorbits.py --install-deps
    python repair_medorbits.py --install-deps --run-tests

Safety:
- Creates timestamped backups before modifying files.
- Never edits .env files or secret values.
- Only performs deterministic repairs: common smart-quote corruption in
  Python source, and regeneration of an invalid/missing npm lockfile.
- Reports remaining errors instead of guessing how to rewrite application code.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Iterable

EXCLUDED_DIRS = {
    ".git", ".repair-backups", "node_modules", ".venv", "venv",
    "__pycache__", ".pytest_cache", ".mypy_cache", ".ruff_cache",
    "dist", "build", "coverage",
}

SMART_QUOTES = {
    "\u201c": '"',  # left double quotation mark
    "\u201d": '"',  # right double quotation mark
    "\u2018": "'",  # left single quotation mark
    "\u2019": "'",  # right single quotation mark
}

def run(command: list[str], root: Path, *, capture: bool = False) -> int:
    print("\n+ " + " ".join(command))
    try:
        result = subprocess.run(
            command,
            cwd=root,
            check=False,
            text=True,
            stdout=subprocess.PIPE if capture else None,
            stderr=subprocess.STDOUT if capture else None,
        )
    except FileNotFoundError:
        print(f"ERROR: executable not found: {command[0]}")
        return 127
    if capture and result.stdout:
        print(result.stdout.rstrip())
    if result.returncode:
        print(f"ERROR: command exited with code {result.returncode}")
    return result.returncode


def iter_files(root: Path, suffixes: set[str]) -> Iterable[Path]:
    for current, dirs, files in os.walk(root):
        dirs[:] = sorted(d for d in dirs if d not in EXCLUDED_DIRS)
        base = Path(current)
        for filename in sorted(files):
            path = base / filename
            if path.suffix.lower() in suffixes and not path.is_symlink():
                yield path


def backup_file(path: Path, root: Path, backup_root: Path) -> Path:
    relative = path.relative_to(root)
    destination = backup_root / relative
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(path, destination)
    return destination


def normalize_python_quotes(root: Path, backup_root: Path, dry_run: bool) -> tuple[int, list[str]]:
    changed = 0
    errors: list[str] = []
    for path in iter_files(root, {".py"}):
        try:
            original = path.read_text(encoding="utf-8")
        except UnicodeDecodeError as exc:
            errors.append(f"{path.relative_to(root)}: not valid UTF-8 ({exc})")
            continue
        except OSError as exc:
            errors.append(f"{path.relative_to(root)}: cannot read ({exc})")
            continue

        repaired = original.translate(str.maketrans(SMART_QUOTES))
        if repaired != original:
            changed += 1
            print(f"{'Would repair' if dry_run else 'Repairing'} Python quotes: {path.relative_to(root)}")
            if not dry_run:
                backup_file(path, root, backup_root)
                path.write_text(repaired, encoding="utf-8", newline="\n")
    return changed, errors


def validate_json_files(root: Path) -> tuple[int, list[str]]:
    checked = 0
    errors: list[str] = []
    for path in iter_files(root, {".json"}):
        checked += 1
        try:
            with path.open("r", encoding="utf-8") as handle:
                json.load(handle)
        except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
            errors.append(f"{path.relative_to(root)}: {exc}")
    return checked, errors


def package_metadata(root: Path) -> tuple[dict | None, str | None]:
    package_path = root / "package.json"
    if not package_path.is_file():
        return None, "package.json is missing"
    try:
        package = json.loads(package_path.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
        return None, f"package.json is invalid: {exc}"
    if not isinstance(package, dict):
        return None, "package.json must contain a JSON object"
    if not isinstance(package.get("name"), str) or not package["name"]:
        return None, "package.json has no valid name"
    if not isinstance(package.get("version"), str) or not package["version"]:
        return None, "package.json has no valid version"
    return package, None


def lockfile_is_valid(root: Path, package: dict) -> tuple[bool, str]:
    lock_path = root / "package-lock.json"
    if not lock_path.is_file():
        return False, "package-lock.json is missing"
    try:
        raw = lock_path.read_text(encoding="utf-8").strip()
        if not raw:
            return False, "package-lock.json is empty"
        lock = json.loads(raw)
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
        return False, f"package-lock.json is invalid: {exc}"

    if not isinstance(lock, dict):
        return False, "package-lock.json must contain a JSON object"
    if lock.get("lockfileVersion") not in (2, 3):
        return False, f"unsupported lockfileVersion: {lock.get('lockfileVersion')!r}"
    if lock.get("name") != package.get("name"):
        return False, "package-lock.json name does not match package.json"
    if lock.get("version") != package.get("version"):
        return False, "package-lock.json version does not match package.json"
    return True, "lockfile is valid"


def regenerate_lockfile(root: Path, backup_root: Path, dry_run: bool) -> bool:
    package, error = package_metadata(root)
    if error:
        print(f"ERROR: {error}. Lockfile regeneration stopped.")
        return False

    valid, reason = lockfile_is_valid(root, package)
    if valid:
        print(f"OK: {reason}")
        return True

    print(f"LOCKFILE REPAIR NEEDED: {reason}")
    lock_path = root / "package-lock.json"

    if dry_run:
        print("DRY RUN: would regenerate package-lock.json from package.json")
        return False

    if lock_path.exists() and not lock_path.is_symlink():
        backup_file(lock_path, root, backup_root)

    # npm generates a lockfile without installing packages or running lifecycle scripts.
    code = run(
        ["npm", "install", "--package-lock-only", "--ignore-scripts",
         "--no-audit", "--no-fund"],
        root,
    )
    if code:
        return False

    valid, reason = lockfile_is_valid(root, package)
    if not valid:
        print(f"ERROR: regenerated lockfile did not pass validation: {reason}")
        return False
    print("OK: package-lock.json regenerated and validated.")
    return True


def compile_python(root: Path) -> list[str]:
    failures: list[str] = []
    files = list(iter_files(root, {".py"}))
    for path in files:
        try:
            source = path.read_bytes()
            compile(source, str(path), "exec")
        except (SyntaxError, UnicodeDecodeError, OSError) as exc:
            failures.append(f"{path.relative_to(root)}: {exc}")
    print(f"Python syntax: checked {len(files)} file(s); {len(failures)} error(s).")
    return failures


def check_node_syntax(root: Path) -> list[str]:
    if shutil.which("node") is None:
        return ["Node.js is not installed; JavaScript syntax checks were skipped."]
    failures: list[str] = []
    js_files = list(iter_files(root, {".js", ".mjs", ".cjs"}))
    for path in js_files:
        code = run(["node", "--check", str(path)], root)
        if code:
            failures.append(str(path.relative_to(root)))
    print(f"JavaScript syntax: checked {len(js_files)} file(s); {len(failures)} error(s).")
    return failures


def main() -> int:
    parser = argparse.ArgumentParser(description="Safely repair common MedOrbits repository errors.")
    parser.add_argument("--root", default=".", help="Repository root (default: current directory)")
    parser.add_argument("--dry-run", action="store_true", help="Report changes without modifying files")
    parser.add_argument("--install-deps", action="store_true",
                        help="Run npm ci after lockfile repair (may run package lifecycle scripts)")
    parser.add_argument("--run-tests", action="store_true",
                        help="Run npm test after checks; requires dependencies to be installed")
    args = parser.parse_args()

    root = Path(args.root).resolve()
    if not (root / ".git").exists() and not (root / "package.json").is_file():
        print("ERROR: target does not look like a MedOrbits repository root.")
        print("Run this script from the folder containing package.json.")
        return 2

    timestamp = dt.datetime.now().strftime("%Y%m%d-%H%M%S")
    backup_root = root / ".repair-backups" / timestamp
    if not args.dry_run:
        backup_root.mkdir(parents=True, exist_ok=True)

    print("=" * 72)
    print("MEDORBITS SAFE REPAIR")
    print(f"Repository: {root}")
    print(f"Mode: {'DRY RUN' if args.dry_run else 'REPAIR'}")
    print("=" * 72)

    quote_count, read_errors = normalize_python_quotes(root, backup_root, args.dry_run)
    print(f"Python files with smart-quote changes: {quote_count}")
    if read_errors:
        print("\nPython read warnings:")
        for item in read_errors:
            print(f" - {item}")

    py_errors = compile_python(root)
    json_count, json_errors = validate_json_files(root)
    print(f"JSON validation: checked {json_count} file(s); {len(json_errors)} error(s).")
    for item in json_errors:
        print(f" - {item}")

    lock_ok = regenerate_lockfile(root, backup_root, args.dry_run)

    node_errors = check_node_syntax(root)

    if args.install_deps and not args.dry_run:
        if lock_ok:
            install_code = run(["npm", "ci", "--no-audit", "--no-fund"], root)
            if install_code:
                print("Dependency installation failed. Review npm output above.")
        else:
            print("Skipping npm ci because the lockfile is not valid.")
    elif args.install_deps and args.dry_run:
        print("DRY RUN: npm ci would be run after lockfile validation.")

    if args.run_tests and not args.dry_run:
        if (root / "node_modules").is_dir():
            run(["npm", "test"], root)
        else:
            print("Skipping npm test: node_modules is missing. Use --install-deps.")
    elif args.run_tests and args.dry_run:
        print("DRY RUN: npm test would be run after dependency installation.")

    remaining = len(read_errors) + len(py_errors) + len(json_errors) + len(node_errors)
    print("\n" + "=" * 72)
    print("REPAIR SUMMARY")
    print(f"Python files changed: {quote_count}")
    print(f"JSON files checked: {json_count}")
    print(f"Python syntax errors remaining: {len(py_errors)}")
    print(f"JSON errors remaining: {len(json_errors)}")
    print(f"JavaScript syntax errors remaining: {len(node_errors)}")
    print(f"Lockfile valid: {'yes' if lock_ok else 'no'}")
    if not args.dry_run:
        print(f"Backups: {backup_root}")
    print("=" * 72)

    if remaining or not lock_ok:
        print("RESULT: Some issues remain. Review the errors above; no arbitrary code was rewritten.")
        return 1
    print("RESULT: Deterministic repairs and repository syntax/JSON checks completed.")
    print("Run the GitHub Actions workflows again to test CI and deployment.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
