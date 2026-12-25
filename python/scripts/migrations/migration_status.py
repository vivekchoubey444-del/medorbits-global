#!/usr/bin/env python3
# =============================================================================
# MEDORBITS GLOBAL
# Component : Python Migration Infrastructure
# Directory : /python/scripts/migrations/
# Filename  : migration_status.py
# Version   : 2.0.0
# Policy    : Read-Only / Fail-Closed / No Automatic Execution
# Class     : Internal Operational Tool
# Encoding  : UTF-8
# Line Ends : LF
# =============================================================================
#
# 01. PURPOSE
#     Inspect the health and readiness of the MedOrbits Python migration
#     infrastructure without running migrations or modifying project files.
#
# 02. RESPONSIBILITIES
#     - Inspect migration configuration.
#     - Validate required configuration fields.
#     - Inspect migration templates and scripts.
#     - Inspect backup and report directory availability.
#     - Detect symbolic links and unexpected filesystem objects.
#     - Report Python runtime compatibility.
#     - Report migration infrastructure readiness.
#
# 03. SECURITY POLICY
#     - Read-only operation.
#     - No migration execution.
#     - No configuration modification.
#     - No backup creation or deletion.
#     - No network access.
#     - No automatic directory creation.
#     - No Local Agent runtime access.
#
# 04. IMPLEMENTATION RESPONSIBILITY
#     This module reports infrastructure status. It does not certify that
#     individual migration scripts are safe or that their data transformations
#     are correct.
#
# =============================================================================

from __future__ import annotations

import argparse
import json
import logging
import os
import platform
import re
import stat
import sys

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


# =============================================================================
# 05. APPLICATION METADATA
# =============================================================================

APPLICATION_NAME = "medorbits-migration-status"
APPLICATION_VERSION = "2.0.0"

MINIMUM_PYTHON_VERSION = (3, 10)

LOGGER = logging.getLogger(APPLICATION_NAME)

SCRIPT_DIRECTORY = Path(__file__).resolve().parent

DEFAULT_CONFIG_PATH = (
    SCRIPT_DIRECTORY / "migration_config.json"
)

DEFAULT_TEMPLATE_DIRECTORY = (
    SCRIPT_DIRECTORY / "templates"
)

DEFAULT_BACKUP_DIRECTORY = (
    SCRIPT_DIRECTORY / "backups"
)

DEFAULT_REPORT_DIRECTORY = (
    SCRIPT_DIRECTORY / "reports"
)

MAX_CONFIG_SIZE = 2 * 1024 * 1024


# =============================================================================
# 06. STATUS MODELS
# =============================================================================

@dataclass
class CheckResult:
    """Represent one infrastructure check."""

    name: str
    status: str
    message: str
    details: dict[str, Any] = field(default_factory=dict)


@dataclass
class MigrationStatusReport:
    """Represent the complete infrastructure status report."""

    application: str
    version: str
    inspected_at: str
    overall_status: str
    ready: bool
    checks: list[CheckResult]
    summary: dict[str, int]
    runtime: dict[str, Any]


# =============================================================================
# 07. LOGGING
# =============================================================================

def configure_logging(verbose: bool = False) -> None:
    """Configure diagnostic logging."""

    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.WARNING,
        format="%(asctime)s | %(levelname)s | %(message)s",
    )


# =============================================================================
# 08. STATUS HELPERS
# =============================================================================

def add_check(
    checks: list[CheckResult],
    name: str,
    status: str,
    message: str,
    details: dict[str, Any] | None = None,
) -> None:
    """Append a normalized check result."""

    checks.append(
        CheckResult(
            name=name,
            status=status,
            message=message,
            details=details or {},
        )
    )


def summarize_checks(
    checks: list[CheckResult],
) -> dict[str, int]:

    summary = {
        "passed": 0,
        "warning": 0,
        "failed": 0,
        "skipped": 0,
    }

    for check in checks:
        if check.status in summary:
            summary[check.status] += 1

    return summary


