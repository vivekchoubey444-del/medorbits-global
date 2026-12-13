#!/usr/bin/env python3
“””
MedOrbits — Release Structure Verification
File: scripts/verify-release.py
Version: 2.0.0

Purpose:
    Verify that required security, API, database, and architecture
    files are present and suitable for inclusion in a release.

Checks:
    - Required release files exist.
    - Required files are regular, readable, non-empty files.
    - Required files do not resolve outside the repository root.
    - Required files are not symbolic links.
    - A real .env file is not present in the release root.

Usage:
    python3 scripts/verify-release.py
    python3 scripts/verify-release.py —strict
    python3 scripts/verify-release.py —json
    python3 scripts/verify-release.py —root /path/to/repository
    python3 scripts/verify-release.py —help

Options:
    —strict    Treat warnings as release-blocking failures.
    —json      Print a machine-readable JSON report.
    —root      Specify the repository root.
    —help      Display usage.

Exit codes:
    0  Release structure checks passed.
    1  Release verification failed.
    2  Invalid configuration or execution error.

Safety:
    - Read-only verification.
    - No source modifications.
    - No environment files are printed.
    - No credentials or secret values are read.
    - No package installation or deployment is performed.
“””

from __future__ import annotations

import argparse
import json
import os
import stat
import sys

from pathlib import Path
from typing import Any


VERSION = “2.0.0”
SCRIPT_NAME = “verify-release.py”

DEFAULT_ROOT = Path(__file__).resolve().parents[1]

REQUIRED_FILES = [
    “.env.example”,
    “api/.env.example”,
    “api/package.json”,
    “api/services/database.js”,
    “api/routes/auth.js”,
    “api/routes/payments.js”,
    “database/postgresql/migrations/001_identity_payments.sql”,
    “database/postgresql/migrations/002_password_reset_tokens.sql”,
    “docs/SECURITY-BASELINE.md”,
    “docs/DATABASE-DECISION.md”,
]

FORBIDDEN_RELEASE_FILES = [
    “.env”,
]

# ————————————————————
# Report model
# ————————————————————

class ReleaseReport:
    def __init__(self, root: Path) -> None:
        self.root = root
        self.checks: list[dict[str, str]] = []
        self.errors: list[str] = []
        self.warnings: list[str] = []

    def add(
        self,
        name: str,
        status: str,
        detail: str = “”,
    ) -> None:
        self.checks.append({
            “name”: name,
            “status”: status,
            “detail”: detail,
        })

        if status == “FAIL”:
            self.errors.append(detail or name)

        elif status == “WARN”:
            self.warnings.append(detail or name)

    @property
    def passed(self) -> int:
        return sum(c[“status”] == “PASS” for c in self.checks)

    @property
    def failed(self) -> int:
        return sum(c[“status”] == “FAIL” for c in self.checks)

    @property
    def warning_count(self) -> int:
        return sum(c[“status”] == “WARN” for c in self.checks)

    @property
    def total(self) -> int:
        return len(self.checks)

    def to_dict(self) -> dict[str, Any]:
        return {
            “tool”: SCRIPT_NAME,
            “version”: VERSION,
            “repository”: str(self.root),
            “result”: “FAIL” if self.failed else “PASS”,
            “summary”: {
                “total”: self.total,
                “passed”: self.passed,
                “failed”: self.failed,
                “warnings”: self.warning_count,
            },
            “checks”: self.checks,
        }


# ————————————————————
# Filesystem safety
# ————————————————————

def is_inside_root(root: Path, target: Path) -> bool:
    “””Return True only when target resolves inside root.”””

    try:
        target.resolve(strict=False).relative_to(
            root.resolve(strict=True)
        )
        return True
    except (ValueError, OSError, RuntimeError):
        return False


def inspect_required_file(
    root: Path,
    relative_path: str,
) -> tuple[str, str]:
    “””
    Inspect one required file without reading its contents.

    Returns:
        (status, detail)
    “””

    target = root / relative_path

    try:
        if target.is_symlink():
            return (
                “FAIL”,
                f”{relative_path}: symbolic links are not allowed”,
            )

        if not is_inside_root(root, target):
            return (
                “FAIL”,
                f”{relative_path}: path resolves outside repository root”,
            )

        if not target.exists():
            return (
                “FAIL”,
                f”{relative_path}: required file is missing”,
            )

        file_stat = target.stat()

        if not stat.S_ISREG(file_stat.st_mode):
            return (
                “FAIL”,
                f”{relative_path}: expected a regular file”,
            )

        if file_stat.st_size == 0:
            return (
                “FAIL”,
                f”{relative_path}: file is empty”,
            )

        if not os.access(target, os.R_OK):
            return (
                “FAIL”,
                f”{relative_path}: file is not readable”,
            )

        return (
            “PASS”,
            f”{relative_path}: present, readable, non-empty regular file”,
        )

    except PermissionError:
        return (
            “FAIL”,
            f”{relative_path}: permission denied”,
        )

    except OSError as exc:
        return (
            “FAIL”,
            f”{relative_path}: filesystem error: {exc}”,
        )


