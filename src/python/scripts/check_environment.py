#!/usr/bin/env python3
“””
MedOrbits Global — Environment Configuration Checker
=====================================================

Checks:
- Python runtime and version compatibility.
- Node.js and npm availability.
- Required and optional environment variables.
- Environment variable exposure risks.
- Required project directories and files.
- Python dependency availability.
- Node.js package configuration.
- Git availability and repository status.
- File and directory permissions.
- Writable report/output directories.
- Common configuration mistakes.

Python: 3.9+
Dependencies: Python standard library only.

Examples:
    python src/python/scripts/check_environment.py

    python src/python/scripts/check_environment.py \
        —root . \
        —strict

    python src/python/scripts/check_environment.py \
        —format json \
        —output reports/environment-check.json

    python src/python/scripts/check_environment.py \
        —check-node \
        —check-git

    python src/python/scripts/check_environment.py \
        —require-env DATABASE_URL \
        —require-env SESSION_SECRET

Environment:
    MEDORBITS_ENV
    NODE_ENV
    DATABASE_URL
    SESSION_SECRET
    API_BASE_URL
    AI_API_KEY

Security:
- Never prints environment variable values.
- Never reads the contents of .env files.
- Does not modify project files.
- Does not install dependencies.
- Does not execute project scripts.
“””

from __future__ import annotations

import argparse
import csv
import importlib.metadata
import json
import logging
import os
import platform
import shutil
import stat
import subprocess
import sys

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional, Sequence


APP_NAME = “MedOrbits Environment Checker”
VERSION = “1.0.0”

MINIMUM_PYTHON = (3, 9)
MINIMUM_NODE_MAJOR = 20

LOGGER = logging.getLogger(“medorbits.environment_checker”)


@dataclass
class Check:
    “””One environment validation result.”””

    category: str
    name: str
    status: str
    message: str
    required: bool = False


@dataclass
class EnvironmentReport:
    “””Complete environment validation report.”””

    application: str
    version: str
    generated_at: str
    project_root: str
    platform: str
    python_version: str
    total_checks: int
    passed: int
    warnings: int
    failed: int
    checks: list[dict]