# =============================================================================
# 09. FILESYSTEM INSPECTION
# =============================================================================

def inspect_path_components(path: Path) -> tuple[bool, str]:
    """
    Inspect existing path components without following symbolic links.

    This is a diagnostic check. It does not eliminate filesystem race
    conditions between inspection and later operations.
    """

    absolute = Path(os.path.abspath(path))

    current = Path(absolute.anchor)

    for component in absolute.parts[1:]:
        current = current / component

        try:
            metadata = current.lstat()

        except FileNotFoundError:
            return False, f"Path component does not exist: {current}"

        except OSError as exc:
            return False, f"Cannot inspect {current}: {exc}"

        if stat.S_ISLNK(metadata.st_mode):
            return False, f"Symbolic link detected: {current}"

    return True, "No symbolic-link components detected."


def inspect_file(
    path: Path,
    label: str,
) -> CheckResult:

    safe, message = inspect_path_components(path)

    if not safe:
        return CheckResult(
            name=label,
            status="failed",
            message=message,
        )

    try:
        metadata = path.lstat()

    except FileNotFoundError:
        return CheckResult(
            name=label,
            status="failed",
            message=f"Required file is missing: {path}",
        )

    except OSError as exc:
        return CheckResult(
            name=label,
            status="failed",
            message=f"Cannot inspect file: {exc}",
        )

    if not stat.S_ISREG(metadata.st_mode):
        return CheckResult(
            name=label,
            status="failed",
            message="Expected a regular file.",
        )

    if not os.access(path, os.R_OK):
        return CheckResult(
            name=label,
            status="failed",
            message="File is not readable.",
        )

    return CheckResult(
        name=label,
        status="passed",
        message="Regular file exists and is readable.",
        details={
            "path": str(path),
            "size_bytes": metadata.st_size,
        },
    )


def inspect_directory(
    path: Path,
    label: str,
    *,
    required: bool = True,
) -> CheckResult:

    safe, message = inspect_path_components(path)

    if not safe:
        return CheckResult(
            name=label,
            status="failed" if required else "warning",
            message=message,
        )

    try:
        metadata = path.lstat()

    except FileNotFoundError:
        return CheckResult(
            name=label,
            status="failed" if required else "warning",
            message=(
                f"Required directory is missing: {path}"
                if required
                else f"Optional directory is missing: {path}"
            ),
        )

    except OSError as exc:
        return CheckResult(
            name=label,
            status="failed",
            message=f"Cannot inspect directory: {exc}",
        )

    if not stat.S_ISDIR(metadata.st_mode):
        return CheckResult(
            name=label,
            status="failed",
            message="Expected a directory.",
        )

    readable = os.access(path, os.R_OK)
    writable = os.access(path, os.W_OK)
    searchable = os.access(path, os.X_OK)

    if not readable or not searchable:
        return CheckResult(
            name=label,
            status="failed",
            message="Directory lacks required read or traversal access.",
        )

    return CheckResult(
        name=label,
        status="passed" if writable else "warning",
        message=(
            "Directory exists and is accessible."
            if writable
            else "Directory is accessible but not writable."
        ),
        details={
            "path": str(path),
            "readable": readable,
            "writable": writable,
            "searchable": searchable,
        },
    )


# =============================================================================
# 10. STRICT JSON CONFIGURATION LOADING
# =============================================================================

def reject_duplicate_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    """Reject duplicate keys in configuration JSON."""

    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(
                f"Duplicate JSON key: {key}"
            )

        result[key] = value

    return result


def reject_nonstandard_constant(value: str) -> None:
    """Reject non-standard JSON constants."""

    raise ValueError(
        f"Non-standard JSON value: {value}"
    )


def load_configuration(
    config_path: Path,
) -> dict[str, Any]:

    result = inspect_file(
        config_path,
        "configuration_file",
    )

    if result.status != "passed":
        raise ValueError(result.message)

    if config_path.stat().st_size > MAX_CONFIG_SIZE:
        raise ValueError(
            "Configuration exceeds maximum allowed size."
        )

    with config_path.open(
        "r",
        encoding="utf-8",
    ) as stream:

        configuration = json.load(
            stream,
            object_pairs_hook=reject_duplicate_keys,
            parse_constant=reject_nonstandard_constant,
        )

    if not isinstance(configuration, dict):
        raise ValueError(
            "Configuration root must be a JSON object."
        )

    return configuration


