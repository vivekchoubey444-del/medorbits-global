
#!/usr/bin/env python3
“””
===============================================================================
MEDORBITS - REPOSITORY STRUCTURE VALIDATOR
File: .github/scripts/validate-repository.py
Version: 3.3.0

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
    - JSON report output
    - Configurable scan limits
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
    Python files are parsed, never imported or executed.
===============================================================================
“””

from __future__ import annotations

import argparse
import ast
import json
import os
import re
import stat
import subprocess
import sys

from pathlib import Path, PurePosixPath
from typing import Any


# =============================================================================
# CONFIGURATION
# =============================================================================

VERSION = “3.3.0”

SCRIPT_PATH = Path(__file__).absolute()
DEFAULT_ROOT = SCRIPT_PATH.parent.parent.parent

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
    “.cache”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “.tox”,
    “.repair-backups”,
}

MAX_JSON_SIZE = 5 * 1024 * 1024
MAX_PYTHON_SIZE = 2 * 1024 * 1024
MAX_PACKAGE_SIZE = 5 * 1024 * 1024

DEFAULT_MAX_FILES = 20000
CHUNK_SIZE = 1024 * 1024

ENV_KEY_PATTERN = re.compile(
    r”^[A-Za-z_][A-Za-z0-9_]*$”
)

DEPENDENCY_FIELDS = (
    “dependencies”,
    “devDependencies”,
    “optionalDependencies”,
    “peerDependencies”,
)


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

    def to_dict(self, root: Path) -> dict[str, Any]:
        return {
            “tool”: “MedOrbits Repository Validator”,
            “version”: VERSION,
            “repository”: str(root),
            “success”: self.success,
            “summary”: {
                “passed”: len(self.passed),
                “warnings”: len(self.warnings),
                “errors”: len(self.errors),
            },
            “passed”: self.passed,
            “warnings”: self.warnings,
            “errors”: self.errors,
        }


# =============================================================================
# SECURE PATH HANDLING
# =============================================================================

def has_symlink_component(path: Path) -> bool:
    “””
    Detect symbolic links in all existing lexical path components.

    This includes ancestor components, not just the final path.
    “””
    absolute = Path(os.path.abspath(path))
    current = Path(absolute.anchor)

    for component in absolute.parts[1:]:
        current = current / component

        try:
            info = current.lstat()
        except FileNotFoundError:
            continue
        except OSError as exc:
            raise ValueError(
                f”Cannot inspect path component {current}: {exc}”
            ) from exc

        if stat.S_ISLNK(info.st_mode):
            return True

    return False


def validate_root(root_input: Path) -> Path:
    “””Validate and resolve the repository root without symlinks.”””
    lexical_root = Path(
        os.path.abspath(root_input.expanduser())
    )

    if has_symlink_component(lexical_root):
        raise ValueError(
            “Repository root contains a symbolic-link component.”
        )

    try:
        info = lexical_root.lstat()
    except OSError as exc:
        raise ValueError(
            f”Cannot inspect repository root: {exc}”
        ) from exc

    if not stat.S_ISDIR(info.st_mode):
        raise ValueError(
            “Repository root must be a real directory.”
        )

    try:
        resolved = lexical_root.resolve(strict=True)
    except (OSError, RuntimeError) as exc:
        raise ValueError(
            f”Cannot resolve repository root: {exc}”
        ) from exc

    return resolved


def safe_path(root: Path, relative_path: str) -> Path:
    “””
    Resolve a repository-relative path.

    Reject:
        - Absolute paths
        - Parent traversal
        - Symbolic links in any existing path component
        - Paths escaping repository root
    “””
    if not isinstance(relative_path, str) or not relative_path:
        raise ValueError(
            “Repository-relative path must not be empty.”
        )

    if “\x00” in relative_path:
        raise ValueError(
            “NUL bytes are not permitted in paths.”
        )

    if “\\” in relative_path:
        raise ValueError(
            f”Backslashes are not permitted: {relative_path}”
        )

    pure = PurePosixPath(relative_path)

    if pure.is_absolute():
        raise ValueError(
            f”Absolute paths are not permitted: {relative_path}”
        )

    if any(part in {“”, “.”, “..”} for part in pure.parts):
        raise ValueError(
            f”Unsafe repository-relative path: {relative_path}”
        )

    candidate = root.joinpath(*pure.parts)

    try:
        candidate.relative_to(root)
    except ValueError as exc:
        raise ValueError(
            f”Path escapes repository root: {relative_path}”
        ) from exc

    if has_symlink_component(candidate):
        raise ValueError(
            f”Symbolic link is not permitted: {relative_path}”
        )

    return candidate