def inspect_forbidden_file(
    root: Path,
    relative_path: str,
) -> tuple[str, str]:
    “””
    Ensure a forbidden environment file is absent.

    Uses lexists semantics so broken symbolic links are also detected.
    Does not read the file or expose its contents.
    “””

    target = root / relative_path

    try:
        if os.path.lexists(target):
            return (
                “FAIL”,
                f”{relative_path}: must not exist in the release archive”,
            )

        return (
            “PASS”,
            f”{relative_path}: absent from release root”,
        )

    except OSError as exc:
        return (
            “FAIL”,
            f”{relative_path}: unable to inspect path: {exc}”,
        )


# ————————————————————
# Verification
# ————————————————————

def verify_release(
    root: Path,
    strict: bool = False,
) -> ReleaseReport:

    report = ReleaseReport(root)

    # ———————————————————
    # Repository root
    # ———————————————————

    if not root.exists():
        report.add(
            “Repository root”,
            “FAIL”,
            f”Repository root does not exist: {root}”,
        )
        return report

    if not root.is_dir():
        report.add(
            “Repository root”,
            “FAIL”,
            f”Repository root is not a directory: {root}”,
        )
        return report

    if root.is_symlink():
        report.add(
            “Repository root”,
            “FAIL”,
            “Repository root must not be a symbolic link”,
        )
        return report

    report.add(
        “Repository root”,
        “PASS”,
        “Repository root is accessible”,
    )

    # ———————————————————
    # Required release files
    # ———————————————————

    for relative_path in REQUIRED_FILES:
        status, detail = inspect_required_file(
            root,
            relative_path,
        )

        report.add(
            f”Required file: {relative_path}”,
            status,
            detail,
        )

    # ———————————————————
    # Forbidden release files
    # ———————————————————

    for relative_path in FORBIDDEN_RELEASE_FILES:
        status, detail = inspect_forbidden_file(
            root,
            relative_path,
        )

        report.add(
            f”Forbidden file: {relative_path}”,
            status,
            detail,
        )

    # ———————————————————
    # Strict mode
    # ———————————————————

    if strict and report.warning_count:
        for warning in report.warnings:
            report.add(
                “Strict warning enforcement”,
                “FAIL”,
                warning,
            )

    return report


# ————————————————————
# Output
# ————————————————————

def print_human_report(report: ReleaseReport) -> None:

    print()
    print(“=“ * 66)
    print(“             MEDORBITS RELEASE VERIFICATION”)
    print(“=“ * 66)

    print(f”Version      : {VERSION}”)
    print(f”Repository   : {report.root}”)
    print(f”Total checks : {report.total}”)
    print(f”Passed       : {report.passed}”)
    print(f”Failed       : {report.failed}”)
    print(f”Warnings     : {report.warning_count}”)

    print()
    print(“-“ * 66)

    for check in report.checks:
        status = check[“status”]
        name = check[“name”]
        detail = check[“detail”]

        print(f”[{status}] {name}”)

        if detail and detail != name:
            print(f”       {detail}”)

    print(“-“ * 66)

    if report.failed:
        print(“RESULT: RELEASE VERIFICATION FAILED”)
        print()
        print(“Resolve the failed checks before creating a release.”)
    else:
        print(“RESULT: RELEASE STRUCTURE CHECKS PASSED”)
        print()
        print(
            “This does not replace npm tests, staging tests, “
            “dependency audits, or an independent security assessment.”
        )

    print(“=“ * 66)
    print()


def print_json_report(report: ReleaseReport) -> None:
    print(
        json.dumps(
            report.to_dict(),
            indent=2,
            ensure_ascii=False,
        )
    )


# ————————————————————
# CLI
# ————————————————————

def parse_args() -> argparse.Namespace:

    parser = argparse.ArgumentParser(
        description=(
            “Verify MedOrbits release structure and required “
            “security and architecture files.”
        ),
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=DEFAULT_ROOT,
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Treat warnings as release-blocking failures.”,
    )

    parser.add_argument(
        “—json”,
        action=“store_true”,
        help=“Print a machine-readable JSON report.”,
    )

    return parser.parse_args()


def main() -> int:

    args = parse_args()

    try:
        root = args.root.expanduser().resolve(strict=False)

        report = verify_release(
            root=root,
            strict=args.strict,
        )

        if args.json:
            print_json_report(report)
        else:
            print_human_report(report)

        return 1 if report.failed else 0

    except KeyboardInterrupt:
        print(
            “\n[ERROR] Verification interrupted.”,
            file=sys.stderr,
        )
        return 2

    except Exception as exc:
        print(
            f”[ERROR] Unexpected verification error: {exc}”,
            file=sys.stderr,
        )
        return 2


if __name__ == “__main__”:
    raise SystemExit(main())
