
#!/usr/bin/env python3
“””
===============================================================================
MEDORBITS - REPOSITORY STRUCTURE VALIDATOR
File: .github/scripts/validate-repository.py
Version: 3.2.0

Purpose:
    Validate repository structure, package metadata, JSON files,
    GitHub configuration, Python maintenance scripts and Git metadata.

Features:
    - Standard and GitHub validation profiles
    - Secure repository-relative path handling
    - Symbolic-link rejection
    - Git repository verification
    - package.json validation
    - package-lock.json consistency validation
    - Recursive JSON syntax validation
    - Duplicate JSON object-key detection
    - UTF-8 and BOM validation
    - Recursive Python syntax validation
    - GitHub Actions workflow discovery
    - Environment example validation
    - Strict validation mode
    - CI-friendly exit codes
    - Alternate repository root support
    - Read-only execution

Requirements:
    Python 3.10+
    Git recommended

Exit codes:
    0 = Validation passed
    1 = Validation errors detected
    2 = Execution/configuration error

Safety:
    This utility never modifies repository files.
===============================================================================
“””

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

VERSION = “3.2.0”

DEFAULT_ROOT = Path(__file__).resolve().parents[2]

REQUIRED_FILES = {
    “package.json”,
    “package-lock.json”,
    “.gitignore”,
    “README.md”,
}

REQUIRED_DIRECTORIES = {
    “.github”,
    “.github/workflows”,
    “.github/scripts”,
}

GITHUB_REQUIRED_FILES = {
    “.github/README.md”,
    “.github/CODEOWNERS”,
    “.github/CONTRIBUTING.md”,
    “.github/SECURITY.md”,
    “.github/SUPPORT.md”,
}

OPTIONAL_FILES = {
    “.env.example”,
    “LICENSE”,
    “CHANGELOG.md”,
    “.github/FUNDING.yml”,
    “.github/dependabot.yml”,
    “.github/renovate.json”,
    “.github/labeler.yml”,
}

IGNORED_DIRECTORIES = {
    “.git”,
    “.hg”,
    “.svn”,
    “node_modules”,
    “vendor”,
    “dist”,
    “build”,
    “coverage”,
    “.next”,
    “.nuxt”,
    “.venv”,
    “venv”,
    “__pycache__”,
    “.turbo”,
}

MAX_JSON_SIZE = 5 * 1024 * 1024
MAX_PYTHON_SIZE = 2 * 1024 * 1024

MAX_PACKAGE_SIZE = 5 * 1024 * 1024


# =============================================================================
# REPORT MODEL
# =============================================================================

class DuplicateKeyError(ValueError):
    “””Raised when JSON contains duplicate object keys.”””


class RepositoryReport:
    “””Collect validation results.”””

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
# SECURE PATH HANDLING
# =============================================================================

def safe_path(root: Path, relative_path: str) -> Path:
    “””
    Resolve a repository-relative path.

    Reject:
        - Absolute paths
        - Parent traversal
        - Symbolic links in any path component
        - Paths escaping repository root
    “””

    root = root.resolve(strict=True)

    relative = Path(relative_path)

    if relative.is_absolute():
        raise ValueError(
            f”Absolute paths are not permitted: {relative_path}”
        )

    if “..” in relative.parts:
        raise ValueError(
            f”Path traversal detected: {relative_path}”
        )

    candidate = root

    for part in relative.parts:

        if part in (“”, “.”):
            continue

        candidate = candidate / part

        if candidate.is_symlink():
            raise ValueError(
                f”Symbolic link is not permitted: {relative_path}”
            )

    try:
        candidate.resolve(strict=False).relative_to(root)

    except ValueError as exc:
        raise ValueError(
            f”Path escapes repository root: {relative_path}”
        ) from exc

    return candidate


def validate_regular_file(
    path: Path,
    max_size: int,
) -> None:
    “””Validate a regular, non-symbolic-link file.”””

    if path.is_symlink():
        raise ValueError(“Symbolic links are not permitted.”)

    if not path.exists():
        raise FileNotFoundError(path)

    if not path.is_file():
        raise ValueError(“Path is not a regular file.”)

    if path.stat().st_size > max_size:
        raise ValueError(“File exceeds configured size limit.”)


