
#!/usr/bin/env python3
“””
MEDORBITS PULL REQUEST AUTO CORRECTOR
Version: 2.0.0

Purpose:
    Safely inspect repository files and identify issues in pull-request
    changes or the complete repository.

Features:
    - Git-aware changed-file discovery.
    - Includes committed, staged, unstaged, and untracked changes.
    - Python AST validation.
    - JSON validation, including duplicate-key detection.
    - Optional YAML validation using PyYAML.
    - XML validation.
    - JavaScript syntax validation using Node.js.
    - Basic HTML structural checks.
    - Merge-conflict marker detection.
    - Secret-pattern scanning with value redaction.
    - Package and lockfile consistency checks.
    - Conservative line-ending normalization.
    - External backups before modifications.
    - Optional JSON repair report.
    - No automatic dependency installation, deployment, Git push,
      Git commit, Git reset, or Git cleanup.

Requirements:
    Python 3.10+
    Git
    Node.js (optional)
    PyYAML (optional)

Usage:
    python PULL_REQUEST_AUTO_CORRECTOR.py
    python PULL_REQUEST_AUTO_CORRECTOR.py —check
    python PULL_REQUEST_AUTO_CORRECTOR.py —fix
    python PULL_REQUEST_AUTO_CORRECTOR.py —fix —dry-run
    python PULL_REQUEST_AUTO_CORRECTOR.py —full
    python PULL_REQUEST_AUTO_CORRECTOR.py —full —fix
    python PULL_REQUEST_AUTO_CORRECTOR.py —base origin/main
    python PULL_REQUEST_AUTO_CORRECTOR.py —all-files
    python PULL_REQUEST_AUTO_CORRECTOR.py —write-report

Safety:
    - Default operation is read-only.
    - —fix changes only line endings and final newline.
    - Existing files are backed up before modification.
    - Backups are stored outside the repository.
    - No automatic fallback from failed Git discovery to all files.
    - No build systems or project-defined test commands are executed.

Exit codes:
    0 = No errors detected.
    1 = One or more errors detected.
    2 = Configuration or execution failure.
“””

from __future__ import annotations

import argparse
import ast
import hashlib
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tempfile

from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from xml.etree import ElementTree as ET


VERSION = “2.0.0”

MAX_FILE_SIZE = 2 * 1024 * 1024

EXCLUDED_DIRECTORIES = {
    “.git”,
    “.hg”,
    “.svn”,
    “node_modules”,
    “.venv”,
    “venv”,
    “env”,
    “__pycache__”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “.tox”,
    “.next”,
    “.nuxt”,
    “.cache”,
    “dist”,
    “build”,
    “coverage”,
    “vendor”,
    “ROOT_BACKUPS”,
    “.medorbits-backups”,
}

EXCLUDED_FILES = {
    “PR_CORRECTION_REPORT.json”,
}

TEXT_EXTENSIONS = {
    “.py”,
    “.js”,
    “.mjs”,
    “.cjs”,
    “.ts”,
    “.tsx”,
    “.jsx”,
    “.html”,
    “.htm”,
    “.css”,
    “.scss”,
    “.sass”,
    “.less”,
    “.json”,
    “.yaml”,
    “.yml”,
    “.md”,
    “.txt”,
    “.xml”,
    “.java”,
    “.sql”,
    “.sh”,
    “.bash”,
    “.toml”,
    “.ini”,
    “.cfg”,
    “.conf”,
    “.properties”,
    “.gradle”,
    “.env”,
}

SPECIAL_TEXT_FILES = {
    “.env”,
    “.env.example”,
    “.env.sample”,
    “.gitignore”,
    “.dockerignore”,
    “.editorconfig”,
    “Dockerfile”,
    “Makefile”,
    “Procfile”,
}

VALID_SCHEMA_TYPES = {
    “object”,
    “array”,
    “string”,
    “number”,
    “integer”,
    “boolean”,
    “null”,
}

# ——————————————————————————
# General helpers
# ——————————————————————————


def utc_timestamp() -> str:
    return datetime.now(timezone.utc).isoformat()


def display_path(path: Path, root: Path) -> str:
    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return str(path)


def make_finding(
    issue: str,
    severity: str = “error”,
    detail: str = “”,
    line: int | None = None,
) -> dict[str, Any]:
    finding: dict[str, Any] = {
        “issue”: issue,
        “severity”: severity,
    }

    if detail:
        finding[“detail”] = detail

    if line is not None:
        finding[“line”] = line

    return finding


