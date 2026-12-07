
#!/usr/bin/env python3
“””
MedOrbits — Repository Structure Validator
File: .github/scripts/validate-repository.py
Version: 4.0.0

Purpose:
    Validate repository structure, package metadata, JSON files,
    GitHub configuration, Python maintenance scripts and Git metadata.

Features:
    - Standard and GitHub validation profiles
    - Required file and directory checks
    - Repository-relative path validation
    - Symbolic-link rejection
    - JSON syntax and duplicate-key validation
    - Package and lockfile metadata validation
    - GitHub workflow and configuration checks
    - Python script syntax validation
    - Git metadata checks
    - Optional strict mode
    - Read-only validation

Requirements:
    Python >= 3.10
    Git recommended

Usage:
    python .github/scripts/validate-repository.py
    python .github/scripts/validate-repository.py —profile github
    python .github/scripts/validate-repository.py —strict
    python .github/scripts/validate-repository.py —root .
    python .github/scripts/validate-repository.py —version

Exit codes:
    0 = Validation passed
    1 = Validation findings
    2 = Configuration or execution error

Note:
    This tool validates repository structure and selected metadata.
    It is not a complete security audit or application test suite.
“””

from __future__ import annotations

import argparse
import ast
import json
import os
import re
import subprocess
import sys

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any


VERSION = “4.0.0”

DEFAULT_MAX_FILE_SIZE = 5 * 1024 * 1024
DEFAULT_MAX_FILES = 50_000

EXCLUDED_DIRECTORIES = {
    “.git”,
    “.venv”,
    “venv”,
    “node_modules”,
    “__pycache__”,
    “.next”,
    “.nuxt”,
    “dist”,
    “build”,
    “coverage”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “.cache”,
}

REQUIRED_FILES = {
    “README.md”,
    “package.json”,
    “.gitignore”,
    “.github/workflows”,
}

GITHUB_REQUIRED_FILES = {
    “.github/CODEOWNERS”,
    “.github/dependabot.yml”,
    “.github/workflows”,
}

EXPECTED_PACKAGE_FIELDS = {
    “name”: str,
    “version”: str,
    “private”: bool,
    “type”: str,
    “engines”: dict,
    “scripts”: dict,
}

EXPECTED_NODE_VERSION = 22
EXPECTED_NPM_VERSION = 10

WORKFLOW_SUFFIXES = {
    “.yml”,
    “.yaml”,
}

JSON_SUFFIXES = {
    “.json”,
}

PYTHON_SUFFIXES = {
    “.py”,
}


@dataclass
class Finding:
    severity: str
    code: str
    path: str
    message: str


@dataclass
class ValidationReport:
    root: Path
    profile: str
    findings: list[Finding] = field(default_factory=list)
    checked_files: int = 0
    skipped_files: int = 0

    def add(
        self,
        severity: str,
        code: str,
        path: str,
        message: str,
    ) -> None:
        self.findings.append(
            Finding(
                severity=severity,
                code=code,
                path=path,
                message=message,
            )
        )

    @property
    def errors(self) -> int:
        return sum(
            item.severity == “ERROR”
            for item in self.findings
        )

    @property
    def warnings(self) -> int:
        return sum(
            item.severity == “WARNING”
            for item in self.findings
        )


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=“Validate the MedOrbits repository structure.”
    )

    parser.add_argument(
        “—root”,
        default=“.”,
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—profile”,
        choices=(“standard”, “github”),
        default=“standard”,
        help=“Validation profile.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Treat warnings as validation failures.”,
    )

    parser.add_argument(
        “—max-file-size”,
        type=int,
        default=DEFAULT_MAX_FILE_SIZE,
        help=“Maximum file size in bytes.”,
    )

    parser.add_argument(
        “—max-files”,
        type=int,
        default=DEFAULT_MAX_FILES,
        help=“Maximum number of files to inspect.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits Repository Validator {VERSION}”,
    )

    return parser.parse_args()


def relative_path(root: Path, path: Path) -> str:
    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return str(path)


def is_inside_root(root: Path, path: Path) -> bool:
    try:
        path.resolve(strict=False).relative_to(
            root.resolve(strict=True)
        )
        return True
    except (ValueError, OSError, RuntimeError):
        return False