def validate_directory(path: Path) -> None:
    “””Validate a real directory without accepting symlinks.”””

    if path.is_symlink():
        raise ValueError(“Symbolic-link directories are not permitted.”)

    if not path.exists() or not path.is_dir():
        raise ValueError(“Directory is missing or invalid.”)


# =============================================================================
# JSON VALIDATION
# =============================================================================

def reject_duplicate_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    “””Reject duplicate JSON object keys.”””

    result: dict[str, Any] = {}

    for key, value in pairs:

        if key in result:
            raise DuplicateKeyError(
                f”Duplicate JSON object key: {key}”
            )

        result[key] = value

    return result


def load_json_file(
    path: Path,
    max_size: int = MAX_JSON_SIZE,
) -> Any:
    “””Load JSON with strict encoding and duplicate-key validation.”””

    validate_regular_file(path, max_size)

    raw = path.read_bytes()

    if raw.startswith(b”\xef\xbb\xbf”):
        raise ValueError(“UTF-8 BOM is not permitted.”)

    content = raw.decode(“utf-8”)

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

    for relative_path in sorted(REQUIRED_DIRECTORIES):

        try:
            path = safe_path(root, relative_path)

            validate_directory(path)

            report.add_pass(
                f”Directory exists: {relative_path}”
            )

        except (OSError, ValueError) as exc:

            report.add_error(
                f”Required directory invalid: {relative_path}: {exc}”
            )

    for relative_path in sorted(REQUIRED_FILES):

        try:
            path = safe_path(root, relative_path)

            validate_regular_file(
                path,
                MAX_PACKAGE_SIZE
                if relative_path in {
                    “package.json”,
                    “package-lock.json”,
                }
                else MAX_JSON_SIZE,
            )

            report.add_pass(
                f”Required file exists: {relative_path}”
            )

        except (OSError, ValueError) as exc:

            report.add_error(
                f”Required file invalid: {relative_path}: {exc}”
            )

    if github_profile:

        for relative_path in sorted(GITHUB_REQUIRED_FILES):

            try:
                path = safe_path(root, relative_path)

                validate_regular_file(
                    path,
                    MAX_JSON_SIZE,
                )

                report.add_pass(
                    f”GitHub configuration exists: {relative_path}”
                )

            except (OSError, ValueError) as exc:

                report.add_error(
                    f”GitHub configuration invalid: “
                    f”{relative_path}: {exc}”
                )

    for relative_path in sorted(OPTIONAL_FILES):

        try:
            path = safe_path(root, relative_path)

            validate_regular_file(
                path,
                MAX_JSON_SIZE,
            )

            report.add_pass(
                f”Optional file exists: {relative_path}”
            )

        except FileNotFoundError:

            if strict:
                report.add_error(
                    f”Strict mode: recommended file missing: “
                    f”{relative_path}”
                )

            else:
                report.add_warning(
                    f”Recommended file missing: {relative_path}”
                )

        except (OSError, ValueError) as exc:

            report.add_error(
                f”Optional file invalid: {relative_path}: {exc}”
            )


# =============================================================================
# GIT VALIDATION
# =============================================================================

def validate_git_repository(
    root: Path,
    report: RepositoryReport,
) -> None:
    “””Verify Git repository metadata.”””

    try:

        result = subprocess.run(
            [
                “git”,
                “-C”,
                str(root),
                “rev-parse”,
                “—show-toplevel”,
            ],
            check=True,
            capture_output=True,
            text=True,
            timeout=15,
        )

        git_root = Path(
            result.stdout.strip()
        ).resolve()

        if git_root == root.resolve():

            report.add_pass(
                “Git repository root verified.”
            )

        else:

            report.add_error(
                “Specified directory is not the Git repository root.”
            )

    except FileNotFoundError:

        report.add_warning(
            “Git executable unavailable; Git validation skipped.”
        )

    except subprocess.TimeoutExpired:

        report.add_error(
            “Git repository validation timed out.”
        )

    except subprocess.CalledProcessError:

        report.add_error(
            “Git repository metadata could not be verified.”
        )

    except OSError as exc:

        report.add_error(
            f”Git validation failed: {exc}”
        )


# =============================================================================
# PACKAGE VALIDATION
# =============================================================================