def run_command(
    command: list[str],
    cwd: Path,
    timeout: int = 120,
) -> dict[str, Any]:
    “””
    Execute a fixed argument list without invoking a shell.

    No command string is interpreted by a shell.
    “””

    try:
        result = subprocess.run(
            command,
            cwd=str(cwd),
            capture_output=True,
            text=True,
            encoding=“utf-8”,
            errors=“replace”,
            timeout=timeout,
            check=False,
            shell=False,
        )

        return {
            “returncode”: result.returncode,
            “stdout”: result.stdout[-12000:],
            “stderr”: result.stderr[-12000:],
        }

    except subprocess.TimeoutExpired:
        return {
            “returncode”: 124,
            “stdout”: “”,
            “stderr”: f”Command timed out after {timeout} seconds.”,
        }

    except OSError as exc:
        return {
            “returncode”: 127,
            “stdout”: “”,
            “stderr”: str(exc),
        }


def run_git(root: Path, *arguments: str) -> dict[str, Any]:
    return run_command(
        [“git”, *arguments],
        root,
        timeout=60,
    )


def git_root(path: Path) -> Path:
    if shutil.which(“git”) is None:
        raise RuntimeError(“Git is not installed or not available in PATH.”)

    result = run_command(
        [“git”, “rev-parse”, “—show-toplevel”],
        path,
        timeout=20,
    )

    if result[“returncode”] != 0:
        raise RuntimeError(
            “Unable to identify the Git repository root: “
            + result[“stderr”]
        )

    return Path(result[“stdout”].strip()).resolve()


# ——————————————————————————
# Repository path safety
# ——————————————————————————


def is_inside_root(path: Path, root: Path) -> bool:
    try:
        path.resolve(strict=False).relative_to(root)
        return True
    except ValueError:
        return False


def is_excluded_path(path: Path, root: Path) -> bool:
    try:
        relative = path.relative_to(root)
    except ValueError:
        return True

    if any(part in EXCLUDED_DIRECTORIES for part in relative.parts):
        return True

    if path.name in EXCLUDED_FILES:
        return True

    return False


def is_supported_text_file(path: Path) -> bool:
    if path.name in SPECIAL_TEXT_FILES:
        return True

    return path.suffix.lower() in TEXT_EXTENSIONS


def is_safe_regular_file(path: Path, root: Path) -> bool:
    “””
    Reject symlinks and files outside the repository.
    “””

    if path.is_symlink():
        return False

    if not is_inside_root(path, root):
        return False

    try:
        return path.is_file()
    except OSError:
        return False


# ——————————————————————————
# File discovery
# ——————————————————————————


def discover_all_files(root: Path) -> list[Path]:
    “””
    Discover supported text files without following symlink directories.
    “””

    discovered: list[Path] = []

    for current, directories, filenames in os.walk(
        root,
        topdown=True,
        followlinks=False,
    ):
        current_path = Path(current)

        directories[:] = [
            name
            for name in directories
            if name not in EXCLUDED_DIRECTORIES
            and not (current_path / name).is_symlink()
        ]

        for filename in filenames:
            path = current_path / filename

            if not is_supported_text_file(path):
                continue

            if is_excluded_path(path, root):
                continue

            if not is_safe_regular_file(path, root):
                continue

            try:
                if path.stat().st_size > MAX_FILE_SIZE:
                    continue
            except OSError:
                continue

            discovered.append(path)

    return sorted(discovered)


def decode_git_paths(output: str) -> list[str]:
    “””
    Parse NUL-separated Git path output.

    Git paths can legally contain spaces and newlines.
    “””

    return [
        item
        for item in output.split(“\0”)
        if item
    ]


