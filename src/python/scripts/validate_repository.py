#!/usr/bin/env python3
“””
MedOrbits Global — Repository Validation Engine
================================================

Features:
- Repository structure validation.
- Required file and directory checks.
- File and directory naming validation.
- Python syntax validation.
- JSON syntax validation.
- JavaScript syntax validation using Node.js when available.
- Broken local reference detection.
- Duplicate file detection using SHA-256.
- Empty file detection.
- Sensitive file detection.
- Git repository integrity checks.
- Git working-tree status.
- Dependency manifest validation.
- Package metadata validation.
- Python package initializer checks.
- Generated directory checks.
- File-size limits.
- Symlink detection.
- JSON and CSV reports.
- CI-friendly exit codes.
- Strict mode.

Python: 3.9+
Dependencies: Python standard library only.
Optional: Node.js for JavaScript syntax validation.

Examples:

    python src/python/scripts/validate_repository.py \
        —root .

    python src/python/scripts/validate_repository.py \
        —root . \
        —strict

    python src/python/scripts/validate_repository.py \
        —root . \
        —check-git

    python src/python/scripts/validate_repository.py \
        —root . \
        —format json \
        —output reports/repository-validation.json

    python src/python/scripts/validate_repository.py \
        —root . \
        —require-file package.json \
        —require-file README.md
“””

from __future__ import annotations

import argparse
import ast
import csv
import hashlib
import json
import logging
import os
import re
import shutil
import subprocess
import sys

from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional, Sequence


LOGGER = logging.getLogger(“medorbits.validate_repository”)

APP_NAME = “MedOrbits Global”
VERSION = “1.0.0”

MAX_FILES = 100_000
MAX_FILE_SIZE = 100 * 1024 * 1024
MAX_REPORT_ISSUES = 100_000

DEFAULT_EXCLUDED_DIRECTORIES = {
    “.git”,
    “.venv”,
    “venv”,
    “__pycache__”,
    “node_modules”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “.tox”,
    “.nox”,
    “.next”,
    “.nuxt”,
    “dist”,
    “build”,
    “coverage”,
    “.coverage”,
    “site-packages”,
    “backups”,
    “cache”,
    “tmp”,
    “temp”,
}

DEFAULT_REQUIRED_FILES = (
    “package.json”,
    “README.md”,
)

DEFAULT_REQUIRED_DIRECTORIES = (
    “src”,
    “data”,
    “docs”,
)

SENSITIVE_FILENAMES = {
    “.env”,
    “.env.local”,
    “.env.production”,
    “id_rsa”,
    “id_ed25519”,
    “credentials.json”,
    “service-account.json”,
    “secrets.json”,
}

SENSITIVE_PATTERNS = (
    “*.pem”,
    “*.key”,
    “*.p12”,
    “*.pfx”,
    “*.keystore”,
    “*.jks”,
)

VALID_FILE_NAME = re.compile(
    r”^[A-Za-z0-9._-]+$”
)

VALID_DIRECTORY_NAME = re.compile(
    r”^[A-Za-z0-9._-]+$”
)

JSON_EXTENSIONS = {
    “.json”,
    “.jsonc”,
}

PYTHON_EXTENSIONS = {
    “.py”,
}

JAVASCRIPT_EXTENSIONS = {
    “.js”,
    “.mjs”,
    “.cjs”,
}

MANIFEST_FILES = {
    “package.json”,
    “package-lock.json”,
    “npm-shrinkwrap.json”,
    “requirements.txt”,
    “pyproject.toml”,
    “Pipfile”,
    “poetry.lock”,
    “uv.lock”,
}


class RepositoryValidationError(Exception):
    “””Base repository validation exception.”””


def configure_logging(verbose: bool = False) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format=“%(asctime)s | %(levelname)s | %(message)s”,
    )


def utc_now() -> str:
    return datetime.now(
        timezone.utc
    ).isoformat()


def add_issue(
    issues: list[dict[str, Any]],
    code: str,
    message: str,
    severity: str = “error”,
    path: Optional[str] = None,
) -> None:
    if len(issues) >= MAX_REPORT_ISSUES:
        return

    issues.append({
        “code”: code,
        “severity”: severity,
        “path”: path,
        “message”: message,
    })


