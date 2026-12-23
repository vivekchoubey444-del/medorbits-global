#!/usr/bin/env python3
#
# =============================================================================
# MEDORBITS GLOBAL
# GITHUB ACTIONS PERMISSION VALIDATOR
# =============================================================================
#
# File           : .github/scripts/validate-permissions.py
# Version        : 4.0.0
# Policy         : MO-GITHUB-PERMISSIONS-001
# Status         : ACTIVE
# Classification : CI/CD Security / Least Privilege / Repository Integrity
#
# PURPOSE
#   Audit GitHub Actions workflow permissions and identify excessive,
#   missing, invalid, or potentially risky permission configurations.
#
# REQUIREMENTS
#   Python >= 3.10
#   PyYAML >= 6.0
#
# VALIDATION
#   - Workflow-level and job-level permissions.
#   - Explicit least-privilege permission declarations.
#   - read-all and write-all shortcuts.
#   - Invalid permission names and levels.
#   - Missing and null permission declarations.
#   - Pull-request write-access combinations.
#   - Privileged trigger combinations.
#   - Reusable workflow permission overrides.
#   - Job-level permission replacement behavior.
#   - Duplicate YAML mapping keys.
#   - YAML parsing and workflow structure.
#   - Workflow file size and filesystem boundaries.
#   - Symbolic-link rejection throughout workflow paths.
#
# REPORTING
#   - Human-readable findings.
#   - Structured JSON reports.
#   - GitHub Actions annotations.
#   - Strict mode.
#   - Deterministic workflow discovery.
#
# SECURITY
#   - Uses PyYAML SafeLoader.
#   - Does not execute workflow contents.
#   - Does not import application modules.
#   - Does not modify workflow files.
#   - Does not install dependencies.
#   - Does not follow workflow-directory symbolic links.
#
# EXIT CODES
#   0 = Validation passed.
#   1 = Permission or workflow issues found.
#   2 = Configuration or execution error.
#
# =============================================================================

from __future__ import annotations

import argparse
import json
import logging
import os
import re
import stat
import sys

from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

try:
    import yaml
except ImportError:
    print(
        "ERROR: PyYAML is required. Install it using: "
        "python -m pip install 'PyYAML>=6.0'",
        file=sys.stderr,
    )
    raise SystemExit(2)


# =============================================================================
# 01. CONSTANTS
# =============================================================================

LOGGER = logging.getLogger("medorbits.permissions")

PROJECT_NAME = "MedOrbits"

VERSION = "4.0.0"

POLICY = "MO-GITHUB-PERMISSIONS-001"

WORKFLOW_DIRECTORY = Path(".github/workflows")

MAX_WORKFLOW_SIZE = 2 * 1024 * 1024

MAX_TOTAL_WORKFLOW_SIZE = 50 * 1024 * 1024

MAX_WORKFLOW_COUNT = 2_000

VALID_PERMISSION_LEVELS = frozenset({
    "read",
    "write",
    "none",
})

VALID_PERMISSION_NAMES = frozenset({
    "actions",
    "attestations",
    "checks",
    "contents",
    "deployments",
    "discussions",
    "id-token",
    "issues",
    "models",
    "packages",
    "pages",
    "pull-requests",
    "repository-projects",
    "security-events",
    "statuses",
})

PULL_REQUEST_TRIGGERS = frozenset({
    "pull_request",
    "pull_request_target",
    "pull_request_review",
    "pull_request_review_comment",
    "issue_comment",
})

PRIVILEGED_TRIGGERS = frozenset({
    "pull_request_target",
    "workflow_run",
})

IGNORED_DIRECTORY_NAMES = frozenset({
    ".git",
    ".venv",
    "venv",
    "node_modules",
    "__pycache__",
})

WORKFLOW_EXTENSIONS = frozenset({
    ".yml",
    ".yaml",
})

JOB_ID_PATTERN = re.compile(
    r"^[A-Za-z_][A-Za-z0-9_-]*$"
)

EXIT_SUCCESS = 0

EXIT_VALIDATION_FAILURE = 1

EXIT_CONFIGURATION_ERROR = 2


# =============================================================================
# 02. FINDING MODEL
# =============================================================================

@dataclass(frozen=True, slots=True)
class Finding:
    """A structured workflow permission validation finding."""

    severity: str
    code: str
    file: str
    message: str
    job: str | None = None
    line: int | None = None

    def to_dict(self) -> dict[str, Any]:
        """Return a JSON-compatible representation."""

        return asdict(self)