def discover_files(
    root: Path,
    report: ValidationReport,
    max_files: int,
) -> list[Path]:
    files: list[Path] = []

    for current, directories, filenames in os.walk(
        root,
        topdown=True,
        followlinks=False,
    ):
        current_path = Path(current)

        for directory in list(directories):
            candidate = current_path / directory

            if candidate.is_symlink():
                report.add(
                    “ERROR”,
                    “SYMLINK_DIRECTORY”,
                    relative_path(root, candidate),
                    “Symbolic-link directories are not permitted.”,
                )
                directories.remove(directory)
                continue

            if directory in EXCLUDED_DIRECTORIES:
                directories.remove(directory)

        for filename in filenames:
            candidate = current_path / filename

            if candidate.is_symlink():
                report.add(
                    “ERROR”,
                    “SYMLINK_FILE”,
                    relative_path(root, candidate),
                    “Symbolic-link files are not permitted.”,
                )
                continue

            if not candidate.is_file():
                continue

            files.append(candidate)

            if len(files) > max_files:
                raise RuntimeError(
                    f”File limit exceeded: {max_files}”
                )

    return files


def check_required_paths(
    report: ValidationReport,
    required_paths: set[str],
) -> None:
    for relative in sorted(required_paths):
        candidate = report.root / relative

        if not is_inside_root(report.root, candidate):
            report.add(
                “ERROR”,
                “PATH_ESCAPE”,
                relative,
                “Required path resolves outside the repository.”,
            )
            continue

        if not candidate.exists():
            report.add(
                “ERROR”,
                “MISSING_REQUIRED_PATH”,
                relative,
                “Required file or directory is missing.”,
            )
            continue

        if candidate.is_symlink():
            report.add(
                “ERROR”,
                “SYMLINK_REQUIRED_PATH”,
                relative,
                “Required path must not be a symbolic link.”,
            )
            continue

        expected_directory = relative.endswith(“workflows”)

        if expected_directory and not candidate.is_dir():
            report.add(
                “ERROR”,
                “INVALID_PATH_TYPE”,
                relative,
                “Expected a directory.”,
            )

        elif not expected_directory and not candidate.is_file():
            report.add(
                “ERROR”,
                “INVALID_PATH_TYPE”,
                relative,
                “Expected a regular file.”,
            )


def reject_duplicate_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(
                f”Duplicate JSON key: {key}”
            )

        result[key] = value

    return result


def reject_nonstandard_constant(value: str) -> None:
    raise ValueError(
        f”Non-standard JSON constant: {value}”
    )


def read_json(
    file_path: Path,
    root: Path,
    report: ValidationReport,
    max_file_size: int,
) -> Any | None:
    relative = relative_path(root, file_path)

    try:
        if file_path.is_symlink():
            report.add(
                “ERROR”,
                “JSON_SYMLINK”,
                relative,
                “JSON files must not be symbolic links.”,
            )
            return None

        if not is_inside_root(root, file_path):
            report.add(
                “ERROR”,
                “JSON_PATH_ESCAPE”,
                relative,
                “JSON file resolves outside the repository.”,
            )
            return None

        stat = file_path.stat()

        if stat.st_size > max_file_size:
            report.add(
                “ERROR”,
                “JSON_TOO_LARGE”,
                relative,
                f”JSON file exceeds {max_file_size} bytes.”,
            )
            return None

        content = file_path.read_text(
            encoding=“utf-8”,
            errors=“strict”,
        )

        if content.startswith(“\ufeff”):
            report.add(
                “ERROR”,
                “JSON_BOM”,
                relative,
                “UTF-8 BOM is not permitted.”,
            )
            return None

        return json.loads(
            content,
            object_pairs_hook=reject_duplicate_keys,
            parse_constant=reject_nonstandard_constant,
        )

    except UnicodeDecodeError:
        report.add(
            “ERROR”,
            “JSON_ENCODING”,
            relative,
            “File is not valid UTF-8.”,
        )

    except json.JSONDecodeError as error:
        report.add(
            “ERROR”,
            “JSON_SYNTAX”,
            relative,
            f”Invalid JSON at line {error.lineno}, column {error.colno}.”,
        )

    except ValueError as error:
        report.add(
            “ERROR”,
            “JSON_STRUCTURE”,
            relative,
            str(error),
        )

    except OSError as error:
        report.add(
            “ERROR”,
            “JSON_READ_ERROR”,
            relative,
            f”Unable to read file: {error.__class__.__name__}.”,
        )

    return None


def validate_json_files(
    files: list[Path],
    report: ValidationReport,
    max_file_size: int,
) -> None:
    for file_path in files:
        if file_path.suffix.lower() != “.json”:
            continue

        report.checked_files += 1

        read_json(
            file_path,
            report.root,
            report,
            max_file_size,
        )