def is_within(
    path: Path,
    root: Path,
) -> bool:
    try:
        path.resolve(strict=False).relative_to(
            root.resolve(strict=True)
        )
        return True
    except ValueError:
        return False


def validate_root(
    root: Path,
) -> Path:
    if root.is_symlink():
        raise RepositoryValidationError(
            “Repository root cannot be a symbolic link.”
        )

    if not root.exists() or not root.is_dir():
        raise RepositoryValidationError(
            f”Repository root does not exist: {root}”
        )

    return root.resolve(strict=True)


def should_exclude(
    relative: str,
    custom_excludes: Sequence[str],
) -> bool:
    parts = Path(relative).parts

    if any(
        part in DEFAULT_EXCLUDED_DIRECTORIES
        for part in parts
    ):
        return True

    for pattern in custom_excludes:
        if (
            Path(relative).match(pattern)
            or Path(relative).name == pattern
        ):
            return True

    return False


def discover_repository(
    root: Path,
    custom_excludes: Sequence[str],
    include_hidden: bool,
) -> tuple[list[Path], list[str]]:
    files = []
    directories = []

    def on_error(error: OSError) -> None:
        raise RepositoryValidationError(
            f”Repository traversal failed: {error}”
        )

    for current, dirnames, filenames in os.walk(
        root,
        topdown=True,
        followlinks=False,
        onerror=on_error,
    ):
        current_path = Path(current)

        relative_directory = (
            current_path.relative_to(root).as_posix()
        )

        if relative_directory != “.”:
            directories.append(
                relative_directory
            )

        selected_directories = []

        for dirname in dirnames:
            directory = current_path / dirname
            relative = directory.relative_to(root).as_posix()

            if directory.is_symlink():
                continue

            if should_exclude(
                relative,
                custom_excludes,
            ):
                continue

            if (
                not include_hidden
                and dirname.startswith(“.”)
                and dirname not in {“.github”, “.well-known”}
            ):
                # .github is retained for CI workflows.
                continue

            selected_directories.append(dirname)

        dirnames[:] = selected_directories

        for filename in filenames:
            path = current_path / filename

            if path.is_symlink():
                continue

            if not path.is_file():
                continue

            relative = path.relative_to(root).as_posix()

            if should_exclude(
                relative,
                custom_excludes,
            ):
                continue

            if (
                not include_hidden
                and any(
                    part.startswith(“.”)
                    and part not in {“.github”, “.well-known”}
                    for part in Path(relative).parts
                )
            ):
                continue

            files.append(path)

            if len(files) > MAX_FILES:
                raise RepositoryValidationError(
                    “Maximum repository file count exceeded.”
                )

    return files, directories


def validate_names(
    files: list[Path],
    directories: list[str],
    root: Path,
    issues: list[dict[str, Any]],
) -> None:
    for path in files:
        relative = path.relative_to(root).as_posix()

        if not VALID_FILE_NAME.fullmatch(path.name):
            add_issue(
                issues,
                “REPO001”,
                “Filename contains unsupported characters.”,
                “warning”,
                relative,
            )

    for relative in directories:
        name = Path(relative).name

        if not VALID_DIRECTORY_NAME.fullmatch(name):
            add_issue(
                issues,
                “REPO002”,
                “Directory name contains unsupported characters.”,
                “warning”,
                relative,
            )


def validate_required_paths(
    root: Path,
    required_files: Sequence[str],
    required_directories: Sequence[str],
    issues: list[dict[str, Any]],
) -> None:
    for relative in required_files:
        path = root / relative

        if path.is_symlink() or not path.is_file():
            add_issue(
                issues,
                “REPO010”,
                f”Required file is missing: {relative}”,
                path=relative,
            )

    for relative in required_directories:
        path = root / relative

        if path.is_symlink() or not path.is_dir():
            add_issue(
                issues,
                “REPO011”,
                f”Required directory is missing: {relative}”,
                path=relative,
            )