def changed_files(
    root: Path,
    base: str,
) -> list[Path]:
    “””
    Identify changes from:
      1. Base branch to HEAD.
      2. HEAD to the current index and working tree.
      3. Untracked non-ignored files.

    Does not fetch or modify Git references.
    “””

    base_check = run_git(
        root,
        “rev-parse”,
        “—verify”,
        “—quiet”,
        f”{base}^{{commit}}”,
    )

    if base_check[“returncode”] != 0:
        raise RuntimeError(
            f”Base reference ‘{base}’ does not exist locally. “
            “Fetch it manually or provide a valid local base reference. “
            “Alternatively use —all-files.”
        )

    commands = [
        [
            “diff”,
            “—name-only”,
            “-z”,
            “—diff-filter=ACMR”,
            f”{base}...HEAD”,
        ],
        [
            “diff”,
            “—name-only”,
            “-z”,
            “—diff-filter=ACMR”,
            “HEAD”,
        ],
        [
            “diff”,
            “—cached”,
            “—name-only”,
            “-z”,
            “—diff-filter=ACMR”,
        ],
        [
            “ls-files”,
            “—others”,
            “—exclude-standard”,
            “-z”,
        ],
    ]

    names: set[str] = set()

    for command in commands:
        result = run_git(root, *command)

        if result[“returncode”] != 0:
            raise RuntimeError(
                “Git changed-file discovery failed: “
                + result[“stderr”]
            )

        names.update(decode_git_paths(result[“stdout”]))

    selected: list[Path] = []

    for name in sorted(names):
        candidate = root / name

        if is_excluded_path(candidate, root):
            continue

        if not is_supported_text_file(candidate):
            continue

        if not is_safe_regular_file(candidate, root):
            continue

        try:
            if candidate.stat().st_size > MAX_FILE_SIZE:
                continue
        except OSError:
            continue

        selected.append(candidate)

    return selected


# ——————————————————————————
# Safe file reading
# ——————————————————————————


def read_text_file(path: Path) -> str:
    return path.read_text(
        encoding=“utf-8”,
        errors=“strict”,
    )


def read_json_strict(path: Path) -> Any:
    def reject_duplicate_keys(
        pairs: list[tuple[str, Any]],
    ) -> dict[str, Any]:
        result: dict[str, Any] = {}

        for key, value in pairs:
            if key in result:
                raise ValueError(
                    f”Duplicate JSON object key: {key}”
                )

            result[key] = value

        return result

    def reject_nonstandard_constant(value: str) -> None:
        raise ValueError(
            f”Non-standard JSON constant: {value}”
        )

    content = read_text_file(path)

    return json.loads(
        content,
        object_pairs_hook=reject_duplicate_keys,
        parse_constant=reject_nonstandard_constant,
    )


# ——————————————————————————
# File validators
# ——————————————————————————


def validate_json(path: Path) -> list[dict[str, Any]]:
    findings: list[dict[str, Any]] = []

    try:
        data = read_json_strict(path)

        if path.name.endswith(“.schema.json”):
            if not isinstance(data, dict):
                findings.append(
                    make_finding(
                        “Invalid JSON Schema”,
                        detail=“Schema root must be a JSON object.”,
                    )
                )

            elif data.get(“type”) not in VALID_SCHEMA_TYPES:
                findings.append(
                    make_finding(
                        “Invalid JSON Schema root type”,
                        detail=(
                            “Expected a supported JSON Schema type “
                            “in the root ‘type’ property.”
                        ),
                    )
                )

    except Exception as exc:
        findings.append(
            make_finding(
                “Invalid JSON”,
                detail=str(exc),
            )
        )

    return findings


def validate_python(path: Path) -> list[dict[str, Any]]:
    try:
        source = read_text_file(path)

        ast.parse(
            source,
            filename=str(path),
        )

        return []

    except Exception as exc:
        return [
            make_finding(
                “Python syntax error”,
                detail=str(exc),
            )
        ]


def validate_xml(path: Path) -> list[dict[str, Any]]:
    try:
        ET.parse(path)
        return []

    except Exception as exc:
        return [
            make_finding(
                “Invalid XML”,
                detail=str(exc),
            )
        ]


def validate_yaml(path: Path) -> list[dict[str, Any]]:
    try:
        import yaml

    except ImportError:
        return [
            make_finding(
                “YAML validation skipped”,
                severity=“warning”,
                detail=“Install PyYAML in an approved environment to enable YAML validation.”,
            )
        ]

    try:
        with path.open(
            “r”,
            encoding=“utf-8”,
        ) as stream:
            list(yaml.safe_load_all(stream))

        return []

    except Exception as exc:
        return [
            make_finding(
                “Invalid YAML”,
                detail=str(exc),
            )
        ]


