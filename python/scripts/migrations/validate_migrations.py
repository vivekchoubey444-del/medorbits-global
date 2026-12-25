#!/usr/bin/env python3
# =============================================================================
# MEDORBITS GLOBAL
# Component : Python Migration Infrastructure
# Directory : /python/scripts/migrations/
# Filename  : validate_migrations.py
# Version   : 2.0.0
# Policy    : Read-Only / Static Validation / Fail Closed
# Class     : Internal Operational Tool
# Encoding  : UTF-8
# Line Ends : LF
# =============================================================================
#
# 01. PURPOSE
#     Validate the structural and operational integrity of MedOrbits Python
#     migration scripts, templates and migration configuration.
#
# 02. VALIDATION RESPONSIBILITIES
#     - Validate migration configuration identity and structure.
#     - Validate required migration directories.
#     - Inspect migration scripts and templates.
#     - Compile Python source without executing it.
#     - Validate migration naming conventions.
#     - Inspect migration metadata.
#     - Detect unsafe filesystem objects.
#     - Detect prohibited execution and network patterns.
#     - Validate backup and rollback infrastructure.
#     - Generate machine-readable validation reports.
#
# 03. SECURITY POLICY
#     - Never execute migration scripts.
#     - Never import migration modules.
#     - Never modify migration files.
#     - Never create or delete backups.
#     - Never access network resources.
#     - Reject symbolic links.
#     - Fail closed on critical validation failures.
#
# 04. IMPLEMENTATION RESPONSIBILITY
#     Static inspection does not prove that a migration is semantically
#     correct, safe against every runtime attack, or compatible with a
#     production database. Human review remains mandatory.
#
# =============================================================================

from __future__ import annotations

import argparse
import ast
import hashlib
import json
import logging
import os
import re
import stat
import sys
import tokenize

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable


# =============================================================================
# 05. APPLICATION METADATA
# =============================================================================

APPLICATION_NAME = "medorbits-migration-validator"
APPLICATION_VERSION = "2.0.0"

MINIMUM_PYTHON_VERSION = (3, 10)

MAX_CONFIG_SIZE = 2 * 1024 * 1024
MAX_SCRIPT_SIZE = 10 * 1024 * 1024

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


# =============================================================================
# 06. VALIDATION POLICY
# =============================================================================

REQUIRED_CONFIG_SECTIONS = (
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

REQUIRED_MIGRATION_MODULES = (
    "__init__.py",
    "migration_template.py",
    "data_migration_template.py",
    "backup_before_migration.py",
    "create_migration.py",
    "migrate_data.py",
    "migration_status.py",
    "rollback.py",
)

REQUIRED_TEMPLATES = (
    "migration_template.py",
    "data_migration_template.py",
)

EXCLUDED_SCRIPT_NAMES = {
    "__init__.py",
    "validate_migrations.py",
    "migration_status.py",
    "create_migration.py",
    "backup_before_migration.py",
    "migrate_data.py",
    "rollback.py",
}

MIGRATION_FILENAME_PATTERN = re.compile(
    r"^\d{8}T\d{6}Z_[a-z][a-z0-9_]{0,63}\.py$"
)

SEMVER_PATTERN = re.compile(
    r"^\d+\.\d+\.\d+$"
)

SHA256_PATTERN = re.compile(
    r"^[a-fA-F0-9]{64}$"
)


# =============================================================================
# 07. DATA STRUCTURES
# =============================================================================

@dataclass
class ValidationIssue:
    """One validation finding."""

    code: str
    severity: str
    message: str
    path: str | None = None
    line: int | None = None
    details: dict[str, Any] = field(default_factory=dict)


@dataclass
class ValidationReport:
    """Complete migration validation report."""

    application: str
    version: str
    inspected_at: str
    overall_status: str
    valid: bool
    summary: dict[str, int]
    issues: list[ValidationIssue]
    inspected_files: list[str]
    runtime: dict[str, Any]


# =============================================================================
# 08. LOGGING
# =============================================================================

def configure_logging(verbose: bool = False) -> None:

    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.WARNING,
        format="%(asctime)s | %(levelname)s | %(message)s",
    )


