
#!/usr/bin/env python3
“””
===============================================================================
MEDORBITS — REPOSITORY STRUCTURE VALIDATOR
File: .github/scripts/validate-repository.py
Version: 3.0.0

Purpose:
    Validate the MedOrbits repository structure, essential configuration,
    package metadata, JSON files, GitHub configuration and maintenance scripts.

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
    - Meaningful exit codes

Requirements:
    Python 3.10 or later.
    Git is recommended for repository-aware validation.

Usage:
    python .github/scripts/validate-repository.py
    python .github/scripts/validate-repository.py —strict
    python .github/scripts/validate-repository.py —profile github
    python .github/scripts/validate-repository.py —version
    python .github/scripts/validate-repository.py —help

Exit codes:
    0 = Validation passed
    1 = Validation errors detected
    2 = Execution or configuration error

Safety:
    This utility is read-only.
    It does not install dependencies, modify source files,
    change Git history, or deploy the application.
===============================================================================
“””

from __future__ import annotations

import argparse
import ast
import json
import subprocess
import sys

from pathlib import Path
from typing import Any


# =============================================================================
# CONFIGURATION
# =============================================================================

VERSION = “3.0.0”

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
}

MAX_JSON_SIZE = 5 * 1024 * 1024


# =============================================================================
# EXCEPTIONS
# =============================================================================

class DuplicateKeyError(ValueError):
    “””Raised when a JSON object contains duplicate keys.”””


# =============================================================================
# DATA MODEL
# =============================================================================

class RepositoryReport:
    “””Collect repository validation results.”””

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
    “””
    Resolve a repository-relative path without allowing traversal
    outside the repository root.
    “””

    root = root.resolve()

    candidate = (root / relative_path).resolve()

    try:
        candidate.relative_to(root)

    except ValueError as exc:
        raise ValueError(
            f”Path escapes repository root: {relative_path}”
        ) from exc

    return candidate


# =============================================================================
# JSON VALIDATION HELPERS
# =============================================================================

def reject_duplicate_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    “””Reject duplicate keys during JSON decoding.”””

    result: dict[str, Any] = {}

    for key, value in pairs:

        if key in result:
            raise DuplicateKeyError(
                f”Duplicate JSON object key: {key}”
            )

        result[key] = value

    return result


def load_json_file(path: Path) -> Any:
    “””Load JSON while checking encoding and duplicate object keys.”””

    content = path.read_text(encoding=“utf-8”)

    return json.loads(
        content,
        object_pairs_hook=reject_duplicate_keys,
    )


# =============================================================================
# REQUIRED FILE AND DIRECTORY VALIDATION
# =============================================================================

def validate_required_paths(
    root: Path,
    report: RepositoryReport,
    strict: bool,
    github_profile: bool,
) -> None:
    “””Validate required and optional repository paths.”””

    for relative_path in sorted(REQUIRED_DIRECTORIES):

        path = safe_path(root, relative_path)

        if path.is_dir():

            report.add_pass(
                f”Directory exists: {relative_path}”
            )

        else:

            report.add_error(
                f”Required directory missing: {relative_path}”
            )

    for relative_path in sorted(REQUIRED_FILES):

        path = safe_path(root, relative_path)

        if path.is_file():

            report.add_pass(
                f”Required file exists: {relative_path}”
            )

        else:

            report.add_error(
                f”Required file missing: {relative_path}”
            )

    if github_profile:

        for relative_path in sorted(GITHUB_REQUIRED_FILES):

            path = safe_path(root, relative_path)

            if path.is_file():

                report.add_pass(
                    f”GitHub configuration exists: {relative_path}”
                )

            else:

                report.add_error(
                    f”GitHub configuration missing: {relative_path}”
                )

    for relative_path in sorted(OPTIONAL_FILES):

        path = safe_path(root, relative_path)

        if path.exists():

            report.add_pass(
                f”Optional file exists: {relative_path}”
            )

        elif strict:

            report.add_error(
                f”Strict mode: recommended file missing: {relative_path}”
            )

        else:

            report.add_warning(
                f”Recommended file missing: {relative_path}”
            )


# =============================================================================
# GIT VALIDATION
# =============================================================================