def validate_html_basic(path: Path) -> list[dict[str, Any]]:
    “””
    Basic checks only.

    This is not a complete HTML5 validator.
    “””

    try:
        content = read_text_file(path).lower()

    except Exception as exc:
        return [
            make_finding(
                “Unable to inspect HTML”,
                detail=str(exc),
            )
        ]

    findings: list[dict[str, Any]] = []

    if “<!doctype html” not in content:
        findings.append(
            make_finding(
                “Missing HTML doctype”,
                severity=“warning”,
            )
        )

    if “<html” not in content:
        findings.append(
            make_finding(
                “Missing HTML root element”,
                severity=“warning”,
            )
        )

    if “<title” not in content:
        findings.append(
            make_finding(
                “Missing page title”,
                severity=“warning”,
            )
        )

    return findings


# ——————————————————————————
# Merge conflict scanning
# ——————————————————————————


CONFLICT_MARKERS = (
    “<<<<<<< “,
    “=======“,
    “>>>>>>> “,
)


def scan_conflicts(content: str) -> list[dict[str, Any]]:
    findings: list[dict[str, Any]] = []

    for number, line in enumerate(content.splitlines(), start=1):
        stripped = line.lstrip()

        if any(
            stripped.startswith(marker)
            for marker in CONFLICT_MARKERS
        ):
            findings.append(
                make_finding(
                    “Possible merge conflict marker”,
                    severity=“error”,
                    line=number,
                )
            )

    return findings


# ——————————————————————————
# Secret scanning
# ——————————————————————————


SECRET_PATTERNS = {
    “Private key”: re.compile(
        r”——BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY——“
    ),

    “AWS access key”: re.compile(
        r”\bAKIA[0-9A-Z]{16}\b”
    ),

    “GitHub token”: re.compile(
        r”\b(?:ghp_|gho_|ghu_|ghs_|github_pat_)[A-Za-z0-9_]{20,}\b”
    ),

    “Generic credential assignment”: re.compile(
        r”””(?ix)
        \b
        (?:api[_-]?key|secret[_-]?key|access[_-]?token|
           client[_-]?secret|password|passwd)
        \b
        \s*[:=]\s*
        [“’]?
        ([A-Za-z0-9_./+=:@-]{16,})
        “””
    ),
}

PLACEHOLDER_VALUES = (
    “replace”,
    “placeholder”,
    “your_”,
    “your-“,
    “example”,
    “changeme”,
    “change_me”,
    “change-this”,
    “dummy”,
    “sample”,
    “redacted”,
)


def is_placeholder(value: str) -> bool:
    normalized = value.lower()

    return any(
        marker in normalized
        for marker in PLACEHOLDER_VALUES
    )


def scan_secrets(content: str) -> list[dict[str, Any]]:
    “””
    Scan for common credential patterns.

    Secret values are never copied into the report.
    This is a heuristic scanner, not a complete secret detector.
    “””

    findings: list[dict[str, Any]] = []

    for number, line in enumerate(content.splitlines(), start=1):
        for label, pattern in SECRET_PATTERNS.items():
            match = pattern.search(line)

            if not match:
                continue

            if label == “Generic credential assignment”:
                value = match.group(1).strip(“\”’”)

                if is_placeholder(value):
                    continue

            findings.append(
                make_finding(
                    “Possible secret: “ + label,
                    severity=“high”,
                    detail=“Potential credential detected. Value redacted.”,
                    line=number,
                )
            )

    return findings


# ——————————————————————————
# JavaScript validation
# ——————————————————————————


def validate_javascript(
    root: Path,
    files: list[Path],
) -> list[dict[str, Any]]:
    js_files = [
        path
        for path in files
        if path.suffix.lower() in {
            “.js”,
            “.mjs”,
            “.cjs”,
        }
    ]

    if not js_files:
        return []

    node = shutil.which(“node”)

    if not node:
        return [
            make_finding(
                “JavaScript validation skipped”,
                severity=“warning”,
                detail=“Node.js is unavailable.”,
            )
        ]

    findings: list[dict[str, Any]] = []

    for path in js_files:
        result = run_command(
            [
                node,
                “—check”,
                str(path),
            ],
            root,
            timeout=30,
        )

        if result[“returncode”] != 0:
            findings.append(
                {
                    “file”: display_path(path, root),
                    **make_finding(
                        “JavaScript syntax error”,
                        detail=result[“stderr”] or result[“stdout”],
                    ),
                }
            )

    # Node’s —check is not a TypeScript or JSX compiler.
    unsupported = [
        path
        for path in files
        if path.suffix.lower() in {
            “.ts”,
            “.tsx”,
            “.jsx”,
        }
    ]

    if unsupported:
        findings.append(
            make_finding(
                “TypeScript/JSX validation skipped”,
                severity=“warning”,
                detail=(
                    “Node —check does not validate TypeScript or JSX. “
                    “Use the repository’s configured compiler or linter.”
                ),
            )
        )

    return findings


