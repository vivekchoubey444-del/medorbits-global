
#!/usr/bin/env python3
“””
MedOrbits — Secure Repository Repair Auditor
File: /repair_medorbits.py
Revision: 4.0.0
Project: MedOrbits 3.0.0

Purpose:
    Read-only repository audit under repair-config.json.

Checks:
    - Explicit script allowlist authorization.
    - Repair policy configuration.
    - Python syntax using AST (never executes Python files).
    - JSON syntax and duplicate keys.
    - package.json metadata.
    - package-lock.json consistency.
    - Smart-quote corruption indicators.
    - Optional YAML syntax when PyYAML is already installed.

Security:
    - No file modifications.
    - No file deletion.
    - No automatic repairs.
    - No subprocesses or external commands.
    - No network access.
    - No dependency installation.
    - No database access.
    - No deployment or Git operations.
    - No secret or environment-file inspection.
    - No symlink or hardlink traversal.
    - No execution of repository scripts.

Run from the repository root:
    python repair_medorbits.py

Authorization:
    Add “repair_medorbits.py” to execution_policy.approved_python_scripts
    in repair-config.json only after reviewing and approving this script.
“””

from __future__ import annotations

import ast
import json
import os
import sys
from pathlib import Path
from typing import Any

VERSION = “4.0.0”
CONFIG_NAME = “repair-config.json”
SCRIPT_NAME = “repair_medorbits.py”

MAX_FILE_SIZE = 10_485_760
MAX_FILES = 10_000
MAX_JSON_DEPTH = 100

EXCLUDED_DIRS = {
    “.git”,
    “.repair-backups”,
    “node_modules”,
    “.venv”,
    “venv”,
    “__pycache__”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “.next”,
    “.nuxt”,
    “dist”,
    “build”,
    “coverage”,
    “backups”,
    “uploads”,
    “logs”,
}

APPROVED_EXTENSIONS = {
    “.py”,
    “.js”,
    “.mjs”,
    “.cjs”,
    “.json”,
    “.yml”,
    “.yaml”,
    “.html”,
    “.css”,
    “.sh”,
    “.md”,
    “.txt”,
}

SMART_QUOTES = {
    “\u201c”: ‘”’,
    “\u201d”: ‘”’,
    “\u2018”: “’”,
    “\u2019”: “’”,
}

PASS = 0
FAIL = 0
WARN = 0
INFO = 0


def report(level: str, message: str) -> None:
    global PASS, FAIL, WARN, INFO

    labels = {
        “PASS”: “[PASS]”,
        “FAIL”: “[FAIL]”,
        “WARN”: “[WARN]”,
        “INFO”: “[INFO]”,
    }

    print(f”{labels[level]} {message}”)

    if level == “PASS”:
        PASS += 1
    elif level == “FAIL”:
        FAIL += 1
    elif level == “WARN”:
        WARN += 1
    else:
        INFO += 1


def section(title: str) -> None:
    print()
    print(“=“ * 72)
    print(title)
    print(“=“ * 72)


def safe_regular_file(path: Path) -> bool:
    “””Reject missing files, symlinks, non-regular files and hardlinks.”””

    try:
        if path.is_symlink():
            return False

        if not path.exists() or not path.is_file():
            return False

        stat = path.stat(follow_symlinks=False)

        if stat.st_nlink != 1:
            return False

        if stat.st_size > MAX_FILE_SIZE:
            return False

        return True

    except OSError:
        return False


def read_text(path: Path) -> str:
    if not safe_regular_file(path):
        raise ValueError(f”Unsafe or inaccessible file: {path}”)

    return path.read_text(encoding=“utf-8-sig”)


def reject_duplicate_keys(pairs: list[tuple[str, Any]]) -> dict:
    result = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(f”Duplicate JSON key: {key!r}”)
        result[key] = value

    return result


def check_json_depth(value: Any, depth: int = 0) -> None:
    if depth > MAX_JSON_DEPTH:
        raise ValueError(
            f”JSON nesting exceeds maximum depth of {MAX_JSON_DEPTH}”
        )

    if isinstance(value, dict):
        for key, item in value.items():
            check_json_depth(key, depth + 1)
            check_json_depth(item, depth + 1)

    elif isinstance(value, list):
        for item in value:
            check_json_depth(item, depth + 1)


def load_json(path: Path) -> Any:
    raw = read_text(path)

    value = json.loads(
        raw,
        object_pairs_hook=reject_duplicate_keys,
    )

    check_json_depth(value)

    return value