# =============================================================================
# 03. SAFE YAML LOADER
# =============================================================================

class DuplicateKeyLoader(yaml.SafeLoader):
    """
    Safe YAML loader with duplicate-key rejection.

    The resolver is isolated from the global SafeLoader resolver table.
    YAML 1.1 boolean handling is adjusted so GitHub Actions' "on" key
    remains a string while true and false remain booleans.
    """


DuplicateKeyLoader.yaml_implicit_resolvers = {
    key: list(resolvers)
    for key, resolvers
    in yaml.SafeLoader.yaml_implicit_resolvers.items()
}

# Remove YAML 1.1 boolean resolution from the isolated loader.
for initial, resolvers in list(
    DuplicateKeyLoader.yaml_implicit_resolvers.items()
):
    DuplicateKeyLoader.yaml_implicit_resolvers[initial] = [
        (tag, pattern)
        for tag, pattern in resolvers
        if tag != "tag:yaml.org,2002:bool"
    ]

# Restore YAML 1.2-style true/false boolean resolution.
DuplicateKeyLoader.add_implicit_resolver(
    "tag:yaml.org,2002:bool",
    re.compile(r"^(?:true|false)$", re.IGNORECASE),
    list("tTfF"),
)


def construct_unique_mapping(
    loader: DuplicateKeyLoader,
    node: yaml.MappingNode,
    deep: bool = False,
) -> dict[Any, Any]:
    """Construct a YAML mapping and reject duplicate or unhashable keys."""

    result: dict[Any, Any] = {}

    for key_node, value_node in node.value:
        key = loader.construct_object(
            key_node,
            deep=deep,
        )

        try:
            duplicate = key in result

        except TypeError as exc:
            raise yaml.constructor.ConstructorError(
                "while constructing a mapping",
                node.start_mark,
                "unhashable mapping key",
                key_node.start_mark,
            ) from exc

        if duplicate:
            raise yaml.constructor.ConstructorError(
                "while constructing a mapping",
                node.start_mark,
                f"duplicate key {key!r}",
                key_node.start_mark,
            )

        result[key] = loader.construct_object(
            value_node,
            deep=deep,
        )

    return result


DuplicateKeyLoader.add_constructor(
    yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG,
    construct_unique_mapping,
)


# =============================================================================
# 04. UTILITY FUNCTIONS
# =============================================================================

def clean_message(value: Any) -> str:
    """Remove control characters that could corrupt terminal annotations."""

    return (
        str(value)
        .replace("\x00", "")
        .replace("\r", "")
        .strip()
    )


def is_path_inside(
    candidate: Path,
    root: Path,
) -> bool:
    """Check whether a resolved candidate is inside the repository."""

    try:
        candidate.resolve(strict=False).relative_to(
            root.resolve(strict=True)
        )
        return True

    except (
        ValueError,
        OSError,
        RuntimeError,
    ):
        return False


def is_relative_path_safe(value: str) -> bool:
    """Reject absolute, empty and traversing Git-relative paths."""

    if (
        not isinstance(value, str)
        or not value
        or "\x00" in value
        or "\\" in value
        or value.startswith("/")
    ):
        return False

    components = value.split("/")

    return not any(
        component in ("", ".", "..")
        for component in components
    )


def safe_repository_relative_path(
    file: Path,
    root: Path,
) -> str:
    """Return a safe repository-relative display path."""

    try:
        return file.relative_to(root).as_posix()

    except ValueError:
        return file.as_posix()


# =============================================================================
# 05. PERMISSION VALIDATOR
# =============================================================================

