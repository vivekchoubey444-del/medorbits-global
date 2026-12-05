
#!/usr/bin/env python3
"""
===============================================================================
MEDORBITS - REPOSITORY STRUCTURE VALIDATOR
File: .github/scripts/validate-repository.py
Version: 3.1.0

Purpose:
    Validate repository structure, essential configuration, package
    metadata, JSON files, GitHub configuration and maintenance scripts.

Features:
    - Required file and directory validation
    - Standard and GitHub validation profiles
    - Repository root detection and path safety
    - Git working-tree verification
    - package.json validation
    - package-lock.json consistency checks
    - Recursive JSON syntax validation
    - Duplicate JSON object-key detection
    - Python maintenance-script syntax validation
    - GitHub Actions workflow discovery
    - Environment example presence checks
    - Strict validation mode
    - CI-friendly reporting
    - Alternate repository root support
    - Read-only execution

Requirements:
    Python 3.10 or later.
    Git recommended.

Exit codes:
    0 = Validation passed
    1 = Validation errors detected
    2 = Execution or configuration error

Safety:
    This utility is read-only.
===============================================================================
"""

from __future__ import annotations

import argparse
import ast
import json
import os
import subprocess
import sys

from pathlib import Path
from typing import Any


# =============================================================================
# CONFIGURATION
# =============================================================================

VERSION = "3.1.0"

DEFAULT_ROOT = Path(__file__).resolve().parents[2]

REQUIRED_FILES = {
    "package.json",
    "package-lock.json",
    ".gitignore",
    "README.md",
}

REQUIRED_DIRECTORIES = {
    ".github",
    ".github/workflows",
    ".github/scripts",
}

GITHUB_REQUIRED_FILES = {
    ".github/README.md",
    ".github/CODEOWNERS",
    ".github/CONTRIBUTING.md",
    ".github/SECURITY.md",
    ".github/SUPPORT.md",
}

OPTIONAL_FILES = {
    ".env.example",
    "LICENSE",
    "CHANGELOG.md",
    ".github/FUNDING.yml",
    ".github/dependabot.yml",
    ".github/renovate.json",
    ".github/labeler.yml",
}

IGNORED_DIRECTORIES = {
    ".git",
    ".hg",
    ".svn",
    "node_modules",
    "vendor",
    "dist",
    "build",
    "coverage",
    ".next",
    ".nuxt",
    ".venv",
    "venv",
    "__pycache__",
    ".turbo",
}

MAX_JSON_SIZE = 5 * 1024 * 1024
MAX_PYTHON_SIZE = 2 * 1024 * 1024


# =============================================================================
# DATA MODEL
# =============================================================================

class DuplicateKeyError(ValueError):
    """Raised when a JSON object contains duplicate keys."""


class RepositoryReport:
    """Collect repository validation results."""

    def __init__(self) -> None:
        self.errors: list[str] = []
        self.warnings: list[str] = []
        self.passed: list[str] = []

    @property
    def success(self) -> bool:
        return not self.errors

    def add_error(self, message: str) -> None:
        self.errors.append(message)

    def add_warning(self, message: str) -> None:
        self.warnings.append(message)

    def add_pass(self, message: str) -> None:
        self.passed.append(message)


# =============================================================================
# PATH SAFETY
# =============================================================================

def safe_path(root: Path, relative_path: str) -> Path:
    """Resolve a repository-relative path without traversal."""

    root = root.resolve()

    candidate = (root / relative_path).resolve()

    try:
        candidate.relative_to(root)
    except ValueError as exc:
        raise ValueError(
            f"Path escapes repository root: {relative_path}"
        ) from exc

    return candidate


def validate_regular_file(
    path: Path,
    max_size: int,
) -> None:
    """Validate a regular file without accepting symbolic links."""

    if path.is_symlink():
        raise ValueError("Symbolic links are not permitted")

    resolved = path.resolve(strict=True)

    if not resolved.is_file():
        raise ValueError("Path is not a regular file")

    if resolved.stat().st_size > max_size:
        raise ValueError("File exceeds configured size limit")


# =============================================================================
# JSON VALIDATION
# =============================================================================

def reject_duplicate_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    """Reject duplicate JSON object keys."""

    result: dict[str, Any] = {}

    for key, value in pairs:

        if key in result:
            raise DuplicateKeyError(
                f"Duplicate JSON object key: {key}"
            )

        result[key] = value

    return result


