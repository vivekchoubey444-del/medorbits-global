#!/usr/bin/env python3
#
# MedOrbits — Release Structure Verification
#
# File: scripts/verify-release.py
# Version: 3.0.0
# Policy: MO-RELEASE-VERIFY-001
#
# Purpose:
#     Verify that required security, API, database, and architecture
#     files are present and suitable for inclusion in a release.
#
# Checks:
#     - Required release files exist.
#     - Required files are regular, readable, non-empty files.
#     - Required files resolve inside the repository root.
#     - Symbolic links are rejected in required file paths.
#     - Forbidden environment files are absent.
#     - Repository root is valid and accessible.
#     - Strict mode converts warnings into failures.
#     - JSON output is suitable for CI consumption.
#
# Usage:
#     python3 scripts/verify-release.py
#     python3 scripts/verify-release.py —strict
#     python3 scripts/verify-release.py —json
#     python3 scripts/verify-release.py —root /path/to/repository
#     python3 scripts/verify-release.py —strict —json
#     python3 scripts/verify-release.py —help
#
# Options:
#     —strict    Treat warnings as release-blocking failures.
#     —json      Print a machine-readable JSON report.
#     —root      Specify the repository root.
#     —help      Display usage.
#
# Exit codes:
#     0  Release structure checks passed.
#     1  Release verification failed.
#     2  Invalid configuration or execution error.
#
# Safety:
#     - Read-only verification.
#     - No source modifications.
#     - No environment file contents are read.
#     - No credentials or secret values are printed.
#     - No package installation or deployment is performed.
#

from __future__ import annotations

import argparse
import json
import os
import stat
import sys

from pathlib import Path
from typing import Any


VERSION = "3.0.0"
SCRIPT_NAME = "verify-release.py"

DEFAULT_ROOT = Path(__file__).absolute().parents[1]

REQUIRED_FILES = (
    ".env.example",
    "api/.env.example",
    "api/package.json",
    "api/services/database.js",
    "api/routes/auth.js",
    "api/routes/payments.js",
    "database/postgresql/migrations/001_identity_payments.sql",
    "database/postgresql/migrations/002_password_reset_tokens.sql",
    "docs/SECURITY-BASELINE.md",
    "docs/DATABASE-DECISION.md",
)

FORBIDDEN_RELEASE_FILES = (
    ".env",
    "api/.env",
)

# ------------------------------------------------------------
# Report model
# ------------------------------------------------------------


class ReleaseReport:
    """Collect release verification results."""

    def __init__(self, root: Path) -> None:
        self.root = root
        self.checks: list[dict[str, str]] = []
        self.errors: list[str] = []
        self.warnings: list[str] = []

    def add(
        self,
        name: str,
        status: str,
        detail: str = "",
    ) -> None:
        self.checks.append(
            {
                "name": name,
                "status": status,
                "detail": detail,
            }
        )

        if status == "FAIL":
            self.errors.append(detail or name)

        elif status == "WARN":
            self.warnings.append(detail or name)

    @property
    def passed(self) -> int:
        return sum(
            check["status"] == "PASS"
            for check in self.checks
        )

    @property
    def failed(self) -> int:
        return sum(
            check["status"] == "FAIL"
            for check in self.checks
        )

    @property
    def warning_count(self) -> int:
        return sum(
            check["status"] == "WARN"
            for check in self.checks
        )

    @property
    def total(self) -> int:
        return len(self.checks)

    @property
    def result(self) -> str:
        return "FAIL" if self.failed else "PASS"

    def to_dict(self) -> dict[str, Any]:
        return {
            "tool": SCRIPT_NAME,
            "version": VERSION,
            "repository": str(self.root),
            "result": self.result,
            "summary": {
                "total": self.total,
                "passed": self.passed,
                "failed": self.failed,
                "warnings": self.warning_count,
            },
            "checks": self.checks,
        }


# ------------------------------------------------------------
# Path validation
# ------------------------------------------------------------


def is_safe_relative_path(relative_path: str) -> bool:
    """
    Reject absolute paths and parent-directory traversal.
    """

    candidate = Path(relative_path)

    if candidate.is_absolute():
        return False

    if not relative_path or relative_path in (".", ".."):
        return False

    if ".." in candidate.parts:
        return False

    return True


def is_inside_root(root: Path, target: Path) -> bool:
    """
    Return True only when the resolved target is inside root.
    """

    try:
        resolved_root = root.resolve(strict=True)
        resolved_target = target.resolve(strict=False)

        resolved_target.relative_to(resolved_root)

        return True

    except (ValueError, OSError, RuntimeError):
        return False