def validate_package(
    root: Path,
    report: RepositoryReport,
) -> None:
    “””Validate package.json and package-lock.json.”””

    try:

        package_file = safe_path(
            root,
            “package.json”,
        )

        lock_file = safe_path(
            root,
            “package-lock.json”,
        )

        package = load_json_file(
            package_file,
            MAX_PACKAGE_SIZE,
        )

        if not isinstance(package, dict):

            report.add_error(
                “package.json must contain a JSON object.”
            )

            return

    except (
        OSError,
        UnicodeError,
        json.JSONDecodeError,
        DuplicateKeyError,
        ValueError,
    ) as exc:

        report.add_error(
            f”Invalid package.json: {exc}”
        )

        return

    package_name = package.get(“name”)
    package_version = package.get(“version”)

    if not isinstance(package_name, str) or not package_name.strip():

        report.add_error(
            “package.json is missing a valid package name.”
        )

    else:

        report.add_pass(
            f”Package name: {package_name}”
        )

    if isinstance(package_version, str) and package_version.strip():

        report.add_pass(
            f”Package version: {package_version}”
        )

    else:

        report.add_warning(
            “Package version is missing or invalid.”
        )

    engines = package.get(“engines”, {})

    if not isinstance(engines, dict):

        report.add_error(
            “package.json engines must be an object.”
        )

    elif isinstance(engines.get(“node”), str):

        report.add_pass(
            f”Node.js requirement: {engines[‘node’]}”
        )

    else:

        report.add_warning(
            “package.json does not declare engines.node.”
        )

    scripts = package.get(“scripts”, {})

    if not isinstance(scripts, dict):

        report.add_error(
            “package.json scripts must be an object.”
        )

    else:

        report.add_pass(
            f”Configured npm scripts: {len(scripts)}”
        )

    dependency_fields = (
        “dependencies”,
        “devDependencies”,
        “optionalDependencies”,
        “peerDependencies”,
    )

    for field in dependency_fields:

        dependencies = package.get(field, {})

        if not isinstance(dependencies, dict):

            report.add_error(
                f”package.json {field} must be an object.”
            )

    if not lock_file.is_file():
        return

    try:

        lock = load_json_file(
            lock_file,
            MAX_PACKAGE_SIZE,
        )

        if not isinstance(lock, dict):

            raise ValueError(
                “package-lock.json must contain a JSON object.”
            )

        lock_name = lock.get(“name”)
        lock_version = lock.get(“version”)

        if (
            lock_name is not None
            and package_name is not None
            and lock_name != package_name
        ):

            report.add_error(
                “package.json and package-lock.json names differ.”
            )

        if (
            lock_version is not None
            and package_version is not None
            and lock_version != package_version
        ):

            report.add_error(
                “package.json and package-lock.json versions differ.”
            )

        lockfile_version = lock.get(“lockfileVersion”)

        if (
            not isinstance(lockfile_version, int)
            or isinstance(lockfile_version, bool)
            or lockfile_version not in (1, 2, 3)
        ):

            report.add_error(
                “package-lock.json has an unsupported lockfileVersion.”
            )

        else:

            report.add_pass(
                f”npm lockfile version: {lockfile_version}”
            )

        if lockfile_version in (2, 3):

            packages = lock.get(“packages”)

            if not isinstance(packages, dict):

                report.add_error(
                    “Modern package-lock.json is missing packages.”
                )

            else:

                root_package = packages.get(“”)

                if not isinstance(root_package, dict):

                    report.add_error(
                        “Lockfile is missing root package metadata.”
                    )

                else:

                    root_name = root_package.get(“name”)
                    root_version = root_package.get(“version”)

                    if (
                        root_name is not None
                        and package_name is not None
                        and root_name != package_name
                    ):

                        report.add_error(
                            “Lockfile root package name mismatch.”
                        )

                    if (
                        root_version is not None
                        and package_version is not None
                        and root_version != package_version
                    ):

                        report.add_error(
                            “Lockfile root package version mismatch.”
                        )

                    for field in dependency_fields:

                        package_dependencies = package.get(field, {})
                        lock_dependencies = root_package.get(field, {})

                        if not isinstance(package_dependencies, dict):
                            continue

                        if not isinstance(lock_dependencies, dict):

                            if package_dependencies:

                                report.add_error(
                                    f”Lockfile root is missing valid {field}.”
                                )

                            continue

                        if package_dependencies != lock_dependencies:

                            report.add_error(
                                f”package.json and lockfile root “
                                f”{field} differ.”
                            )

        report.add_pass(
            “Package and lockfile validation completed.”
        )

    except (
        OSError,
        UnicodeError,
        json.JSONDecodeError,
        DuplicateKeyError,
        ValueError,
    ) as exc:

        report.add_error(
            f”Invalid package-lock.json: {exc}”
        )