def resolve_repository_root() -> Path:
    root = Path.cwd().resolve()
    script = Path(__file__)

    if script.is_symlink():
        raise ValueError(“The audit script must not be a symlink”)

    resolved_script = script.resolve(strict=True)

    if resolved_script.parent != root:
        raise ValueError(
            “Run this script from the repository root containing “
            “repair_medorbits.py”
        )

    if not safe_regular_file(resolved_script):
        raise ValueError(“The audit script is not a safe regular file”)

    return root


def validate_policy(root: Path) -> bool:
    section(“01. REPAIR POLICY AUTHORIZATION”)

    config_path = root / CONFIG_NAME

    if not safe_regular_file(config_path):
        report(“FAIL”, “repair-config.json is missing or unsafe”)
        return False

    try:
        config = load_json(config_path)
    except (OSError, UnicodeError, ValueError, json.JSONDecodeError) as exc:
        report(“FAIL”, f”Cannot read repair policy: {exc}”)
        return False

    if not isinstance(config, dict):
        report(“FAIL”, “Repair configuration must be a JSON object”)
        return False

    execution = config.get(“execution_policy”)

    if not isinstance(execution, dict):
        report(“FAIL”, “execution_policy is missing or invalid”)
        return False

    if execution.get(“mode”) != “explicit_allowlist”:
        report(“FAIL”, “Execution mode must be explicit_allowlist”)
        return False

    if execution.get(“default_action”) != “deny”:
        report(“FAIL”, “Default action must be deny”)
        return False

    if execution.get(“execute_all_python_files”) is not False:
        report(“FAIL”, “execute_all_python_files must be false”)
        return False

    if execution.get(“execute_unlisted_scripts”) is not False:
        report(“FAIL”, “execute_unlisted_scripts must be false”)
        return False

    approved = execution.get(“approved_python_scripts”)

    if not isinstance(approved, list):
        report(“FAIL”, “approved_python_scripts must be a list”)
        return False

    if SCRIPT_NAME not in approved:
        report(
            “FAIL”,
            f”{SCRIPT_NAME} is not approved by the explicit allowlist”,
        )
        report(
            “INFO”,
            “Review the script before explicitly adding it to “
            “approved_python_scripts”,
        )
        return False

    if not all(isinstance(item, str) for item in approved):
        report(“FAIL”, “Allowlist contains an invalid entry”)
        return False

    path_policy = config.get(“path_policy”)

    if not isinstance(path_policy, dict):
        report(“FAIL”, “path_policy is missing or invalid”)
        return False

    if path_policy.get(“allow_symlinks”) is not False:
        report(“FAIL”, “Symlink access must remain disabled”)
        return False

    if path_policy.get(“allow_outside_repository”) is not False:
        report(“FAIL”, “Outside-repository access must remain disabled”)
        return False

    if path_policy.get(“allow_path_traversal”) is not False:
        report(“FAIL”, “Path traversal must remain disabled”)
        return False

    report(“PASS”, “Explicit allowlist authorization verified”)
    report(“PASS”, “Deny-by-default execution policy verified”)
    report(“PASS”, “Symlink and outside-repository restrictions verified”)

    return True


def iter_repository_files(root: Path):
    count = 0

    for current, directories, filenames in os.walk(
        root,
        topdown=True,
        followlinks=False,
    ):
        current_path = Path(current)

        safe_directories = []

        for directory in sorted(directories):
            candidate = current_path / directory

            if directory in EXCLUDED_DIRS:
                continue

            if directory.startswith(“.”):
                continue

            if candidate.is_symlink():
                continue

            if candidate.is_dir():
                safe_directories.append(directory)

        directories[:] = safe_directories

        for filename in sorted(filenames):
            if filename.startswith(“.”):
                continue

            path = current_path / filename

            if path.suffix.lower() not in APPROVED_EXTENSIONS:
                continue

            if not safe_regular_file(path):
                continue

            try:
                path.relative_to(root)
            except ValueError:
                continue

            count += 1

            if count > MAX_FILES:
                raise RuntimeError(
                    f”Repository scan exceeded {MAX_FILES} files”
                )

            yield path