# ——————————————————————————
# Package validation
# ——————————————————————————


def validate_package(root: Path) -> list[dict[str, Any]]:
    package_path = root / “package.json”
    lock_path = root / “package-lock.json”

    if not package_path.exists():
        return []

    findings: list[dict[str, Any]] = []

    try:
        package = read_json_strict(package_path)

        if not isinstance(package, dict):
            raise ValueError(“package.json must contain a JSON object.”)

        scripts = package.get(“scripts”, {})

        if not isinstance(scripts, dict):
            findings.append(
                make_finding(
                    “Invalid package scripts”,
                    detail=“’scripts’ must be a JSON object.”,
                )
            )

        if lock_path.exists():
            lock = read_json_strict(lock_path)

            if not isinstance(lock, dict):
                raise ValueError(
                    “package-lock.json must contain a JSON object.”
                )

            lock_version = lock.get(“lockfileVersion”)

            if lock_version not in {1, 2, 3}:
                findings.append(
                    make_finding(
                        “Unexpected package lockfile version”,
                        severity=“warning”,
                        detail=f”Found lockfileVersion: {lock_version!r}”,
                    )
                )

            lock_name = lock.get(“name”)
            package_name = package.get(“name”)

            if (
                lock_name
                and package_name
                and lock_name != package_name
            ):
                findings.append(
                    make_finding(
                        “Package name mismatch”,
                        detail=(
                            “package.json and package-lock.json “
                            “have different package names.”
                        ),
                    )
                )

            lock_version_value = lock.get(“version”)
            package_version = package.get(“version”)

            if (
                lock_version_value
                and package_version
                and lock_version_value != package_version
            ):
                findings.append(
                    make_finding(
                        “Package version mismatch”,
                        detail=(
                            “package.json and package-lock.json “
                            “have different package versions.”
                        ),
                    )
                )

            packages = lock.get(“packages”)

            if isinstance(packages, dict):
                root_package = packages.get(“”)

                if isinstance(root_package, dict):
                    root_name = root_package.get(“name”)
                    root_version = root_package.get(“version”)

                    if (
                        root_name
                        and package_name
                        and root_name != package_name
                    ):
                        findings.append(
                            make_finding(
                                “Lockfile root package name mismatch”,
                            )
                        )

                    if (
                        root_version
                        and package_version
                        and root_version != package_version
                    ):
                        findings.append(
                            make_finding(
                                “Lockfile root package version mismatch”,
                            )
                        )

    except Exception as exc:
        findings.append(
            make_finding(
                “Package configuration error”,
                detail=str(exc),
            )
        )

    return findings


# ——————————————————————————
# Unified file inspection
# ——————————————————————————


def inspect_file(
    path: Path,
    root: Path,
) -> list[dict[str, Any]]:
    findings: list[dict[str, Any]] = []

    if not is_safe_regular_file(path, root):
        return [
            make_finding(
                “Unsafe or inaccessible file”,
                detail=“Symlink or path outside repository rejected.”,
            )
        ]

    try:
        content = read_text_file(path)

    except UnicodeError:
        return [
            make_finding(
                “Unable to read file as UTF-8”,
                severity=“warning”,
            )
        ]

    except OSError as exc:
        return [
            make_finding(
                “File read error”,
                detail=str(exc),
            )
        ]

    extension = path.suffix.lower()

    if extension == “.json”:
        findings.extend(validate_json(path))

    elif extension == “.py”:
        findings.extend(validate_python(path))

    elif extension in {“.yaml”, “.yml”}:
        findings.extend(validate_yaml(path))

    elif extension == “.xml”:
        findings.extend(validate_xml(path))

    elif extension in {“.html”, “.htm”}:
        findings.extend(validate_html_basic(path))

    findings.extend(scan_conflicts(content))
    findings.extend(scan_secrets(content))

    return [
        {
            “file”: display_path(path, root),
            **finding,
        }
        for finding in findings
    ]