def inspect_path_components(
    root: Path,
    relative_path: str,
) -> tuple[str, str, Path | None]:
    """
    Inspect every path component without following symbolic links.

    Returns:
        (status, detail, target)
    """

    if not is_safe_relative_path(relative_path):
        return (
            "FAIL",
            f"{relative_path}: unsafe relative path",
            None,
        )

    current = root

    parts = Path(relative_path).parts

    try:
        for index, part in enumerate(parts):
            current = current / part

            try:
                metadata = current.lstat()

            except FileNotFoundError:
                return (
                    "FAIL",
                    f"{relative_path}: path component is missing",
                    None,
                )

            if stat.S_ISLNK(metadata.st_mode):
                return (
                    "FAIL",
                    f"{relative_path}: symbolic links are not allowed",
                    None,
                )

            if index < len(parts) - 1:
                if not stat.S_ISDIR(metadata.st_mode):
                    return (
                        "FAIL",
                        f"{relative_path}: parent component is not a directory",
                        None,
                    )

        if not is_inside_root(root, current):
            return (
                "FAIL",
                f"{relative_path}: path resolves outside repository root",
                None,
            )

        return (
            "PASS",
            f"{relative_path}: path is safe",
            current,
        )

    except PermissionError:
        return (
            "FAIL",
            f"{relative_path}: permission denied during path inspection",
            None,
        )

    except (OSError, RuntimeError):
        return (
            "FAIL",
            f"{relative_path}: unable to safely inspect path",
            None,
        )


# ------------------------------------------------------------
# Required file validation
# ------------------------------------------------------------


def inspect_required_file(
    root: Path,
    relative_path: str,
) -> tuple[str, str]:
    """
    Verify that a required file exists and is suitable for release.

    Does not read file contents.
    """

    status, detail, target = inspect_path_components(
        root,
        relative_path,
    )

    if status != "PASS" or target is None:
        return status, detail

    try:
        metadata = target.lstat()

        if not stat.S_ISREG(metadata.st_mode):
            return (
                "FAIL",
                f"{relative_path}: expected a regular file",
            )

        if metadata.st_size == 0:
            return (
                "FAIL",
                f"{relative_path}: file is empty",
            )

        if not os.access(target, os.R_OK):
            return (
                "FAIL",
                f"{relative_path}: file is not readable",
            )

        return (
            "PASS",
            f"{relative_path}: present, readable, non-empty regular file",
        )

    except PermissionError:
        return (
            "FAIL",
            f"{relative_path}: permission denied",
        )

    except OSError:
        return (
            "FAIL",
            f"{relative_path}: unable to inspect file metadata",
        )


# ------------------------------------------------------------
# Forbidden file validation
# ------------------------------------------------------------


def inspect_forbidden_file(
    root: Path,
    relative_path: str,
) -> tuple[str, str]:
    """
    Ensure a forbidden environment file is absent.

    Uses lexists semantics so broken symbolic links are detected.
    Never opens or reads the file.
    """

    if not is_safe_relative_path(relative_path):
        return (
            "FAIL",
            f"{relative_path}: invalid forbidden path configuration",
        )

    target = root / relative_path

    try:
        if os.path.lexists(target):
            return (
                "FAIL",
                f"{relative_path}: forbidden environment file exists",
            )

        return (
            "PASS",
            f"{relative_path}: absent from release",
        )

    except OSError:
        return (
            "FAIL",
            f"{relative_path}: unable to inspect forbidden path",
        )


# ------------------------------------------------------------
# Repository root validation
# ------------------------------------------------------------


def validate_repository_root(
    root: Path,
) -> tuple[bool, str, Path | None]:
    """
    Validate the supplied repository root.

    Rejects a symbolic link as the root itself.
    Returns the canonical directory on success.
    """

    try:
        if not root.exists():
            return (
                False,
                "Repository root does not exist",
                None,
            )

        metadata = root.lstat()

        if stat.S_ISLNK(metadata.st_mode):
            return (
                False,
                "Repository root must not be a symbolic link",
                None,
            )

        if not stat.S_ISDIR(metadata.st_mode):
            return (
                False,
                "Repository root is not a directory",
                None,
            )

        if not os.access(root, os.R_OK | os.X_OK):
            return (
                False,
                "Repository root is not accessible",
                None,
            )

        canonical_root = root.resolve(strict=True)

        return (
            True,
            "Repository root is accessible",
            canonical_root,
        )

    except PermissionError:
        return (
            False,
            "Permission denied while inspecting repository root",
            None,
        )

    except (OSError, RuntimeError):
        return (
            False,
            "Unable to safely resolve repository root",
            None,
        )