def validate_package_metadata(
    report: ValidationReport,
    max_file_size: int,
) -> None:
    package_path = report.root / “package.json”

    package = read_json(
        package_path,
        report.root,
        report,
        max_file_size,
    )

    if not isinstance(package, dict):
        report.add(
            “ERROR”,
            “PACKAGE_INVALID”,
            “package.json”,
            “Root package.json must contain a JSON object.”,
        )
        return

    for field_name, expected_type in EXPECTED_PACKAGE_FIELDS.items():
        if field_name not in package:
            report.add(
                “WARNING”,
                “PACKAGE_FIELD_MISSING”,
                “package.json”,
                f”Recommended package field is missing: {field_name}.”,
            )
            continue

        value = package[field_name]

        if not isinstance(value, expected_type):
            report.add(
                “ERROR”,
                “PACKAGE_FIELD_TYPE”,
                “package.json”,
                f”Field ‘{field_name}’ has an invalid type.”,
            )

    if package.get(“type”) != “module”:
        report.add(
            “WARNING”,
            “PACKAGE_MODULE_TYPE”,
            “package.json”,
            ‘Expected “type”: “module” for the MedOrbits ESM baseline.’,
        )

    engines = package.get(“engines”, {})

    if isinstance(engines, dict):
        node_requirement = engines.get(“node”)
        npm_requirement = engines.get(“npm”)

        if not isinstance(node_requirement, str):
            report.add(
                “WARNING”,
                “NODE_ENGINE_MISSING”,
                “package.json”,
                “Node.js engine requirement is not configured.”,
            )
        elif not re.search(r”(?:>=|\^|~)\s*22(?:\.0\.0)?”, node_requirement):
            report.add(
                “WARNING”,
                “NODE_ENGINE_VERSION”,
                “package.json”,
                “Node.js requirement does not clearly declare version 22 or newer.”,
            )

        if not isinstance(npm_requirement, str):
            report.add(
                “WARNING”,
                “NPM_ENGINE_MISSING”,
                “package.json”,
                “npm engine requirement is not configured.”,
            )
        elif not re.search(r”(?:>=|\^|~)\s*10(?:\.8(?:\.0)?)?”, npm_requirement):
            report.add(
                “WARNING”,
                “NPM_ENGINE_VERSION”,
                “package.json”,
                “npm requirement does not clearly declare version 10.8 or newer.”,
            )

    scripts = package.get(“scripts”, {})

    if isinstance(scripts, dict):
        if “start” not in scripts:
            report.add(
                “WARNING”,
                “START_SCRIPT_MISSING”,
                “package.json”,
                “No npm start script is configured.”,
            )

        if “test” not in scripts:
            report.add(
                “WARNING”,
                “TEST_SCRIPT_MISSING”,
                “package.json”,
                “No npm test script is configured.”,
            )

    validate_npm_lockfile(
        package,
        report,
        max_file_size,
    )


def validate_npm_lockfile(
    package: dict[str, Any],
    report: ValidationReport,
    max_file_size: int,
) -> None:
    lock_candidates = [
        report.root / “package-lock.json”,
        report.root / “npm-shrinkwrap.json”,
    ]

    lock_path = next(
        (candidate for candidate in lock_candidates if candidate.exists()),
        None,
    )

    if lock_path is None:
        report.add(
            “WARNING”,
            “NPM_LOCKFILE_MISSING”,
            “package-lock.json”,
            “No npm lockfile was found.”,
        )
        return

    lockfile = read_json(
        lock_path,
        report.root,
        report,
        max_file_size,
    )

    if not isinstance(lockfile, dict):
        report.add(
            “ERROR”,
            “NPM_LOCKFILE_INVALID”,
            relative_path(report.root, lock_path),
            “npm lockfile must contain a JSON object.”,
        )
        return

    relative = relative_path(report.root, lock_path)

    if lockfile.get(“lockfileVersion”) not in (1, 2, 3):
        report.add(
            “WARNING”,
            “NPM_LOCKFILE_VERSION”,
            relative,
            “Unknown or unsupported npm lockfile version.”,
        )

    package_name = package.get(“name”)
    lock_name = lockfile.get(“name”)

    if package_name and lock_name and package_name != lock_name:
        report.add(
            “ERROR”,
            “NPM_LOCKFILE_NAME_MISMATCH”,
            relative,
            “package.json and lockfile package names do not match.”,
        )

    package_version = package.get(“version”)
    lock_version = lockfile.get(“version”)

    if (
        package_version
        and lock_version
        and package_version != lock_version
    ):
        report.add(
            “ERROR”,
            “NPM_LOCKFILE_VERSION_MISMATCH”,
            relative,
            “package.json and lockfile versions do not match.”,
        )