# =============================================================================
# RECURSIVE JSON VALIDATION
# =============================================================================

def validate_json_files(
    root: Path,
    report: RepositoryReport,
) -> None:
    “””Validate repository JSON files recursively.”””

    excluded_files = {
        “package.json”,
        “package-lock.json”,
    }

    checked = 0
    valid = 0

    for current_root, directories, filenames in os.walk(
        root,
        followlinks=False,
    ):

        current_path = Path(current_root)

        directories[:] = sorted(
            directory
            for directory in directories
            if (
                directory not in IGNORED_DIRECTORIES
                and not (
                    current_path / directory
                ).is_symlink()
            )
        )

        for filename in sorted(filenames):

            if not filename.lower().endswith(“.json”):
                continue

            if filename in excluded_files:
                continue

            path = current_path / filename

            checked += 1

            relative_path = path.relative_to(root)

            try:

                load_json_file(path)

                valid += 1

                report.add_pass(
                    f”Valid JSON: {relative_path}”
                )

            except (
                OSError,
                UnicodeError,
                json.JSONDecodeError,
                DuplicateKeyError,
                ValueError,
            ) as exc:

                report.add_error(
                    f”Invalid JSON {relative_path}: {exc}”
                )

    report.add_pass(
        f”Additional JSON files checked: {checked}; valid: {valid}”
    )


# =============================================================================
# PYTHON SCRIPT VALIDATION
# =============================================================================

def validate_python_scripts(
    root: Path,
    report: RepositoryReport,
) -> None:
    “””Validate Python syntax recursively in .github/scripts.”””

    try:

        scripts_dir = safe_path(
            root,
            “.github/scripts”,
        )

        validate_directory(scripts_dir)

    except (OSError, ValueError) as exc:

        report.add_warning(
            f”Python script validation skipped: {exc}”
        )

        return

    checked = 0
    valid = 0

    for current_root, directories, filenames in os.walk(
        scripts_dir,
        followlinks=False,
    ):

        current_path = Path(current_root)

        directories[:] = sorted(
            directory
            for directory in directories
            if not (
                current_path / directory
            ).is_symlink()
        )

        for filename in sorted(filenames):

            if not filename.endswith(“.py”):
                continue

            script = current_path / filename

            checked += 1

            try:

                validate_regular_file(
                    script,
                    MAX_PYTHON_SIZE,
                )

                source = script.read_text(
                    encoding=“utf-8”
                )

                ast.parse(
                    source,
                    filename=str(script),
                )

                valid += 1

                report.add_pass(
                    f”Python syntax valid: “
                    f”{script.relative_to(root)}”
                )

            except (
                OSError,
                UnicodeError,
                SyntaxError,
                ValueError,
            ) as exc:

                report.add_error(
                    f”Python validation failed for “
                    f”{script.relative_to(root)}: {exc}”
                )

    report.add_pass(
        f”Python maintenance scripts checked: “
        f”{checked}; valid: {valid}”
    )


# =============================================================================
# GITHUB CONFIGURATION VALIDATION
# =============================================================================