def validate_regular_file(
    path: Path,
    max_size: int,
) -> os.stat_result:
    “””Validate a regular, non-symbolic-link file.”””
    try:
        info = path.lstat()
    except FileNotFoundError:
        raise
    except OSError as exc:
        raise ValueError(
            f”Cannot inspect file {path}: {exc}”
        ) from exc

    if stat.S_ISLNK(info.st_mode):
        raise ValueError(
            “Symbolic links are not permitted.”
        )

    if not stat.S_ISREG(info.st_mode):
        raise ValueError(
            “Path is not a regular file.”
        )

    if info.st_size > max_size:
        raise ValueError(
            f”File exceeds configured size limit of {max_size} bytes.”
        )

    return info


def validate_directory(path: Path) -> os.stat_result:
    “””Validate a real directory without accepting symlinks.”””
    try:
        info = path.lstat()
    except FileNotFoundError:
        raise
    except OSError as exc:
        raise ValueError(
            f”Cannot inspect directory {path}: {exc}”
        ) from exc

    if stat.S_ISLNK(info.st_mode):
        raise ValueError(
            “Symbolic-link directories are not permitted.”
        )

    if not stat.S_ISDIR(info.st_mode):
        raise ValueError(
            “Path is not a real directory.”
        )

    return info


def read_regular_file(
    path: Path,
    max_size: int,
) -> bytes:
    “””
    Read a bounded regular file without following a final symlink.

    Compare file identity before and after opening to reduce race risks.
    “””
    before = validate_regular_file(path, max_size)

    flags = os.O_RDONLY

    if hasattr(os, “O_BINARY”):
        flags |= os.O_BINARY

    if hasattr(os, “O_NOFOLLOW”):
        flags |= os.O_NOFOLLOW

    descriptor = os.open(path, flags)

    try:
        opened = os.fstat(descriptor)

        if not stat.S_ISREG(opened.st_mode):
            raise ValueError(
                f”Opened path is not a regular file: {path}”
            )

        if (
            opened.st_dev != before.st_dev
            or opened.st_ino != before.st_ino
        ):
            raise ValueError(
                f”File changed while being opened: {path}”
            )

        if opened.st_size > max_size:
            raise ValueError(
                f”File exceeds configured size limit: {path}”
            )

        chunks: list[bytes] = []
        total = 0

        while True:
            chunk = os.read(
                descriptor,
                min(CHUNK_SIZE, max_size + 1 - total),
            )

            if not chunk:
                break

            total += len(chunk)

            if total > max_size:
                raise ValueError(
                    f”File exceeds configured size limit: {path}”
                )

            chunks.append(chunk)

        return b””.join(chunks)

    finally:
        os.close(descriptor)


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
                f”Duplicate JSON object key: {key!r}”
            )

        result[key] = value

    return result


def reject_json_constant(value: str) -> None:
    “””Reject non-standard JSON constants such as NaN and Infinity.”””
    raise ValueError(
        f”Non-standard JSON constant is not permitted: {value}”
    )