def load_json_file(
    path: Path,
    max_size: int = MAX_JSON_SIZE,
) -> Any:
    """Load JSON with UTF-8, BOM, size and duplicate-key validation."""

    validate_regular_file(path, max_size)

    raw = path.read_bytes()

    if raw.startswith(b"\xef\xbb\xbf"):
        raise ValueError("UTF-8 BOM is not permitted")

    content = raw.decode("utf-8")

    return json.loads(
        content,
        object_pairs_hook=reject_duplicate_keys,
    )


# =============================================================================
# REQUIRED PATH VALIDATION
# =============================================================================

def validate_required_paths(
    root: Path,
    report: RepositoryReport,
    strict: bool,
    github_profile: bool,
) -> None:
    """Validate essential and optional repository paths."""

    for relative_path in sorted(REQUIRED_DIRECTORIES):

        path = safe_path(root, relative_path)

        if path.is_dir():

            report.add_pass(
                f"Directory exists: {relative_path}"
            )

        else:

            report.add_error(
                f"Required directory missing: {relative_path}"
            )

    for relative_path in sorted(REQUIRED_FILES):

        path = safe_path(root, relative_path)

        if path.is_file() and not path.is_symlink():

            report.add_pass(
                f"Required file exists: {relative_path}"
            )

        else:

            report.add_error(
                f"Required file missing or invalid: {relative_path}"
            )

    if github_profile:

        for relative_path in sorted(GITHUB_REQUIRED_FILES):

            path = safe_path(root, relative_path)

            if path.is_file() and not path.is_symlink():

                report.add_pass(
                    f"GitHub configuration exists: {relative_path}"
                )

            else:

                report.add_error(
                    f"GitHub configuration missing or invalid: {relative_path}"
                )

    for relative_path in sorted(OPTIONAL_FILES):

        path = safe_path(root, relative_path)

        if path.is_file() and not path.is_symlink():

            report.add_pass(
                f"Optional file exists: {relative_path}"
            )

        elif strict:

            report.add_error(
                f"Strict mode: recommended file missing: {relative_path}"
            )

        else:

            report.add_warning(
                f"Recommended file missing: {relative_path}"
            )


# =============================================================================
# GIT VALIDATION
# =============================================================================

def validate_git_repository(
    root: Path,
    report: RepositoryReport,
) -> None:
    """Verify the Git repository root."""

    try:

        result = subprocess.run(
            [
                "git",
                "-C",
                str(root),
                "rev-parse",
                "--show-toplevel",
            ],
            check=True,
            capture_output=True,
            text=True,
            timeout=10,
        )

        git_root = Path(
            result.stdout.strip()
        ).resolve()

        if git_root == root.resolve():

            report.add_pass(
                "Git repository root verified."
            )

        else:

            report.add_error(
                "Specified directory is not the Git repository root."
            )

    except FileNotFoundError:

        report.add_warning(
            "Git executable unavailable; Git validation skipped."
        )

    except subprocess.TimeoutExpired:

        report.add_error(
            "Git repository validation timed out."
        )

    except subprocess.CalledProcessError:

        report.add_error(
            "Git repository metadata could not be verified."
        )

    except OSError as exc:

        report.add_error(
            f"Git validation failed: {exc}"
        )


# =============================================================================
# PACKAGE VALIDATION
# =============================================================================