def validate_git_repository(
    root: Path,
    report: RepositoryReport,
) -> None:
    “””Verify that root is the top-level Git working directory.”””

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
            timeout=10,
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
            “Git executable is unavailable; Git validation skipped.”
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
    “””Validate package.json and package-lock.json consistency.”””

    package_file = safe_path(root, “package.json”)
    lock_file = safe_path(root, “package-lock.json”)

    if not package_file.is_file():
        return

    try:

        package = load_json_file(package_file)

    except (
        OSError,
        UnicodeError,
        json.JSONDecodeError,
        DuplicateKeyError,
    ) as exc:

        report.add_error(
            f”Invalid package.json: {exc}”
        )

        return

    if not isinstance(package, dict):

        report.add_error(
            “package.json must contain a JSON object.”
        )

        return

    package_name = package.get(“name”)

    if not isinstance(package_name, str) or not package_name.strip():

        report.add_error(
            “package.json is missing a valid package name.”
        )

    else:

        report.add_pass(
            f”Package name: {package_name}”
        )

    package_version = package.get(“version”)

    if (
        not isinstance(package_version, str)
        or not package_version.strip()
    ):

        report.add_warning(
            “Package version is missing or invalid.”
        )

    else:

        report.add_pass(
            f”Package version: {package_version}”
        )

    engines = package.get(“engines”, {})

    if not isinstance(engines, dict):

        report.add_error(
            “package.json engines must be a JSON object.”
        )

    else:

        node_requirement = engines.get(“node”)

        if node_requirement:

            report.add_pass(
                f”Node.js engine requirement: {node_requirement}”
            )

        else:

            report.add_warning(
                “package.json does not declare engines.node.”
            )

    scripts = package.get(“scripts”, {})

    if not isinstance(scripts, dict):

        report.add_error(
            “package.json scripts must be a JSON object.”
        )

    else:

        report.add_pass(
            f”Configured npm scripts: {len(scripts)}”
        )

    for dependency_field in (
        “dependencies”,
        “devDependencies”,
        “optionalDependencies”,
        “peerDependencies”,
    ):

        dependencies = package.get(dependency_field, {})

        if not isinstance(dependencies, dict):

            report.add_error(
                f”package.json {dependency_field} must be an object.”
            )

    if not lock_file.is_file():
        return

    try:

        lock = load_json_file(lock_file)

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
                “package-lock.json has a missing or unsupported lockfileVersion.”
            )

        else:

            report.add_pass(
                f”npm lockfile version: {lockfile_version}”
            )

        # Modern npm lockfiles contain root package metadata.
        packages = lock.get(“packages”)

        if lockfile_version in (2, 3):

            if not isinstance(packages, dict):

                report.add_error(
                    “Modern package-lock.json is missing its packages object.”
                )

            else:

                root_package = packages.get(“”)

                if not isinstance(root_package, dict):

                    report.add_error(
                        “package-lock.json is missing root package metadata.”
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
                            “package.json and lockfile root package names differ.”
                        )

                    if (
                        root_version is not None
                        and package_version is not None
                        and root_version != package_version
                    ):

                        report.add_error(
                            “package.json and lockfile root package versions differ.”
                        )

                    if root_name or root_version:

                        report.add_pass(
                            “npm lockfile root package metadata verified.”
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
    “””
    Validate repository JSON files recursively.

    Generated and dependency directories are excluded.
    package.json and package-lock.json are validated separately.
    “””

    excluded_files = {
        “package.json”,
        “package-lock.json”,
    }

    checked = 0

    for current_root, directories, filenames in __import__(“os”).walk(
        root,
        followlinks=False,
    ):

        directories[:] = [
            directory
            for directory in directories
            if (
                directory not in IGNORED_DIRECTORIES
                and not (Path(current_root) / directory).is_symlink()
            )
        ]

        for filename in filenames:

            if not filename.lower().endswith(“.json”):
                continue

            if filename in excluded_files:
                continue

            relative_path = (
                Path(current_root) / filename
            ).relative_to(root)

            try:

                path = safe_path(
                    root,
                    str(relative_path),
                )

                if not path.is_file():
                    continue

                size = path.stat().st_size

                if size > MAX_JSON_SIZE:

                    report.add_warning(
                        f”JSON file skipped because it exceeds “
                        f”the size limit: {relative_path}”
                    )

                    continue

                load_json_file(path)

                checked += 1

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
        f”Additional JSON files checked: {checked}”
    )


# =============================================================================
# PYTHON SCRIPT VALIDATION
# =============================================================================