class EnvironmentChecker:
    “””Perform non-destructive project environment checks.”””

    REQUIRED_DIRECTORIES = (
        “src”,
        “src/python”,
        “src/python/scripts”,
        “data”,
        “docs”,
    )

    OPTIONAL_DIRECTORIES = (
        “apps/web”,
        “assets”,
        “config”,
        “tests”,
        “tools”,
        “.github/workflows”,
    )

    REQUIRED_FILES = (
        “package.json”,
        “README.md”,
    )

    OPTIONAL_FILES = (
        “requirements.txt”,
        “pyproject.toml”,
        “.gitignore”,
        “.env.example”,
        “package-lock.json”,
        “pnpm-lock.yaml”,
        “yarn.lock”,
    )

    REQUIRED_ENVIRONMENT_VARIABLES = (
        “DATABASE_URL”,
        “SESSION_SECRET”,
    )

    OPTIONAL_ENVIRONMENT_VARIABLES = (
        “MEDORBITS_ENV”,
        “NODE_ENV”,
        “API_BASE_URL”,
        “AI_API_KEY”,
        “AI_API_URL”,
        “AI_MODEL”,
    )

    PYTHON_MODULES = (
        “requests”,
        “bs4”,
        “pytest”,
    )

    def __init__(
        self,
        root: Path,
        strict: bool = False,
        required_env: Optional[Sequence[str]] = None,
        check_node: bool = False,
        check_git: bool = False,
    ) -> None:
        self.root = root.resolve()
        self.strict = strict
        self.check_node_enabled = check_node
        self.check_git_enabled = check_git

        self.required_env = tuple(
            dict.fromkeys(
                self.REQUIRED_ENVIRONMENT_VARIABLES
                + tuple(required_env or ())
            )
        )

        self.checks: list[Check] = []

    def add(
        self,
        category: str,
        name: str,
        status: str,
        message: str,
        required: bool = False,
    ) -> None:
        “””Record a validation result.”””

        self.checks.append(
            Check(
                category=category,
                name=name,
                status=status,
                message=message,
                required=required,
            )
        )

    def check_project_root(self) -> None:
        “””Validate the project root.”””

        if not self.root.exists():
            self.add(
                “project”,
                “Project root”,
                “FAIL”,
                “Project root does not exist.”,
                True,
            )
            return

        if not self.root.is_dir():
            self.add(
                “project”,
                “Project root”,
                “FAIL”,
                “Project root is not a directory.”,
                True,
            )
            return

        self.add(
            “project”,
            “Project root”,
            “PASS”,
            “Project root is accessible.”,
            True,
        )

    def check_python(self) -> None:
        “””Validate Python runtime.”””

        version = platform.python_version()
        current = sys.version_info

        if current < MINIMUM_PYTHON:
            self.add(
                “runtime”,
                “Python version”,
                “FAIL”,
                f”Python {version}; minimum required is “
                f”{MINIMUM_PYTHON[0]}.{MINIMUM_PYTHON[1]}.”,
                True,
            )
        else:
            self.add(
                “runtime”,
                “Python version”,
                “PASS”,
                f”Python {version} is supported.”,
                True,
            )

        self.add(
            “runtime”,
            “Python executable”,
            “PASS”,
            str(Path(sys.executable).resolve()),
        )

        self.add(
            “runtime”,
            “Python implementation”,
            “PASS”,
            platform.python_implementation(),
        )

        self.add(
            “runtime”,
            “Platform”,
            “PASS”,
            platform.platform(),
        )

        self.add(
            “runtime”,
            “Virtual environment”,
            “PASS” if sys.prefix != sys.base_prefix else “WARN”,
            (
                “Python virtual environment is active.”
                if sys.prefix != sys.base_prefix
                else “No virtual environment detected.”
            ),
        )

    def run_command(
        self,
        command: list[str],
        timeout: int = 10,
    ) -> tuple[bool, str]:
        “””Run a fixed version/status command safely.”””

        executable = shutil.which(command[0])

        if not executable:
            return False, f”{command[0]} is not installed or not on PATH.”

        try:
            result = subprocess.run(
                [executable, *command[1:]],
                cwd=self.root,
                capture_output=True,
                text=True,
                timeout=timeout,
                check=False,
            )

            if result.returncode != 0:
                return False, (
                    result.stderr.strip()
                    or result.stdout.strip()
                    or f”Command exited with code {result.returncode}.”
                )

            return True, result.stdout.strip()

        except subprocess.TimeoutExpired:
            return False, “Command timed out.”

        except OSError as exc:
            return False, f”Command execution failed: {exc}”

    def check_node(self) -> None:
        “””Check Node.js and npm versions.”””

        if not self.check_node_enabled:
            return

        available, output = self.run_command([“node”, “—version”])

        if not available:
            self.add(
                “runtime”,
                “Node.js”,
                “WARN”,
                output,
            )
            return

        version = output.lstrip(“v”)

        try:
            major = int(version.split(“.”, 1)[0])
        except ValueError:
            self.add(
                “runtime”,
                “Node.js”,
                “WARN”,
                f”Could not parse Node.js version: {output}”,
            )
            return

        self.add(
            “runtime”,
            “Node.js”,
            “PASS” if major >= MINIMUM_NODE_MAJOR else “FAIL”,
            (
                f”Node.js {output} is supported.”
                if major >= MINIMUM_NODE_MAJOR
                else f”Node.js {output} is below the required “
                     f”major version {MINIMUM_NODE_MAJOR}.”
            ),
            True,
        )

        available, output = self.run_command([“npm”, “—version”])

        self.add(
            “runtime”,
            “npm”,
            “PASS” if available else “WARN”,
            output if available else output,
        )

    def check_directories(self) -> None:
        “””Check required and optional directories.”””

        for relative in self.REQUIRED_DIRECTORIES:
            path = self.root / relative

            if path.is_dir() and not path.is_symlink():
                self.add(
                    “structure”,
                    relative,
                    “PASS”,
                    “Required directory exists.”,
                    True,
                )
            else:
                self.add(
                    “structure”,
                    relative,
                    “FAIL”,
                    “Required directory is missing or invalid.”,
                    True,
                )

        for relative in self.OPTIONAL_DIRECTORIES:
            path = self.root / relative

            if path.is_dir() and not path.is_symlink():
                self.add(
                    “structure”,
                    relative,
                    “PASS”,
                    “Optional directory exists.”,
                )
            else:
                self.add(
                    “structure”,
                    relative,
                    “WARN”,
                    “Optional directory is not present.”,
                )

    def check_files(self) -> None:
        “””Check required and optional project files.”””

        for relative in self.REQUIRED_FILES:
            path = self.root / relative

            if path.is_file() and not path.is_symlink():
                self.add(
                    “files”,
                    relative,
                    “PASS”,
                    “Required file exists.”,
                    True,
                )
            else:
                self.add(
                    “files”,
                    relative,
                    “FAIL”,
                    “Required file is missing or invalid.”,
                    True,
                )

        for relative in self.OPTIONAL_FILES:
            path = self.root / relative

            if path.is_file() and not path.is_symlink():
                self.add(
                    “files”,
                    relative,
                    “PASS”,
                    “Optional file exists.”,
                )
            else:
                self.add(
                    “files”,
                    relative,
                    “WARN”,
                    “Optional file is not present.”,
                )

    def check_environment_variables(self) -> None:
        “””Check required and optional environment variable presence.”””

        for name in self.required_env:
            present = bool(os.environ.get(name))

            self.add(
                “environment”,
                name,
                “PASS” if present else “FAIL”,
                (
                    “Environment variable is configured.”
                    if present
                    else “Required environment variable is missing.”
                ),
                True,
            )

        for name in self.OPTIONAL_ENVIRONMENT_VARIABLES:
            if name in self.required_env:
                continue

            present = bool(os.environ.get(name))

            self.add(
                “environment”,
                name,
                “PASS” if present else “WARN”,
                (
                    “Optional environment variable is configured.”
                    if present
                    else “Optional environment variable is not set.”
                ),
            )

    def check_env_files(self) -> None:
        “””Check .env file presence and permissions without reading content.”””

        for relative in (“.env”, “.env.local”, “.env.production”):
            path = self.root / relative

            if not path.exists():
                continue

            if path.is_symlink() or not path.is_file():
                self.add(
                    “security”,
                    relative,
                    “FAIL”,
                    “Environment file is not a regular file.”,
                    True,
                )
                continue

            try:
                mode = stat.S_IMODE(path.stat().st_mode)
            except OSError as exc:
                self.add(
                    “security”,
                    relative,
                    “WARN”,
                    f”Could not inspect permissions: {exc}”,
                )
                continue

            if mode & (stat.S_IRGRP | stat.S_IROTH):
                self.add(
                    “security”,
                    relative,
                    “WARN”,
                    “Environment file is readable by group or others.”,
                )
            else:
                self.add(
                    “security”,
                    relative,
                    “PASS”,
                    “Environment file has restricted read permissions.”,
                )

        example = self.root / “.env.example”

        if example.is_file() and not example.is_symlink():
            self.add(
                “security”,
                “.env.example”,
                “PASS”,
                “Example environment template exists. Verify it contains “
                “placeholders rather than real credentials.”,
            )

    def check_python_dependencies(self) -> None:
        “””Check selected optional Python dependencies.”””

        for module in self.PYTHON_MODULES:
            try:
                importlib.metadata.version(
                    {
                        “bs4”: “beautifulsoup4”,
                        “pytest”: “pytest”,
                        “requests”: “requests”,
                    }[module]
                )

                self.add(
                    “dependencies”,
                    module,
                    “PASS”,
                    “Python package is installed.”,
                )

            except importlib.metadata.PackageNotFoundError:
                self.add(
                    “dependencies”,
                    module,
                    “WARN”,
                    “Optional Python package is not installed.”,
                )

    def check_node_configuration(self) -> None:
        “””Inspect package.json without executing package scripts.”””

        package_file = self.root / “package.json”

        if not package_file.is_file() or package_file.is_symlink():
            return

        try:
            with package_file.open(“r”, encoding=“utf-8”) as handle:
                package = json.load(handle)

            if not isinstance(package, dict):
                raise ValueError(“package.json root must be an object.”)

            node_requirement = (
                package.get(“engines”, {}).get(“node”)
                if isinstance(package.get(“engines”, {}), dict)
                else None
            )

            self.add(
                “configuration”,
                “package.json”,
                “PASS”,
                “Valid JSON package configuration.”,
            )

            if node_requirement:
                self.add(
                    “configuration”,
                    “Node.js engine requirement”,
                    “PASS”,
                    f”Declared requirement: {node_requirement}”,
                )
            else:
                self.add(
                    “configuration”,
                    “Node.js engine requirement”,
                    “WARN”,
                    “No Node.js engines requirement is declared.”,
                )

            package_manager = package.get(“packageManager”)

            if package_manager:
                self.add(
                    “configuration”,
                    “Package manager”,
                    “PASS”,
                    str(package_manager),
                )
            else:
                self.add(
                    “configuration”,
                    “Package manager”,
                    “WARN”,
                    “No packageManager field is declared.”,
                )

        except (OSError, json.JSONDecodeError, ValueError) as exc:
            self.add(
                “configuration”,
                “package.json”,
                “FAIL”,
                f”Invalid package configuration: {exc}”,
                True,
            )

    def check_git(self) -> None:
        “””Check Git installation and repository status.”””

        if not self.check_git_enabled:
            return

        available, output = self.run_command([“git”, “—version”])

        self.add(
            “tools”,
            “Git”,
            “PASS” if available else “WARN”,
            output,
        )

        if not available:
            return

        available, output = self.run_command(
            [“git”, “rev-parse”, “—is-inside-work-tree”]
        )

        self.add(
            “repository”,
            “Git repository”,
            “PASS” if available and output == “true” else “WARN”,
            (
                “Project is inside a Git working tree.”
                if available and output == “true”
                else “Project is not recognized as a Git working tree.”
            ),
        )

    def check_writable_directories(self) -> None:
        “””Check whether the project root and common output directories are writable.”””

        for relative in (“.”, “reports”, “backups”):
            path = self.root / relative

            if not path.exists():
                self.add(
                    “permissions”,
                    relative,
                    “WARN”,
                    “Directory does not exist; write access not tested.”,
                )
                continue

            if path.is_symlink() or not path.is_dir():
                self.add(
                    “permissions”,
                    relative,
                    “WARN”,
                    “Path is not a regular directory.”,
                )
                continue

            if os.access(path, os.W_OK):
                self.add(
                    “permissions”,
                    relative,
                    “PASS”,
                    “Directory appears writable.”,
                )
            else:
                self.add(
                    “permissions”,
                    relative,
                    “FAIL”,
                    “Directory is not writable.”,
                    relative == “.”,
                )

    def run(self) -> EnvironmentReport:
        “””Execute all environment checks.”””

        self.check_project_root()

        if not self.root.is_dir():
            return self.build_report()

        self.check_python()
        self.check_directories()
        self.check_files()
        self.check_environment_variables()
        self.check_env_files()
        self.check_python_dependencies()
        self.check_node_configuration()
        self.check_writable_directories()
        self.check_node()
        self.check_git()

        return self.build_report()

    def build_report(self) -> EnvironmentReport:
        “””Build report summary.”””

        passed = sum(check.status == “PASS” for check in self.checks)
        warnings = sum(check.status == “WARN” for check in self.checks)
        failed = sum(check.status == “FAIL” for check in self.checks)

        return EnvironmentReport(
            application=APP_NAME,
            version=VERSION,
            generated_at=datetime.now(timezone.utc).isoformat(),
            project_root=str(self.root),
            platform=platform.platform(),
            python_version=platform.python_version(),
            total_checks=len(self.checks),
            passed=passed,
            warnings=warnings,
            failed=failed,
            checks=[asdict(check) for check in self.checks],
        )