# ——————————————————————————
# Safe backup and repair
# ——————————————————————————


def create_backup_root(
    root: Path,
    timestamp: str,
) -> Path:
    “””
    Backups are stored outside the repository.
    “””

    parent = root.parent

    backup_root = (
        parent
        / “.medorbits-backups”
        / root.name
        / f”pr-fix-{timestamp}”
    )

    if is_inside_root(backup_root, root):
        raise RuntimeError(
            “Backup destination must be outside the repository.”
        )

    backup_root.mkdir(
        parents=True,
        exist_ok=False,
    )

    return backup_root


def backup_file(
    root: Path,
    path: Path,
    backup_root: Path,
) -> Path:
    if not is_safe_regular_file(path, root):
        raise RuntimeError(
            f”Refusing to back up unsafe path: {path}”
        )

    relative = path.relative_to(root)
    destination = backup_root / relative

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    shutil.copy2(path, destination)

    # Verify backup bytes against the original.
    original_hash = hashlib.sha256(
        path.read_bytes()
    ).hexdigest()

    backup_hash = hashlib.sha256(
        destination.read_bytes()
    ).hexdigest()

    if original_hash != backup_hash:
        raise RuntimeError(
            f”Backup verification failed: {relative}”
        )

    try:
        destination.chmod(0o600)
    except OSError:
        pass

    return destination


def normalize_text(content: str) -> str:
    “””
    Conservative formatting only:

    - CRLF becomes LF.
    - CR becomes LF.
    - Ensure one final newline.

    Does not reformat JSON, rewrite code, reorder keys,
    or change indentation.
    “””

    updated = content.replace(“\r\n”, “\n”)
    updated = updated.replace(“\r”, “\n”)

    if not updated.endswith(“\n”):
        updated += “\n”

    return updated


def atomic_write_text(
    path: Path,
    content: str,
) -> None:
    “””
    Write through a temporary file in the same directory.

    Preserve the original permission bits.
    “””

    original_mode = stat.S_IMODE(path.stat().st_mode)

    file_descriptor, temporary_name = tempfile.mkstemp(
        prefix=f”.{path.name}.”,
        suffix=“.tmp”,
        dir=str(path.parent),
    )

    temporary_path = Path(temporary_name)

    try:
        with os.fdopen(
            file_descriptor,
            “w”,
            encoding=“utf-8”,
            newline=“\n”,
        ) as stream:
            stream.write(content)
            stream.flush()
            os.fsync(stream.fileno())

        temporary_path.chmod(original_mode)

        os.replace(
            temporary_path,
            path,
        )

    finally:
        if temporary_path.exists():
            temporary_path.unlink()


