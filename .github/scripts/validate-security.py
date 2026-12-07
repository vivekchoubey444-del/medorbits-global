
#!/usr/bin/env python3
“””
MedOrbits Security Configuration Validator
==========================================

File:
    .github/scripts/validate-security.py

Purpose:
    Perform read-only security checks across the repository.

Checks:
    - Required security policy files.
    - GitHub Actions workflow permissions.
    - Dangerous workflow triggers.
    - Mutable third-party action references.
    - Exposed credential patterns.
    - Sensitive files accidentally committed.
    - Unsafe filesystem permissions on supported platforms.
    - Dependency manifest and lockfile consistency.
    - Python security configuration.
    - Node.js package security configuration.
    - Repository security configuration.

Safety:
    - Read-only.
    - No automatic remediation.
    - No dependency installation.
    - No credential values printed.
    - Symbolic-link rejection.
    - File-size limits.
    - Repository-relative path validation.

Python:
    >= 3.10

Usage:
    python .github/scripts/validate-security.py

    python .github/scripts/validate-security.py —strict

    python .github/scripts/validate-security.py \
        —root . \
        —strict
“””

from __future__ import annotations

import argparse
import json
import os
import re
import stat
import subprocess
import sys

from dataclasses import dataclass
from pathlib import Path
from typing import Any


VERSION = “1.0.0”

MAX_FILE_SIZE = 5 * 1024 * 1024
MAX_JSON_SIZE = 10 * 1024 * 1024

EXCLUDED_DIRECTORIES = {
    “.git”,
    “.venv”,
    “venv”,
    “node_modules”,
    “__pycache__”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “dist”,
    “build”,
    “coverage”,
    “.next”,
    “.nuxt”,
}

REQUIRED_SECURITY_FILES = {
    “SECURITY.md”,
}

SENSITIVE_FILENAMES = {
    “.env”,
    “.env.production”,
    “.env.staging”,
    “id_rsa”,
    “id_ed25519”,
    “server.key”,
    “private.key”,
    “credentials.json”,
}

SECRET_PATTERNS = {
    “AWS_ACCESS_KEY”: re.compile(
        r”\bAKIA[0-9A-Z]{16}\b”
    ),
    “GITHUB_TOKEN”: re.compile(
        r”\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|”
        r”github_pat_[A-Za-z0-9_]{20,})\b”
    ),
    “GITLAB_TOKEN”: re.compile(
        r”\bglpat-[A-Za-z0-9_-]{20,}\b”
    ),
    “SLACK_TOKEN”: re.compile(
        r”\bxox[baprs]-[A-Za-z0-9-]{10,}\b”
    ),
    “STRIPE_SECRET”: re.compile(
        r”\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b”
    ),
    “GOOGLE_API_KEY”: re.compile(
        r”\bAIza[0-9A-Za-z_-]{30,}\b”
    ),
    “PRIVATE_KEY”: re.compile(
        r”——BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY——“
    ),
    “JWT”: re.compile(
        r”\beyJ[A-Za-z0-9_-]{10,}\.”
        r”[A-Za-z0-9_-]{10,}\.”
        r”[A-Za-z0-9_-]{10,}\b”
    ),
}