def validate_github_directory(
    root: Path,
    report: RepositoryReport,
) -> None:
    “””Discover GitHub Actions workflows and maintenance scripts.”””

    try:

        workflows_dir = safe_path(
            root,
            “.github/workflows”,
        )

        validate_directory(workflows_dir)

    except (OSError, ValueError) as exc:

        report.add_warning(
            f”Workflow discovery skipped: {exc}”
        )

        return

    workflow_files = []

    for current_root, directories, filenames in os.walk(
        workflows_dir,
        followlinks=False,
    ):

        current_path = Path(current_root)

        directories[:] = sorted(
            directory
            for directory in directories
            if not (
                current_path / directory
            ).is_symlink()
        )

        for filename in sorted(filenames):

            path = current_path / filename

            if (
                path.suffix.lower() in {“.yml”, “.yaml”}
                and not path.is_symlink()
            ):

                workflow_files.append(path)

    report.add_pass(
        f”GitHub Actions workflow files found: “
        f”{len(workflow_files)}”
    )

    if not workflow_files:

        report.add_warning(
            “No GitHub Actions workflow files found.”
        )

    for workflow in workflow_files:

        try:

            validate_regular_file(
                workflow,
                MAX_JSON_SIZE,
            )

            if workflow.stat().st_size == 0:

                report.add_error(
                    f”Empty GitHub workflow: “
                    f”{workflow.relative_to(root)}”
                )

            else:

                report.add_pass(
                    f”Workflow file present: “
                    f”{workflow.relative_to(root)}”
                )

        except (OSError, ValueError) as exc:

            report.add_error(
                f”Invalid workflow file “
                f”{workflow.relative_to(root)}: {exc}”
            )

    try:

        scripts_dir = safe_path(
            root,
            “.github/scripts”,
        )

        validate_directory(scripts_dir)

        scripts = []

        for current_root, directories, filenames in os.walk(
            scripts_dir,
            followlinks=False,
        ):

            current_path = Path(current_root)

            directories[:] = sorted(
                directory
                for directory in directories
                if not (
                    current_path / directory
                ).is_symlink()
            )

            for filename in filenames:

                path = current_path / filename

                if (
                    path.suffix.lower() in {“.py”, “.js”}
                    and not path.is_symlink()
                ):

                    scripts.append(path)

        report.add_pass(
            f”GitHub maintenance scripts found: {len(scripts)}”
        )

    except (OSError, ValueError) as exc:

        report.add_warning(
            f”Maintenance script discovery failed: {exc}”
        )


# =============================================================================
# REPORTING
# =============================================================================

def print_report(
    report: RepositoryReport,
    root: Path,
) -> None:
    “””Print formatted validation results.”””

    print()
    print(“=“ * 78)
    print(“MEDORBITS REPOSITORY VALIDATION REPORT”)
    print(“=“ * 78)

    print(f”Repository : {root}”)
    print()

    for item in report.passed:
        print(f”[PASS]    {item}”)

    for item in report.warnings:
        print(f”[WARNING] {item}”)

    for item in report.errors:
        print(f”[ERROR]   {item}”)

    print()
    print(“-“ * 78)

    print(f”Passed    : {len(report.passed)}”)
    print(f”Warnings  : {len(report.warnings)}”)
    print(f”Errors    : {len(report.errors)}”)

    print(“=“ * 78)

    if report.success:

        print(
            “[SUCCESS] Repository validation passed.”
        )

    else:

        print(
            “[FAILED] Repository validation found errors.”
        )


# =============================================================================
# ARGUMENT PARSING
# =============================================================================

def parse_args() -> argparse.Namespace:

    parser = argparse.ArgumentParser(
        description=(
            “MedOrbits repository structure and configuration validator.”
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Treat missing recommended files as errors.”,
    )

    parser.add_argument(
        “—profile”,
        choices=(“standard”, “github”),
        default=“standard”,
        help=“Select repository validation profile.”,
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=DEFAULT_ROOT,
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits Repository Validator {VERSION}”,
    )

    return parser.parse_args()


# =============================================================================
# MAIN
# =============================================================================

def main() -> int:
    “””Execute repository validation.”””

    try:

        args = parse_args()

        root = args.root.expanduser().resolve(
            strict=True
        )

        print(
            f”[INFO] MedOrbits Repository Validator {VERSION}”
        )

        print(
            f”[INFO] Repository root: {root}”
        )

        print(
            f”[INFO] Profile: {args.profile}”
        )

        print(
            f”[INFO] Strict mode: {args.strict}”
        )

        if not root.is_dir():

            print(
                “[ERROR] Repository root is not a directory.”,
                file=sys.stderr,
            )

            return 2

        report = RepositoryReport()

        validate_required_paths(
            root,
            report,
            args.strict,
            args.profile == “github”,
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
            “\n[ERROR] Validation interrupted.”,
            file=sys.stderr,
        )

        return 2

    except (OSError, ValueError) as exc:

        print(
            f”[ERROR] Repository validation failed: {exc}”,
            file=sys.stderr,
        )

        return 2


if __name__ == “__main__”:
    raise SystemExit(main())


# =============================================================================
# END OF MEDORBITS REPOSITORY VALIDATOR
# =============================================================================