# =============================================================================
# 11. CONFIGURATION VALIDATION
# =============================================================================

REQUIRED_CONFIGURATION_SECTIONS = (
    "metadata",
    "application",
    "runtime",
    "execution",
    "paths",
    "data",
    "validation",
    "backup",
    "rollback",
    "atomic_operations",
    "logging",
    "reporting",
    "exit_codes",
    "security",
    "python_project_isolation",
    "policy",
)


def validate_configuration_structure(
    configuration: dict[str, Any],
) -> list[CheckResult]:

    checks: list[CheckResult] = []

    for section in REQUIRED_CONFIGURATION_SECTIONS:

        value = configuration.get(section)

        if not isinstance(value, dict):
            add_check(
                checks,
                f"config_section_{section}",
                "failed",
                f"Required configuration section is missing or invalid: {section}",
            )
        else:
            add_check(
                checks,
                f"config_section_{section}",
                "passed",
                f"Configuration section is present: {section}",
            )

    expected_name = "medorbits-python-migration-config"

    if configuration.get("config_name") == expected_name:
        add_check(
            checks,
            "config_identity",
            "passed",
            "Configuration identity is valid.",
        )
    else:
        add_check(
            checks,
            "config_identity",
            "failed",
            "Configuration identity does not match the expected value.",
        )

    version = configuration.get("config_version")

    if isinstance(version, str) and re.fullmatch(
        r"\d+\.\d+\.\d+",
        version,
    ):
        add_check(
            checks,
            "config_version",
            "passed",
            f"Configuration version is valid: {version}",
        )
    else:
        add_check(
            checks,
            "config_version",
            "failed",
            "Configuration version must use semantic version format.",
        )

    execution = configuration.get("execution", {})

    if isinstance(execution, dict):
        if execution.get("default_mode") == "dry_run":
            add_check(
                checks,
                "dry_run_default",
                "passed",
                "Dry-run is configured as the default mode.",
            )
        else:
            add_check(
                checks,
                "dry_run_default",
                "failed",
                "Migration default mode must be dry_run.",
            )

        for setting in (
            "require_explicit_apply",
            "require_confirmation_for_overwrite",
            "require_confirmation_for_rollback",
            "fail_on_validation_error",
            "allow_source_modification",
        ):
            expected = setting != "allow_source_modification"

            if execution.get(setting) is expected:
                add_check(
                    checks,
                    f"execution_{setting}",
                    "passed",
                    f"Execution policy is valid: {setting}",
                )
            else:
                add_check(
                    checks,
                    f"execution_{setting}",
                    "failed",
                    f"Execution policy violation: {setting}",
                )

    security = configuration.get("security", {})

    if isinstance(security, dict):
        for setting in (
            "fail_closed",
            "reject_symbolic_links",
            "reject_special_files",
            "prevent_path_traversal",
            "prevent_source_modification",
            "prevent_unauthorized_overwrite",
            "prevent_unauthorized_rollback",
        ):
            if security.get(setting) is True:
                add_check(
                    checks,
                    f"security_{setting}",
                    "passed",
                    f"Security control enabled: {setting}",
                )
            else:
                add_check(
                    checks,
                    f"security_{setting}",
                    "failed",
                    f"Required security control is disabled: {setting}",
                )

    isolation = configuration.get(
        "python_project_isolation",
        {},
    )

    if isinstance(isolation, dict):
        for setting in (
            "independent_project",
            "access_to_local_agent_runtime",
            "access_to_local_agent_configuration",
            "access_to_local_agent_secrets",
            "automatic_discovery_of_local_agent_files",
            "automatic_execution_of_local_agent_code",
            "automatic_modification_of_local_agent_files",
            "shared_runtime_state",
        ):
            expected = setting == "independent_project"

            if isolation.get(setting) is expected:
                add_check(
                    checks,
                    f"isolation_{setting}",
                    "passed",
                    f"Project isolation setting is valid: {setting}",
                )
            else:
                add_check(
                    checks,
                    f"isolation_{setting}",
                    "failed",
                    f"Project isolation policy violation: {setting}",
                )

    return checks