def print_report(report: EnvironmentReport) -> None:
    “””Display the environment audit.”””

    print(“\n” + “=“ * 78)
    print(f”{report.application} v{report.version}”)
    print(“=“ * 78)

    print(f”Project root: {report.project_root}”)
    print(f”Platform:     {report.platform}”)
    print(f”Python:       {report.python_version}”)

    current_category = None

    for check in report.checks:
        if check[“category”] != current_category:
            current_category = check[“category”]
            print(f”\n[{current_category.upper()}]”)

        required = “ [REQUIRED]” if check[“required”] else “”

        print(
            f”  [{check[‘status’]}] “
            f”{check[‘name’]}{required}: {check[‘message’]}”
        )

    print(“\n” + “-“ * 78)
    print(
        f”Total: {report.total_checks} | “
        f”Passed: {report.passed} | “
        f”Warnings: {report.warnings} | “
        f”Failed: {report.failed}”
    )
    print(“-“ * 78)


def write_json(report: EnvironmentReport, output: Path) -> None:
    “””Write JSON report atomically.”””

    output.parent.mkdir(parents=True, exist_ok=True)

    temporary = output.with_name(output.name + “.tmp”)

    try:
        with temporary.open(“w”, encoding=“utf-8”) as handle:
            json.dump(
                asdict(report),
                handle,
                indent=2,
                ensure_ascii=False,
            )
            handle.write(“\n”)

        os.replace(temporary, output)

    finally:
        temporary.unlink(missing_ok=True)