class PermissionValidator:
    """Audit GitHub Actions workflow permission declarations."""

    def __init__(
        self,
        root: Path,
        strict: bool = False,
    ) -> None:
        self.root = root.resolve(strict=True)

        if not self.root.is_dir():
            raise ValueError(
                "Repository root must be a directory."
            )

        self.workflow_root = (
            self.root / WORKFLOW_DIRECTORY
        )

        self.strict = strict

        self.findings: list[Finding] = []

        self.checked_workflows = 0

        self.total_workflow_bytes = 0

    # -------------------------------------------------------------------------
    # 05.01. Findings
    # -------------------------------------------------------------------------

    def add_finding(
        self,
        severity: str,
        code: str,
        file: Path,
        message: str,
        job: str | None = None,
        line: int | None = None,
    ) -> None:
        """Append a structured finding."""

        if severity not in {
            "error",
            "warning",
            "notice",
        }:
            severity = "error"

        relative_path = safe_repository_relative_path(
            file,
            self.root,
        )

        self.findings.append(
            Finding(
                severity=severity,
                code=code,
                file=relative_path,
                message=clean_message(message),
                job=job,
                line=line,
            )
        )

    # -------------------------------------------------------------------------
    # 05.02. Filesystem inspection
    # -------------------------------------------------------------------------

    def inspect_path_components(
        self,
        file: Path,
    ) -> None:
        """
        Reject symbolic links in every component below the repository root.

        The final file must be a regular file.
        Parent components must be directories.
        """

        try:
            relative = file.relative_to(self.root)

        except ValueError as exc:
            raise ValueError(
                "Workflow path is outside the repository."
            ) from exc

        if not relative.parts:
            raise ValueError(
                "Workflow path does not identify a file."
            )

        current = self.root

        for index, component in enumerate(relative.parts):
            current = current / component

            information = current.lstat()

            if stat.S_ISLNK(information.st_mode):
                raise ValueError(
                    "Symbolic links are not accepted in workflow paths."
                )

            is_last = index == len(relative.parts) - 1

            if is_last:
                if not stat.S_ISREG(information.st_mode):
                    raise ValueError(
                        "Workflow source is not a regular file."
                    )

            elif not stat.S_ISDIR(information.st_mode):
                raise ValueError(
                    "Workflow parent component is not a directory."
                )

        if not is_path_inside(file, self.root):
            raise ValueError(
                "Workflow path resolves outside the repository."
            )

    # -------------------------------------------------------------------------
    # 05.03. Workflow discovery
    # -------------------------------------------------------------------------

    def discover_workflows(self) -> list[Path]:
        """Discover workflow YAML files without following symlinks."""

        if not self.workflow_root.exists():
            self.add_finding(
                "error",
                "WORKFLOW_DIRECTORY_MISSING",
                self.workflow_root,
                "The .github/workflows directory does not exist.",
            )
            return []

        try:
            self.inspect_path_components(
                self.workflow_root
            )

        except (OSError, ValueError, RuntimeError) as exc:
            self.add_finding(
                "error",
                "WORKFLOW_DIRECTORY_INVALID",
                self.workflow_root,
                str(exc),
            )
            return []

        workflows: list[Path] = []

        try:
            for current_root, directories, filenames in os.walk(
                self.workflow_root,
                topdown=True,
                followlinks=False,
            ):
                current_directory = Path(current_root)

                retained_directories: list[str] = []

                for directory_name in sorted(directories):
                    directory_path = (
                        current_directory / directory_name
                    )

                    if directory_name in IGNORED_DIRECTORY_NAMES:
                        continue

                    try:
                        information = directory_path.lstat()

                    except OSError as exc:
                        self.add_finding(
                            "error",
                            "WORKFLOW_DIRECTORY_READ_ERROR",
                            directory_path,
                            str(exc),
                        )
                        continue

                    if stat.S_ISLNK(information.st_mode):
                        self.add_finding(
                            "error",
                            "WORKFLOW_SYMLINK_DIRECTORY",
                            directory_path,
                            "Symbolic-link directories are not accepted.",
                        )
                        continue

                    if not stat.S_ISDIR(information.st_mode):
                        continue

                    retained_directories.append(
                        directory_name
                    )

                directories[:] = retained_directories

                for filename in sorted(filenames):
                    candidate = current_directory / filename

                    if candidate.suffix.lower() not in WORKFLOW_EXTENSIONS:
                        continue

                    try:
                        self.inspect_path_components(candidate)

                    except (OSError, ValueError, RuntimeError) as exc:
                        self.add_finding(
                            "error",
                            "WORKFLOW_PATH_INVALID",
                            candidate,
                            str(exc),
                        )
                        continue

                    workflows.append(candidate)

                    if len(workflows) > MAX_WORKFLOW_COUNT:
                        raise ValueError(
                            "Workflow count exceeds the configured limit "
                            f"of {MAX_WORKFLOW_COUNT}."
                        )

        except (OSError, ValueError, RuntimeError) as exc:
            self.add_finding(
                "error",
                "WORKFLOW_DISCOVERY_ERROR",
                self.workflow_root,
                str(exc),
            )
            return workflows

        workflows.sort(
            key=lambda item: item.relative_to(
                self.root
            ).as_posix()
        )

        if not workflows:
            self.add_finding(
                "warning",
                "NO_WORKFLOWS_FOUND",
                self.workflow_root,
                "No workflow YAML files were found.",
            )

        return workflows

    # -------------------------------------------------------------------------
    # 05.04. Workflow loading
    # -------------------------------------------------------------------------

    def load_workflow(
        self,
        file: Path,
    ) -> dict[str, Any] | None:
        """Read and parse one workflow using the duplicate-key-safe loader."""

        try:
            self.inspect_path_components(file)

            information = file.stat()

            if information.st_size > MAX_WORKFLOW_SIZE:
                self.add_finding(
                    "error",
                    "WORKFLOW_TOO_LARGE",
                    file,
                    (
                        "Workflow exceeds the "
                        f"{MAX_WORKFLOW_SIZE}-byte limit."
                    ),
                )
                return None

            self.total_workflow_bytes += information.st_size

            if self.total_workflow_bytes > MAX_TOTAL_WORKFLOW_SIZE:
                self.add_finding(
                    "error",
                    "TOTAL_WORKFLOW_SIZE_EXCEEDED",
                    file,
                    (
                        "Combined workflow size exceeds the "
                        f"{MAX_TOTAL_WORKFLOW_SIZE}-byte limit."
                    ),
                )
                return None

            content = file.read_text(
                encoding="utf-8-sig"
            )

            data = yaml.load(
                content,
                Loader=DuplicateKeyLoader,
            )

        except yaml.YAMLError as exc:
            mark = getattr(
                exc,
                "problem_mark",
                None,
            )

            self.add_finding(
                "error",
                "INVALID_YAML",
                file,
                str(exc),
                line=mark.line + 1 if mark else None,
            )
            return None

        except (
            OSError,
            UnicodeError,
            RuntimeError,
            ValueError,
        ) as exc:
            self.add_finding(
                "error",
                "WORKFLOW_READ_ERROR",
                file,
                str(exc),
            )
            return None

        if not isinstance(data, dict):
            self.add_finding(
                "error",
                "INVALID_WORKFLOW_ROOT",
                file,
                "Workflow must contain a YAML mapping at its root.",
            )
            return None

        return data

    # -------------------------------------------------------------------------
    # 05.05. Trigger extraction
    # -------------------------------------------------------------------------

    @staticmethod
    def get_triggers(
        workflow: dict[str, Any],
    ) -> set[str]:
        """Extract GitHub Actions trigger names from the on declaration."""

        trigger_config = workflow.get("on")

        if isinstance(trigger_config, str):
            return {trigger_config}

        if isinstance(trigger_config, list):
            return {
                item
                for item in trigger_config
                if isinstance(item, str)
            }

        if isinstance(trigger_config, dict):
            return {
                item
                for item in trigger_config
                if isinstance(item, str)
            }

        return set()

    # -------------------------------------------------------------------------
    # 05.06. Permission mapping validation
    # -------------------------------------------------------------------------

    def validate_permission_mapping(
        self,
        permissions: Any,
        file: Path,
        scope: str,
        job: str | None = None,
    ) -> set[str]:
        """
        Validate a GitHub Actions permission declaration.

        Return the explicitly declared write permission scopes.
        """

        write_permissions: set[str] = set()

        if permissions is None:
            self.add_finding(
                "error",
                "PERMISSIONS_NULL",
                file,
                (
                    f"{scope} permissions are null. "
                    "Use a valid permission mapping, read-all, "
                    "or write-all declaration."
                ),
                job=job,
            )
            return write_permissions

        if isinstance(permissions, str):
            if permissions == "read-all":
                self.add_finding(
                    "warning",
                    "READ_ALL_PERMISSIONS",
                    file,
                    (
                        f"{scope} uses read-all. "
                        "Prefer explicit least-privilege scopes."
                    ),
                    job=job,
                )
                return write_permissions

            if permissions == "write-all":
                self.add_finding(
                    "error",
                    "WRITE_ALL_PERMISSIONS",
                    file,
                    (
                        f"{scope} grants write-all permissions. "
                        "Replace it with explicit permission scopes."
                    ),
                    job=job,
                )
                return {"*"}

            self.add_finding(
                "error",
                "INVALID_PERMISSION_SHORTCUT",
                file,
                (
                    f"Unsupported {scope} permission declaration: "
                    f"{permissions!r}."
                ),
                job=job,
            )
            return write_permissions

        if not isinstance(permissions, dict):
            self.add_finding(
                "error",
                "INVALID_PERMISSION_TYPE",
                file,
                (
                    f"{scope} permissions must be a mapping, "
                    "read-all, or write-all."
                ),
                job=job,
            )
            return write_permissions

        # GitHub accepts an empty mapping to grant no permissions.
        for raw_name, raw_level in permissions.items():
            if not isinstance(raw_name, str):
                self.add_finding(
                    "error",
                    "INVALID_PERMISSION_NAME",
                    file,
                    (
                        "Permission name must be a string: "
                        f"{raw_name!r}."
                    ),
                    job=job,
                )
                continue

            if raw_name not in VALID_PERMISSION_NAMES:
                self.add_finding(
                    "error",
                    "UNKNOWN_PERMISSION",
                    file,
                    (
                        "Unknown GitHub Actions permission: "
                        f"{raw_name!r}."
                    ),
                    job=job,
                )
                continue

            if not isinstance(raw_level, str):
                self.add_finding(
                    "error",
                    "INVALID_PERMISSION_LEVEL",
                    file,
                    (
                        f"Permission {raw_name!r} must be "
                        "read, write, or none."
                    ),
                    job=job,
                )
                continue

            level = raw_level.lower()

            if level not in VALID_PERMISSION_LEVELS:
                self.add_finding(
                    "error",
                    "INVALID_PERMISSION_LEVEL",
                    file,
                    (
                        f"Invalid level {raw_level!r} "
                        f"for permission {raw_name!r}."
                    ),
                    job=job,
                )
                continue

            if level == "write":
                write_permissions.add(raw_name)

        return write_permissions

    # -------------------------------------------------------------------------
    # 05.07. Sensitive trigger checks
    # -------------------------------------------------------------------------

    def validate_sensitive_triggers(
        self,
        triggers: set[str],
        write_permissions: set[str],
        file: Path,
        scope: str,
        job: str | None = None,
    ) -> None:
        """Flag write access combined with privileged event contexts."""

        if not write_permissions:
            return

        if "pull_request_target" in triggers:
            self.add_finding(
                "error",
                "PULL_REQUEST_TARGET_WRITE_ACCESS",
                file,
                (
                    f"{scope} combines pull_request_target with "
                    f"write access: {sorted(write_permissions)}. "
                    "Do not execute untrusted pull request code "
                    "with privileged credentials."
                ),
                job=job,
            )

        if "workflow_run" in triggers:
            self.add_finding(
                "warning",
                "WORKFLOW_RUN_WRITE_ACCESS",
                file,
                (
                    f"{scope} combines workflow_run with write access: "
                    f"{sorted(write_permissions)}. Validate artifacts, "
                    "workflow identity and triggering workflow data "
                    "before privileged use."
                ),
                job=job,
            )

    # -------------------------------------------------------------------------
    # 05.08. Pull request permission checks
    # -------------------------------------------------------------------------

    def validate_pull_request_permissions(
        self,
        triggers: set[str],
        write_permissions: set[str],
        file: Path,
        scope: str,
        job: str | None = None,
    ) -> None:
        """Warn when write permissions coexist with pull-request triggers."""

        if not triggers.intersection(PULL_REQUEST_TRIGGERS):
            return

        if not write_permissions:
            return

        self.add_finding(
            "warning",
            "PULL_REQUEST_WRITE_ACCESS",
            file,
            (
                f"{scope} grants write permissions in a "
                "pull-request-related workflow: "
                f"{sorted(write_permissions)}. Review fork behavior, "
                "untrusted code execution and token exposure."
            ),
            job=job,
        )

    # -------------------------------------------------------------------------
    # 05.09. Job permission validation
    # -------------------------------------------------------------------------

    def validate_job_permissions(
        self,
        job_config: dict[str, Any],
        workflow_permissions_present: bool,
        triggers: set[str],
        file: Path,
        job_id: str,
    ) -> None:
        """
        Validate job-level permission overrides.

        GitHub job-level permissions replace the workflow-level permission
        set for that job. Unspecified scopes are not inherited as additional
        permissions from the workflow-level mapping.
        """

        if "permissions" not in job_config:
            return

        job_permissions = job_config.get("permissions")

        job_write_permissions = self.validate_permission_mapping(
            job_permissions,
            file,
            "Job-level",
            job=job_id,
        )

        self.add_finding(
            "notice",
            "JOB_PERMISSION_OVERRIDE",
            file,
            (
                "Job-level permissions replace the workflow-level "
                "permission set for this job. Review the complete "
                "effective permission mapping."
            ),
            job=job_id,
        )

        self.validate_sensitive_triggers(
            triggers,
            job_write_permissions,
            file,
            "Job-level",
            job=job_id,
        )

        self.validate_pull_request_permissions(
            triggers,
            job_write_permissions,
            file,
            "Job-level",
            job=job_id,
        )

        if (
            not workflow_permissions_present
            and job_write_permissions
        ):
            self.add_finding(
                "warning",
                "JOB_WRITE_WITHOUT_WORKFLOW_POLICY",
                file,
                (
                    "This job grants write permissions while the "
                    "workflow has no explicit permissions policy. "
                    "Consider declaring a restrictive workflow-level "
                    "baseline and explicitly reviewing this job."
                ),
                job=job_id,
            )

    # -------------------------------------------------------------------------
    # 05.10. Reusable workflow validation
    # -------------------------------------------------------------------------

    def validate_reusable_workflow(
        self,
        job_config: dict[str, Any],
        file: Path,
        job_id: str,
    ) -> None:
        """Inspect reusable workflow invocation configuration."""

        uses = job_config.get("uses")

        if uses is None:
            return

        if not isinstance(uses, str) or not uses.strip():
            self.add_finding(
                "error",
                "INVALID_REUSABLE_WORKFLOW_REFERENCE",
                file,
                "Reusable workflow uses must be a non-empty string.",
                job=job_id,
            )
            return

        if "steps" in job_config:
            self.add_finding(
                "error",
                "REUSABLE_WORKFLOW_JOB_HAS_STEPS",
                file,
                (
                    "A reusable workflow invocation job cannot "
                    "define ordinary steps."
                ),
                job=job_id,
            )

        if "runs-on" in job_config:
            self.add_finding(
                "error",
                "REUSABLE_WORKFLOW_JOB_HAS_RUNS_ON",
                file,
                (
                    "A reusable workflow invocation job must not "
                    "define runs-on."
                ),
                job=job_id,
            )

        if "permissions" not in job_config:
            self.add_finding(
                "warning",
                "REUSABLE_WORKFLOW_PERMISSIONS_INHERITED",
                file,
                (
                    "Reusable workflow job does not specify an "
                    "explicit permission mapping. Review the caller's "
                    "effective token permissions and the called "
                    "workflow's requirements."
                ),
                job=job_id,
            )

        if job_config.get("secrets") == "inherit":
            self.add_finding(
                "warning",
                "REUSABLE_WORKFLOW_SECRETS_INHERITED",
                file,
                (
                    "Reusable workflow inherits caller secrets. "
                    "Review the called workflow trust boundary and "
                    "whether explicit secret mappings are preferable."
                ),
                job=job_id,
            )

    # -------------------------------------------------------------------------
    # 05.11. Workflow validation
    # -------------------------------------------------------------------------

    def validate_workflow(
        self,
        file: Path,
    ) -> None:
        """Audit one workflow's permissions and structure."""

        self.checked_workflows += 1

        workflow = self.load_workflow(file)

        if workflow is None:
            return

        triggers = self.get_triggers(workflow)

        if not triggers:
            self.add_finding(
                "warning",
                "TRIGGER_NOT_RECOGNIZED",
                file,
                (
                    "Could not identify workflow triggers under "
                    "the on key. Verify the workflow event declaration."
                ),
            )

        workflow_permissions_present = (
            "permissions" in workflow
        )

        if not workflow_permissions_present:
            self.add_finding(
                "warning",
                "WORKFLOW_PERMISSIONS_UNSPECIFIED",
                file,
                (
                    "Workflow does not explicitly declare permissions. "
                    "Set a least-privilege workflow-level baseline or "
                    "document the job-level permission strategy."
                ),
            )

            workflow_write_permissions: set[str] = set()

        else:
            workflow_write_permissions = (
                self.validate_permission_mapping(
                    workflow.get("permissions"),
                    file,
                    "Workflow-level",
                )
            )

        self.validate_sensitive_triggers(
            triggers,
            workflow_write_permissions,
            file,
            "Workflow-level",
        )

        self.validate_pull_request_permissions(
            triggers,
            workflow_write_permissions,
            file,
            "Workflow-level",
        )

        jobs = workflow.get("jobs")

        if not isinstance(jobs, dict):
            self.add_finding(
                "error",
                "INVALID_JOBS_MAPPING",
                file,
                "Workflow must contain a jobs mapping.",
            )
            return

        if not jobs:
            self.add_finding(
                "error",
                "EMPTY_JOBS_MAPPING",
                file,
                "Workflow contains no jobs.",
            )
            return

        for job_id, job_config in jobs.items():
            job_name = str(job_id)

            if (
                not isinstance(job_id, str)
                or not JOB_ID_PATTERN.fullmatch(job_name)
            ):
                self.add_finding(
                    "error",
                    "INVALID_JOB_ID",
                    file,
                    f"Invalid job identifier: {job_id!r}.",
                    job=job_name,
                )

            if not isinstance(job_config, dict):
                self.add_finding(
                    "error",
                    "INVALID_JOB_CONFIGURATION",
                    file,
                    f"Job {job_id!r} must be a mapping.",
                    job=job_name,
                )
                continue

            self.validate_job_permissions(
                job_config,
                workflow_permissions_present,
                triggers,
                file,
                job_name,
            )

            self.validate_reusable_workflow(
                job_config,
                file,
                job_name,
            )

    # -------------------------------------------------------------------------
    # 05.12. Strict mode
    # -------------------------------------------------------------------------

    def apply_strict_mode(self) -> None:
        """Promote warnings to errors without changing notices."""

        if not self.strict:
            return

        self.findings = [
            Finding(
                severity=(
                    "error"
                    if finding.severity == "warning"
                    else finding.severity
                ),
                code=finding.code,
                file=finding.file,
                message=finding.message,
                job=finding.job,
                line=finding.line,
            )
            for finding in self.findings
        ]

    # -------------------------------------------------------------------------
    # 05.13. Audit execution
    # -------------------------------------------------------------------------

    def run(self) -> bool:
        """Run the complete workflow permission audit."""

        workflows = self.discover_workflows()

        for workflow_file in workflows:
            self.validate_workflow(workflow_file)

        self.apply_strict_mode()

        return not any(
            finding.severity == "error"
            for finding in self.findings
        )

    # -------------------------------------------------------------------------
    # 05.14. Statistics
    # -------------------------------------------------------------------------

    def get_statistics(self) -> dict[str, int]:
        """Return severity totals."""

        return {
            "errors": sum(
                finding.severity == "error"
                for finding in self.findings
            ),
            "warnings": sum(
                finding.severity == "warning"
                for finding in self.findings
            ),
            "notices": sum(
                finding.severity == "notice"
                for finding in self.findings
            ),
        }

    # -------------------------------------------------------------------------
    # 05.15. JSON report
    # -------------------------------------------------------------------------

    def report_json(self) -> None:
        """Print a machine-readable audit report."""

        statistics = self.get_statistics()

        report = {
            "schema_version": "1.0.0",
            "project": PROJECT_NAME,
            "validator_version": VERSION,
            "policy": POLICY,
            "repository_root": str(self.root),
            "strict_mode": self.strict,
            "checked_workflows": self.checked_workflows,
            **statistics,
            "passed": statistics["errors"] == 0,
            "findings": [
                finding.to_dict()
                for finding in self.findings
            ],
        }

        print(
            json.dumps(
                report,
                indent=2,
                ensure_ascii=False,
            )
        )

    # -------------------------------------------------------------------------
    # 05.16. Human-readable report
    # -------------------------------------------------------------------------

    def report_text(self) -> None:
        """Print a human-readable permission audit."""

        statistics = self.get_statistics()

        print()
        print(
            f"{PROJECT_NAME} GitHub Actions Permission Audit"
        )
        print("=" * 64)

        print(f"Validator version : {VERSION}")
        print(f"Policy            : {POLICY}")
        print(f"Workflows checked : {self.checked_workflows}")
        print(f"Errors            : {statistics['errors']}")
        print(f"Warnings          : {statistics['warnings']}")
        print(f"Notices           : {statistics['notices']}")
        print(f"Strict mode       : {'Enabled' if self.strict else 'Disabled'}")

        for finding in self.findings:
            location = finding.file

            if finding.line is not None:
                location += f":{finding.line}"

            if finding.job:
                location += f" [job: {finding.job}]"

            print(
                f"\n[{finding.severity.upper()}] {finding.code}"
            )
            print(f"  File: {location}")
            print(f"  {finding.message}")

        print()
        print("-" * 64)

        if statistics["errors"]:
            print("RESULT: FAILED")

        else:
            print("RESULT: PASSED")

    # -------------------------------------------------------------------------
    # 05.17. Report dispatcher
    # -------------------------------------------------------------------------

    def report(
        self,
        json_output: bool = False,
    ) -> None:
        """Select the requested report format."""

        if json_output:
            self.report_json()
        else:
            self.report_text()