def validate_package(
    root: Path,
    report: RepositoryReport,
) -> None:
    """Validate package.json and package-lock.json."""

    package_file = safe_path(root, "package.json")
    lock_file = safe_path(root, "package-lock.json")

    if not package_file.is_file():
        return

    try:

        package = load_json_file(package_file)

    except (
        OSError,
        UnicodeError,
        json.JSONDecodeError,
        DuplicateKeyError,
        ValueError,
    ) as exc:

        report.add_error(
            f"Invalid package.json: {exc}"
        )

        return

    if not isinstance(package, dict):

        report.add_error(
            "package.json must contain a JSON object."
        )

        return

    package_name = package.get("name")
    package_version = package.get("version")

    if not isinstance(package_name, str) or not package_name.strip():

        report.add_error(
            "package.json is missing a valid package name."
        )

    else:

        report.add_pass(
            f"Package name: {package_name}"
        )

    if isinstance(package_version, str) and package_version.strip():

        report.add_pass(
            f"Package version: {package_version}"
        )

    else:

        report.add_warning(
            "Package version is missing or invalid."
        )

    engines = package.get("engines", {})

    if not isinstance(engines, dict):

        report.add_error(
            "package.json engines must be a JSON object."
        )

    elif isinstance(engines.get("node"), str):

        report.add_pass(
            f"Node.js requirement: {engines['node']}"
        )

    else:

        report.add_warning(
            "package.json does not declare engines.node."
        )

    scripts = package.get("scripts", {})

    if not isinstance(scripts, dict):

        report.add_error(
            "package.json scripts must be a JSON object."
        )

    else:

        report.add_pass(
            f"Configured npm scripts: {len(scripts)}"
        )

    for field in (
        "dependencies",
        "devDependencies",
        "optionalDependencies",
        "peerDependencies",
    ):

        dependencies = package.get(field, {})

        if not isinstance(dependencies, dict):

            report.add_error(
                f"package.json {field} must be an object."
            )

    if not lock_file.is_file():
        return

    try:

        lock = load_json_file(lock_file)

        if not isinstance(lock, dict):

            raise ValueError(
                "package-lock.json must contain a JSON object."
            )

        lock_name = lock.get("name")
        lock_version = lock.get("version")

        if (
            lock_name is not None
            and package_name is not None
            and lock_name != package_name
        ):

            report.add_error(
                "package.json and package-lock.json names differ."
            )

        if (
            lock_version is not None
            and package_version is not None
            and lock_version != package_version
        ):

            report.add_error(
                "package.json and package-lock.json versions differ."
            )

        lockfile_version = lock.get("lockfileVersion")

        if (
            not isinstance(lockfile_version, int)
            or isinstance(lockfile_version, bool)
            or lockfile_version not in (1, 2, 3)
        ):

            report.add_error(
                "package-lock.json has an unsupported lockfileVersion."
            )

        else:

            report.add_pass(
                f"npm lockfile version: {lockfile_version}"
            )

        if lockfile_version in (2, 3):

            packages = lock.get("packages")

            if not isinstance(packages, dict):

                report.add_error(
                    "Modern package-lock.json is missing packages."
                )

            else:

                root_package = packages.get("")

                if not isinstance(root_package, dict):

                    report.add_error(
                        "Lockfile is missing root package metadata."
                    )

                else:

                    root_name = root_package.get("name")
                    root_version = root_package.get("version")

                    if (
                        root_name is not None
                        and package_name is not None
                        and root_name != package_name
                    ):

                        report.add_error(
                            "Lockfile root package name mismatch."
                        )

                    if (
                        root_version is not None
                        and package_version is not None
                        and root_version != package_version
                    ):

                        report.add_error(
                            "Lockfile root package version mismatch."
                        )

        report.add_pass(
            "Package and lockfile validation completed."
        )

    except (
        OSError,
        UnicodeError,
        json.JSONDecodeError,
        DuplicateKeyError,
        ValueError,
    ) as exc:

        report.add_error(
            f"Invalid package-lock.json: {exc}"
        )


# =============================================================================
# RECURSIVE JSON VALIDATION
# =============================================================================

def validate_json_files(
    root: Path,
    report: RepositoryReport,
) -> None:
    """Validate repository JSON files recursively."""

    excluded_files = {
        "package.json",
        "package-lock.json",
    }

    checked = 0

    for current_root, directories, filenames in os.walk(
        root,
        followlinks=False,
    ):

        directories[:] = sorted(
            directory
            for directory in directories
            if (
                directory not in IGNORED_DIRECTORIES
                and not (
                    Path(current_root) / directory
                ).is_symlink()
            )
        )

        for filename in sorted(filenames):

            if not filename.lower().endswith(".json"):
                continue

            if filename in excluded_files:
                continue

            path = Path(current_root) / filename

            relative_path = path.relative_to(root)

            try:

                load_json_file(path)

                checked += 1

                report.add_pass(
                    f"Valid JSON: {relative_path}"
                )

            except (
                OSError,
                UnicodeError,
                json.JSONDecodeError,
                DuplicateKeyError,
                ValueError,
            ) as exc:

                report.add_error(
                    f"Invalid JSON {relative_path}: {exc}"
                )

    report.add_pass(
        f"Additional JSON files checked: {checked}"
    )


# =============================================================================
# PYTHON SCRIPT VALIDATION
# =============================================================================

def validate_python_scripts(
    root: Path,
    report: RepositoryReport,
) -> None:
    """Validate Python syntax in .github/scripts."""

    scripts_dir = safe_path(
        root,
        ".github/scripts",
    )

    if not scripts_dir.is_dir():
        return

    checked = 0

    for script in sorted(scripts_dir.rglob("*.py")):

        try:

            if script.is_symlink():
                raise ValueError("Symbolic links are not permitted")

            resolved = script.resolve(strict=True)
            resolved.relative_to(root.resolve())

            if resolved.stat().st_size > MAX_PYTHON_SIZE:

                raise ValueError(
                    "Python script exceeds size limit"
                )

            source = resolved.read_text(
                encoding="utf-8"
            )

            ast.parse(
                source,
                filename=str(script),
            )

            checked += 1

            report.add_pass(
                f"Python syntax valid: {script.relative_to(root)}"
            )

        except (
            OSError,
            UnicodeError,
            SyntaxError,
            ValueError,
        ) as exc:

            report.add_error(
                f"Python validation failed "
                f"for {script.relative_to(root)}: {exc}"
            )

    report.add_pass(
        f"Python maintenance scripts checked: {checked}"
    )