SENSITIVE_ASSIGNMENT_RE = re.compile(
    r”””
    (?ix)
    \b
    (?P<name>
        [A-Z0-9_]*?
        (?:
            PASSWORD|PASSWD|SECRET|TOKEN|API_KEY|
            ACCESS_KEY|PRIVATE_KEY|CLIENT_SECRET|
            DATABASE_URL|JWT_SECRET|SESSION_SECRET
        )
        [A-Z0-9_]*
    )
    \s*[:=]\s*
    [“’]?
    (?P<value>[^\s”’`,;]+)
    “””
)

PLACEHOLDER_VALUES = {
    “”,
    “none”,
    “null”,
    “undefined”,
    “changeme”,
    “change-me”,
    “replace-me”,
    “your-secret”,
    “your-secret-here”,
    “your-api-key”,
    “example”,
    “example-value”,
    “placeholder”,
    “redacted”,
    “xxxxxxxx”,
    “********”,
    “dummy”,
    “fake”,
}

MUTABLE_ACTION_REF_RE = re.compile(
    r”^\s*(?:-\s*)?uses:\s*”
    r”(?P<action>[^@\s]+)@“
    r”(?P<ref>[^\s#]+)”,
    re.IGNORECASE,
)

WORKFLOW_WRITE_ALL_RE = re.compile(
    r”(?im)^\s*permissions\s*:\s*write-all\s*(?:#.*)?$”
)

DANGEROUS_TRIGGER_RE = re.compile(
    r”(?im)^\s*pull_request_target\s*:”
)

WRITE_PERMISSION_RE = re.compile(
    r”(?im)^\s*(?:contents|packages|id-token|”
    r”pull-requests|actions|deployments)\s*:\s*write\s*$”
)


@dataclass(frozen=True)
class Finding:
    severity: str
    category: str
    path: str
    line: int
    message: str


class SecurityReport:
    def __init__(self) -> None:
        self.findings: list[Finding] = []

        self.checked_files = 0
        self.skipped_files = 0

    def add(
        self,
        severity: str,
        category: str,
        path: str,
        message: str,
        line: int = 0,
    ) -> None:
        self.findings.append(
            Finding(
                severity=severity,
                category=category,
                path=path,
                line=line,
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


def info(message: str) -> None:
    print(f”[INFO] {message}”)


def is_placeholder(value: str) -> bool:
    normalized = value.strip().strip(“\”’”).lower()

    if normalized in PLACEHOLDER_VALUES:
        return True

    if normalized.startswith(
        (
            “your_”,
            “your-“,
            “replace_”,
            “replace-“,
            “example_”,
            “example-“,
            “placeholder”,
            “${“,
            “{{“,
        )
    ):
        return True

    if re.fullmatch(r”[xX*._-]{4,}”, normalized):
        return True

    return False


def relative_name(path: Path, root: Path) -> str:
    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return str(path)


def discover_files(root: Path) -> list[Path]:
    result = []

    for path in root.rglob(“*”):
        relative = path.relative_to(root)

        if any(
            part in EXCLUDED_DIRECTORIES
            for part in relative.parts
        ):
            continue

        try:
            if path.is_symlink():
                continue

            if path.is_file():
                if path.stat().st_size <= MAX_FILE_SIZE:
                    result.append(path)

        except OSError:
            continue

    return sorted(result)


def read_text(
    path: Path,
    root: Path,
    report: SecurityReport,
) -> str | None:
    try:
        if path.is_symlink():
            report.add(
                “ERROR”,
                “SYMLINK”,
                relative_name(path, root),
                “Symbolic-link files are not accepted.”,
            )
            return None

        if path.stat().st_size > MAX_FILE_SIZE:
            report.skipped_files += 1
            return None

        raw = path.read_bytes()

        if b”\x00” in raw:
            report.skipped_files += 1
            return None

        content = raw.decode(“utf-8”)

        report.checked_files += 1

        if content.startswith(“\ufeff”):
            report.add(
                “WARNING”,
                “ENCODING”,
                relative_name(path, root),
                “File contains a UTF-8 BOM.”,
            )

        return content

    except UnicodeDecodeError:
        report.skipped_files += 1
        return None

    except OSError:
        report.add(
            “WARNING”,
            “FILE_ACCESS”,
            relative_name(path, root),
            “File could not be read.”,
        )
        return None


def git_tracked_files(root: Path) -> set[str] | None:
    try:
        result = subprocess.run(
            [
                “git”,
                “-C”,
                str(root),
                “ls-files”,
                “-z”,
            ],
            check=True,
            capture_output=True,
        )

        return {
            item.decode(“utf-8”)
            for item in result.stdout.split(b”\0”)
            if item
        }

    except (
        OSError,
        subprocess.CalledProcessError,
        UnicodeDecodeError,
    ):
        return None


def check_required_files(
    root: Path,
    report: SecurityReport,
) -> None:
    for filename in sorted(REQUIRED_SECURITY_FILES):
        path = root / filename

        if not path.is_file() or path.is_symlink():
            report.add(
                “WARNING”,
                “SECURITY_DOCUMENTATION”,
                filename,
                “Required security policy file is missing.”,
            )


def check_sensitive_files(
    root: Path,
    tracked: set[str] | None,
    report: SecurityReport,
) -> None:
    if tracked is None:
        report.add(
            “WARNING”,
            “GIT_METADATA”,
            “.git”,
            “Git tracking information unavailable; “
            “sensitive-file tracking cannot be verified.”,
        )
        return

    for relative in sorted(tracked):
        name = Path(relative).name.lower()

        if name in SENSITIVE_FILENAMES:
            report.add(
                “ERROR”,
                “SENSITIVE_FILE”,
                relative,
                “Sensitive file appears in Git tracking.”,
            )

        if name.startswith(“.env.”) and name not in {
            “.env.example”,
            “.env.sample”,
            “.env.template”,
        }:
            report.add(
                “ERROR”,
                “ENVIRONMENT_FILE”,
                relative,
                “Environment-specific file appears in Git tracking.”,
            )


def check_secret_patterns(
    path: Path,
    content: str,
    root: Path,
    report: SecurityReport,
) -> None:
    relative = relative_name(path, root)

    for line_number, line in enumerate(
        content.splitlines(),
        start=1,
    ):
        stripped = line.strip()

        if stripped.startswith((“#”, “//“, “*”)):
            if any(
                marker in stripped.lower()
                for marker in (
                    “example”,
                    “placeholder”,
                    “redacted”,
                    “dummy”,
                    “sample”,
                )
            ):
                continue

        for rule, pattern in SECRET_PATTERNS.items():
            if pattern.search(line):
                report.add(
                    “ERROR”,
                    “POSSIBLE_SECRET”,
                    relative,
                    f”Credential pattern detected: {rule}.”,
                    line_number,
                )

        match = SENSITIVE_ASSIGNMENT_RE.search(line)

        if match:
            value = match.group(“value”)

            if (
                not is_placeholder(value)
                and len(value) >= 16
            ):
                report.add(
                    “WARNING”,
                    “SENSITIVE_ASSIGNMENT”,
                    relative,
                    “Possible hardcoded sensitive configuration value.”,
                    line_number,
                )


def check_workflow_security(
    path: Path,
    content: str,
    root: Path,
    report: SecurityReport,
) -> None:
    relative = relative_name(path, root)

    if not relative.startswith(“.github/workflows/“):
        return

    if path.suffix.lower() not in {“.yml”, “.yaml”}:
        return

    if WORKFLOW_WRITE_ALL_RE.search(content):
        report.add(
            “ERROR”,
            “WORKFLOW_PERMISSIONS”,
            relative,
            “Avoid permissions: write-all; use least-privilege permissions.”,
        )

    if DANGEROUS_TRIGGER_RE.search(content):
        report.add(
            “WARNING”,
            “WORKFLOW_TRIGGER”,
            relative,
            “pull_request_target requires careful review of untrusted code handling.”,
        )

    for line_number, line in enumerate(
        content.splitlines(),
        start=1,
    ):
        match = MUTABLE_ACTION_REF_RE.match(line)

        if not match:
            continue

        action = match.group(“action”)
        ref = match.group(“ref”)

        if ref.lower() in {
            “main”,
            “master”,
            “latest”,
        }:
            report.add(
                “WARNING”,
                “MUTABLE_ACTION_REFERENCE”,
                relative,
                f”Action {action} uses mutable reference @{ref}; “
                “consider a verified full commit SHA.”,
                line_number,
            )

    # Broad write permissions deserve a review, but may be legitimate
    # for release and deployment workflows.
    for line_number, line in enumerate(
        content.splitlines(),
        start=1,
    ):
        if re.search(
            r”(?im)^\s*permissions\s*:\s*$”,
            line,
        ):
            permission_block = content.splitlines()[
                line_number:
                line_number + 15
            ]

            if any(
                re.match(
                    r”^\s+[A-Za-z0-9_-]+\s*:\s*write\s*$”,
                    item,
                )
                for item in permission_block
            ):
                report.add(
                    “WARNING”,
                    “WORKFLOW_WRITE_PERMISSION”,
                    relative,
                    “Workflow grants write permissions; verify they are necessary.”,
                    line_number,
                )
            break


def reject_duplicate_json_keys(pairs):
    result = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(
                f”Duplicate JSON property: {key}”
            )

        result[key] = value

    return result


def reject_json_constant(value: str):
    raise ValueError(
        f”Invalid JSON constant: {value}”
    )


def check_json_file(
    path: Path,
    content: str,
    root: Path,
    report: SecurityReport,
) -> None:
    if path.suffix.lower() != “.json”:
        return

    relative = relative_name(path, root)

    try:
        if len(content.encode(“utf-8”)) > MAX_JSON_SIZE:
            report.add(
                “WARNING”,
                “JSON_SIZE”,
                relative,
                “JSON file exceeds the validation size limit.”,
            )
            return

        json.loads(
            content,
            object_pairs_hook=reject_duplicate_json_keys,
            parse_constant=reject_json_constant,
        )

    except (
        json.JSONDecodeError,
        ValueError,
    ) as exc:
        report.add(
            “ERROR”,
            “INVALID_JSON”,
            relative,
            f”JSON validation failed: {exc}”,
        )


def check_node_package(
    root: Path,
    report: SecurityReport,
) -> None:
    package_path = root / “package.json”
    lock_path = root / “package-lock.json”

    if not package_path.exists():
        report.add(
            “WARNING”,
            “NODE_MANIFEST”,
            “package.json”,
            “Root Node.js package manifest is missing.”,
        )
        return

    try:
        package = json.loads(
            package_path.read_text(encoding=“utf-8”),
            object_pairs_hook=reject_duplicate_json_keys,
            parse_constant=reject_json_constant,
        )

        if not isinstance(package, dict):
            raise ValueError(
                “package.json must contain an object.”
            )

        if not isinstance(package.get(“scripts”, {}), dict):
            report.add(
                “ERROR”,
                “NODE_SCRIPTS”,
                “package.json”,
                “Package scripts must be an object.”,
            )

        engines = package.get(“engines”, {})

        if engines and not isinstance(engines, dict):
            report.add(
                “ERROR”,
                “NODE_ENGINES”,
                “package.json”,
                “Package engines must be an object.”,
            )

        if not package.get(“private”, False):
            report.add(
                “WARNING”,
                “NODE_PACKAGE_VISIBILITY”,
                “package.json”,
                “Package is not marked private. “
                “Verify that publication is intentional.”,
            )

        if not lock_path.is_file():
            report.add(
                “WARNING”,
                “NODE_LOCKFILE”,
                “package-lock.json”,
                “Root npm lockfile is missing.”,
            )
        else:
            lock = json.loads(
                lock_path.read_text(encoding=“utf-8”),
                object_pairs_hook=reject_duplicate_json_keys,
                parse_constant=reject_json_constant,
            )

            if not isinstance(lock, dict):
                raise ValueError(
                    “package-lock.json must contain an object.”
                )

            if lock.get(“name”) != package.get(“name”):
                report.add(
                    “ERROR”,
                    “LOCKFILE_NAME”,
                    “package-lock.json”,
                    “Lockfile name does not match package.json.”,
                )

            if lock.get(“version”) != package.get(“version”):
                report.add(
                    “ERROR”,
                    “LOCKFILE_VERSION”,
                    “package-lock.json”,
                    “Lockfile version does not match package.json.”,
                )

            if lock.get(“lockfileVersion”) not in {1, 2, 3}:
                report.add(
                    “WARNING”,
                    “LOCKFILE_FORMAT”,
                    “package-lock.json”,
                    “Unexpected or unsupported npm lockfile version.”,
                )

    except (
        OSError,
        UnicodeError,
        json.JSONDecodeError,
        ValueError,
    ) as exc:
        report.add(
            “ERROR”,
            “NODE_CONFIGURATION”,
            “package.json”,
            f”Node package configuration validation failed: {exc}”,
        )


def check_python_configuration(
    root: Path,
    report: SecurityReport,
) -> None:
    requirements = [
        root / “requirements.txt”,
        root / “requirements-dev.txt”,
    ]

    for path in requirements:
        if not path.exists():
            continue

        if path.is_symlink():
            report.add(
                “ERROR”,
                “PYTHON_REQUIREMENTS_SYMLINK”,
                relative_name(path, root),
                “Requirements file must not be a symbolic link.”,
            )
            continue

        try:
            content = path.read_text(encoding=“utf-8”)

            for line_number, line in enumerate(
                content.splitlines(),
                start=1,
            ):
                stripped = line.strip()

                if not stripped or stripped.startswith(“#”):
                    continue

                if stripped.startswith((“-e “, “—editable “)):
                    report.add(
                        “WARNING”,
                        “PYTHON_EDITABLE_DEPENDENCY”,
                        relative_name(path, root),
                        “Editable dependency should be reviewed for CI reproducibility.”,
                        line_number,
                    )

                if “git+” in stripped and “@main” in stripped:
                    report.add(
                        “WARNING”,
                        “PYTHON_MUTABLE_DEPENDENCY”,
                        relative_name(path, root),
                        “Git dependency references mutable main branch.”,
                        line_number,
                    )

                if “git+” in stripped and “@master” in stripped:
                    report.add(
                        “WARNING”,
                        “PYTHON_MUTABLE_DEPENDENCY”,
                        relative_name(path, root),
                        “Git dependency references mutable master branch.”,
                        line_number,
                    )

        except (OSError, UnicodeError):
            report.add(
                “ERROR”,
                “PYTHON_REQUIREMENTS_READ”,
                relative_name(path, root),
                “Requirements file could not be read.”,
            )


def check_file_permissions(
    files: list[Path],
    root: Path,
    report: SecurityReport,
) -> None:
    if os.name == “nt”:
        return

    for path in files:
        try:
            if path.is_symlink():
                continue

            mode = stat.S_IMODE(path.stat().st_mode)

            # Group/world-writable source and configuration files
            # are flagged for review.
            if mode & 0o022:
                report.add(
                    “WARNING”,
                    “WRITABLE_FILE”,
                    relative_name(path, root),
                    “File is writable by group or others.”,
                )

        except OSError:
            continue


def print_report(
    report: SecurityReport,
    strict: bool,
) -> int:
    findings = sorted(
        report.findings,
        key=lambda item: (
            item.severity != “ERROR”,
            item.path,
            item.line,
            item.category,
        ),
    )

    print()

    for finding in findings:
        location = (
            f”{finding.path}:{finding.line}”
            if finding.line
            else finding.path
        )

        print(
            f”[{finding.severity}] “
            f”{location} “
            f”[{finding.category}] “
            f”{finding.message}”
        )

    print()
    print(“========== MEDORBITS SECURITY REPORT ==========“)
    print(f”Files checked:  {report.checked_files}”)
    print(f”Files skipped:  {report.skipped_files}”)
    print(f”Errors:         {report.errors}”)
    print(f”Warnings:       {report.warnings}”)
    print(“===============================================“)

    if report.errors:
        print(“[FAIL] Security validation failed.”)
        return 1

    if strict and report.warnings:
        print(
            “[FAIL] Strict mode: warnings require review.”
        )
        return 1

    print(“[PASS] Security validation completed.”)
    return 0


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            “Read-only security validation for the MedOrbits repository.”
        )
    )

    parser.add_argument(
        “—root”,
        default=“.”,
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Treat warnings as failures.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits Security Validator {VERSION}”,
    )

    return parser.parse_args()


def main() -> int:
    args = parse_arguments()

    root = Path(args.root).resolve()

    if not root.is_dir():
        print(
            “[ERROR] Repository root is invalid.”,
            file=sys.stderr,
        )
        return 1

    report = SecurityReport()

    info(f”Repository: {root}”)

    files = discover_files(root)

    info(f”Files discovered: {len(files)}”)

    tracked = git_tracked_files(root)

    check_required_files(
        root,
        report,
    )

    check_sensitive_files(
        root,
        tracked,
        report,
    )

    for path in files:
        content = read_text(
            path,
            root,
            report,
        )

        if content is None:
            continue

        check_secret_patterns(
            path,
            content,
            root,
            report,
        )

        check_workflow_security(
            path,
            content,
            root,
            report,
        )

        check_json_file(
            path,
            content,
            root,
            report,
        )

    check_node_package(
        root,
        report,
    )

    check_python_configuration(
        root,
        report,
    )

    check_file_permissions(
        files,
        root,
        report,
    )

    return print_report(
        report,
        args.strict,
    )


if __name__ == “__main__”:
    raise SystemExit(main())