# =============================================================================
# 12. CONFIGURED PATH RESOLUTION
# =============================================================================

def resolve_configured_path(
    raw_path: Any,
    *,
    repository_root: Path,
    fallback: Path,
    label: str,
) -> tuple[Path, CheckResult]:

    if raw_path is None:
        return fallback, CheckResult(
            name=f"{label}_path",
            status="warning",
            message=(
                "No configured path supplied; using the default "
                "migration directory location."
            ),
            details={"path": str(fallback)},
        )

    if not isinstance(raw_path, str) or not raw_path.strip():
        return fallback, CheckResult(
            name=f"{label}_path",
            status="failed",
            message="Configured path must be a non-empty string.",
        )

    candidate = Path(raw_path)

    if candidate.is_absolute():
        resolved = candidate
    else:
        resolved = repository_root / candidate

    resolved = Path(os.path.abspath(resolved))

    try:
        resolved.relative_to(repository_root)
    except ValueError:
        return resolved, CheckResult(
            name=f"{label}_path",
            status="failed",
            message="Configured path escapes the migration project root.",
            details={"path": str(resolved)},
        )

    return resolved, CheckResult(
        name=f"{label}_path",
        status="passed",
        message="Configured path is within the migration project root.",
        details={"path": str(resolved)},
    )


# =============================================================================
# 13. TEMPLATE INSPECTION
# =============================================================================

EXPECTED_TEMPLATES = (
    "migration_template.py",
    "data_migration_template.py",
)


def inspect_templates(
    template_directory: Path,
) -> list[CheckResult]:

    checks: list[CheckResult] = []

    directory_check = inspect_directory(
        template_directory,
        "templates_directory",
    )

    checks.append(directory_check)

    if directory_check.status != "passed":
        return checks

    for filename in EXPECTED_TEMPLATES:

        template_path = template_directory / filename

        result = inspect_file(
            template_path,
            f"template_{filename}",
        )

        if result.status == "passed":
            try:
                with template_path.open(
                    "r",
                    encoding="utf-8",
                ) as stream:
                    first_line = stream.readline()

                if first_line.startswith("#!/usr/bin/env python"):
                    result.details["shebang"] = "present"
                else:
                    result.status = "warning"
                    result.message = (
                        "Template is readable but has no expected Python "
                        "shebang."
                    )

            except (OSError, UnicodeDecodeError) as exc:
                result.status = "failed"
                result.message = (
                    f"Template encoding or read error: {exc}"
                )

        checks.append(result)

    return checks


# =============================================================================
# 14. MIGRATION SCRIPT INSPECTION
# =============================================================================

EXCLUDED_SCRIPT_NAMES = {
    "__init__.py",
    "migration_status.py",
    "create_migration.py",
    "backup_before_migration.py",
    "migrate_data.py",
}