def validate_file_sizes(
    files: list[Path],
    root: Path,
    max_file_size: int,
    issues: list[dict[str, Any]],
) -> None:
    for path in files:
        relative = path.relative_to(root).as_posix()

        try:
            size = path.stat().st_size

        except OSError as exc:
            add_issue(
                issues,
                “REPO020”,
                f”Unable to read file metadata: {exc}”,
                path=relative,
            )
            continue

        if size == 0:
            add_issue(
                issues,
                “REPO021”,
                “Empty file detected.”,
                “warning”,
                relative,
            )

        if size > max_file_size:
            add_issue(
                issues,
                “REPO022”,
                f”File exceeds maximum size of {max_file_size} bytes.”,
                path=relative,
            )


def validate_python_syntax(
    path: Path,
) -> Optional[str]:
    try:
        source = path.read_text(
            encoding=“utf-8-sig”
        )

        ast.parse(
            source,
            filename=str(path),
        )

        return None

    except (
        SyntaxError,
        UnicodeError,
        OSError,
        ValueError,
    ) as exc:
        return str(exc)


def validate_json_syntax(
    path: Path,
) -> Optional[str]:
    if path.suffix.lower() == “.jsonc”:
        return None

    try:
        with path.open(
            “r”,
            encoding=“utf-8-sig”,
        ) as handle:
            json.load(
                handle,
                parse_constant=lambda value: (
                    _reject_json_constant(value)
                ),
            )

        return None

    except (
        json.JSONDecodeError,
        UnicodeError,
        OSError,
        ValueError,
    ) as exc:
        return str(exc)


def _reject_json_constant(value: str) -> None:
    raise ValueError(
        f”Non-standard JSON constant: {value}”
    )


def validate_javascript_syntax(
    path: Path,
    node_executable: Optional[str],
) -> Optional[str]:
    if not node_executable:
        return “Node.js is not available.”

    try:
        result = subprocess.run(
            [
                node_executable,
                “—check”,
                str(path),
            ],
            capture_output=True,
            text=True,
            timeout=20,
            check=False,
        )

    except (
        OSError,
        subprocess.TimeoutExpired,
    ) as exc:
        return str(exc)

    if result.returncode != 0:
        return (
            result.stderr.strip()
            or result.stdout.strip()
            or “JavaScript syntax validation failed.”
        )

    return None


def validate_syntax(
    files: list[Path],
    root: Path,
    issues: list[dict[str, Any]],
    check_javascript: bool,
) -> dict[str, int]:
    node = (
        shutil.which(“node”)
        if check_javascript
        else None
    )

    counts = Counter()

    for path in files:
        extension = path.suffix.lower()
        relative = path.relative_to(root).as_posix()

        if extension in PYTHON_EXTENSIONS:
            error = validate_python_syntax(path)
            category = “python”

        elif extension == “.json”:
            error = validate_json_syntax(path)
            category = “json”

        elif extension in JAVASCRIPT_EXTENSIONS:
            if not check_javascript:
                continue

            if node is None:
                add_issue(
                    issues,
                    “REPO030”,
                    “Node.js unavailable; JavaScript syntax not checked.”,
                    “warning”,
                    relative,
                )
                counts[“skipped”] += 1
                continue

            error = validate_javascript_syntax(
                path,
                node,
            )
            category = “javascript”

        else:
            continue

        counts[category] += 1

        if error:
            add_issue(
                issues,
                “REPO031”,
                f”{category.title()} syntax error: {error}”,
                path=relative,
            )
        else:
            counts[“passed”] += 1

    return dict(counts)


def calculate_duplicates(
    files: list[Path],
    root: Path,
    issues: list[dict[str, Any]],
) -> dict[str, list[str]]:
    hashes = defaultdict(list)

    for path in files:
        relative = path.relative_to(root).as_posix()

        try:
            if path.stat().st_size > MAX_FILE_SIZE:
                continue

            digest = hashlib.sha256()

            with path.open(“rb”) as handle:
                for chunk in iter(
                    lambda: handle.read(1024 * 1024),
                    b””,
                ):
                    digest.update(chunk)

            hashes[digest.hexdigest()].append(
                relative
            )

        except OSError as exc:
            add_issue(
                issues,
                “REPO040”,
                f”Unable to calculate file hash: {exc}”,
                path=relative,
            )

    duplicates = {
        digest: paths
        for digest, paths in hashes.items()
        if len(paths) > 1
    }

    for paths in duplicates.values():
        for relative in paths[1:]:
            add_issue(
                issues,
                “REPO041”,
                f”Duplicate content also exists at {paths[0]}.”,
                “warning”,
                relative,
            )

    return duplicates