# ------------------------------------------------------------
# Release verification
# ------------------------------------------------------------


def verify_release(
    root: Path,
    strict: bool = False,
) -> ReleaseReport:
    """
    Execute all release structure checks.

    Args:
        root: Repository root directory.
        strict: Treat warnings as failures.

    Returns:
        ReleaseReport
    """

    report = ReleaseReport(root)

    root_valid, root_detail, canonical_root = (
        validate_repository_root(root)
    )

    if not root_valid or canonical_root is None:
        report.add(
            "Repository root",
            "FAIL",
            root_detail,
        )

        return report

    report.root = canonical_root

    report.add(
        "Repository root",
        "PASS",
        root_detail,
    )

    # --------------------------------------------------------
    # Required release files
    # --------------------------------------------------------

    for relative_path in REQUIRED_FILES:
        status, detail = inspect_required_file(
            canonical_root,
            relative_path,
        )

        report.add(
            f"Required file: {relative_path}",
            status,
            detail,
        )

    # --------------------------------------------------------
    # Forbidden environment files
    # --------------------------------------------------------

    for relative_path in FORBIDDEN_RELEASE_FILES:
        status, detail = inspect_forbidden_file(
            canonical_root,
            relative_path,
        )

        report.add(
            f"Forbidden file: {relative_path}",
            status,
            detail,
        )

    # --------------------------------------------------------
    # Strict warning enforcement
    # --------------------------------------------------------

    if strict:
        existing_warnings = list(report.warnings)

        for warning in existing_warnings:
            report.add(
                "Strict warning enforcement",
                "FAIL",
                warning,
            )

    return report


# ------------------------------------------------------------
# Human-readable output
# ------------------------------------------------------------


def print_human_report(report: ReleaseReport) -> None:
    """Print the verification report."""

    print()
    print("=" * 68)
    print("             MEDORBITS RELEASE VERIFICATION")
    print("=" * 68)

    print(f"Version      : {VERSION}")
    print(f"Repository   : {report.root}")
    print(f"Total checks : {report.total}")
    print(f"Passed       : {report.passed}")
    print(f"Failed       : {report.failed}")
    print(f"Warnings     : {report.warning_count}")

    print()
    print("-" * 68)

    for check in report.checks:
        status = check["status"]
        name = check["name"]
        detail = check["detail"]

        print(f"[{status}] {name}")

        if detail and detail != name:
            print(f"       {detail}")

    print("-" * 68)

    if report.failed:
        print("RESULT: RELEASE VERIFICATION FAILED")
        print()
        print("Resolve failed checks before creating a release.")

    else:
        print("RESULT: RELEASE STRUCTURE CHECKS PASSED")
        print()
        print(
            "This does not replace application tests, dependency audits, "
            "staging verification, or an independent security assessment."
        )

    print("=" * 68)
    print()


# ------------------------------------------------------------
# JSON output
# ------------------------------------------------------------


def print_json_report(report: ReleaseReport) -> None:
    """
    Print machine-readable JSON.

    No diagnostic messages are written to stdout in JSON mode.
    """

    print(
        json.dumps(
            report.to_dict(),
            indent=2,
            ensure_ascii=False,
        )
    )


# ------------------------------------------------------------
# CLI
# ------------------------------------------------------------


def parse_args() -> argparse.Namespace:
    """Parse command-line arguments."""

    parser = argparse.ArgumentParser(
        description=(
            "Verify MedOrbits release structure and required "
            "security and architecture files."
        ),
    )

    parser.add_argument(
        "--root",
        type=Path,
        default=DEFAULT_ROOT,
        help="Repository root directory.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Treat warnings as release-blocking failures.",
    )

    parser.add_argument(
        "--json",
        action="store_true",
        help="Print a machine-readable JSON report.",
    )

    return parser.parse_args()


# ------------------------------------------------------------
# Main entry point
# ------------------------------------------------------------


def main() -> int:
    """Run the release verification command."""

    try:
        args = parse_args()

        # Use an absolute lexical path first. Do not resolve it
        # before checking whether the supplied root is a symlink.
        root = Path(
            os.path.abspath(
                os.path.expanduser(str(args.root))
            )
        )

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
            "\n[ERROR] Release verification interrupted.",
            file=sys.stderr,
        )

        return 2

    except Exception:
        print(
            "[ERROR] Unexpected release verification error.",
            file=sys.stderr,
        )

        return 2


if __name__ == "__main__":
    raise SystemExit(main())