# =============================================================================
# 06. GITHUB ACTIONS ANNOTATIONS
# =============================================================================

def escape_annotation_property(value: str) -> str:
    """Escape GitHub Actions annotation property values."""

    return (
        value
        .replace("%", "%25")
        .replace("\r", "%0D")
        .replace("\n", "%0A")
        .replace(":", "%3A")
        .replace(",", "%2C")
    )


def escape_annotation_message(value: str) -> str:
    """Escape GitHub Actions annotation message values."""

    return (
        value
        .replace("%", "%25")
        .replace("\r", "%0D")
        .replace("\n", "%0A")
    )


def publish_github_annotations(
    findings: list[Finding],
) -> None:
    """Publish findings as GitHub Actions workflow annotations."""

    if os.environ.get("GITHUB_ACTIONS") != "true":
        return

    for finding in findings:
        if finding.severity == "notice":
            command = "notice"

        elif finding.severity == "warning":
            command = "warning"

        else:
            command = "error"

        properties = [
            f"file={escape_annotation_property(finding.file)}",
        ]

        if finding.line is not None and finding.line > 0:
            properties.append(
                f"line={finding.line}"
            )

        if finding.job:
            properties.append(
                (
                    "title="
                    + escape_annotation_property(
                        f"{finding.code} [{finding.job}]"
                    )
                )
            )

        message = escape_annotation_message(
            f"{finding.code}: {finding.message}"
        )

        print(
            f"::{command} {','.join(properties)}::{message}",
            file=sys.stderr,
        )