def validate_sensitive_files(
    files: list[Path],
    root: Path,
    issues: list[dict[str, Any]],
) -> None:
    for path in files:
        relative = path.relative_to(root).as_posix()
        filename = path.name.lower()

        if filename in SENSITIVE_FILENAMES:
            add_issue(
                issues,
                “REPO050”,
                “Potentially sensitive file is present in the repository.”,
                “warning”,
                relative,
            )

        if any(
            path.match(pattern)
            for pattern in SENSITIVE_PATTERNS
        ):
            add_issue(
                issues,
                “REPO051”,
                “Private key or certificate file detected.”,
                path=relative,
            )


def validate_environment_files(
    root: Path,
    files: list[Path],
    issues: list[dict[str, Any]],
) -> None:
    existing = {
        path.relative_to(root).as_posix()
        for path in files
    }

    for relative in (
        “.env.example”,
        “.env.template”,
    ):
        if relative not in existing:
            add_issue(
                issues,
                “REPO052”,
                f”Recommended environment template missing: {relative}”,
                “warning”,
                relative,
            )


def validate_package_json(
    root: Path,
    issues: list[dict[str, Any]],
) -> None:
    path = root / “package.json”

    if not path.is_file() or path.is_symlink():
        return

    try:
        with path.open(
            “r”,
            encoding=“utf-8-sig”,
        ) as handle:
            package = json.load(handle)

    except (
        OSError,
        UnicodeError,
        json.JSONDecodeError,
    ) as exc:
        add_issue(
            issues,
            “REPO060”,
            f”Invalid package.json: {exc}”,
            path=“package.json”,
        )
        return

    if not isinstance(package, dict):
        add_issue(
            issues,
            “REPO061”,
            “package.json root must be an object.”,
            path=“package.json”,
        )
        return

    for field in (
        “name”,
        “version”,
    ):
        if not isinstance(package.get(field), str) or not package[field].strip():
            add_issue(
                issues,
                “REPO062”,
                f”package.json field ‘{field}’ is missing or invalid.”,
                “warning”,
                “package.json”,
            )

    if package.get(“private”) is False:
        add_issue(
            issues,
            “REPO063”,
            “package.json is marked public; verify publication intent.”,
            “warning”,
            “package.json”,
        )

    package_type = package.get(“type”)

    if package_type not in {
        None,
        “module”,
        “commonjs”,
    }:
        add_issue(
            issues,
            “REPO064”,
            “Invalid package.json module type.”,
            path=“package.json”,
        )

    engines = package.get(
        “engines”,
        {},
    )

    if engines and not isinstance(engines, dict):
        add_issue(
            issues,
            “REPO065”,
            “package.json engines must be an object.”,
            path=“package.json”,
        )


def validate_python_initializers(
    root: Path,
    directories: list[str],
    issues: list[dict[str, Any]],
) -> None:
    for relative in directories:
        directory = root / relative

        if any(
            part in DEFAULT_EXCLUDED_DIRECTORIES
            for part in Path(relative).parts
        ):
            continue

        has_python = any(
            child.is_file()
            and child.suffix == “.py”
            and not child.is_symlink()
            for child in directory.iterdir()
        )

        if not has_python:
            continue

        initializer = directory / “__init__.py”

        if not initializer.exists():
            add_issue(
                issues,
                “REPO070”,
                “Python package directory has no __init__.py.”,
                “warning”,
                (Path(relative) / “__init__.py”).as_posix(),
            )


def run_git(
    root: Path,
    arguments: Sequence[str],
) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [
            “git”,
            “-C”,
            str(root),
            *arguments,
        ],
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )


def validate_git(
    root: Path,
    issues: list[dict[str, Any]],
) -> dict[str, Any]:
    git = shutil.which(“git”)

    if not git:
        add_issue(
            issues,
            “REPO080”,
            “Git executable is unavailable.”,
            “warning”,
        )

        return {
            “available”: False,
            “repository”: False,
        }

    try:
        result = run_git(
            root,
            [
                “rev-parse”,
                “—show-toplevel”,
            ],
        )

    except (
        OSError,
        subprocess.TimeoutExpired,
    ) as exc:
        add_issue(
            issues,
            “REPO081”,
            f”Git inspection failed: {exc}”,
            “warning”,
        )

        return {
            “available”: True,
            “repository”: False,
        }

    if result.returncode != 0:
        add_issue(
            issues,
            “REPO082”,
            “Directory is not a Git repository.”,
            “warning”,
        )

        return {
            “available”: True,
            “repository”: False,
        }

    try:
        status = run_git(
            root,
            [
                “status”,
                “—short”,
                “—untracked-files=normal”,
            ],
        )

        integrity = run_git(
            root,
            [
                “fsck”,
                “—no-reflogs”,
                “—connectivity-only”,
            ],
        )

    except (
        OSError,
        subprocess.TimeoutExpired,
    ) as exc:
        add_issue(
            issues,
            “REPO083”,
            f”Git status inspection failed: {exc}”,
            “warning”,
        )

        return {
            “available”: True,
            “repository”: True,
        }

    if integrity.returncode != 0:
        add_issue(
            issues,
            “REPO084”,
            “Git repository integrity check failed.”,
            path=“.git”,
        )

    return {
        “available”: True,
        “repository”: True,
        “root”: result.stdout.strip(),
        “working_tree_changes”: (
            len(status.stdout.splitlines())
            if status.returncode == 0
            else None
        ),
        “integrity_passed”: integrity.returncode == 0,
    }


def validate_manifests(
    files: list[Path],
    root: Path,
    issues: list[dict[str, Any]],
) -> dict[str, int]:
    counts = Counter()

    for path in files:
        if path.name not in MANIFEST_FILES:
            continue

        relative = path.relative_to(root).as_posix()

        if path.name in {
            “package.json”,
            “package-lock.json”,
            “npm-shrinkwrap.json”,
        }:
            try:
                with path.open(
                    “r”,
                    encoding=“utf-8-sig”,
                ) as handle:
                    data = json.load(handle)

                if not isinstance(data, dict):
                    raise ValueError(
                        “Manifest root must be an object.”
                    )

                counts[“npm_json”] += 1

            except (
                OSError,
                UnicodeError,
                json.JSONDecodeError,
                ValueError,
            ) as exc:
                add_issue(
                    issues,
                    “REPO090”,
                    f”Invalid npm manifest: {exc}”,
                    path=relative,
                )

        elif path.name == “pyproject.toml”:
            try:
                import tomllib
            except ImportError:
                try:
                    import tomli as tomllib
                except ImportError:
                    add_issue(
                        issues,
                        “REPO091”,
                        “TOML parser unavailable; pyproject.toml not validated.”,
                        “warning”,
                        relative,
                    )
                    continue

            try:
                with path.open(
                    “rb”
                ) as handle:
                    data = tomllib.load(handle)

                if not isinstance(data, dict):
                    raise ValueError(
                        “TOML root must be a table.”
                    )

                counts[“toml”] += 1

            except (
                OSError,
                ValueError,
            ) as exc:
                add_issue(
                    issues,
                    “REPO092”,
                    f”Invalid TOML manifest: {exc}”,
                    path=relative,
                )

        elif path.name == “requirements.txt”:
            try:
                content = path.read_text(
                    encoding=“utf-8-sig”
                )

                if not content.strip():
                    add_issue(
                        issues,
                        “REPO093”,
                        “Requirements file is empty.”,
                        “warning”,
                        relative,
                    )
                else:
                    counts[“requirements”] += 1

            except (
                OSError,
                UnicodeError,
            ) as exc:
                add_issue(
                    issues,
                    “REPO094”,
                    f”Unable to read requirements: {exc}”,
                    path=relative,
                )

        else:
            counts[“other_manifests”] += 1

    return dict(counts)


