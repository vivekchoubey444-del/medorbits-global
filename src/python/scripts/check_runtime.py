#!/usr/bin/env python3
“””
MedOrbits Global — Runtime Compatibility Checker
================================================

Features:
- Python runtime version validation.
- Node.js and npm version validation.
- Operating-system and architecture detection.
- CPU and memory availability checks.
- Disk-space validation.
- Required executable detection.
- Runtime environment configuration checks.
- Python package availability checks.
- Project runtime configuration inspection.
- JSON and CSV reporting.
- CI-friendly exit codes.

Python: 3.9+
Dependencies: Python standard library only.

Examples:
    python src/python/scripts/check_runtime.py

    python src/python/scripts/check_runtime.py —check-node

    python src/python/scripts/check_runtime.py \
        —root . \
        —check-node \
        —check-npm

    python src/python/scripts/check_runtime.py \
        —min-memory-mb 1024 \
        —min-disk-mb 2048

    python src/python/scripts/check_runtime.py \
        —format json \
        —output reports/runtime-report.json

    python src/python/scripts/check_runtime.py —strict

Environment:
    MEDORBITS_ENV
    NODE_ENV
    PYTHONPATH

This script does not install, update, or modify runtime dependencies.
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
import subprocess
import sys

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional, Sequence


APP_NAME = “MedOrbits Runtime Checker”
VERSION = “1.0.0”

MINIMUM_PYTHON = (3, 9)
MINIMUM_NODE = (20, 0, 0)
MINIMUM_NPM = (10, 0, 0)

DEFAULT_MIN_MEMORY_MB = 256
DEFAULT_MIN_DISK_MB = 512

DEFAULT_REQUIRED_EXECUTABLES = (
    “python”,
)

OPTIONAL_EXECUTABLES = (
    “git”,
    “node”,
    “npm”,
    “npx”,
)

OPTIONAL_PYTHON_PACKAGES = (
    “beautifulsoup4”,
    “requests”,
    “pytest”,
)

LOGGER = logging.getLogger(“medorbits.runtime”)


@dataclass
class RuntimeCheck:
    “””One runtime validation result.”””

    category: str
    name: str
    status: str
    actual: str
    expected: str
    message: str
    required: bool = False


@dataclass
class RuntimeReport:
    “””Runtime validation summary.”””

    application: str
    version: str
    generated_at: str
    project_root: str
    operating_system: str
    architecture: str
    python_version: str
    total_checks: int
    passed: int
    warnings: int
    failed: int
    checks: list[dict]


class RuntimeCheckError(Exception):
    “””Raised when runtime checking cannot proceed.”””


def configure_logging(verbose: bool = False) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format=“%(asctime)s | %(levelname)s | %(message)s”,
        datefmt=“%Y-%m-%d %H:%M:%S”,
    )


def parse_version(value: str) -> Optional[tuple[int, ...]]:
    “””Extract numeric version components.”””

    value = value.strip().lstrip(“vV”)

    if not value:
        return None

    parts = value.split(“.”)

    version = []

    for part in parts:
        digits = “”

        for character in part:
            if character.isdigit():
                digits += character
            else:
                break

        if not digits:
            break

        version.append(int(digits))

    return tuple(version) if version else None


def version_at_least(
    actual: tuple[int, ...],
    required: tuple[int, ...],
) -> bool:
    “””Compare version tuples safely.”””

    length = max(len(actual), len(required))

    actual_padded = actual + (0,) * (length - len(actual))
    required_padded = required + (0,) * (length - len(required))

    return actual_padded >= required_padded


def format_version(version: tuple[int, ...]) -> str:
    return “.”.join(str(part) for part in version)