def inspect_migration_scripts(
    migration_directory: Path,
) -> list[CheckResult]:

    checks: list[CheckResult] = []

    try:
        entries = list(
            migration_directory.iterdir()
        )

    except OSError as exc:
        return [
            CheckResult(
                name="migration_script_directory",
                status="failed",
                message=f"Unable to inspect migration directory: {exc}",
            )
        ]

    migration_scripts = []

    for entry in entries:

        if entry.name in EXCLUDED_SCRIPT_NAMES:
            continue

        try:
            metadata = entry.lstat()

        except OSError as exc:
            checks.append(
                CheckResult(
                    name=f"migration_entry_{entry.name}",
                    status="failed",
                    message=f"Cannot inspect entry: {exc}",
                )
            )
            continue

        if stat.S_ISLNK(metadata.st_mode):
            checks.append(
                CheckResult(
                    name=f"migration_entry_{entry.name}",
                    status="failed",
                    message="Symbolic link detected in migration directory.",
                )
            )
            continue

        if entry.suffix == ".py" and stat.S_ISREG(metadata.st_mode):
            migration_scripts.append(entry)

    for script in sorted(migration_scripts):

        checks.append(
            inspect_file(
                script,
                f"migration_script_{script.name}",
            )
        )

    if not migration_scripts:
        checks.append(
            CheckResult(
                name="migration_script_inventory",
                status="warning",
                message=(
                    "No generated migration scripts were found. "
                    "This may be normal for a new migration project."
                ),
            )
        )

    else:
        checks.append(
            CheckResult(
                name="migration_script_inventory",
                status="passed",
                message=f"Found {len(migration_scripts)} migration script(s).",
                details={
                    "count": len(migration_scripts),
                    "scripts": [
                        script.name
                        for script in sorted(migration_scripts)
                    ],
                },
            )
        )

    return checks


# =============================================================================
# 15. RUNTIME INSPECTION
# =============================================================================

def inspect_runtime() -> tuple[dict[str, Any], list[CheckResult]]:

    runtime = {
        "python_version": platform.python_version(),
        "python_implementation": platform.python_implementation(),
        "platform": platform.system(),
        "executable": sys.executable,
        "minimum_required": ".".join(
            map(str, MINIMUM_PYTHON_VERSION)
        ),
    }

    checks: list[CheckResult] = []

    if sys.version_info >= MINIMUM_PYTHON_VERSION:
        checks.append(
            CheckResult(
                name="python_runtime",
                status="passed",
                message=(
                    f"Python {platform.python_version()} "
                    "meets the minimum requirement."
                ),
            )
        )
    else:
        checks.append(
            CheckResult(
                name="python_runtime",
                status="failed",
                message=(
                    f"Python {platform.python_version()} is below "
                    f"the required version "
                    f"{MINIMUM_PYTHON_VERSION}."
                ),
            )
        )

    return runtime, checks


# =============================================================================
# 16. FULL STATUS INSPECTION
# =============================================================================

def inspect_migration_status(
    config_path: Path = DEFAULT_CONFIG_PATH,
) -> MigrationStatusReport:

    checks: list[CheckResult] = []

    config_path = config_path.absolute()

    configuration: dict[str, Any] = {}

    try:
        configuration = load_configuration(
            config_path
        )

        checks.append(
            CheckResult(
                name="configuration_file",
                status="passed",
                message="Migration configuration loaded successfully.",
                details={"path": str(config_path)},
            )
        )

        checks.extend(
            validate_configuration_structure(
                configuration
            )
        )

    except (
        OSError,
        ValueError,
        json.JSONDecodeError,
    ) as exc:

        checks.append(
            CheckResult(
                name="configuration_file",
                status="failed",
                message=f"Configuration loading failed: {exc}",
            )
        )

    repository_root = SCRIPT_DIRECTORY.parent.parent.parent

    configured_paths = configuration.get(
        "paths",
        {},
    )

    if not isinstance(configured_paths, dict):
        configured_paths = {}

    template_directory, template_path_check = resolve_configured_path(
        configured_paths.get("templates_directory"),
        repository_root=repository_root,
        fallback=DEFAULT_TEMPLATE_DIRECTORY,
        label="templates",
    )

    backup_directory, backup_path_check = resolve_configured_path(
        configured_paths.get("backup_directory"),
        repository_root=repository_root,
        fallback=DEFAULT_BACKUP_DIRECTORY,
        label="backup",
    )

    report_directory, report_path_check = resolve_configured_path(
        configured_paths.get("reports_directory"),
        repository_root=repository_root,
        fallback=DEFAULT_REPORT_DIRECTORY,
        label="reports",
    )

    checks.extend(
        [
            template_path_check,
            backup_path_check,
            report_path_check,
        ]
    )

    checks.extend(
        inspect_templates(
            template_directory
        )
    )

    checks.extend(
        inspect_migration_scripts(
            SCRIPT_DIRECTORY
        )
    )

    checks.append(
        inspect_directory(
            backup_directory,
            "backup_directory",
            required=False,
        )
    )

    checks.append(
        inspect_directory(
            report_directory,
            "reports_directory",
            required=False,
        )
    )

    runtime, runtime_checks = inspect_runtime()

    checks.extend(runtime_checks)

    summary = summarize_checks(checks)

    failed = summary["failed"]
    warnings = summary["warning"]

    if failed:
        overall_status = "FAILED"
        ready = False

    elif warnings:
        overall_status = "DEGRADED"
        ready = False

    else:
        overall_status = "READY"
        ready = True

    return MigrationStatusReport(
        application=APPLICATION_NAME,
        version=APPLICATION_VERSION,
        inspected_at=datetime.now(
            timezone.utc
        ).isoformat(),
        overall_status=overall_status,
        ready=ready,
        checks=checks,
        summary=summary,
        runtime=runtime,
    )