def validate_python_scripts(
    root: Path,
    report: RepositoryReport,
) -> None:
    “””Validate Python syntax in the GitHub scripts directory.”””

    scripts_dir = safe_path(
        root,
        “.github/scripts”,
    )

    if not scripts_dir.is_dir():
        return

    scripts = sorted(
        scripts_dir.glob(“*.py”)
    )

    checked = 0

    for script in scripts:

        try:

            source = script.read_text(
                encoding=“utf-8”
            )

            ast.parse(
                source,
                filename=str(script),
            )

            checked += 1

            report.add_pass(
                f”Python syntax valid: {script.relative_to(root)}”
            )

        except (
            OSError,
            UnicodeError,
            SyntaxError,
            ValueError,
        ) as exc:

            report.add_error(
                f”Python script validation failed “
                f”for {script.relative_to(root)}: {exc}”
            )

    report.add_pass(
        f”Python maintenance scripts checked: {checked}”
    )


# =============================================================================
# GITHUB CONFIGURATION VALIDATION
# =============================================================================

def validate_github_directory(
    root: Path,
    report: RepositoryReport,
) -> None:
    “””Inspect GitHub workflow and maintenance-script directories.”””

    github_dir = safe_path(
        root,
        “.github”,
    )

    if not github_dir.is_dir():
        return

    workflows_dir = safe_path(
        root,
        “.github/workflows”,
    )

    if workflows_dir.is_dir():

        workflow_files = sorted(
            list(workflows_dir.glob(“*.yml”))
            + list(workflows_dir.glob(“*.yaml”))
        )

        report.add_pass(
            f”GitHub Actions workflow files found: {len(workflow_files)}”
        )

        if not workflow_files:

            report.add_warning(
                “No GitHub Actions workflow files found.”
            )

    scripts_dir = safe_path(
        root,
        “.github/scripts”,
    )

    if scripts_dir.is_dir():

        scripts = (
            list(scripts_dir.glob(“*.py”))
            + list(scripts_dir.glob(“*.js”))
        )

        report.add_pass(
            f”GitHub maintenance scripts found: {len(scripts)}”
        )


# =============================================================================
# REPORTING
# =============================================================================

def print_report(
    report: RepositoryReport,
    root: Path,
) -> None:
    “””Print a readable repository validation report.”””

    print()
    print(“=“ * 76)
    print(“MEDORBITS REPOSITORY VALIDATION REPORT”)
    print(“=“ * 76)

    print(f”Repository: {root}”)

    print()

    for item in report.passed:

        print(
            f”[PASS] {item}”
        )

    for item in report.warnings:

        print(
            f”[WARNING] {item}”
        )

    for item in report.errors:

        print(
            f”[ERROR] {item}”
        )

    print()
    print(“-“ * 76)

    print(
        f”Passed   : {len(report.passed)}”
    )

    print(
        f”Warnings : {len(report.warnings)}”
    )

    print(
        f”Errors   : {len(report.errors)}”
    )

    print(“=“ * 76)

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
    “””Parse command-line arguments.”””

    parser = argparse.ArgumentParser(
        description=(
            “MedOrbits repository structure and configuration validator.”
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=(
            “Treat missing recommended files as validation errors.”
        ),
    )

    parser.add_argument(
        “—profile”,
        choices=(“standard”, “github”),
        default=“standard”,
        help=(
            “Select the validation profile. “
            “The GitHub profile checks additional GitHub documentation.”
        ),
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=DEFAULT_ROOT,
        help=(
            “Repository root directory to validate.”
        ),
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

        root = args.root.expanduser().resolve()

        print(
            f”[INFO] MedOrbits Repository Validator {VERSION}”
        )

        print(
            f”[INFO] Repository root: {root}”
        )

        print(
            f”[INFO] Validation profile: {args.profile}”
        )

        if not root.is_dir():

            print(
                “[ERROR] Repository root does not exist or is not a directory.”,
                file=sys.stderr,
            )

            return 2

        report = RepositoryReport()

        validate_required_paths(
            root=root,
            report=report,
            strict=args.strict,
            github_profile=args.profile == “github”,
        )

        validate_git_repository(
            root=root,
            report=report,
        )

        validate_package(
            root=root,
            report=report,
        )

        validate_json_files(
            root=root,
            report=report,
        )

        validate_python_scripts(
            root=root,
            report=report,
        )

        validate_github_directory(
            root=root,
            report=report,
        )

        print_report(
            report=report,
            root=root,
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