# =============================================================================
# 09. ISSUE MANAGEMENT
# =============================================================================

def add_issue(
    issues: list[ValidationIssue],
    code: str,
    severity: str,
    message: str,
    path: Path | None = None,
    line: int | None = None,
    details: dict[str, Any] | None = None,
) -> None:

    issues.append(
        ValidationIssue(
            code=code,
            severity=severity,
            message=message,
            path=str(path) if path else None,
            line=line,
            details=details or {},
        )
    )


def summarize_issues(
    issues: Iterable[ValidationIssue],
) -> dict[str, int]:

    summary = {
        "error": 0,
        "warning": 0,
        "info": 0,
    }

    for issue in issues:
        if issue.severity in summary:
            summary[issue.severity] += 1

    return summary


# =============================================================================
# 10. FILESYSTEM SECURITY
# =============================================================================

def check_path_components(
    path: Path,
) -> tuple[bool, str]:

    absolute = Path(os.path.abspath(path))

    current = Path(absolute.anchor)

    for component in absolute.parts[1:]:
        current = current / component

        try:
            metadata = current.lstat()

        except FileNotFoundError:
            return False, f"Missing path component: {current}"

        except OSError as exc:
            return False, f"Cannot inspect path component: {exc}"

        if stat.S_ISLNK(metadata.st_mode):
            return False, f"Symbolic link detected: {current}"

    return True, "Path components are valid."


def validate_regular_file(
    path: Path,
    issues: list[ValidationIssue],
    *,
    required: bool = True,
    maximum_size: int = MAX_SCRIPT_SIZE,
) -> bool:

    safe, message = check_path_components(path)

    if not safe:
        add_issue(
            issues,
            "FILESYSTEM_PATH_UNSAFE",
            "error",
            message,
            path,
        )
        return False

    try:
        metadata = path.lstat()

    except FileNotFoundError:
        if required:
            add_issue(
                issues,
                "FILE_MISSING",
                "error",
                "Required file does not exist.",
                path,
            )
        return False

    except OSError as exc:
        add_issue(
            issues,
            "FILE_INSPECTION_FAILED",
            "error",
            str(exc),
            path,
        )
        return False

    if not stat.S_ISREG(metadata.st_mode):
        add_issue(
            issues,
            "FILE_TYPE_INVALID",
            "error",
            "Expected a regular file.",
            path,
        )
        return False

    if metadata.st_size > maximum_size:
        add_issue(
            issues,
            "FILE_SIZE_EXCEEDED",
            "error",
            f"File exceeds {maximum_size} bytes.",
            path,
        )
        return False

    if not os.access(path, os.R_OK):
        add_issue(
            issues,
            "FILE_NOT_READABLE",
            "error",
            "File is not readable.",
            path,
        )
        return False

    return True


def validate_directory(
    path: Path,
    issues: list[ValidationIssue],
    *,
    required: bool = True,
) -> bool:

    safe, message = check_path_components(path)

    if not safe:
        add_issue(
            issues,
            "DIRECTORY_PATH_UNSAFE",
            "error" if required else "warning",
            message,
            path,
        )
        return False

    try:
        metadata = path.lstat()

    except FileNotFoundError:
        add_issue(
            issues,
            "DIRECTORY_MISSING",
            "error" if required else "warning",
            "Required directory is missing."
            if required
            else "Optional directory is missing.",
            path,
        )
        return False

    except OSError as exc:
        add_issue(
            issues,
            "DIRECTORY_INSPECTION_FAILED",
            "error",
            str(exc),
            path,
        )
        return False

    if not stat.S_ISDIR(metadata.st_mode):
        add_issue(
            issues,
            "DIRECTORY_TYPE_INVALID",
            "error",
            "Expected a directory.",
            path,
        )
        return False

    if not os.access(path, os.R_OK | os.X_OK):
        add_issue(
            issues,
            "DIRECTORY_NOT_ACCESSIBLE",
            "error",
            "Directory cannot be read or traversed.",
            path,
        )
        return False

    return True