class RuntimeChecker:
    “””Inspect runtime compatibility and system resources.”””

    def __init__(
        self,
        root: Path,
        min_memory_mb: int,
        min_disk_mb: int,
        check_node: bool,
        check_npm: bool,
        strict: bool,
        required_executables: Sequence[str],
    ) -> None:
        self.root = root.resolve()
        self.min_memory_mb = min_memory_mb
        self.min_disk_mb = min_disk_mb
        self.check_node_enabled = check_node
        self.check_npm_enabled = check_npm
        self.strict = strict
        self.required_executables = tuple(required_executables)

        self.checks: list[RuntimeCheck] = []

    def add(
        self,
        category: str,
        name: str,
        status: str,
        actual: str,
        expected: str,
        message: str,
        required: bool = False,
    ) -> None:
        self.checks.append(
            RuntimeCheck(
                category=category,
                name=name,
                status=status,
                actual=actual,
                expected=expected,
                message=message,
                required=required,
            )
        )

    def check_python(self) -> None:
        “””Check Python interpreter and version.”””

        actual = sys.version_info[:3]
        expected = MINIMUM_PYTHON

        supported = version_at_least(actual, expected)

        self.add(
            “runtime”,
            “Python version”,
            “PASS” if supported else “FAIL”,
            format_version(actual),
            f”>={format_version(expected)}”,
            (
                “Python runtime is supported.”
                if supported
                else “Python runtime is below the minimum version.”
            ),
            True,
        )

        self.add(
            “runtime”,
            “Python executable”,
            “PASS” if Path(sys.executable).exists() else “FAIL”,
            str(Path(sys.executable).resolve()),
            “Valid interpreter path”,
            “Python interpreter location.”,
            True,
        )

        self.add(
            “runtime”,
            “Python implementation”,
            “PASS”,
            platform.python_implementation(),
            “CPython or compatible implementation”,
            “Detected Python implementation.”,
        )

        self.add(
            “runtime”,
            “Python architecture”,
            “PASS”,
            platform.architecture()[0],
            “Supported system architecture”,
            “Detected Python process architecture.”,
        )

        self.add(
            “runtime”,
            “Python virtual environment”,
            “PASS” if sys.prefix != sys.base_prefix else “WARN”,
            (
                “Active”
                if sys.prefix != sys.base_prefix
                else “Not detected”
            ),
            “Recommended”,
            (
                “Virtual environment is active.”
                if sys.prefix != sys.base_prefix
                else “Consider using an isolated virtual environment.”
            ),
        )

    def run_command(
        self,
        executable: str,
        arguments: Sequence[str],
        timeout: int = 10,
    ) -> tuple[bool, str]:
        “””Run a version command without invoking a shell.”””

        path = shutil.which(executable)

        if not path:
            return False, f”{executable} not found on PATH.”

        try:
            result = subprocess.run(
                [path, *arguments],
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
            return False, f”{executable} version check timed out.”

        except OSError as exc:
            return False, f”Unable to execute {executable}: {exc}”

    def check_node(self) -> None:
        “””Check Node.js compatibility.”””

        if not self.check_node_enabled:
            return

        success, output = self.run_command(“node”, [“—version”])

        if not success:
            self.add(
                “runtime”,
                “Node.js”,
                “FAIL”,
                “Unavailable”,
                f”>={format_version(MINIMUM_NODE)}”,
                output,
                True,
            )
            return

        version = parse_version(output)

        if version is None:
            self.add(
                “runtime”,
                “Node.js”,
                “FAIL”,
                output,
                f”>={format_version(MINIMUM_NODE)}”,
                “Could not parse Node.js version.”,
                True,
            )
            return

        supported = version_at_least(version, MINIMUM_NODE)

        self.add(
            “runtime”,
            “Node.js”,
            “PASS” if supported else “FAIL”,
            format_version(version),
            f”>={format_version(MINIMUM_NODE)}”,
            (
                “Node.js runtime is supported.”
                if supported
                else “Node.js version is below the minimum requirement.”
            ),
            True,
        )

    def check_npm(self) -> None:
        “””Check npm availability and version.”””

        if not self.check_npm_enabled:
            return

        success, output = self.run_command(“npm”, [“—version”])

        if not success:
            self.add(
                “runtime”,
                “npm”,
                “FAIL”,
                “Unavailable”,
                f”>={format_version(MINIMUM_NPM)}”,
                output,
                True,
            )
            return

        version = parse_version(output)

        if version is None:
            self.add(
                “runtime”,
                “npm”,
                “FAIL”,
                output,
                f”>={format_version(MINIMUM_NPM)}”,
                “Could not parse npm version.”,
                True,
            )
            return

        supported = version_at_least(version, MINIMUM_NPM)

        self.add(
            “runtime”,
            “npm”,
            “PASS” if supported else “FAIL”,
            format_version(version),
            f”>={format_version(MINIMUM_NPM)}”,
            (
                “npm version is supported.”
                if supported
                else “npm version is below the minimum requirement.”
            ),
            True,
        )

    def check_operating_system(self) -> None:
        “””Report operating system details.”””

        self.add(
            “system”,
            “Operating system”,
            “PASS”,
            platform.system(),
            “Supported operating system”,
            platform.platform(),
        )

        self.add(
            “system”,
            “Machine architecture”,
            “PASS”,
            platform.machine(),
            “Supported architecture”,
            “Detected machine architecture.”,
        )

        self.add(
            “system”,
            “CPU count”,
            “PASS” if (os.cpu_count() or 0) > 0 else “WARN”,
            str(os.cpu_count() or “Unknown”),
            “At least 1 logical CPU”,
            “Detected logical CPU count.”,
        )

    def get_memory_mb(self) -> Optional[int]:
        “””Estimate available system memory without external dependencies.”””

        try:
            if sys.platform.startswith(“linux”):
                with open(“/proc/meminfo”, “r”, encoding=“utf-8”) as handle:
                    for line in handle:
                        if line.startswith(“MemAvailable:”):
                            kb = int(line.split()[1])
                            return kb // 1024

            if sys.platform == “darwin”:
                success, output = self.run_command(
                    “sysctl”,
                    [“-n”, “hw.memsize”],
                )

                if success:
                    return int(output.strip()) // (1024 * 1024)

        except (OSError, ValueError, IndexError):
            LOGGER.debug(“Unable to read system memory information.”)

        return None

    def check_memory(self) -> None:
        “””Check available physical memory where detectable.”””

        memory = self.get_memory_mb()

        if memory is None:
            self.add(
                “resources”,
                “Available memory”,
                “WARN”,
                “Unknown”,
                f”>={self.min_memory_mb} MB”,
                “Memory information is unavailable on this platform.”,
            )
            return

        supported = memory >= self.min_memory_mb

        self.add(
            “resources”,
            “Available memory”,
            “PASS” if supported else “WARN”,
            f”{memory} MB”,
            f”>={self.min_memory_mb} MB”,
            (
                “Available memory meets the configured threshold.”
                if supported
                else “Available memory is below the configured threshold.”
            ),
        )

    def check_disk(self) -> None:
        “””Check available disk space at project root.”””

        try:
            usage = shutil.disk_usage(self.root)
            available_mb = usage.free // (1024 * 1024)

            supported = available_mb >= self.min_disk_mb

            self.add(
                “resources”,
                “Available disk space”,
                “PASS” if supported else “WARN”,
                f”{available_mb} MB”,
                f”>={self.min_disk_mb} MB”,
                (
                    “Disk space meets the configured threshold.”
                    if supported
                    else “Available disk space is below the configured threshold.”
                ),
            )

        except OSError as exc:
            self.add(
                “resources”,
                “Available disk space”,
                “WARN”,
                “Unknown”,
                f”>={self.min_disk_mb} MB”,
                f”Unable to inspect disk space: {exc}”,
            )

    def check_executables(self) -> None:
        “””Check required and optional executables.”””

        for executable in self.required_executables:
            path = shutil.which(executable)

            self.add(
                “executables”,
                executable,
                “PASS” if path else “FAIL”,
                path or “Unavailable”,
                “Available on PATH”,
                (
                    “Executable is available.”
                    if path
                    else “Required executable is missing.”
                ),
                True,
            )

        for executable in OPTIONAL_EXECUTABLES:
            path = shutil.which(executable)

            self.add(
                “executables”,
                executable,
                “PASS” if path else “WARN”,
                path or “Unavailable”,
                “Optional”,
                (
                    “Executable is available.”
                    if path
                    else “Optional executable is not installed.”
                ),
            )

    def check_environment(self) -> None:
        “””Check runtime environment configuration.”””

        variables = (
            “MEDORBITS_ENV”,
            “NODE_ENV”,
            “PYTHONPATH”,
        )

        for name in variables:
            value = os.environ.get(name)

            self.add(
                “environment”,
                name,
                “PASS” if value else “WARN”,
                “Configured” if value else “Not set”,
                “Optional”,
                (
                    “Environment variable is configured.”
                    if value
                    else “Environment variable is not set.”
                ),
            )

        python_path = os.environ.get(“PYTHONPATH”)

        if python_path:
            entries = [
                item
                for item in python_path.split(os.pathsep)
                if item
            ]

            missing = [
                item
                for item in entries
                if not Path(item).exists()
            ]

            self.add(
                “environment”,
                “PYTHONPATH entries”,
                “WARN” if missing else “PASS”,
                f”{len(entries)} entries”,
                “All configured paths should exist”,
                (
                    “Missing paths: “ + “, “.join(missing)
                    if missing
                    else “Configured PYTHONPATH entries exist.”
                ),
            )

    def check_python_packages(self) -> None:
        “””Check availability of selected Python packages.”””

        for package in OPTIONAL_PYTHON_PACKAGES:
            try:
                installed = importlib.metadata.version(package)

                self.add(
                    “dependencies”,
                    package,
                    “PASS”,
                    installed,
                    “Optional package”,
                    “Package is installed.”,
                )

            except importlib.metadata.PackageNotFoundError:
                self.add(
                    “dependencies”,
                    package,
                    “WARN”,
                    “Not installed”,
                    “Optional package”,
                    “Package is not installed.”,
                )

    def check_project_runtime(self) -> None:
        “””Inspect declared runtime requirements.”””

        package_file = self.root / “package.json”

        if package_file.is_symlink():
            self.add(
                “configuration”,
                “package.json”,
                “FAIL”,
                “Symbolic link”,
                “Regular file”,
                “package.json must not be a symbolic link.”,
                True,
            )
            return

        if not package_file.is_file():
            self.add(
                “configuration”,
                “package.json”,
                “WARN”,
                “Missing”,
                “Optional for Python-only runtime”,
                “Node.js project configuration was not found.”,
            )
            return

        try:
            with package_file.open(“r”, encoding=“utf-8”) as handle:
                package = json.load(handle)

            if not isinstance(package, dict):
                raise ValueError(“Root must be a JSON object.”)

            engines = package.get(“engines”, {})
            node_requirement = (
                engines.get(“node”)
                if isinstance(engines, dict)
                else None
            )

            if node_requirement:
                self.add(
                    “configuration”,
                    “package.json Node.js requirement”,
                    “PASS”,
                    str(node_requirement),
                    “Declared Node.js version”,
                    “Node.js requirement is declared.”,
                )
            else:
                self.add(
                    “configuration”,
                    “package.json Node.js requirement”,
                    “WARN”,
                    “Not declared”,
                    “Recommended”,
                    “No Node.js engines.node requirement was found.”,
                )

            package_manager = package.get(“packageManager”)

            self.add(
                “configuration”,
                “Package manager declaration”,
                “PASS” if package_manager else “WARN”,
                str(package_manager or “Not declared”),
                “Recommended”,
                (
                    “Package manager is explicitly declared.”
                    if package_manager
                    else “Consider declaring packageManager.”
                ),
            )

        except (OSError, json.JSONDecodeError, ValueError) as exc:
            self.add(
                “configuration”,
                “package.json”,
                “FAIL”,
                “Invalid”,
                “Valid JSON object”,
                f”Cannot parse package.json: {exc}”,
                True,
            )

    def run(self) -> RuntimeReport:
        “””Run all configured runtime checks.”””

        self.check_python()
        self.check_operating_system()
        self.check_memory()
        self.check_disk()
        self.check_executables()
        self.check_environment()
        self.check_python_packages()
        self.check_project_runtime()
        self.check_node()
        self.check_npm()

        passed = sum(item.status == “PASS” for item in self.checks)
        warnings = sum(item.status == “WARN” for item in self.checks)
        failed = sum(item.status == “FAIL” for item in self.checks)

        return RuntimeReport(
            application=APP_NAME,
            version=VERSION,
            generated_at=datetime.now(timezone.utc).isoformat(),
            project_root=str(self.root),
            operating_system=platform.system(),
            architecture=platform.machine(),
            python_version=platform.python_version(),
            total_checks=len(self.checks),
            passed=passed,
            warnings=warnings,
            failed=failed,
            checks=[asdict(item) for item in self.checks],
        )


def print_report(report: RuntimeReport) -> None:
    “””Print runtime validation results.”””

    print(“\n” + “=“ * 78)
    print(f”{report.application} v{report.version}”)
    print(“=“ * 78)

    print(f”Project root: {report.project_root}”)
    print(f”OS:           {report.operating_system}”)
    print(f”Architecture: {report.architecture}”)
    print(f”Python:       {report.python_version}”)

    current_category = None

    for check in report.checks:
        if check[“category”] != current_category:
            current_category = check[“category”]
            print(f”\n[{current_category.upper()}]”)

        required = “ [REQUIRED]” if check[“required”] else “”

        print(
            f”  [{check[‘status’]}] “
            f”{check[‘name’]}{required}”
        )
        print(f”      Actual:   {check[‘actual’]}”)
        print(f”      Expected: {check[‘expected’]}”)
        print(f”      Details:  {check[‘message’]}”)

    print(“\n” + “-“ * 78)
    print(
        f”Total: {report.total_checks} | “
        f”Passed: {report.passed} | “
        f”Warnings: {report.warnings} | “
        f”Failed: {report.failed}”
    )
    print(“-“ * 78)


def write_json(report: RuntimeReport, output: Path) -> None:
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


def write_csv(report: RuntimeReport, output: Path) -> None:
    “””Write CSV report atomically.”””

    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_name(output.name + “.tmp”)

    fields = (
        “category”,
        “name”,
        “status”,
        “actual”,
        “expected”,
        “message”,
        “required”,
    )

    try:
        with temporary.open(
            “w”,
            newline=“”,
            encoding=“utf-8”,
        ) as handle:
            writer = csv.DictWriter(handle, fieldnames=fields)
            writer.writeheader()
            writer.writerows(report.checks)

        os.replace(temporary, output)

    finally:
        temporary.unlink(missing_ok=True)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=“Check MedOrbits runtime compatibility.”,
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=Path(“.”),
        help=“Project root directory.”,
    )

    parser.add_argument(
        “—check-node”,
        action=“store_true”,
        help=“Validate Node.js version.”,
    )

    parser.add_argument(
        “—check-npm”,
        action=“store_true”,
        help=“Validate npm version.”,
    )

    parser.add_argument(
        “—min-memory-mb”,
        type=int,
        default=DEFAULT_MIN_MEMORY_MB,
        help=“Minimum available memory threshold.”,
    )

    parser.add_argument(
        “—min-disk-mb”,
        type=int,
        default=DEFAULT_MIN_DISK_MB,
        help=“Minimum free disk-space threshold.”,
    )

    parser.add_argument(
        “—require-executable”,
        action=“append”,
        default=[],
        help=“Additional required executable. Repeatable.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Treat warnings as failures.”,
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
        help=“Output report path.”,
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

    configure_logging(args.verbose)

    try:
        if args.min_memory_mb < 0 or args.min_disk_mb < 0:
            raise RuntimeCheckError(
                “Resource thresholds cannot be negative.”
            )

        root = args.root.expanduser().resolve(strict=True)

        if not root.is_dir():
            raise RuntimeCheckError(
                “Project root must be a directory.”
            )

        required_executables = list(
            dict.fromkeys(
                DEFAULT_REQUIRED_EXECUTABLES
                + tuple(args.require_executable)
            )
        )

        checker = RuntimeChecker(
            root=root,
            min_memory_mb=args.min_memory_mb,
            min_disk_mb=args.min_disk_mb,
            check_node=args.check_node,
            check_npm=args.check_npm,
            strict=args.strict,
            required_executables=required_executables,
        )

        report = checker.run()

        print_report(report)

        if args.output:
            output = args.output

            if not output.is_absolute():
                output = root / output

            if args.format == “json”:
                write_json(report, output)
            elif args.format == “csv”:
                write_csv(report, output)
            else:
                raise RuntimeCheckError(
                    “—output requires —format json or csv.”
                )

            LOGGER.info(“Report saved: %s”, output)

        elif args.format != “console”:
            raise RuntimeCheckError(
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

    except (RuntimeCheckError, OSError, ValueError) as exc:
        LOGGER.error(“%s”, exc)
        return 2

    except KeyboardInterrupt:
        LOGGER.warning(“Runtime check interrupted.”)
        return 130


if __name__ == “__main__”:
    sys.exit(main())