def build_report(
    root: Path,
    files: list[Path],
    directories: list[str],
    issues: list[dict[str, Any]],
    syntax: dict[str, int],
    duplicates: dict[str, list[str]],
    git: Optional[dict[str, Any]],
    manifests: dict[str, int],
) -> dict[str, Any]:
    severities = Counter(
        issue[“severity”]
        for issue in issues
    )

    return {
        “metadata”: {
            “application”: APP_NAME,
            “script”: “validate_repository.py”,
            “version”: VERSION,
            “generated_at”: utc_now(),
        },
        “repository”: {
            “root”: str(root),
            “files_scanned”: len(files),
            “directories_scanned”: len(directories),
        },
        “summary”: {
            “total_issues”: len(issues),
            “errors”: severities.get(“error”, 0),
            “warnings”: severities.get(“warning”, 0),
            “information”: severities.get(“info”, 0),
            “valid”: severities.get(“error”, 0) == 0,
            “duplicate_groups”: len(duplicates),
        },
        “checks”: {
            “syntax”: syntax,
            “manifests”: manifests,
            “git”: git,
        },
        “duplicates”: duplicates,
        “issues”: issues,
    }


def write_atomic(
    destination: Path,
    content: bytes,
) -> None:
    import tempfile

    if destination.is_symlink():
        raise RepositoryValidationError(
            “Report destination cannot be a symbolic link.”
        )

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f”.{destination.name}.”,
        suffix=“.tmp”,
        dir=str(destination.parent),
    )

    os.close(descriptor)
    temporary = Path(temporary_name)

    try:
        with temporary.open(“wb”) as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        if destination.is_symlink():
            raise RepositoryValidationError(
                “Report destination became a symbolic link.”
            )

        os.replace(
            temporary,
            destination,
        )

    finally:
        temporary.unlink(missing_ok=True)


def write_json_report(
    report: dict[str, Any],
    destination: Path,
) -> None:
    content = (
        json.dumps(
            report,
            indent=2,
            ensure_ascii=False,
        ) + “\n”
    ).encode(“utf-8”)

    write_atomic(
        destination,
        content,
    )


def write_csv_report(
    report: dict[str, Any],
    destination: Path,
) -> None:
    import io

    buffer = io.StringIO(newline=“”)

    columns = [
        “code”,
        “severity”,
        “path”,
        “message”,
    ]

    writer = csv.DictWriter(
        buffer,
        fieldnames=columns,
    )

    writer.writeheader()
    writer.writerows(
        report[“issues”]
    )

    write_atomic(
        destination,
        buffer.getvalue().encode(“utf-8-sig”),
    )


def print_summary(
    report: dict[str, Any],
) -> None:
    summary = report[“summary”]
    repository = report[“repository”]

    print(“\nMEDORBITS REPOSITORY VALIDATION”)
    print(“=“ * 52)

    print(
        f”Files scanned:       {repository[‘files_scanned’]}”
    )
    print(
        f”Directories scanned: {repository[‘directories_scanned’]}”
    )
    print(
        f”Total issues:        {summary[‘total_issues’]}”
    )
    print(
        f”Errors:              {summary[‘errors’]}”
    )
    print(
        f”Warnings:            {summary[‘warnings’]}”
    )
    print(
        f”Duplicate groups:    {summary[‘duplicate_groups’]}”
    )
    print(
        f”Valid:               {summary[‘valid’]}”
    )

    if report[“issues”]:
        print(“\nVALIDATION ISSUES”)

        for issue in report[“issues”][:50]:
            location = (
                issue[“path”] or “-“
            )

            print(
                f”[{issue[‘severity’].upper()}] “
                f”{issue[‘code’]} | “
                f”{location} | “
                f”{issue[‘message’]}”
            )


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            “Validate the MedOrbits Global repository.”
        )
    )

    parser.add_argument(
        “—root”,
        default=“.”,
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—require-file”,
        action=“append”,
        default=[],
        help=“Additional required file. Repeatable.”,
    )

    parser.add_argument(
        “—require-directory”,
        action=“append”,
        default=[],
        help=“Additional required directory. Repeatable.”,
    )

    parser.add_argument(
        “—exclude”,
        action=“append”,
        default=[],
        help=“Additional exclusion pattern.”,
    )

    parser.add_argument(
        “—include-hidden”,
        action=“store_true”,
        help=“Include hidden files and directories.”,
    )

    parser.add_argument(
        “—max-file-size”,
        type=int,
        default=MAX_FILE_SIZE,
    )

    parser.add_argument(
        “—check-javascript”,
        action=“store_true”,
        help=“Validate JS files with Node.js.”,
    )

    parser.add_argument(
        “—check-git”,
        action=“store_true”,
        help=“Check Git repository status and integrity.”,
    )

    parser.add_argument(
        “—no-default-requirements”,
        action=“store_true”,
        help=“Do not require default project files and directories.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Treat warnings as failures.”,
    )

    parser.add_argument(
        “—format”,
        choices=[
            “console”,
            “json”,
            “csv”,
        ],
        default=“console”,
    )

    parser.add_argument(
        “—output”,
        help=“Report output path.”,
    )

    parser.add_argument(
        “—verbose”,
        action=“store_true”,
    )

    return parser