def format_files(
    root: Path,
    files: list[Path],
    fix: bool,
    dry_run: bool,
    backup_root: Path | None,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    “””
    Returns:
        changes
        errors
    “””

    changes: list[dict[str, Any]] = []
    errors: list[dict[str, Any]] = []

    for path in files:
        if not is_safe_regular_file(path, root):
            errors.append(
                {
                    “file”: display_path(path, root),
                    **make_finding(
                        “Unsafe path; modification refused.”
                    ),
                }
            )
            continue

        try:
            original = read_text_file(path)

            updated = normalize_text(original)

            if updated == original:
                continue

            relative = display_path(path, root)

            change = {
                “file”: relative,
                “change”: “Normalized line endings and final newline.”,
                “status”: “preview” if dry_run else “unchanged”,
            }

            if not fix:
                changes.append(change)
                continue

            if dry_run:
                changes.append(change)
                continue

            if backup_root is None:
                raise RuntimeError(
                    “Backup directory is unavailable.”
                )

            backup_path = backup_file(
                root,
                path,
                backup_root,
            )

            atomic_write_text(
                path,
                updated,
            )

            change[“status”] = “modified”
            change[“backup”] = str(backup_path)

            changes.append(change)

        except Exception as exc:
            errors.append(
                {
                    “file”: display_path(path, root),
                    **make_finding(
                        “Formatting operation failed”,
                        detail=str(exc),
                    ),
                }
            )

    return changes, errors


# ——————————————————————————
# Report generation
# ——————————————————————————


def build_report(
    root: Path,
    selected: list[Path],
    findings: list[dict[str, Any]],
    formatting: list[dict[str, Any]],
    backup_root: Path | None,
    mode: str,
) -> dict[str, Any]:
    error_count = sum(
        1
        for finding in findings
        if finding.get(“severity”) in {“error”, “high”}
    )

    warning_count = sum(
        1
        for finding in findings
        if finding.get(“severity”) == “warning”
    )

    return {
        “tool”: “MedOrbits Pull Request Auto Corrector”,
        “version”: VERSION,
        “generated_at”: utc_timestamp(),
        “repository”: str(root),
        “mode”: mode,
        “files_scanned”: len(selected),
        “error_count”: error_count,
        “warning_count”: warning_count,
        “formatting_change_count”: len(formatting),
        “backup_directory”: (
            str(backup_root)
            if backup_root
            else None
        ),
        “status”: (
            “ERRORS_FOUND”
            if error_count
            else “WARNINGS_FOUND”
            if warning_count
            else “CHECKS_PASSED”
        ),
        “findings”: findings,
        “formatting_changes”: formatting,
    }


def write_report(
    root: Path,
    report: dict[str, Any],
) -> Path:
    report_path = root / “PR_CORRECTION_REPORT.json”

    if report_path.is_symlink():
        raise RuntimeError(
            “Refusing to overwrite a symlink report path.”
        )

    temporary_path = report_path.with_name(
        report_path.name + “.tmp”
    )

    try:
        temporary_path.write_text(
            json.dumps(
                report,
                indent=2,
                ensure_ascii=False,
            ) + “\n”,
            encoding=“utf-8”,
        )

        os.replace(
            temporary_path,
            report_path,
        )

    finally:
        if temporary_path.exists():
            temporary_path.unlink()

    return report_path


# ——————————————————————————
# CLI
# ——————————————————————————


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            “Safely inspect and optionally normalize MedOrbits “
            “pull-request changes.”
        )
    )

    parser.add_argument(
        “—root”,
        default=“.”,
        help=“Repository path. Defaults to the current directory.”,
    )

    parser.add_argument(
        “—base”,
        default=“origin/main”,
        help=“Local Git base reference. Defaults to origin/main.”,
    )

    parser.add_argument(
        “—check”,
        action=“store_true”,
        help=“Read-only validation. This is the default.”,
    )

    parser.add_argument(
        “—fix”,
        action=“store_true”,
        help=“Back up and normalize line endings/final newlines.”,
    )

    parser.add_argument(
        “—full”,
        action=“store_true”,
        help=“Scan all supported repository files.”,
    )

    parser.add_argument(
        “—all-files”,
        action=“store_true”,
        help=“Alias for scanning all supported repository files.”,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Preview formatting changes without writing files.”,
    )

    parser.add_argument(
        “—write-report”,
        action=“store_true”,
        help=“Write PR_CORRECTION_REPORT.json in the repository.”,
    )

    return parser.parse_args()


# ——————————————————————————
# Main
# ——————————————————————————