# =============================================================================
# 07. COMMAND-LINE ARGUMENTS
# =============================================================================

def parse_arguments() -> argparse.Namespace:
    """Parse command-line arguments."""

    parser = argparse.ArgumentParser(
        description=(
            "Audit GitHub Actions workflow permissions "
            "for the MedOrbits repository."
        )
    )

    parser.add_argument(
        "--root",
        type=Path,
        default=Path.cwd(),
        help="Repository root directory.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Treat all warnings as errors.",
    )

    parser.add_argument(
        "--json",
        action="store_true",
        help="Output a machine-readable JSON report.",
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable diagnostic logging.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=VERSION,
    )

    return parser.parse_args()


# =============================================================================
# 08. MAIN
# =============================================================================

def main() -> int:
    """Program entry point."""

    args = parse_arguments()

    logging.basicConfig(
        level=(
            logging.DEBUG
            if args.verbose
            else logging.INFO
        ),
        format="%(levelname)s: %(message)s",
    )

    try:
        root = args.root.expanduser().resolve(strict=True)

    except (OSError, RuntimeError) as exc:
        print(
            f"ERROR: Unable to resolve repository root: {exc}",
            file=sys.stderr,
        )
        return EXIT_CONFIGURATION_ERROR

    if not root.is_dir():
        print(
            f"ERROR: Repository root is not a directory: {root}",
            file=sys.stderr,
        )
        return EXIT_CONFIGURATION_ERROR

    try:
        validator = PermissionValidator(
            root=root,
            strict=args.strict,
        )

        passed = validator.run()

        publish_github_annotations(
            validator.findings
        )

        validator.report(
            json_output=args.json
        )

    except KeyboardInterrupt:
        print(
            "\nPermission validation interrupted.",
            file=sys.stderr,
        )
        return EXIT_CONFIGURATION_ERROR

    except (
        OSError,
        RuntimeError,
        ValueError,
        yaml.YAMLError,
    ):
        LOGGER.exception(
            "Permission validation execution failed."
        )
        return EXIT_CONFIGURATION_ERROR

    except Exception:
        LOGGER.exception(
            "Unexpected permission validation failure."
        )
        return EXIT_CONFIGURATION_ERROR

    return (
        EXIT_SUCCESS
        if passed
        else EXIT_VALIDATION_FAILURE
    )


# =============================================================================
# 09. PROCESS ENTRY POINT
# =============================================================================

if __name__ == "__main__":
    raise SystemExit(main())


# =============================================================================
# END OF MEDORBITS GITHUB ACTIONS PERMISSION VALIDATOR
# POLICY  : MO-GITHUB-PERMISSIONS-001
# VERSION : 4.0.0
# =============================================================================