# =============================================================================
# GITHUB CONFIGURATION VALIDATION
# =============================================================================

def validate_github_directory(
    root: Path,
    report: RepositoryReport,
) -> None:
    """Discover GitHub workflows and maintenance scripts."""

    workflows_dir = safe_path(
        root,
        ".github/workflows",
    )

    if workflows_dir.is_dir():

        workflow_files = [
            path
            for path in workflows_dir.iterdir()
            if (
                path.is_file()
                and not path.is_symlink()
                and path.suffix.lower() in {".yml", ".yaml"}
            )
        ]

        report.add_pass(
            f"GitHub Actions workflow files found: {len(workflow_files)}"
        )

        if not workflow_files:

            report.add_warning(
                "No GitHub Actions workflow files found."
            )

    scripts_dir = safe_path(
        root,
        ".github/scripts",
    )

    if scripts_dir.is_dir():

        scripts = [
            path
            for path in scripts_dir.iterdir()
            if (
                path.is_file()
                and not path.is_symlink()
                and path.suffix.lower() in {".py", ".js"}
            )
        ]

        report.add_pass(
            f"GitHub maintenance scripts found: {len(scripts)}"
        )


# =============================================================================
# REPORTING
# =============================================================================

def print_report(
    report: RepositoryReport,
    root: Path,
) -> None:
    """Print repository validation results."""

    print()
    print("=" * 76)
    print("MEDORBITS REPOSITORY VALIDATION REPORT")
    print("=" * 76)

    print(f"Repository: {root}")
    print()

    for item in report.passed:
        print(f"[PASS] {item}")

    for item in report.warnings:
        print(f"[WARNING] {item}")

    for item in report.errors:
        print(f"[ERROR] {item}")

    print()
    print("-" * 76)

    print(f"Passed   : {len(report.passed)}")
    print(f"Warnings : {len(report.warnings)}")
    print(f"Errors   : {len(report.errors)}")

    print("=" * 76)

    if report.success:
        print("[SUCCESS] Repository validation passed.")
    else:
        print("[FAILED] Repository validation found errors.")


# =============================================================================
# ARGUMENT PARSING
# =============================================================================

def parse_args() -> argparse.Namespace:
    """Parse command-line arguments."""

    parser = argparse.ArgumentParser(
        description=(
            "MedOrbits repository structure and configuration validator."
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Treat missing recommended files as errors.",
    )

    parser.add_argument(
        "--profile",
        choices=("standard", "github"),
        default="standard",
        help="Select repository validation profile.",
    )

    parser.add_argument(
        "--root",
        type=Path,
        default=DEFAULT_ROOT,
        help="Repository root directory.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"MedOrbits Repository Validator {VERSION}",
    )

    return parser.parse_args()


# =============================================================================
# MAIN
# =============================================================================

def main() -> int:
    """Execute repository validation."""

    try:

        args = parse_args()

        root = args.root.expanduser().resolve()

        print(
            f"[INFO] MedOrbits Repository Validator {VERSION}"
        )

        print(
            f"[INFO] Repository root: {root}"
        )

        print(
            f"[INFO] Profile: {args.profile}"
        )

        if not root.is_dir():

            print(
                "[ERROR] Repository root is not a directory.",
                file=sys.stderr,
            )

            return 2

        report = RepositoryReport()

        validate_required_paths(
            root,
            report,
            args.strict,
            args.profile == "github",
        )

        validate_git_repository(
            root,
            report,
        )

        validate_package(
            root,
            report,
        )

        validate_json_files(
            root,
            report,
        )

        validate_python_scripts(
            root,
            report,
        )

        validate_github_directory(
            root,
            report,
        )

        print_report(
            report,
            root,
        )

        return 0 if report.success else 1

    except KeyboardInterrupt:

        print(
            "\n[ERROR] Validation interrupted.",
            file=sys.stderr,
        )

        return 2

    except (OSError, ValueError) as exc:

        print(
            f"[ERROR] Repository validation failed: {exc}",
            file=sys.stderr,
        )

        return 2


if __name__ == "__main__":
    raise SystemExit(main())


# =============================================================================
# END OF MEDORBITS REPOSITORY VALIDATOR
# =============================================================================