def validate_python(root: Path) -> tuple[int, list[str], int]:
    section(“02. PYTHON SOURCE VALIDATION”)

    checked = 0
    errors = []
    smart_quote_files = 0

    for path in iter_repository_files(root):
        if path.suffix.lower() != “.py”:
            continue

        checked += 1
        relative = path.relative_to(root)

        try:
            source = read_text(path)

            try:
                ast.parse(source, filename=str(relative))
            except SyntaxError as exc:
                errors.append(
                    f”{relative}:{exc.lineno or ‘?’}: {exc.msg}”
                )
                continue

            if any(character in source for character in SMART_QUOTES):
                smart_quote_files += 1
                report(
                    “WARN”,
                    f”Smart-quote characters found in {relative}; “
                    “manual review required”,
                )

        except (OSError, UnicodeError, ValueError) as exc:
            errors.append(f”{relative}: {exc}”)

    report(“INFO”, f”Python files inspected: {checked}”)

    if errors:
        for error in errors:
            report(“FAIL”, error)
    else:
        report(“PASS”, “Python AST syntax validation passed”)

    if smart_quote_files == 0:
        report(“PASS”, “No smart-quote corruption indicators found”)
    else:
        report(
            “WARN”,
            f”Smart quotes detected in {smart_quote_files} Python file(s)”,
        )

    return checked, errors, smart_quote_files


def validate_json_files(root: Path) -> tuple[int, list[str]]:
    section(“03. JSON VALIDATION”)

    checked = 0
    errors = []

    for path in iter_repository_files(root):
        if path.suffix.lower() != “.json”:
            continue

        checked += 1
        relative = path.relative_to(root)

        try:
            load_json(path)
        except (
            OSError,
            UnicodeError,
            ValueError,
            json.JSONDecodeError,
        ) as exc:
            errors.append(f”{relative}: {exc}”)

    report(“INFO”, f”JSON files inspected: {checked}”)

    if errors:
        for error in errors:
            report(“FAIL”, error)
    else:
        report(“PASS”, “JSON syntax and duplicate-key checks passed”)

    return checked, errors


def validate_package_metadata(
    root: Path,
) -> tuple[dict[str, Any] | None, str | None]:
    section(“04. PACKAGE METADATA”)

    package_path = root / “package.json”

    if not safe_regular_file(package_path):
        return None, “package.json is missing or unsafe”

    try:
        package = load_json(package_path)
    except (
        OSError,
        UnicodeError,
        ValueError,
        json.JSONDecodeError,
    ) as exc:
        return None, f”package.json is invalid: {exc}”

    if not isinstance(package, dict):
        return None, “package.json must contain a JSON object”

    name = package.get(“name”)
    version = package.get(“version”)

    if not isinstance(name, str) or not name.strip():
        return None, “package.json has no valid package name”

    if not isinstance(version, str) or not version.strip():
        return None, “package.json has no valid package version”

    report(“PASS”, f”Package name: {name}”)
    report(“PASS”, f”Package version: {version}”)

    if package.get(“private”) is True:
        report(
            “WARN”,
            “package.json has private=true; npm publishing is blocked”,
        )
    else:
        report(“PASS”, “Package is not marked private”)

    if package.get(“type”) == “module”:
        report(“PASS”, “ES module package configuration detected”)
    else:
        report(“INFO”, “Package is not explicitly configured as ESM”)

    engines = package.get(“engines”)

    if isinstance(engines, dict):
        report(
            “INFO”,
            f”Declared Node.js requirement: {engines.get(‘node’, ‘not specified’)}”,
        )

    return package, None


def validate_lockfile(
    root: Path,
    package: dict[str, Any] | None,
) -> bool:
    section(“05. NPM LOCKFILE VALIDATION”)

    lock_path = root / “package-lock.json”

    if not safe_regular_file(lock_path):
        report(“FAIL”, “package-lock.json is missing or unsafe”)
        return False

    if package is None:
        report(“FAIL”, “Cannot validate lockfile without valid package.json”)
        return False

    try:
        lock = load_json(lock_path)
    except (
        OSError,
        UnicodeError,
        ValueError,
        json.JSONDecodeError,
    ) as exc:
        report(“FAIL”, f”Invalid package-lock.json: {exc}”)
        return False

    if not isinstance(lock, dict):
        report(“FAIL”, “package-lock.json must contain an object”)
        return False

    lock_version = lock.get(“lockfileVersion”)

    if lock_version not in (2, 3):
        report(
            “FAIL”,
            f”Unsupported lockfileVersion: {lock_version!r}”,
        )
        return False

    if lock.get(“name”) != package.get(“name”):
        report(“FAIL”, “Lockfile package name differs from package.json”)
        return False

    if lock.get(“version”) != package.get(“version”):
        report(“FAIL”, “Lockfile package version differs from package.json”)
        return False

    packages = lock.get(“packages”)

    if isinstance(packages, dict):
        root_package = packages.get(“”)

        if isinstance(root_package, dict):
            if root_package.get(“name”) not in (
                None,
                package.get(“name”),
            ):
                report(“FAIL”, “Root package name mismatch”)
                return False

            if root_package.get(“version”) not in (
                None,
                package.get(“version”),
            ):
                report(“FAIL”, “Root package version mismatch”)
                return False

    report(“PASS”, f”Lockfile version {lock_version} validated”)
    report(“PASS”, “Lockfile package metadata matches package.json”)

    return True