# =============================================================================
# 17. REPORT OUTPUT
# =============================================================================

def print_text_report(
    report: MigrationStatusReport,
) -> None:

    print()
    print("=" * 76)
    print("MEDORBITS GLOBAL | PYTHON MIGRATION STATUS")
    print("=" * 76)

    print(f"Application     : {report.application}")
    print(f"Version         : {report.version}")
    print(f"Inspected at    : {report.inspected_at}")
    print(f"Overall status  : {report.overall_status}")
    print(f"Ready           : {'YES' if report.ready else 'NO'}")

    print("-" * 76)

    for check in report.checks:

        print(
            f"[{check.status.upper():7}] "
            f"{check.name}: {check.message}"
        )

        if check.details:
            for key, value in check.details.items():
                print(f"          {key}: {value}")

    print("-" * 76)

    print(
        "Passed: {passed} | Warning: {warning} | "
        "Failed: {failed} | Skipped: {skipped}".format(
            **report.summary
        )
    )

    print("=" * 76)


def print_json_report(
    report: MigrationStatusReport,
) -> None:

    print(
        json.dumps(
            asdict(report),
            indent=2,
            ensure_ascii=False,
        )
    )


# =============================================================================
# 18. COMMAND-LINE INTERFACE
# =============================================================================

def build_argument_parser() -> argparse.ArgumentParser:

    parser = argparse.ArgumentParser(
        prog="migration_status.py",
        description=(
            "Read-only health inspection for MedOrbits Python migrations."
        ),
    )

    parser.add_argument(
        "--config",
        type=Path,
        default=DEFAULT_CONFIG_PATH,
        help="Migration configuration JSON path.",
    )

    parser.add_argument(
        "--format",
        choices=("text", "json"),
        default="text",
        help="Status report output format.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Return a non-zero code when warnings are present.",
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable diagnostic logging.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"%(prog)s {APPLICATION_VERSION}",
    )

    return parser


# =============================================================================
# 19. MAIN ENTRY POINT
# =============================================================================

def main(argv: list[str] | None = None) -> int:

    parser = build_argument_parser()

    arguments = parser.parse_args(argv)

    configure_logging(
        arguments.verbose
    )

    try:
        report = inspect_migration_status(
            config_path=arguments.config
        )

        if arguments.format == "json":
            print_json_report(report)
        else:
            print_text_report(report)

        if report.overall_status == "FAILED":
            return 2

        if arguments.strict and report.overall_status != "READY":
            return 2

        return 0

    except KeyboardInterrupt:
        LOGGER.error(
            "Status inspection interrupted."
        )
        return 130

    except Exception:
        LOGGER.exception(
            "Unexpected migration status inspection failure."
        )
        return 3


# =============================================================================
# 20. SCRIPT EXECUTION
# =============================================================================

if __name__ == "__main__":
    raise SystemExit(main())


# =============================================================================
# END OF FILE
# =============================================================================