# =============================================================================
# 11. CHECKSUM UTILITIES
# =============================================================================

def calculate_sha256(path: Path) -> str:

    digest = hashlib.sha256()

    with path.open("rb") as stream:
        while True:
            chunk = stream.read(1024 * 1024)

            if not chunk:
                break

            digest.update(chunk)

    return digest.hexdigest()


# =============================================================================
# 12. STRICT JSON CONFIGURATION
# =============================================================================

def reject_duplicate_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:

    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(
                f"Duplicate JSON key: {key}"
            )

        result[key] = value

    return result


def reject_nonstandard_constant(value: str) -> None:

    raise ValueError(
        f"Non-standard JSON value: {value}"
    )


def load_json_configuration(
    config_path: Path,
    issues: list[ValidationIssue],
) -> dict[str, Any] | None:

    if not validate_regular_file(
        config_path,
        issues,
        maximum_size=MAX_CONFIG_SIZE,
    ):
        return None

    try:
        with config_path.open(
            "r",
            encoding="utf-8",
        ) as stream:

            configuration = json.load(
                stream,
                object_pairs_hook=reject_duplicate_keys,
                parse_constant=reject_nonstandard_constant,
            )

    except (
        UnicodeDecodeError,
        json.JSONDecodeError,
        ValueError,
        OSError,
    ) as exc:

        add_issue(
            issues,
            "CONFIG_JSON_INVALID",
            "error",
            f"Configuration cannot be parsed: {exc}",
            config_path,
        )
        return None

    if not isinstance(configuration, dict):
        add_issue(
            issues,
            "CONFIG_ROOT_INVALID",
            "error",
            "Configuration root must be a JSON object.",
            config_path,
        )
        return None

    add_issue(
        issues,
        "CONFIG_LOADED",
        "info",
        "Migration configuration loaded.",
        config_path,
    )

    return configuration


# =============================================================================
# 13. CONFIGURATION VALIDATION
# =============================================================================