def load_json_file(
    path: Path,
    max_size: int = MAX_JSON_SIZE,
) -> Any:
    “””Load JSON with strict UTF-8 and duplicate-key validation.”””
    raw = read_regular_file(path, max_size)

    if raw.startswith(b”\xef\xbb\xbf”):
        raise ValueError(
            “UTF-8 BOM is not permitted.”
        )

    content = raw.decode(“utf-8”)

    return json.loads(
        content,
        object_pairs_hook=reject_duplicate_keys,
        parse_constant=reject_json_constant,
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
    “””Validate required directories and files.”””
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
    “””Verify Git repository metadata without changing the repository.”””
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
            encoding=“utf-8”,
            errors=“replace”,
            timeout=15,
            shell=False,
        )

        git_root = Path(
            result.stdout.strip()
        ).resolve(strict=True)

        if git_root == root:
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

    except (OSError, ValueError, RuntimeError) as exc:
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

    if (
        not isinstance(package_name, str)
        or not package_name.strip()
    ):
        report.add_error(
            “package.json is missing a valid package name.”
        )
    else:
        report.add_pass(
            f”Package name: {package_name}”
        )

    if (
        isinstance(package_version, str)
        and package_version.strip()
    ):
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

    for field in DEPENDENCY_FIELDS:
        dependencies = package.get(field, {})

        if not isinstance(dependencies, dict):
            report.add_error(
                f”package.json {field} must be an object.”
            )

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
            return

        report.add_pass(
            f”npm lockfile version: {lockfile_version}”
        )

        if lockfile_version in (2, 3):
            validate_modern_lockfile(
                package,
                lock,
                package_name,
                package_version,
                report,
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


def validate_modern_lockfile(
    package: dict[str, Any],
    lock: dict[str, Any],
    package_name: Any,
    package_version: Any,
    report: RepositoryReport,
) -> None:
    “””Validate npm lockfile v2/v3 root package metadata.”””
    packages = lock.get(“packages”)

    if not isinstance(packages, dict):
        report.add_error(
            “Modern package-lock.json is missing packages.”
        )
        return

    root_package = packages.get(“”)

    if not isinstance(root_package, dict):
        report.add_error(
            “Lockfile is missing root package metadata.”
        )
        return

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

    for field in DEPENDENCY_FIELDS:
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
                f”package.json and lockfile root {field} differ.”
            )


# =============================================================================
# FILE DISCOVERY
# =============================================================================

def scan_files(
    root: Path,
    report: RepositoryReport,
    max_files: int,
    extensions: set[str],
    excluded_directories: set[str],
) -> list[Path]:
    “””
    Discover regular files without following symlink directories.

    Filesystem scan errors and scan limits are reported explicitly.
    “””
    discovered: list[Path] = []
    scan_failed = False

    def on_error(error: OSError) -> None:
        nonlocal scan_failed
        scan_failed = True
        report.add_error(
            f”Repository scan error: {error}”
        )

    for current_root, directories, filenames in os.walk(
        root,
        topdown=True,
        followlinks=False,
        onerror=on_error,
    ):
        current_path = Path(current_root)

        filtered_directories = []

        for directory in sorted(directories):
            if directory in excluded_directories:
                continue

            candidate = current_path / directory

            try:
                info = candidate.lstat()
            except OSError as exc:
                report.add_error(
                    f”Cannot inspect directory {candidate}: {exc}”
                )
                scan_failed = True
                continue

            if stat.S_ISLNK(info.st_mode):
                report.add_warning(
                    f”Skipped symbolic-link directory: “
                    f”{candidate.relative_to(root)}”
                )
                continue

            if stat.S_ISDIR(info.st_mode):
                filtered_directories.append(directory)

        directories[:] = filtered_directories

        for filename in sorted(filenames):
            candidate = current_path / filename

            if candidate.suffix.lower() not in extensions:
                continue

            try:
                info = candidate.lstat()
            except OSError as exc:
                report.add_error(
                    f”Cannot inspect file {candidate}: {exc}”
                )
                scan_failed = True
                continue

            if stat.S_ISLNK(info.st_mode):
                report.add_warning(
                    f”Skipped symbolic-link file: “
                    f”{candidate.relative_to(root)}”
                )
                continue

            if not stat.S_ISREG(info.st_mode):
                continue

            discovered.append(candidate)

            if len(discovered) > max_files:
                report.add_error(
                    f”File scan exceeded configured limit “
                    f”of {max_files} files.”
                )
                return discovered[:max_files]

    if not scan_failed:
        report.add_pass(
            f”File discovery completed: {len(discovered)} files.”
        )

    return discovered


# =============================================================================
# RECURSIVE JSON VALIDATION
# =============================================================================