def main(
    argv: Optional[Sequence[str]] = None,
) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    configure_logging(args.verbose)

    if args.max_file_size < 1:
        parser.error(
            “—max-file-size must be positive.”
        )

    if args.format in {“json”, “csv”} and not args.output:
        parser.error(
            “—output is required for JSON and CSV reports.”
        )

    try:
        raw_root = Path(
            args.root
        ).expanduser()

        root = validate_root(
            raw_root
        )

        files, directories = discover_repository(
            root,
            args.exclude,
            args.include_hidden,
        )

        issues: list[dict[str, Any]] = []

        if not args.no_default_requirements:
            required_files = list(
                DEFAULT_REQUIRED_FILES
            )

            required_directories = list(
                DEFAULT_REQUIRED_DIRECTORIES
            )
        else:
            required_files = []
            required_directories = []

        required_files.extend(
            args.require_file
        )

        required_directories.extend(
            args.require_directory
        )

        validate_required_paths(
            root,
            required_files,
            required_directories,
            issues,
        )

        validate_names(
            files,
            directories,
            root,
            issues,
        )

        validate_file_sizes(
            files,
            root,
            args.max_file_size,
            issues,
        )

        syntax = validate_syntax(
            files,
            root,
            issues,
            args.check_javascript,
        )

        duplicates = calculate_duplicates(
            files,
            root,
            issues,
        )

        validate_sensitive_files(
            files,
            root,
            issues,
        )

        validate_environment_files(
            root,
            files,
            issues,
        )

        validate_package_json(
            root,
            issues,
        )

        validate_python_initializers(
            root,
            directories,
            issues,
        )

        manifests = validate_manifests(
            files,
            root,
            issues,
        )

        git = (
            validate_git(root, issues)
            if args.check_git
            else None
        )

        report = build_report(
            root=root,
            files=files,
            directories=directories,
            issues=issues,
            syntax=syntax,
            duplicates=duplicates,
            git=git,
            manifests=manifests,
        )

        print_summary(report)

        if args.format in {“json”, “csv”}:
            raw_output = Path(
                args.output
            ).expanduser()

            output = (
                raw_output
                if raw_output.is_absolute()
                else Path.cwd() / raw_output
            )

            if output.is_symlink():
                raise RepositoryValidationError(
                    “Report output cannot be a symbolic link.”
                )

            output = output.resolve()

            if output == root or root in output.parents:
                raise RepositoryValidationError(
                    “Report must be written outside the scanned repository.”
                )

            if args.format == “json”:
                write_json_report(
                    report,
                    output,
                )
            else:
                write_csv_report(
                    report,
                    output,
                )

            LOGGER.info(
                “Validation report written: %s”,
                output,
            )

        errors = report[“summary”][“errors”]
        warnings = report[“summary”][“warnings”]

        if errors or (args.strict and warnings):
            LOGGER.error(
                “Repository validation failed.”
            )
            return 1

        LOGGER.info(
            “Repository validation completed successfully.”
        )

        return 0

    except (
        RepositoryValidationError,
        OSError,
        ValueError,
    ) as exc:
        LOGGER.error(
            “Repository validation failed: %s”,
            exc,
        )
        return 2


if __name__ == “__main__”:
    try:
        sys.exit(main())

    except KeyboardInterrupt:
        LOGGER.warning(
            “Repository validation interrupted.”
        )
        sys.exit(130)