def write_csv(report: EnvironmentReport, output: Path) -> None:
    “””Write CSV report atomically.”””

    output.parent.mkdir(parents=True, exist_ok=True)

    temporary = output.with_name(output.name + “.tmp”)

    try:
        with temporary.open(
            “w”,
            newline=“”,
            encoding=“utf-8”,
        ) as handle:
            fields = [
                “category”,
                “name”,
                “status”,
                “message”,
                “required”,
            ]

            writer = csv.DictWriter(handle, fieldnames=fields)
            writer.writeheader()
            writer.writerows(report.checks)

        os.replace(temporary, output)

    finally:
        temporary.unlink(missing_ok=True)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=“Audit the MedOrbits project runtime and environment.”,
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=Path(“.”),
        help=“Project root directory.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Treat warnings as failures for the final exit code.”,
    )

    parser.add_argument(
        “—require-env”,
        action=“append”,
        default=[],
        help=“Additional required environment variable. Repeatable.”,
    )

    parser.add_argument(
        “—check-node”,
        action=“store_true”,
        help=“Check Node.js and npm availability.”,
    )

    parser.add_argument(
        “—check-git”,
        action=“store_true”,
        help=“Check Git installation and repository status.”,
    )

    parser.add_argument(
        “—format”,
        choices=(“console”, “json”, “csv”),
        default=“console”,
        help=“Report format.”,
    )

    parser.add_argument(
        “—output”,
        type=Path,
        help=“Report output path for JSON or CSV.”,
    )

    parser.add_argument(
        “—verbose”,
        action=“store_true”,
        help=“Enable debug logging.”,
    )

    return parser


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format=“%(asctime)s | %(levelname)s | %(message)s”,
    )

    try:
        root = args.root.expanduser().resolve(strict=True)

        checker = EnvironmentChecker(
            root=root,
            strict=args.strict,
            required_env=args.require_env,
            check_node=args.check_node,
            check_git=args.check_git,
        )

        report = checker.run()

        print_report(report)

        if args.output:
            if args.format == “json”:
                write_json(report, args.output)
            elif args.format == “csv”:
                write_csv(report, args.output)
            else:
                raise ValueError(
                    “—output requires —format json or csv.”
                )

            LOGGER.info(“Report saved: %s”, args.output)

        elif args.format != “console”:
            raise ValueError(
                “—format json or csv requires —output.”
            )

        if report.failed:
            return 1

        if args.strict and report.warnings:
            return 1

        return 0

    except FileNotFoundError:
        LOGGER.error(“Project root does not exist.”)
        return 2

    except (OSError, ValueError) as exc:
        LOGGER.error(“%s”, exc)
        return 2

    except KeyboardInterrupt:
        LOGGER.warning(“Environment check interrupted.”)
        return 130


if __name__ == “__main__”:
    sys.exit(main())