def main() -> int:
    args = parse_arguments()

    try:
        requested_root = Path(args.root).expanduser().resolve()

        if not requested_root.is_dir():
            raise RuntimeError(
                f”Repository directory does not exist: {requested_root}”
            )

        root = git_root(requested_root)

        if not is_inside_root(requested_root, root):
            raise RuntimeError(
                “Requested directory is outside the identified Git root.”
            )

        timestamp = datetime.now(
            timezone.utc
        ).strftime(“%Y%m%d_%H%M%S_%f”)

        print()
        print(“=“ * 64)
        print(“MEDORBITS PULL REQUEST AUTO CORRECTOR”)
        print(“Version:”, VERSION)
        print(“Repository:”, root)
        print(“=“ * 64)

        if args.full or args.all_files:
            selected = discover_all_files(root)
            scan_mode = “all-files”

        else:
            selected = changed_files(
                root,
                args.base,
            )
            scan_mode = “changed-files”

        print(“Scan mode:”, scan_mode)
        print(“Files selected:”, len(selected))

        if not selected:
            print()
            print(“No supported changed files were found.”)
            print(
                “Use —full or —all-files to inspect the entire repository.”
            )

        findings: list[dict[str, Any]] = []

        # ———————————————————————
        # Inspect files
        # ———————————————————————

        for path in selected:
            findings.extend(
                inspect_file(
                    path,
                    root,
                )
            )

        # ———————————————————————
        # JavaScript syntax
        # ———————————————————————

        findings.extend(
            validate_javascript(
                root,
                selected,
            )
        )

        # ———————————————————————
        # Full project configuration checks
        # ———————————————————————

        if args.full or args.all_files:
            for finding in validate_package(root):
                findings.append(
                    {
                        “file”: “package.json”,
                        **finding,
                    }
                )

            api_package = root / “api” / “package.json”

            if api_package.is_file() and not api_package.is_symlink():
                api_findings = validate_package(
                    root / “api”
                )

                for finding in api_findings:
                    findings.append(
                        {
                            “file”: “api/package.json”,
                            **finding,
                        }
                    )

        # ———————————————————————
        # Formatting
        # ———————————————————————

        backup_root: Path | None = None

        should_format = args.fix

        if should_format:
            will_write = not args.dry_run

            if will_write:
                backup_root = create_backup_root(
                    root,
                    timestamp,
                )

            formatting, formatting_errors = format_files(
                root=root,
                files=selected,
                fix=True,
                dry_run=args.dry_run,
                backup_root=backup_root,
            )

            findings.extend(formatting_errors)

            # Reinspect files after actual modifications.
            if will_write:
                findings = []

                for path in selected:
                    findings.extend(
                        inspect_file(
                            path,
                            root,
                        )
                    )

                findings.extend(
                    validate_javascript(
                        root,
                        selected,
                    )
                )

                if args.full or args.all_files:
                    for finding in validate_package(root):
                        findings.append(
                            {
                                “file”: “package.json”,
                                **finding,
                            }
                        )

                    api_package = root / “api” / “package.json”

                    if api_package.is_file() and not api_package.is_symlink():
                        for finding in validate_package(root / “api”):
                            findings.append(
                                {
                                    “file”: “api/package.json”,
                                    **finding,
                                }
                            )

        else:
            formatting = []

        # ———————————————————————
        # Report
        # ———————————————————————

        report = build_report(
            root=root,
            selected=selected,
            findings=findings,
            formatting=formatting,
            backup_root=backup_root,
            mode=(
                “fix-dry-run”
                if args.fix and args.dry_run
                else “fix”
                if args.fix
                else scan_mode
            ),
        )

        if args.write_report:
            report_path = write_report(
                root,
                report,
            )

            print()
            print(“Report:”, report_path)

        # ———————————————————————
        # Summary
        # ———————————————————————

        print()
        print(“-“ * 64)
        print(“FILES SCANNED:”, len(selected))
        print(“FINDINGS:”, len(findings))
        print(“ERRORS:”, report[“error_count”])
        print(“WARNINGS:”, report[“warning_count”])
        print(“FORMATTING CHANGES:”, len(formatting))

        for finding in findings:
            file_name = finding.get(
                “file”,
                “PROJECT”,
            )

            severity = finding.get(
                “severity”,
                “error”,
            ).upper()

            issue = finding.get(
                “issue”,
                “Unknown issue”,
            )

            line = finding.get(“line”)

            location = (
                f”:{line}”
                if line is not None
                else “”
            )

            print(
                f”[{severity}] {file_name}{location}: {issue}”
            )

            detail = finding.get(“detail”)

            if detail:
                print(“  “, detail)

        for change in formatting:
            print(
                “[FORMAT]”,
                change[“file”],
                “=>”,
                change[“status”],
            )

        print(“-“ * 64)
        print(“STATUS:”, report[“status”])

        if backup_root:
            print(“BACKUP:”, backup_root)

        if args.fix and args.dry_run:
            print(
                “DRY RUN: No source files were modified.”
            )

        elif args.fix and formatting:
            print(
                “Formatting completed for eligible files.”
            )

        if report[“error_count”] > 0:
            print(
                “Manual correction is required for error-level findings.”
            )
            return 1

        if report[“warning_count”] > 0:
            print(
                “Review warnings before approving the pull request.”
            )

        return 0

    except KeyboardInterrupt:
        print(
            “\n[INTERRUPTED] Operation cancelled.”,
            file=sys.stderr,
        )
        return 2

    except Exception as exc:
        print(
            f”\n[ERROR] {exc}”,
            file=sys.stderr,
        )
        return 2


if __name__ == “__main__”:
    sys.exit(main())