def validate_configuration(
    configuration: dict[str, Any],
    config_path: Path,
    issues: list[ValidationIssue],
) -> None:

    if configuration.get("config_name") != (
        "medorbits-python-migration-config"
    ):
        add_issue(
            issues,
            "CONFIG_IDENTITY_INVALID",
            "error",
            "Unexpected migration configuration identity.",
            config_path,
        )

    version = configuration.get("config_version")

    if not isinstance(version, str) or not SEMVER_PATTERN.fullmatch(version):
        add_issue(
            issues,
            "CONFIG_VERSION_INVALID",
            "error",
            "Configuration version must follow semantic versioning.",
            config_path,
        )

    for section in REQUIRED_CONFIG_SECTIONS:
        if not isinstance(configuration.get(section), dict):
            add_issue(
                issues,
                "CONFIG_SECTION_MISSING",
                "error",
                f"Missing or invalid configuration section: {section}",
                config_path,
            )

    execution = configuration.get("execution", {})

    if isinstance(execution, dict):

        required_true = (
            "require_explicit_apply",
            "require_confirmation_for_overwrite",
            "require_confirmation_for_rollback",
            "fail_on_validation_error",
        )

        for setting in required_true:
            if execution.get(setting) is not True:
                add_issue(
                    issues,
                    "EXECUTION_POLICY_INVALID",
                    "error",
                    f"Required execution policy is disabled: {setting}",
                    config_path,
                )

        if execution.get("default_mode") != "dry_run":
            add_issue(
                issues,
                "DRY_RUN_POLICY_INVALID",
                "error",
                "Migration default mode must be dry_run.",
                config_path,
            )

        if execution.get("allow_source_modification") is not False:
            add_issue(
                issues,
                "SOURCE_IMMUTABILITY_INVALID",
                "error",
                "Source modification must be disabled.",
                config_path,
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

            if security.get(setting) is not True:
                add_issue(
                    issues,
                    "SECURITY_POLICY_INVALID",
                    "error",
                    f"Required security setting is disabled: {setting}",
                    config_path,
                )

    backup = configuration.get("backup", {})

    if isinstance(backup, dict):

        if backup.get("required_before_overwrite") is not True:
            add_issue(
                issues,
                "BACKUP_POLICY_INVALID",
                "error",
                "Backup before overwrite must be required.",
                config_path,
            )

        if backup.get("checksum_verification") is not True:
            add_issue(
                issues,
                "BACKUP_CHECKSUM_POLICY_INVALID",
                "error",
                "Backup checksum verification must be enabled.",
                config_path,
            )

    rollback = configuration.get("rollback", {})

    if isinstance(rollback, dict):

        if rollback.get("require_explicit_authorization") is not True:
            add_issue(
                issues,
                "ROLLBACK_AUTHORIZATION_INVALID",
                "error",
                "Rollback must require explicit authorization.",
                config_path,
            )

        if rollback.get("allow_automatic_rollback") is not False:
            add_issue(
                issues,
                "AUTOMATIC_ROLLBACK_INVALID",
                "error",
                "Automatic rollback must be disabled.",
                config_path,
            )

    isolation = configuration.get(
        "python_project_isolation",
        {},
    )

    if isinstance(isolation, dict):

        expected_settings = {
            "independent_project": True,
            "access_to_local_agent_runtime": False,
            "access_to_local_agent_configuration": False,
            "access_to_local_agent_secrets": False,
            "automatic_discovery_of_local_agent_files": False,
            "automatic_execution_of_local_agent_code": False,
            "automatic_modification_of_local_agent_files": False,
            "shared_runtime_state": False,
        }

        for setting, expected in expected_settings.items():

            if isolation.get(setting) is not expected:
                add_issue(
                    issues,
                    "PROJECT_ISOLATION_INVALID",
                    "error",
                    f"Project isolation violation: {setting}",
                    config_path,
                )


# =============================================================================
# 14. CONFIGURED PATH VALIDATION
# =============================================================================

def resolve_project_path(
    raw_path: Any,
    repository_root: Path,
    fallback: Path,
    label: str,
    issues: list[ValidationIssue],
) -> Path:

    if raw_path is None:
        add_issue(
            issues,
            "CONFIGURED_PATH_DEFAULTED",
            "warning",
            f"{label} is not configured; default path is being used.",
            fallback,
        )
        return fallback

    if not isinstance(raw_path, str) or not raw_path.strip():
        add_issue(
            issues,
            "CONFIGURED_PATH_INVALID",
            "error",
            f"{label} must be a non-empty string.",
        )
        return fallback

    candidate = Path(raw_path)

    if candidate.is_absolute():
        resolved = Path(os.path.abspath(candidate))
    else:
        resolved = Path(
            os.path.abspath(repository_root / candidate)
        )

    try:
        resolved.relative_to(repository_root)

    except ValueError:
        add_issue(
            issues,
            "PATH_OUTSIDE_PROJECT",
            "error",
            f"{label} escapes the migration project root.",
            resolved,
        )
        return fallback

    return resolved


# =============================================================================
# 15. PYTHON SOURCE VALIDATION
# =============================================================================

def read_python_source(
    path: Path,
    issues: list[ValidationIssue],
) -> str | None:

    if not validate_regular_file(
        path,
        issues,
        maximum_size=MAX_SCRIPT_SIZE,
    ):
        return None

    try:
        with tokenize.open(path) as stream:
            return stream.read()

    except (
        UnicodeDecodeError,
        SyntaxError,
        OSError,
    ) as exc:

        add_issue(
            issues,
            "PYTHON_SOURCE_READ_FAILED",
            "error",
            str(exc),
            path,
        )

        return None


def validate_python_syntax(
    path: Path,
    source: str,
    issues: list[ValidationIssue],
) -> ast.Module | None:

    try:
        tree = ast.parse(
            source,
            filename=str(path),
            mode="exec",
            type_comments=True,
        )

        compile(
            tree,
            filename=str(path),
            mode="exec",
            dont_inherit=True,
            optimize=0,
        )

        add_issue(
            issues,
            "PYTHON_SYNTAX_VALID",
            "info",
            "Python syntax compilation succeeded without execution.",
            path,
        )

        return tree

    except SyntaxError as exc:

        add_issue(
            issues,
            "PYTHON_SYNTAX_INVALID",
            "error",
            exc.msg,
            path,
            line=exc.lineno,
            details={
                "offset": exc.offset,
                "text": exc.text,
            },
        )

        return None


# =============================================================================
# 16. MIGRATION METADATA VALIDATION
# =============================================================================

def extract_assignment(
    tree: ast.Module,
    variable_name: str,
) -> Any:

    for node in tree.body:

        if isinstance(node, ast.Assign):
            targets = node.targets

        elif isinstance(node, ast.AnnAssign):
            targets = [node.target]

        else:
            continue

        for target in targets:
            if (
                isinstance(target, ast.Name)
                and target.id == variable_name
            ):
                try:
                    return ast.literal_eval(node.value)
                except (ValueError, TypeError):
                    return None

    return None


def validate_migration_metadata(
    path: Path,
    tree: ast.Module,
    issues: list[ValidationIssue],
) -> None:

    filename = path.name

    if filename in EXCLUDED_SCRIPT_NAMES:
        return

    migration_id = extract_assignment(
        tree,
        "MIGRATION_ID",
    )

    migration_version = extract_assignment(
        tree,
        "MIGRATION_VERSION",
    )

    if migration_id is None:
        add_issue(
            issues,
            "MIGRATION_ID_MISSING",
            "warning",
            "Migration script does not declare MIGRATION_ID.",
            path,
        )

    elif not isinstance(migration_id, str) or not migration_id.strip():
        add_issue(
            issues,
            "MIGRATION_ID_INVALID",
            "error",
            "MIGRATION_ID must be a non-empty string.",
            path,
        )

    if migration_version is None:
        add_issue(
            issues,
            "MIGRATION_VERSION_MISSING",
            "warning",
            "Migration script does not declare MIGRATION_VERSION.",
            path,
        )

    elif (
        not isinstance(migration_version, str)
        or not SEMVER_PATTERN.fullmatch(migration_version)
    ):
        add_issue(
            issues,
            "MIGRATION_VERSION_INVALID",
            "error",
            "MIGRATION_VERSION must follow semantic versioning.",
            path,
        )


# =============================================================================
# 17. STATIC SECURITY ANALYSIS
# =============================================================================

DANGEROUS_CALLS = {
    "eval",
    "exec",
    "compile",
    "__import__",
}

DANGEROUS_IMPORTS = {
    "socket",
    "http",
    "urllib",
    "requests",
    "ftplib",
    "telnetlib",
    "subprocess",
    "multiprocessing",
}

DANGEROUS_FUNCTIONS = {
    "system",
    "popen",
    "spawn",
    "spawnl",
    "spawnle",
    "spawnlp",
    "spawnlpe",
    "spawnv",
    "spawnve",
    "spawnvp",
    "spawnvpe",
}


def get_call_name(node: ast.Call) -> str | None:

    function = node.func

    if isinstance(function, ast.Name):
        return function.id

    if isinstance(function, ast.Attribute):
        return function.attr

    return None


def validate_static_security(
    path: Path,
    tree: ast.Module,
    issues: list[ValidationIssue],
) -> None:

    for node in ast.walk(tree):

        if isinstance(node, ast.Import):

            for alias in node.names:
                root_name = alias.name.split(".")[0]

                if root_name in DANGEROUS_IMPORTS:
                    add_issue(
                        issues,
                        "PROHIBITED_IMPORT",
                        "error",
                        f"Potentially prohibited import detected: {alias.name}",
                        path,
                        line=node.lineno,
                    )

        elif isinstance(node, ast.ImportFrom):

            module = node.module or ""
            root_name = module.split(".")[0]

            if root_name in DANGEROUS_IMPORTS:
                add_issue(
                    issues,
                    "PROHIBITED_IMPORT",
                    "error",
                    f"Potentially prohibited import detected: {module}",
                    path,
                    line=node.lineno,
                )

        elif isinstance(node, ast.Call):

            call_name = get_call_name(node)

            if call_name in DANGEROUS_CALLS:
                add_issue(
                    issues,
                    "DYNAMIC_EXECUTION_PATTERN",
                    "error",
                    f"Dynamic execution pattern detected: {call_name}",
                    path,
                    line=node.lineno,
                )

            if call_name in DANGEROUS_FUNCTIONS:
                add_issue(
                    issues,
                    "PROCESS_EXECUTION_PATTERN",
                    "error",
                    f"Process execution pattern detected: {call_name}",
                    path,
                    line=node.lineno,
                )

            if isinstance(node.func, ast.Attribute):
                if node.func.attr in {
                    "urlopen",
                    "urlretrieve",
                    "connect",
                    "connect_ex",
                }:
                    add_issue(
                        issues,
                        "NETWORK_OPERATION_PATTERN",
                        "error",
                        f"Potential network operation detected: "
                        f"{node.func.attr}",
                        path,
                        line=node.lineno,
                    )


# =============================================================================
# 18. SCRIPT HEADER VALIDATION
# =============================================================================

def validate_script_header(
    path: Path,
    source: str,
    issues: list[ValidationIssue],
) -> None:

    lines = source.splitlines()

    if not lines:
        add_issue(
            issues,
            "EMPTY_SCRIPT",
            "error",
            "Python script is empty.",
            path,
        )
        return

    if not lines[0].startswith("#!"):
        add_issue(
            issues,
            "SHEBANG_MISSING",
            "warning",
            "Python script does not contain a shebang.",
            path,
            line=1,
        )

    if "MEDORBITS GLOBAL" not in source[:3000]:
        add_issue(
            issues,
            "PROJECT_HEADER_MISSING",
            "warning",
            "MedOrbits project header was not detected.",
            path,
        )

    if "END OF FILE" not in source[-1500:]:
        add_issue(
            issues,
            "EOF_MARKER_MISSING",
            "warning",
            "End-of-file marker was not detected.",
            path,
        )


# =============================================================================
# 19. SCRIPT NAMING VALIDATION
# =============================================================================

def validate_migration_filename(
    path: Path,
    issues: list[ValidationIssue],
) -> None:

    if path.name in EXCLUDED_SCRIPT_NAMES:
        return

    if not MIGRATION_FILENAME_PATTERN.fullmatch(path.name):
        add_issue(
            issues,
            "MIGRATION_FILENAME_INVALID",
            "warning",
            (
                "Generated migration filename does not follow "
                "YYYYMMDDTHHMMSSZ_name.py convention."
            ),
            path,
        )


# =============================================================================
# 20. SINGLE SCRIPT VALIDATION
# =============================================================================

def validate_python_file(
    path: Path,
    issues: list[ValidationIssue],
    *,
    migration_script: bool = False,
) -> None:

    source = read_python_source(
        path,
        issues,
    )

    if source is None:
        return

    validate_script_header(
        path,
        source,
        issues,
    )

    tree = validate_python_syntax(
        path,
        source,
        issues,
    )

    if tree is None:
        return

    validate_static_security(
        path,
        tree,
        issues,
    )

    if migration_script:
        validate_migration_filename(
            path,
            issues,
        )

        validate_migration_metadata(
            path,
            tree,
            issues,
        )


# =============================================================================
# 21. MIGRATION INVENTORY
# =============================================================================

def inspect_migration_inventory(
    migration_directory: Path,
    issues: list[ValidationIssue],
) -> list[Path]:

    if not validate_directory(
        migration_directory,
        issues,
    ):
        return []

    scripts: list[Path] = []

    try:
        entries = sorted(
            migration_directory.iterdir(),
            key=lambda item: item.name,
        )

    except OSError as exc:
        add_issue(
            issues,
            "MIGRATION_INVENTORY_FAILED",
            "error",
            str(exc),
            migration_directory,
        )
        return []

    for entry in entries:

        try:
            metadata = entry.lstat()

        except OSError as exc:
            add_issue(
                issues,
                "MIGRATION_ENTRY_UNREADABLE",
                "error",
                str(exc),
                entry,
            )
            continue

        if stat.S_ISLNK(metadata.st_mode):
            add_issue(
                issues,
                "MIGRATION_SYMLINK_FOUND",
                "error",
                "Symbolic link found in migration directory.",
                entry,
            )
            continue

        if entry.suffix == ".py" and stat.S_ISREG(metadata.st_mode):
            scripts.append(entry)

    return scripts


# =============================================================================
# 22. REQUIRED INFRASTRUCTURE VALIDATION
# =============================================================================

def validate_required_modules(
    migration_directory: Path,
    issues: list[ValidationIssue],
) -> None:

    for filename in REQUIRED_MIGRATION_MODULES:

        path = migration_directory / filename

        if not validate_regular_file(
            path,
            issues,
        ):
            continue

        add_issue(
            issues,
            "REQUIRED_MODULE_PRESENT",
            "info",
            f"Required migration module found: {filename}",
            path,
        )


def validate_templates(
    template_directory: Path,
    issues: list[ValidationIssue],
) -> None:

    if not validate_directory(
        template_directory,
        issues,
    ):
        return

    for filename in REQUIRED_TEMPLATES:

        template_path = template_directory / filename

        if not validate_regular_file(
            template_path,
            issues,
        ):
            continue

        validate_python_file(
            template_path,
            issues,
            migration_script=False,
        )


# =============================================================================
# 23. BACKUP AND REPORT DIRECTORY VALIDATION
# =============================================================================

def validate_support_directories(
    backup_directory: Path,
    report_directory: Path,
    issues: list[ValidationIssue],
) -> None:

    validate_directory(
        backup_directory,
        issues,
        required=False,
    )

    validate_directory(
        report_directory,
        issues,
        required=False,
    )


# =============================================================================
# 24. RUNTIME VALIDATION
# =============================================================================

def validate_runtime(
    issues: list[ValidationIssue],
) -> dict[str, Any]:

    runtime = {
        "python_version": platform_version(),
        "implementation": sys.implementation.name,
        "minimum_version": "3.10",
        "compatible": sys.version_info >= MINIMUM_PYTHON_VERSION,
    }

    if not runtime["compatible"]:
        add_issue(
            issues,
            "PYTHON_VERSION_UNSUPPORTED",
            "error",
            "Python 3.10 or newer is required.",
        )
    else:
        add_issue(
            issues,
            "PYTHON_VERSION_SUPPORTED",
            "info",
            f"Python runtime supported: {runtime['python_version']}",
        )

    return runtime


def platform_version() -> str:
    return ".".join(
        map(str, sys.version_info[:3])
    )


# =============================================================================
# 25. VALIDATION ORCHESTRATION
# =============================================================================

def validate_migrations(
    config_path: Path = DEFAULT_CONFIG_PATH,
) -> ValidationReport:

    issues: list[ValidationIssue] = []

    inspected_files: list[str] = []

    config_path = config_path.absolute()

    configuration = load_json_configuration(
        config_path,
        issues,
    )

    if configuration is not None:
        validate_configuration(
            configuration,
            config_path,
            issues,
        )

    repository_root = SCRIPT_DIRECTORY.parent.parent.parent

    paths = (
        configuration.get("paths", {})
        if isinstance(configuration, dict)
        else {}
    )

    if not isinstance(paths, dict):
        paths = {}

    template_directory = resolve_project_path(
        paths.get("templates_directory"),
        repository_root,
        DEFAULT_TEMPLATE_DIRECTORY,
        "templates_directory",
        issues,
    )

    backup_directory = resolve_project_path(
        paths.get("backup_directory"),
        repository_root,
        DEFAULT_BACKUP_DIRECTORY,
        "backup_directory",
        issues,
    )

    report_directory = resolve_project_path(
        paths.get("reports_directory"),
        repository_root,
        DEFAULT_REPORT_DIRECTORY,
        "reports_directory",
        issues,
    )

    validate_required_modules(
        SCRIPT_DIRECTORY,
        issues,
    )

    validate_templates(
        template_directory,
        issues,
    )

    validate_support_directories(
        backup_directory,
        report_directory,
        issues,
    )

    migration_scripts = inspect_migration_inventory(
        SCRIPT_DIRECTORY,
        issues,
    )

    for script in migration_scripts:

        if script.name in EXCLUDED_SCRIPT_NAMES:
            continue

        validate_python_file(
            script,
            issues,
            migration_script=True,
        )

        inspected_files.append(
            str(script)
        )

    for template in REQUIRED_TEMPLATES:
        inspected_files.append(
            str(template_directory / template)
        )

    inspected_files.append(
        str(config_path)
    )

    runtime = validate_runtime(
        issues
    )

    summary = summarize_issues(
        issues
    )

    if summary["error"]:
        overall_status = "FAILED"
        valid = False

    elif summary["warning"]:
        overall_status = "WARNING"
        valid = False

    else:
        overall_status = "VALID"
        valid = True

    return ValidationReport(
        application=APPLICATION_NAME,
        version=APPLICATION_VERSION,
        inspected_at=datetime.now(
            timezone.utc
        ).isoformat(),
        overall_status=overall_status,
        valid=valid,
        summary=summary,
        issues=issues,
        inspected_files=inspected_files,
        runtime=runtime,
    )


# =============================================================================
# 26. REPORT OUTPUT
# =============================================================================

def print_text_report(
    report: ValidationReport,
) -> None:

    print()
    print("=" * 78)
    print("MEDORBITS GLOBAL | MIGRATION VALIDATION REPORT")
    print("=" * 78)

    print(f"Application     : {report.application}")
    print(f"Version         : {report.version}")
    print(f"Inspected at    : {report.inspected_at}")
    print(f"Overall status  : {report.overall_status}")
    print(f"Valid           : {'YES' if report.valid else 'NO'}")

    print("-" * 78)

    for issue in report.issues:

        location = ""

        if issue.path:
            location += f" | {issue.path}"

        if issue.line:
            location += f" | line {issue.line}"

        print(
            f"[{issue.severity.upper():7}] "
            f"{issue.code}: {issue.message}{location}"
        )

    print("-" * 78)

    print(
        "Errors: {error} | Warnings: {warning} | "
        "Info: {info}".format(**report.summary)
    )

    print(f"Inspected files: {len(report.inspected_files)}")

    print("=" * 78)


def print_json_report(
    report: ValidationReport,
) -> None:

    print(
        json.dumps(
            asdict(report),
            indent=2,
            ensure_ascii=False,
        )
    )


# =============================================================================
# 27. COMMAND-LINE INTERFACE
# =============================================================================

def build_argument_parser() -> argparse.ArgumentParser:

    parser = argparse.ArgumentParser(
        prog="validate_migrations.py",
        description=(
            "Read-only static validation of MedOrbits migration infrastructure."
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        "--config",
        type=Path,
        default=DEFAULT_CONFIG_PATH,
        help="Migration configuration JSON file.",
    )

    parser.add_argument(
        "--format",
        choices=("text", "json"),
        default="text",
        help="Validation report format.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Return a failure code when warnings are detected.",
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
# 28. MAIN ENTRY POINT
# =============================================================================

def main(argv: list[str] | None = None) -> int:

    parser = build_argument_parser()

    arguments = parser.parse_args(argv)

    configure_logging(
        arguments.verbose
    )

    try:

        report = validate_migrations(
            config_path=arguments.config
        )

        if arguments.format == "json":
            print_json_report(report)
        else:
            print_text_report(report)

        if report.summary["error"] > 0:
            return 2

        if arguments.strict and report.summary["warning"] > 0:
            return 2

        return 0

    except KeyboardInterrupt:
        LOGGER.error(
            "Migration validation interrupted."
        )
        return 130

    except Exception:
        LOGGER.exception(
            "Unexpected migration validation failure."
        )
        return 3


# =============================================================================
# 29. SCRIPT EXECUTION
# =============================================================================

if __name__ == "__main__":
    raise SystemExit(main())


# =============================================================================
# END OF FILE
# =============================================================================