def validate_json_files(
    root: Path,
    report: RepositoryReport,
    max_files: int,
) -> None:
    “””Validate repository JSON files recursively.”””
    excluded_files = {
        “package.json”,
        “package-lock.json”,
    }

    files = scan_files(
        root,
        report,
        max_files,
        {“.json”},
        IGNORED_DIRECTORIES,
    )

    checked = 0
    valid = 0

    for path in files:
        if path.name in excluded_files:
            continue

        checked += 1
        relative_path = path.relative_to(root).as_posix()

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
    max_files: int,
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

    files = scan_files(
        scripts_dir,
        report,
        max_files,
        {“.py”},
        IGNORED_DIRECTORIES,
    )

    checked = 0
    valid = 0

    for script in files:
        checked += 1

        try:
            raw = read_regular_file(
                script,
                MAX_PYTHON_SIZE,
            )

            if raw.startswith(b”\xef\xbb\xbf”):
                raise ValueError(
                    “UTF-8 BOM is not permitted.”
                )

            source = raw.decode(“utf-8”)

            ast.parse(
                source,
                filename=str(script.relative_to(root)),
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
    max_files: int,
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

    workflow_files = scan_files(
        workflows_dir,
        report,
        max_files,
        {“.yml”, “.yaml”},
        IGNORED_DIRECTORIES,
    )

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
            info = validate_regular_file(
                workflow,
                MAX_JSON_SIZE,
            )

            if info.st_size == 0:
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

        scripts = scan_files(
            scripts_dir,
            report,
            max_files,
            {“.py”, “.js”, “.mjs”, “.cjs”},
            IGNORED_DIRECTORIES,
        )

        report.add_pass(
            f”GitHub maintenance scripts found: {len(scripts)}”
        )

    except (OSError, ValueError) as exc:
        report.add_warning(
            f”Maintenance script discovery failed: {exc}”
        )


# =============================================================================
# ENVIRONMENT EXAMPLE VALIDATION
# =============================================================================

def validate_env_example(
    root: Path,
    report: RepositoryReport,
) -> None:
    “””
    Validate .env.example formatting.

    This checks variable names and duplicate keys. It does not print values
    or attempt to determine whether example values are real credentials.
    “””
    try:
        path = safe_path(
            root,
            “.env.example”,
        )

        raw = read_regular_file(
            path,
            MAX_JSON_SIZE,
        )

        if raw.startswith(b”\xef\xbb\xbf”):
            raise ValueError(
                “UTF-8 BOM is not permitted.”
            )

        content = raw.decode(“utf-8”)

    except FileNotFoundError:
        return

    except (
        OSError,
        UnicodeError,
        ValueError,
    ) as exc:
        report.add_error(
            f”Invalid .env.example: {exc}”
        )
        return

    seen: set[str] = set()
    checked = 0

    for line_number, line in enumerate(
        content.splitlines(),
        start=1,
    ):
        stripped = line.strip()

        if not stripped or stripped.startswith(“#”):
            continue

        if stripped.startswith(“export “):
            stripped = stripped[len(“export “):].lstrip()

        if “=“ not in stripped:
            report.add_error(
                f”.env.example line {line_number}: “
                “expected KEY=VALUE format.”
            )
            continue

        key, _value = stripped.split(“=“, 1)
        key = key.strip()

        if not ENV_KEY_PATTERN.fullmatch(key):
            report.add_error(
                f”.env.example line {line_number}: “
                “invalid environment variable name.”
            )
            continue

        if key in seen:
            report.add_error(
                f”.env.example line {line_number}: “
                f”duplicate variable name {key!r}.”
            )
            continue

        seen.add(key)
        checked += 1

    report.add_pass(
        f”.env.example variable names checked: {checked}”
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
        print(“[SUCCESS] Repository validation passed.”)
    else:
        print(“[FAILED] Repository validation found errors.”)


def print_json_report(
    report: RepositoryReport,
    root: Path,
) -> None:
    “””Print a machine-readable JSON report.”””
    print(
        json.dumps(
            report.to_dict(root),
            indent=2,
            ensure_ascii=False,
        )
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
        “—max-files”,
        type=int,
        default=DEFAULT_MAX_FILES,
        help=“Maximum files inspected per recursive scan.”,
    )

    parser.add_argument(
        “—json”,
        action=“store_true”,
        help=“Print machine-readable JSON instead of formatted output.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits Repository Validator {VERSION}”,
    )

    args = parser.parse_args()

    if args.max_files < 1:
        parser.error(“—max-files must be at least 1”)

    return args


# =============================================================================
# MAIN
# =============================================================================

def main() -> int:
    “””Execute repository validation.”””
    try:
        args = parse_args()

        root = validate_root(args.root)

        report = RepositoryReport()

        if not args.json:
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
            print(
                f”[INFO] Maximum files per scan: {args.max_files}”
            )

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
            args.max_files,
        )

        validate_python_scripts(
            root,
            report,
            args.max_files,
        )

        validate_github_directory(
            root,
            report,
            args.max_files,
        )

        validate_env_example(
            root,
            report,
        )

        if args.json:
            print_json_report(
                report,
                root,
            )
        else:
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

    except (OSError, ValueError, RuntimeError) as exc:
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