def validate_workflows(
    files: list[Path],
    report: ValidationReport,
    max_file_size: int,
) -> None:
    workflow_directory = report.root / “.github” / “workflows”

    if not workflow_directory.is_dir():
        return

    workflows = [
        item
        for item in files
        if item.parent == workflow_directory
        and item.suffix.lower() in WORKFLOW_SUFFIXES
    ]

    if not workflows:
        report.add(
            “ERROR”,
            “WORKFLOWS_EMPTY”,
            “.github/workflows”,
            “No GitHub Actions workflow files were found.”,
        )
        return

    for workflow in workflows:
        relative = relative_path(report.root, workflow)

        try:
            if workflow.stat().st_size > max_file_size:
                report.add(
                    “ERROR”,
                    “WORKFLOW_TOO_LARGE”,
                    relative,
                    “Workflow file exceeds the configured size limit.”,
                )
                continue

            content = workflow.read_text(
                encoding=“utf-8”,
                errors=“strict”,
            )

            if not content.strip():
                report.add(
                    “ERROR”,
                    “WORKFLOW_EMPTY”,
                    relative,
                    “Workflow file is empty.”,
                )
                continue

            if not re.search(r”(?m)^on\s*:”, content):
                report.add(
                    “WARNING”,
                    “WORKFLOW_TRIGGER_MISSING”,
                    relative,
                    “Could not find a conventional top-level ‘on:’ trigger.”,
                )

            if not re.search(r”(?m)^jobs\s*:”, content):
                report.add(
                    “ERROR”,
                    “WORKFLOW_JOBS_MISSING”,
                    relative,
                    “Workflow has no conventional top-level jobs section.”,
                )

            if re.search(
                r”(?m)^\s*uses:\s*[^#\n]+@(main|master|latest)\s*$”,
                content,
                flags=re.IGNORECASE,
            ):
                report.add(
                    “WARNING”,
                    “WORKFLOW_MUTABLE_ACTION”,
                    relative,
                    “An action uses a mutable branch or latest reference.”,
                )

            if “pull_request_target:” in content:
                report.add(
                    “WARNING”,
                    “WORKFLOW_PR_TARGET”,
                    relative,
                    “Review pull_request_target permissions and untrusted code execution.”,
                )

        except (OSError, UnicodeDecodeError) as error:
            report.add(
                “ERROR”,
                “WORKFLOW_READ_ERROR”,
                relative,
                f”Unable to read workflow: {error.__class__.__name__}.”,
            )


def validate_python_files(
    files: list[Path],
    report: ValidationReport,
    max_file_size: int,
) -> None:
    for file_path in files:
        if file_path.suffix.lower() != “.py”:
            continue

        relative = relative_path(report.root, file_path)

        try:
            if file_path.stat().st_size > max_file_size:
                report.add(
                    “WARNING”,
                    “PYTHON_TOO_LARGE”,
                    relative,
                    “Python file was skipped because it exceeds the size limit.”,
                )
                report.skipped_files += 1
                continue

            content = file_path.read_text(
                encoding=“utf-8”,
                errors=“strict”,
            )

            ast.parse(
                content,
                filename=relative,
            )

            report.checked_files += 1

        except SyntaxError as error:
            report.add(
                “ERROR”,
                “PYTHON_SYNTAX”,
                relative,
                f”Syntax error at line {error.lineno}: {error.msg}.”,
            )

        except (OSError, UnicodeDecodeError) as error:
            report.add(
                “ERROR”,
                “PYTHON_READ_ERROR”,
                relative,
                f”Unable to validate Python file: {error.__class__.__name__}.”,
            )


def validate_github_configuration(
    report: ValidationReport,
    max_file_size: int,
) -> None:
    check_required_paths(
        report,
        GITHUB_REQUIRED_FILES,
    )

    dependabot_path = report.root / “.github” / “dependabot.yml”

    if not dependabot_path.exists():
        return

    try:
        if dependabot_path.stat().st_size > max_file_size:
            report.add(
                “ERROR”,
                “DEPENDABOT_TOO_LARGE”,
                “.github/dependabot.yml”,
                “Dependabot configuration exceeds the size limit.”,
            )
            return

        content = dependabot_path.read_text(
            encoding=“utf-8”,
            errors=“strict”,
        )

        if not content.strip():
            report.add(
                “ERROR”,
                “DEPENDABOT_EMPTY”,
                “.github/dependabot.yml”,
                “Dependabot configuration is empty.”,
            )
        elif “updates:” not in content:
            report.add(
                “WARNING”,
                “DEPENDABOT_UPDATES_MISSING”,
                “.github/dependabot.yml”,
                “Could not find an updates section.”,
            )

    except (OSError, UnicodeDecodeError) as error:
        report.add(
            “ERROR”,
            “DEPENDABOT_READ_ERROR”,
            “.github/dependabot.yml”,
            f”Unable to read configuration: {error.__class__.__name__}.”,
        )


def validate_git_metadata(report: ValidationReport) -> None:
    git_directory = report.root / “.git”

    if not git_directory.exists():
        report.add(
            “WARNING”,
            “GIT_METADATA_MISSING”,
            “.git”,
            “Repository does not contain a local .git directory.”,
        )
        return

    try:
        result = subprocess.run(
            [
                “git”,
                “-C”,
                str(report.root),
                “rev-parse”,
                “—is-inside-work-tree”,
            ],
            capture_output=True,
            text=True,
            check=False,
            timeout=10,
        )

        if result.returncode != 0:
            report.add(
                “WARNING”,
                “GIT_METADATA_INVALID”,
                “.git”,
                “Git could not confirm this working tree.”,
            )

    except (OSError, subprocess.TimeoutExpired):
        report.add(
            “WARNING”,
            “GIT_CHECK_UNAVAILABLE”,
            “.git”,
            “Git metadata could not be checked.”,
        )


def print_report(report: ValidationReport, strict: bool) -> None:
    print()
    print(“=“ * 72)
    print(“MEDORBITS — REPOSITORY VALIDATION”)
    print(f”Version: {VERSION}”)
    print(f”Profile: {report.profile}”)
    print(f”Root: {report.root}”)
    print(“=“ * 72)

    print(f”Checked files: {report.checked_files}”)
    print(f”Skipped files: {report.skipped_files}”)
    print(f”Errors:        {report.errors}”)
    print(f”Warnings:      {report.warnings}”)
    print()

    for finding in sorted(
        report.findings,
        key=lambda item: (
            item.severity != “ERROR”,
            item.path,
            item.code,
        ),
    ):
        print(
            f”[{finding.severity}] “
            f”{finding.code} “
            f”{finding.path}”
        )
        print(f”  {finding.message}”)

    print()
    print(“-“ * 72)

    if report.errors:
        print(“RESULT: FAILED — errors detected.”)
    elif strict and report.warnings:
        print(“RESULT: FAILED — strict mode treats warnings as failures.”)
    else:
        print(“RESULT: PASSED — no blocking errors detected.”)

    print(“-“ * 72)


def main() -> int:
    args = parse_arguments()

    if args.max_file_size <= 0:
        print(
            “ERROR: —max-file-size must be greater than zero.”,
            file=sys.stderr,
        )
        return 2

    if args.max_files <= 0:
        print(
            “ERROR: —max-files must be greater than zero.”,
            file=sys.stderr,
        )
        return 2

    root = Path(args.root).expanduser().resolve()

    if not root.is_dir():
        print(
            f”ERROR: Repository root is not a directory: {root}”,
            file=sys.stderr,
        )
        return 2

    report = ValidationReport(
        root=root,
        profile=args.profile,
    )

    try:
        required = set(REQUIRED_FILES)

        if args.profile == “github”:
            required.update(GITHUB_REQUIRED_FILES)

        check_required_paths(report, required)

        files = discover_files(
            root,
            report,
            args.max_files,
        )

        validate_json_files(
            files,
            report,
            args.max_file_size,
        )

        validate_package_metadata(
            report,
            args.max_file_size,
        )

        validate_workflows(
            files,
            report,
            args.max_file_size,
        )

        validate_python_files(
            files,
            report,
            args.max_file_size,
        )

        if args.profile == “github”:
            validate_github_configuration(
                report,
                args.max_file_size,
            )

        validate_git_metadata(report)

    except (OSError, RuntimeError) as error:
        print(
            f”ERROR: Repository validation could not complete: {error}”,
            file=sys.stderr,
        )
        return 2

    print_report(report, args.strict)

    if report.errors:
        return 1

    if args.strict and report.warnings:
        return 1

    return 0


if __name__ == “__main__”:
    raise SystemExit(main())