def validate_yaml_files(root: Path) -> tuple[int, list[str]]:
    section(“06. YAML VALIDATION”)

    try:
        import yaml
    except ImportError:
        report(
            “WARN”,
            “PyYAML is not installed; YAML validation skipped”,
        )
        report(
            “INFO”,
            “No dependency installation was attempted”,
        )
        return 0, []

    checked = 0
    errors = []

    class UniqueLoader(yaml.SafeLoader):
        pass

    def unique_mapping(loader, node, deep=False):
        mapping = {}

        for key_node, value_node in node.value:
            key = loader.construct_object(key_node, deep=deep)

            try:
                duplicate = key in mapping
            except TypeError as exc:
                raise yaml.constructor.ConstructorError(
                    “while constructing a mapping”,
                    node.start_mark,
                    f”unhashable key: {key!r}”,
                    key_node.start_mark,
                ) from exc

            if duplicate:
                raise yaml.constructor.ConstructorError(
                    “while constructing a mapping”,
                    node.start_mark,
                    f”duplicate key: {key!r}”,
                    key_node.start_mark,
                )

            mapping[key] = loader.construct_object(
                value_node,
                deep=deep,
            )

        return mapping

    UniqueLoader.add_constructor(
        yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG,
        unique_mapping,
    )

    for path in iter_repository_files(root):
        if path.suffix.lower() not in {“.yaml”, “.yml”}:
            continue

        checked += 1
        relative = path.relative_to(root)

        try:
            with path.open(“r”, encoding=“utf-8-sig”) as handle:
                list(yaml.load_all(handle, Loader=UniqueLoader))
        except (
            OSError,
            UnicodeError,
            yaml.YAMLError,
        ) as exc:
            errors.append(f”{relative}: {exc}”)

    report(“INFO”, f”YAML files inspected: {checked}”)

    if errors:
        for error in errors:
            report(“FAIL”, error)
    else:
        report(“PASS”, “YAML syntax and duplicate-key checks passed”)

    return checked, errors


def main() -> int:
    print(“=“ * 72)
    print(“MEDORBITS SECURE REPOSITORY AUDITOR”)
    print(f”Revision: {VERSION}”)
    print(“Mode: READ ONLY”)
    print(“External commands: DISABLED”)
    print(“Network: DISABLED”)
    print(“Automatic repairs: DISABLED”)
    print(“=“ * 72)

    try:
        root = resolve_repository_root()
    except (OSError, RuntimeError, ValueError) as exc:
        report(“FAIL”, str(exc))
        return 2

    print(f”Repository: {root}”)

    if not validate_policy(root):
        section(“AUTHORIZATION RESULT”)
        report(“FAIL”, “Audit stopped because authorization failed”)
        return 2

    _, python_errors, _ = validate_python(root)
    json_count, json_errors = validate_json_files(root)

    package, package_error = validate_package_metadata(root)

    if package_error:
        report(“FAIL”, package_error)

    lock_ok = validate_lockfile(root, package)

    _, yaml_errors = validate_yaml_files(root)

    section(“07. FINAL AUDIT SUMMARY”)

    print(f”Passed checks: {PASS}”)
    print(f”Failed checks: {FAIL}”)
    print(f”Warnings:      {WARN}”)
    print(f”Information:   {INFO}”)

    print(f”JSON files inspected: {json_count}”)
    print(f”Python syntax errors: {len(python_errors)}”)
    print(f”JSON errors:          {len(json_errors)}”)
    print(f”YAML errors:          {len(yaml_errors)}”)
    print(f”Lockfile valid:       {‘yes’ if lock_ok else ‘no’}”)

    print()
    print(“No repository files were modified.”)
    print(“No backups or installations were created.”)
    print(“No repository scripts were executed.”)

    if FAIL:
        print(“\nRESULT: AUDIT FAILED — review the reported errors.”)
        return 1

    if WARN:
        print(“\nRESULT: AUDIT COMPLETED WITH WARNINGS.”)
        return 0

    print(“\nRESULT: ALL AVAILABLE READ-ONLY CHECKS PASSED.”)
    return 0


if __name__ == “__main__”:
    raise SystemExit(main())
