#!/usr/bin/env python3
# =============================================================================
# MEDORBITS GLOBAL
# File: .github/scripts/validate-workflows.py
# Version: 4.0.0
# Policy: MO-WORKFLOW-VALIDATION-004
#
# Advanced GitHub Actions Workflow Validator
#
# Runtime:
#   Python >= 3.10
#
# Required:
#   PyYAML
#
# Optional:
#   actionlint
#   Git
#
# PURPOSE
#   - Discover and parse GitHub Actions workflow YAML files.
#   - Reject duplicate YAML keys and malformed YAML.
#   - Validate workflow structure, triggers, jobs and steps.
#   - Validate workflow and job permissions.
#   - Detect missing timeouts and concurrency controls.
#   - Validate job dependencies and detect dependency cycles.
#   - Validate remote action and reusable workflow references.
#   - Recommend immutable commit SHA pinning.
#   - Validate local actions and action metadata.
#   - Inspect shell commands and deprecated workflow commands.
#   - Detect potentially unsafe GitHub expression interpolation.
#   - Review pull_request_target and workflow_run security risks.
#   - Review checkout credential persistence.
#   - Validate deployment environments and job outputs.
#   - Optionally run actionlint.
#   - Publish GitHub Actions annotations and step summaries.
#   - Generate JSON and Markdown reports.
#
# SAFETY
#   - Never executes workflow commands or actions.
#   - Never accesses GitHub secrets.
#   - Never downloads remote action code.
#   - Never modifies workflow files.
#   - Never automatically fixes YAML.
#   - Rejects symbolic links for inspected repository inputs.
#   - Does not intentionally include secret values in findings.
#
# EXIT CODES
#   0 = Validation passed
#   1 = Validation errors or strict-mode warnings
#   2 = Configuration or execution failure
#   130 = Interrupted
# =============================================================================

from __future__ import annotations

import argparse
import copy
import json
import logging
import os
import re
import shutil
import subprocess
import sys

from collections import defaultdict
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath
from typing import Any


try:
    import yaml
except ImportError:
    print(
        "ERROR: PyYAML is required. Install with: "
        "python -m pip install PyYAML",
        file=sys.stderr,
    )
    raise SystemExit(2)


VERSION = "4.0.0"
POLICY_ID = "MO-WORKFLOW-VALIDATION-004"

LOGGER = logging.getLogger("medorbits.validate_workflows")

WORKFLOW_DIRECTORY = Path(".github/workflows")

MAX_WORKFLOW_SIZE = 2 * 1024 * 1024
MAX_ACTION_METADATA_SIZE = 1024 * 1024
MAX_REPORT_SIZE = 10 * 1024 * 1024
MAX_FINDINGS = 5000
MAX_REPORT_FILES = 2

DEFAULT_REPORT_DIRECTORY = Path(
    ".github/reports/workflow-validation"
)

DEFAULT_ACTIONLINT_TIMEOUT = 120

VALID_PERMISSION_LEVELS = {
    "read",
    "write",
    "none",
}

VALID_PERMISSION_NAMES = {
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
}

KNOWN_TRIGGERS = {
    "branch_protection_rule",
    "check_run",
    "check_suite",
    "create",
    "delete",
    "deployment",
    "deployment_status",
    "discussion",
    "discussion_comment",
    "fork",
    "gollum",
    "issue_comment",
    "issues",
    "label",
    "merge_group",
    "milestone",
    "page_build",
    "public",
    "pull_request",
    "pull_request_review",
    "pull_request_review_comment",
    "pull_request_target",
    "push",
    "registry_package",
    "release",
    "repository_dispatch",
    "schedule",
    "status",
    "watch",
    "workflow_call",
    "workflow_dispatch",
    "workflow_run",
}

IGNORED_DIRECTORY_NAMES = {
    ".git",
    ".venv",
    "venv",
    "node_modules",
    "__pycache__",
    "dist",
    "build",
    "coverage",
}

JOB_ID_PATTERN = re.compile(
    r"^[A-Za-z_][A-Za-z0-9_-]*$"
)

FULL_SHA_PATTERN = re.compile(
    r"^[a-fA-F0-9]{40}$"
)

REMOTE_REFERENCE_PATTERN = re.compile(
    r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+"
    r"/[^@\s]+@([^@\s]+)$"
)

LOCAL_REFERENCE_PATTERN = re.compile(
    r"^\./"
)

EXPRESSION_PATTERN = re.compile(
    r"\$\{\{.*?\}\}",
    re.DOTALL,
)

UNTERMINATED_EXPRESSION_PATTERN = re.compile(
    r"\$\{\{|\}\}"
)

DEPRECATED_COMMAND_PATTERN = re.compile(
    r"::(?:set-output|save-state)\s+",
    re.IGNORECASE,
)

UNTRUSTED_CONTEXT_PATTERN = re.compile(
    r"\$\{\{\s*github\.event\."
    r"(?:issue|comment|pull_request|review|discussion)"
    r"[^}]*\}\}",
    re.IGNORECASE,
)

SUSPICIOUS_SHELL_PATTERNS = (
    re.compile(
        r"\bcurl\b[^\n|]*\|\s*(?:sh|bash)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\bwget\b[^\n|]*\|\s*(?:sh|bash)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\beval\s+\$",
        re.IGNORECASE,
    ),
    re.compile(
        r"\bbase64\s+--decode\b.*\|\s*(?:sh|bash)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\bchmod\s+\+x\b.*&&.*\b(?:sh|bash)\b",
        re.IGNORECASE,
    ),
)

ACTION_METADATA_NAMES = (
    "action.yml",
    "action.yaml",
)

ACTION_TYPES = {
    "composite",
    "docker",
    "node12",
    "node16",
    "node20",
    "node24",
}

KNOWN_GITHUB_CONTEXTS = {
    "github",
    "env",
    "vars",
    "secrets",
    "inputs",
    "needs",
    "strategy",
    "matrix",
    "steps",
    "job",
    "runner",
}

CHECKOUT_ACTION_PREFIX = "actions/checkout@"


# =============================================================================
# YAML loader
# =============================================================================

class DuplicateKeyLoader(yaml.SafeLoader):
    """Safe YAML loader that rejects duplicate keys."""


# Copy the resolver map so the global SafeLoader is not modified.
DuplicateKeyLoader.yaml_implicit_resolvers = copy.deepcopy(
    yaml.SafeLoader.yaml_implicit_resolvers
)

# PyYAML's YAML 1.1 resolver interprets "on" and "off" as booleans.
# GitHub Actions requires "on" to remain a string key.
for initial, resolvers in list(
    DuplicateKeyLoader.yaml_implicit_resolvers.items()
):
    DuplicateKeyLoader.yaml_implicit_resolvers[initial] = [
        (tag, expression)
        for tag, expression in resolvers
        if tag != "tag:yaml.org,2002:bool"
    ]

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
    """Construct a mapping and reject duplicate or unhashable keys."""

    mapping: dict[Any, Any] = {}

    for key_node, value_node in node.value:
        key = loader.construct_object(
            key_node,
            deep=deep,
        )

        try:
            duplicate = key in mapping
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

        mapping[key] = loader.construct_object(
            value_node,
            deep=deep,
        )

    return mapping


DuplicateKeyLoader.add_constructor(
    yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG,
    construct_unique_mapping,
)


# =============================================================================
# Data models
# =============================================================================

@dataclass(frozen=True, slots=True)
class Finding:
    """A structured workflow validation finding."""

    severity: str
    code: str
    file: str
    message: str
    job: str | None = None
    step: int | None = None
    line: int | None = None
    column: int | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class ValidationStats:
    workflows_discovered: int = 0
    workflows_checked: int = 0
    action_metadata_checked: int = 0
    jobs_checked: int = 0
    steps_checked: int = 0
    local_actions_checked: int = 0
    reusable_workflows_checked: int = 0
    actionlint_available: bool = False
    actionlint_executed: bool = False


# =============================================================================
# Validator
# =============================================================================

class WorkflowValidator:
    """Static validator for GitHub Actions workflow definitions."""

    def __init__(
        self,
        root: Path,
        *,
        strict: bool = False,
        verbose: bool = False,
        changed_only: bool = False,
        actionlint: bool = False,
        report: bool = True,
        report_dir: Path | None = None,
        github_annotations: bool = True,
    ) -> None:
        self.root = root.expanduser().resolve()
        self.workflow_root = self.root / WORKFLOW_DIRECTORY

        self.strict = strict
        self.verbose = verbose
        self.changed_only = changed_only
        self.run_actionlint = actionlint
        self.generate_reports = report
        self.report_dir = report_dir or DEFAULT_REPORT_DIRECTORY
        self.github_annotations = github_annotations

        self.findings: list[Finding] = []
        self.stats = ValidationStats()

        self.workflow_documents: dict[
            Path,
            dict[str, Any],
        ] = {}

        self.workflow_lines: dict[
            Path,
            list[str],
        ] = {}

        self.action_documents: dict[
            Path,
            dict[str, Any],
        ] = {}

        self.started_at = datetime.now(timezone.utc)
        self.changed_workflows: set[Path] | None = None

    # -------------------------------------------------------------------------
    # Path safety
    # -------------------------------------------------------------------------

    def relative(self, file_path: Path) -> str:
        try:
            return file_path.resolve(
                strict=False
            ).relative_to(self.root).as_posix()
        except (ValueError, OSError, RuntimeError):
            return str(file_path)

    def is_inside_repository(self, file_path: Path) -> bool:
        try:
            file_path.resolve(
                strict=False
            ).relative_to(self.root)
            return True
        except (ValueError, OSError, RuntimeError):
            return False

    def has_symlink_component(self, file_path: Path) -> bool:
        """Reject a path containing a symbolic-link component."""

        try:
            candidate = file_path.absolute()
            relative_path = candidate.relative_to(self.root)
        except (ValueError, OSError):
            return True

        current = self.root

        for part in relative_path.parts:
            current = current / part

            try:
                if current.is_symlink():
                    return True
            except OSError:
                return True

        return False

    def safe_read_text(
        self,
        file_path: Path,
        max_size: int,
    ) -> str:
        if not self.is_inside_repository(file_path):
            raise ValueError(
                "File resolves outside the repository."
            )

        if self.has_symlink_component(file_path):
            raise ValueError(
                "Symbolic links are not permitted for repository inputs."
            )

        if not file_path.is_file():
            raise ValueError(
                "Expected a regular file."
            )

        if file_path.stat().st_size > max_size:
            raise ValueError(
                f"File exceeds the {max_size}-byte size limit."
            )

        return file_path.read_text(
            encoding="utf-8-sig"
        )

    # -------------------------------------------------------------------------
    # Finding management
    # -------------------------------------------------------------------------

    def add_finding(
        self,
        severity: str,
        code: str,
        file: Path,
        message: str,
        job: str | None = None,
        step: int | None = None,
        line: int | None = None,
        column: int | None = None,
    ) -> None:
        if severity not in {
            "error",
            "warning",
            "info",
        }:
            severity = "warning"

        if len(self.findings) >= MAX_FINDINGS:
            if not any(
                item.code == "FINDING_LIMIT_REACHED"
                for item in self.findings
            ):
                self.findings.append(
                    Finding(
                        severity="warning",
                        code="FINDING_LIMIT_REACHED",
                        file=self.relative(file),
                        message=(
                            "Maximum finding count reached. "
                            "Additional findings were suppressed."
                        ),
                    )
                )
            return

        finding = Finding(
            severity=severity,
            code=code,
            file=self.relative(file),
            message=message,
            job=job,
            step=step,
            line=line,
            column=column,
        )

        self.findings.append(finding)

        if self.verbose:
            LOGGER.debug(
                "%s %s %s: %s",
                severity.upper(),
                code,
                finding.file,
                message,
            )

    def error_count(self) -> int:
        return sum(
            item.severity == "error"
            for item in self.findings
        )

    def warning_count(self) -> int:
        return sum(
            item.severity == "warning"
            for item in self.findings
        )

    def info_count(self) -> int:
        return sum(
            item.severity == "info"
            for item in self.findings
        )

    # -------------------------------------------------------------------------
    # GitHub Actions annotations
    # -------------------------------------------------------------------------

    def github_annotation(self, finding: Finding) -> None:
        if not self.github_annotations:
            return

        if not os.environ.get("GITHUB_ACTIONS"):
            return

        level = {
            "error": "error",
            "warning": "warning",
            "info": "notice",
        }.get(finding.severity, "notice")

        properties = [
            f"file={finding.file}",
        ]

        if finding.line is not None:
            properties.append(
                f"line={finding.line}"
            )

        if finding.column is not None:
            properties.append(
                f"col={finding.column}"
            )

        title = finding.code

        if finding.job:
            title += f" ({finding.job})"

        title = (
            title
            .replace("%", "%25")
            .replace("\r", "%0D")
            .replace("\n", "%0A")
            .replace(":", "%3A")
            .replace(",", "%2C")
        )

        properties.append(
            f"title={title}"
        )

        message = (
            finding.message
            .replace("%", "%25")
            .replace("\r", "%0D")
            .replace("\n", "%0A")
            .replace(":", "%3A")
            .replace(",", "%2C")
        )

        print(
            f"::{level} {','.join(properties)}::{message}",
            flush=True,
        )

    def write_github_summary(self) -> None:
        summary_path = os.environ.get(
            "GITHUB_STEP_SUMMARY"
        )

        if not summary_path:
            return

        errors = self.error_count()
        warnings = self.warning_count()

        status = (
            "FAILED"
            if errors
            else "PASSED"
        )

        lines = [
            "# MedOrbits Workflow Validation",
            "",
            f"**Status:** {status}",
            f"**Validator version:** `{VERSION}`",
            "",
            "| Metric | Result |",
            "|---|---:|",
            (
                f"| Workflows discovered | "
                f"{self.stats.workflows_discovered} |"
            ),
            (
                f"| Workflows checked | "
                f"{self.stats.workflows_checked} |"
            ),
            (
                f"| Jobs checked | "
                f"{self.stats.jobs_checked} |"
            ),
            (
                f"| Steps checked | "
                f"{self.stats.steps_checked} |"
            ),
            f"| Errors | {errors} |",
            f"| Warnings | {warnings} |",
            "",
        ]

        if self.findings:
            lines.extend([
                "## Findings",
                "",
                "| Severity | Code | File | Message |",
                "|---|---|---|---|",
            ])

            for finding in self.findings[:200]:
                safe_message = (
                    finding.message
                    .replace("|", "\\|")
                    .replace("\n", " ")
                )

                lines.append(
                    f"| {finding.severity} "
                    f"| `{finding.code}` "
                    f"| `{finding.file}` "
                    f"| {safe_message} |"
                )

        try:
            with Path(summary_path).open(
                "a",
                encoding="utf-8",
            ) as handle:
                handle.write(
                    "\n".join(lines) + "\n"
                )

        except OSError as exc:
            LOGGER.warning(
                "Unable to write GitHub step summary: %s",
                exc,
            )

    # -------------------------------------------------------------------------
    # Discovery
    # -------------------------------------------------------------------------

    def discover_changed_workflows(self) -> set[Path] | None:
        if not self.changed_only:
            return None

        git = shutil.which("git")

        if not git:
            self.add_finding(
                "error",
                "GIT_NOT_AVAILABLE",
                self.workflow_root,
                "--changed requires Git to be installed.",
            )
            return set()

        changed: set[Path] = set()

        commands = [
            [
                git,
                "diff",
                "--name-only",
                "--diff-filter=ACMR",
                "HEAD",
            ],
            [
                git,
                "ls-files",
                "--others",
                "--exclude-standard",
            ],
        ]

        try:
            for command in commands:
                completed = subprocess.run(
                    command,
                    cwd=self.root,
                    capture_output=True,
                    text=True,
                    check=False,
                    timeout=30,
                )

                if completed.returncode != 0:
                    raise RuntimeError(
                        (
                            completed.stderr
                            or "Git changed-file discovery failed."
                        ).strip()
                    )

                for raw in completed.stdout.splitlines():
                    raw_path = raw.strip()

                    if not raw_path:
                        continue

                    relative_path = Path(raw_path)

                    if relative_path.is_absolute():
                        continue

                    candidate = self.root / relative_path

                    if candidate.suffix.lower() not in {
                        ".yml",
                        ".yaml",
                    }:
                        continue

                    if not self.is_inside_repository(candidate):
                        continue

                    if self.has_symlink_component(candidate):
                        continue

                    if (
                        candidate.parent.resolve()
                        != candidate.parent.resolve()
                    ):
                        continue

                    if candidate.is_file():
                        changed.add(candidate.resolve())

            return changed

        except (
            OSError,
            RuntimeError,
            subprocess.TimeoutExpired,
        ) as exc:
            self.add_finding(
                "error",
                "CHANGED_FILE_DISCOVERY_FAILED",
                self.workflow_root,
                str(exc),
            )
            return set()

    def discover_workflows(self) -> list[Path]:
        if not self.workflow_root.is_dir():
            self.add_finding(
                "error",
                "WORKFLOW_DIRECTORY_MISSING",
                self.workflow_root,
                "Missing .github/workflows directory.",
            )
            return []

        if self.has_symlink_component(self.workflow_root):
            self.add_finding(
                "error",
                "WORKFLOW_DIRECTORY_SYMLINK",
                self.workflow_root,
                "Workflow directory contains a symbolic link.",
            )
            return []

        self.changed_workflows = (
            self.discover_changed_workflows()
        )

        workflows: list[Path] = []

        try:
            for current, directories, filenames in os.walk(
                self.workflow_root,
                followlinks=False,
            ):
                current_path = Path(current)

                directories[:] = sorted(
                    name
                    for name in directories
                    if name not in IGNORED_DIRECTORY_NAMES
                    and not (current_path / name).is_symlink()
                )

                for filename in sorted(filenames):
                    if Path(filename).suffix.lower() not in {
                        ".yml",
                        ".yaml",
                    }:
                        continue

                    file_path = current_path / filename

                    if file_path.is_symlink():
                        self.add_finding(
                            "error",
                            "WORKFLOW_SYMLINK",
                            file_path,
                            "Workflow files must not be symbolic links.",
                        )
                        continue

                    if not self.is_inside_repository(file_path):
                        self.add_finding(
                            "error",
                            "WORKFLOW_PATH_ESCAPE",
                            file_path,
                            "Workflow resolves outside the repository.",
                        )
                        continue

                    if self.has_symlink_component(file_path):
                        self.add_finding(
                            "error",
                            "WORKFLOW_PATH_SYMLINK",
                            file_path,
                            "Workflow path contains a symbolic link.",
                        )
                        continue

                    if (
                        self.changed_workflows is not None
                        and file_path.resolve()
                        not in self.changed_workflows
                    ):
                        continue

                    workflows.append(file_path)

        except OSError as exc:
            self.add_finding(
                "error",
                "WORKFLOW_SCAN_ERROR",
                self.workflow_root,
                str(exc),
            )

        workflows.sort(
            key=lambda item: self.relative(item)
        )

        self.stats.workflows_discovered = len(workflows)

        if not workflows:
            self.add_finding(
                "warning",
                "NO_WORKFLOWS_FOUND",
                self.workflow_root,
                "No workflow YAML files were discovered.",
            )

        return workflows

    # -------------------------------------------------------------------------
    # YAML loading
    # -------------------------------------------------------------------------

    def load_yaml(
        self,
        file_path: Path,
        max_size: int = MAX_WORKFLOW_SIZE,
    ) -> dict[str, Any] | None:
        try:
            content = self.safe_read_text(
                file_path,
                max_size,
            )

            data = yaml.load(
                content,
                Loader=DuplicateKeyLoader,
            )

            self.workflow_lines[file_path] = (
                content.splitlines()
            )

        except yaml.YAMLError as exc:
            mark = getattr(
                exc,
                "problem_mark",
                None,
            )

            self.add_finding(
                "error",
                "YAML_SYNTAX_ERROR",
                file_path,
                str(exc),
                line=mark.line + 1 if mark else None,
                column=mark.column + 1 if mark else None,
            )
            return None

        except (
            OSError,
            UnicodeError,
            ValueError,
            RuntimeError,
        ) as exc:
            self.add_finding(
                "error",
                "FILE_READ_ERROR",
                file_path,
                str(exc),
            )
            return None

        if not isinstance(data, dict):
            self.add_finding(
                "error",
                "INVALID_WORKFLOW_ROOT",
                file_path,
                "YAML document must contain a mapping at its root.",
            )
            return None

        return data

    # -------------------------------------------------------------------------
    # Workflow structure
    # -------------------------------------------------------------------------

    def validate_top_level_keys(
        self,
        workflow: dict[str, Any],
        file_path: Path,
    ) -> None:
        allowed = {
            "name",
            "run-name",
            "on",
            "permissions",
            "env",
            "defaults",
            "concurrency",
            "jobs",
        }

        for key in workflow:
            if key not in allowed:
                self.add_finding(
                    "warning",
                    "UNKNOWN_WORKFLOW_KEY",
                    file_path,
                    f"Unrecognized top-level workflow key: {key!r}.",
                )

        if "name" in workflow and not isinstance(
            workflow["name"],
            str,
        ):
            self.add_finding(
                "error",
                "INVALID_WORKFLOW_NAME",
                file_path,
                "Workflow name must be a string.",
            )

        if "run-name" in workflow and not isinstance(
            workflow["run-name"],
            str,
        ):
            self.add_finding(
                "error",
                "INVALID_RUN_NAME",
                file_path,
                "Workflow run-name must be a string.",
            )

        for key in ("env", "defaults"):
            if key in workflow and not isinstance(
                workflow[key],
                dict,
            ):
                self.add_finding(
                    "error",
                    "INVALID_WORKFLOW_MAPPING",
                    file_path,
                    f"Workflow {key} must be a mapping.",
                )

    def validate_triggers(
        self,
        workflow: dict[str, Any],
        file_path: Path,
    ) -> set[str]:
        config = workflow.get("on")

        if config is None:
            self.add_finding(
                "error",
                "TRIGGERS_MISSING",
                file_path,
                "Workflow must declare at least one trigger under on.",
            )
            return set()

        if isinstance(config, str):
            triggers = {config}

        elif isinstance(config, list):
            if not config or not all(
                isinstance(item, str)
                for item in config
            ):
                self.add_finding(
                    "error",
                    "INVALID_TRIGGER_LIST",
                    file_path,
                    "Trigger list must contain string event names.",
                )
                return set()

            triggers = set(config)

        elif isinstance(config, dict):
            if not config or not all(
                isinstance(item, str)
                for item in config
            ):
                self.add_finding(
                    "error",
                    "INVALID_TRIGGER_MAPPING",
                    file_path,
                    "Trigger mapping must contain string event names.",
                )
                return set()

            triggers = set(config)

        else:
            self.add_finding(
                "error",
                "INVALID_TRIGGER_CONFIGURATION",
                file_path,
                "The on declaration must be a string, list or mapping.",
            )
            return set()

        for trigger in sorted(triggers):
            if trigger not in KNOWN_TRIGGERS:
                self.add_finding(
                    "warning",
                    "UNKNOWN_TRIGGER",
                    file_path,
                    f"Unrecognized workflow trigger: {trigger!r}.",
                )

        return triggers

    # -------------------------------------------------------------------------
    # Permissions
    # -------------------------------------------------------------------------

    def validate_permissions(
        self,
        permissions: Any,
        file_path: Path,
        scope: str,
        job: str | None = None,
    ) -> None:
        if isinstance(permissions, str):
            if permissions == "write-all":
                self.add_finding(
                    "error",
                    "WRITE_ALL_PERMISSIONS",
                    file_path,
                    f"{scope} uses write-all permissions.",
                    job=job,
                )

            elif permissions == "read-all":
                self.add_finding(
                    "warning",
                    "READ_ALL_PERMISSIONS",
                    file_path,
                    (
                        f"{scope} uses read-all permissions. "
                        "Prefer explicit permissions."
                    ),
                    job=job,
                )

            else:
                self.add_finding(
                    "error",
                    "INVALID_PERMISSION_SHORTCUT",
                    file_path,
                    f"Invalid permission shortcut: {permissions!r}.",
                    job=job,
                )

            return

        if not isinstance(permissions, dict):
            self.add_finding(
                "error",
                "INVALID_PERMISSION_TYPE",
                file_path,
                (
                    f"{scope} permissions must be a mapping, "
                    "read-all or write-all."
                ),
                job=job,
            )
            return

        for name, level in permissions.items():
            if (
                not isinstance(name, str)
                or name not in VALID_PERMISSION_NAMES
            ):
                self.add_finding(
                    "error",
                    "UNKNOWN_PERMISSION",
                    file_path,
                    f"Unknown permission name: {name!r}.",
                    job=job,
                )
                continue

            if (
                not isinstance(level, str)
                or level.lower() not in VALID_PERMISSION_LEVELS
            ):
                self.add_finding(
                    "error",
                    "INVALID_PERMISSION_LEVEL",
                    file_path,
                    f"Invalid permission level for {name!r}.",
                    job=job,
                )

            elif level.lower() == "write":
                self.add_finding(
                    "info",
                    "WRITE_PERMISSION_REVIEW",
                    file_path,
                    (
                        f"{scope} grants write access to {name!r}; "
                        "verify that it is required."
                    ),
                    job=job,
                )

    # -------------------------------------------------------------------------
    # Security-sensitive triggers
    # -------------------------------------------------------------------------

    def validate_security_sensitive_triggers(
        self,
        triggers: set[str],
        workflow: dict[str, Any],
        file_path: Path,
    ) -> None:
        if "pull_request_target" in triggers:
            self.add_finding(
                "warning",
                "PULL_REQUEST_TARGET_TRIGGER",
                file_path,
                (
                    "Review privileged execution and untrusted pull request "
                    "code. Never execute untrusted PR code with privileged "
                    "tokens."
                ),
            )

            jobs = workflow.get("jobs", {})

            if isinstance(jobs, dict):
                for job_id, job in jobs.items():
                    if not isinstance(job, dict):
                        continue

                    steps = job.get("steps", [])

                    if not isinstance(steps, list):
                        continue

                    for index, step in enumerate(steps, 1):
                        if not isinstance(step, dict):
                            continue

                        uses = step.get("uses")
                        run = step.get("run")

                        if (
                            isinstance(uses, str)
                            and uses.startswith(CHECKOUT_ACTION_PREFIX)
                        ) or isinstance(run, str):
                            self.add_finding(
                                "warning",
                                "PR_TARGET_EXECUTION_REVIEW",
                                file_path,
                                (
                                    "pull_request_target workflow contains "
                                    "checkout or shell execution. Verify "
                                    "that untrusted pull request content "
                                    "is not executed."
                                ),
                                job=str(job_id),
                                step=index,
                            )

        if "workflow_run" in triggers:
            self.add_finding(
                "warning",
                "WORKFLOW_RUN_TRIGGER",
                file_path,
                (
                    "Review artifact handling and privileged token "
                    "exposure. Artifacts from untrusted workflows "
                    "must not be executed."
                ),
            )

        if "issue_comment" in triggers:
            self.add_finding(
                "info",
                "ISSUE_COMMENT_TRIGGER_REVIEW",
                file_path,
                (
                    "Ensure issue_comment workflows restrict privileged "
                    "actions to trusted actors and intended event types."
                ),
            )

    # -------------------------------------------------------------------------
    # Expressions and shell injection
    # -------------------------------------------------------------------------

    def validate_untrusted_expressions(
        self,
        value: Any,
        file_path: Path,
        job_id: str | None = None,
        step_number: int | None = None,
        shell_context: bool = False,
    ) -> None:
        if isinstance(value, str):
            outside_expressions = EXPRESSION_PATTERN.sub(
                "",
                value,
            )

            if UNTERMINATED_EXPRESSION_PATTERN.search(
                outside_expressions
            ):
                self.add_finding(
                    "warning",
                    "POSSIBLE_INVALID_EXPRESSION",
                    file_path,
                    "Possible malformed GitHub Actions expression delimiters.",
                    job=job_id,
                    step=step_number,
                )

            if UNTRUSTED_CONTEXT_PATTERN.search(value):
                self.add_finding(
                    "error" if shell_context else "warning",
                    "UNTRUSTED_EVENT_EXPRESSION",
                    file_path,
                    (
                        "Potentially untrusted GitHub event data is "
                        "referenced. Avoid direct shell interpolation. "
                        "Use a step environment variable and safely "
                        "handle the value."
                    ),
                    job=job_id,
                    step=step_number,
                )

            return

        if isinstance(value, dict):
            for nested in value.values():
                self.validate_untrusted_expressions(
                    nested,
                    file_path,
                    job_id,
                    step_number,
                    shell_context,
                )

        elif isinstance(value, list):
            for nested in value:
                self.validate_untrusted_expressions(
                    nested,
                    file_path,
                    job_id,
                    step_number,
                    shell_context,
                )

    def validate_expression_contexts(
        self,
        value: Any,
        file_path: Path,
        job_id: str | None = None,
        step_number: int | None = None,
    ) -> None:
        if isinstance(value, str):
            for expression in EXPRESSION_PATTERN.findall(value):
                contexts = re.findall(
                    r"\b([A-Za-z_][A-Za-z0-9_]*)\s*\.",
                    expression,
                )

                for context in contexts:
                    if context not in KNOWN_GITHUB_CONTEXTS:
                        self.add_finding(
                            "warning",
                            "UNKNOWN_EXPRESSION_CONTEXT",
                            file_path,
                            (
                                "Expression uses an unfamiliar context: "
                                f"{context!r}."
                            ),
                            job=job_id,
                            step=step_number,
                        )

            return

        if isinstance(value, dict):
            for nested in value.values():
                self.validate_expression_contexts(
                    nested,
                    file_path,
                    job_id,
                    step_number,
                )

        elif isinstance(value, list):
            for nested in value:
                self.validate_expression_contexts(
                    nested,
                    file_path,
                    job_id,
                    step_number,
                )

    def validate_shell_command(
        self,
        command: str,
        file_path: Path,
        job_id: str,
        step_number: int,
    ) -> None:
        if DEPRECATED_COMMAND_PATTERN.search(command):
            self.add_finding(
                "warning",
                "DEPRECATED_WORKFLOW_COMMAND",
                file_path,
                (
                    "Deprecated set-output/save-state command found. "
                    "Use GITHUB_OUTPUT or GITHUB_STATE."
                ),
                job=job_id,
                step=step_number,
            )

        for pattern in SUSPICIOUS_SHELL_PATTERNS:
            if pattern.search(command):
                self.add_finding(
                    "warning",
                    "SUSPICIOUS_SHELL_COMMAND",
                    file_path,
                    (
                        "Potentially unsafe shell execution pattern "
                        "detected. Review downloaded scripts and "
                        "dynamic command execution."
                    ),
                    job=job_id,
                    step=step_number,
                )

        self.validate_untrusted_expressions(
            command,
            file_path,
            job_id,
            step_number,
            shell_context=True,
        )

    # -------------------------------------------------------------------------
    # Local reference resolution
    # -------------------------------------------------------------------------

    def resolve_local_path(
        self,
        reference: str,
        source_file: Path,
    ) -> Path | None:
        normalized = reference.replace("\\", "/").strip()

        if (
            not normalized.startswith("./")
            or "\x00" in normalized
        ):
            self.add_finding(
                "error",
                "INVALID_LOCAL_PATH",
                source_file,
                f"Invalid local dependency path: {reference!r}.",
            )
            return None

        pure = PurePosixPath(normalized[2:])

        if (
            pure.is_absolute()
            or ".." in pure.parts
            or not pure.parts
        ):
            self.add_finding(
                "error",
                "LOCAL_PATH_TRAVERSAL",
                source_file,
                f"Unsafe local dependency path: {reference!r}.",
            )
            return None

        candidate = self.root.joinpath(*pure.parts)

        if not self.is_inside_repository(candidate):
            self.add_finding(
                "error",
                "LOCAL_PATH_ESCAPE",
                source_file,
                (
                    "Local dependency resolves outside the repository: "
                    f"{reference}."
                ),
            )
            return None

        if self.has_symlink_component(candidate):
            self.add_finding(
                "error",
                "LOCAL_PATH_SYMLINK",
                source_file,
                (
                    "Local dependency path contains a symbolic link: "
                    f"{reference}."
                ),
            )
            return None

        return candidate

    # -------------------------------------------------------------------------
    # Action references
    # -------------------------------------------------------------------------

    def validate_action_reference(
        self,
        reference: str,
        file_path: Path,
        job_id: str,
        step_number: int,
    ) -> None:
        if (
            not reference
            or reference.strip() != reference
        ):
            self.add_finding(
                "error",
                "INVALID_ACTION_REFERENCE",
                file_path,
                "Action reference must be a non-empty trimmed string.",
                job=job_id,
                step=step_number,
            )
            return

        if "${{" in reference:
            self.add_finding(
                "info",
                "DYNAMIC_ACTION_REFERENCE",
                file_path,
                (
                    "Dynamic action reference detected. "
                    "Static reference validation is limited."
                ),
                job=job_id,
                step=step_number,
            )
            return

        if LOCAL_REFERENCE_PATTERN.match(reference):
            if "@" in reference:
                self.add_finding(
                    "error",
                    "LOCAL_ACTION_HAS_REF",
                    file_path,
                    "Local action references must not include @ref.",
                    job=job_id,
                    step=step_number,
                )
                return

            resolved = self.resolve_local_path(
                reference,
                file_path,
            )

            if resolved is None:
                return

            self.stats.local_actions_checked += 1

            if not resolved.is_dir():
                self.add_finding(
                    "error",
                    "LOCAL_ACTION_MISSING",
                    file_path,
                    (
                        "Local action directory does not exist: "
                        f"{reference}."
                    ),
                    job=job_id,
                    step=step_number,
                )
                return

            metadata_files = [
                resolved / name
                for name in ACTION_METADATA_NAMES
                if (resolved / name).is_file()
            ]

            if not metadata_files:
                self.add_finding(
                    "error",
                    "LOCAL_ACTION_METADATA_MISSING",
                    file_path,
                    (
                        "Local action has no action.yml or action.yaml: "
                        f"{reference}."
                    ),
                    job=job_id,
                    step=step_number,
                )
            else:
                for metadata_file in metadata_files:
                    self.validate_action_metadata(
                        metadata_file
                    )

            return

        if reference.lower().startswith("docker://"):
            image = reference[len("docker://"):].strip()

            if not image:
                self.add_finding(
                    "error",
                    "EMPTY_DOCKER_ACTION",
                    file_path,
                    "Docker action image reference is empty.",
                    job=job_id,
                    step=step_number,
                )
                return

            last_component = image.rsplit("/", 1)[-1]

            if (
                ":" not in last_component
                and "@" not in image
            ):
                self.add_finding(
                    "warning",
                    "DOCKER_ACTION_TAG_MISSING",
                    file_path,
                    (
                        "Docker action should use an explicit tag "
                        "or immutable image digest."
                    ),
                    job=job_id,
                    step=step_number,
                )

            return

        match = REMOTE_REFERENCE_PATTERN.fullmatch(
            reference
        )

        if not match:
            self.add_finding(
                "error",
                "INVALID_ACTION_REFERENCE",
                file_path,
                f"Invalid remote action reference: {reference!r}.",
                job=job_id,
                step=step_number,
            )
            return

        version = match.group(1)

        if not FULL_SHA_PATTERN.fullmatch(version):
            self.add_finding(
                "warning",
                "ACTION_NOT_SHA_PINNED",
                file_path,
                (
                    "Remote action is not pinned to a full 40-character "
                    "commit SHA."
                ),
                job=job_id,
                step=step_number,
            )

    # -------------------------------------------------------------------------
    # Reusable workflow references
    # -------------------------------------------------------------------------

    def validate_reusable_workflow(
        self,
        reference: str,
        file_path: Path,
        job_id: str,
    ) -> None:
        self.stats.reusable_workflows_checked += 1

        if not isinstance(reference, str) or not reference.strip():
            self.add_finding(
                "error",
                "INVALID_REUSABLE_WORKFLOW_REFERENCE",
                file_path,
                "Reusable workflow reference must be a non-empty string.",
                job=job_id,
            )
            return

        if "${{" in reference:
            self.add_finding(
                "info",
                "DYNAMIC_REUSABLE_WORKFLOW_REFERENCE",
                file_path,
                (
                    "Dynamic reusable workflow reference cannot "
                    "be fully validated statically."
                ),
                job=job_id,
            )
            return

        if LOCAL_REFERENCE_PATTERN.match(reference):
            path_text, separator, ref = reference.partition("@")

            if not separator or not ref.strip():
                self.add_finding(
                    "error",
                    "REUSABLE_WORKFLOW_REF_MISSING",
                    file_path,
                    (
                        "Local reusable workflow references must include "
                        "a non-empty @ref."
                    ),
                    job=job_id,
                )
                return

            resolved = self.resolve_local_path(
                path_text,
                file_path,
            )

            if resolved is None:
                return

            if not resolved.is_file():
                self.add_finding(
                    "error",
                    "REUSABLE_WORKFLOW_MISSING",
                    file_path,
                    (
                        "Reusable workflow file does not exist: "
                        f"{path_text}."
                    ),
                    job=job_id,
                )
                return

            if resolved.suffix.lower() not in {
                ".yml",
                ".yaml",
            }:
                self.add_finding(
                    "error",
                    "REUSABLE_WORKFLOW_EXTENSION",
                    file_path,
                    "Reusable workflow must be a YAML file.",
                    job=job_id,
                )

            return

        match = REMOTE_REFERENCE_PATTERN.fullmatch(
            reference
        )

        if not match:
            self.add_finding(
                "error",
                "INVALID_REUSABLE_WORKFLOW_REFERENCE",
                file_path,
                (
                    "Remote reusable workflow must use "
                    "owner/repository/.github/workflows/file.yml@ref."
                ),
                job=job_id,
            )
            return

        workflow_path = reference.split("@", 1)[0]

        if ".github/workflows/" not in workflow_path:
            self.add_finding(
                "error",
                "INVALID_REUSABLE_WORKFLOW_PATH",
                file_path,
                (
                    "Remote reusable workflow must reference a file "
                    "under .github/workflows."
                ),
                job=job_id,
            )
            return

        if not FULL_SHA_PATTERN.fullmatch(match.group(1)):
            self.add_finding(
                "warning",
                "REUSABLE_WORKFLOW_NOT_SHA_PINNED",
                file_path,
                (
                    "Remote reusable workflow is not pinned "
                    "to a full commit SHA."
                ),
                job=job_id,
            )

    # -------------------------------------------------------------------------
    # Action metadata
    # -------------------------------------------------------------------------

    def validate_action_metadata(
        self,
        file_path: Path,
    ) -> None:
        self.stats.action_metadata_checked += 1

        document = self.load_yaml(
            file_path,
            MAX_ACTION_METADATA_SIZE,
        )

        if document is None:
            return

        self.action_documents[file_path] = document

        for required in (
            "name",
            "description",
            "runs",
        ):
            if required not in document:
                self.add_finding(
                    "error",
                    "ACTION_METADATA_REQUIRED_FIELD",
                    file_path,
                    (
                        "Action metadata is missing required field "
                        f"{required!r}."
                    ),
                )

        for field_name in ("name", "description"):
            if (
                field_name in document
                and not isinstance(document[field_name], str)
            ):
                self.add_finding(
                    "error",
                    "INVALID_ACTION_METADATA_FIELD",
                    file_path,
                    (
                        f"Action metadata {field_name} "
                        "must be a string."
                    ),
                )

        runs = document.get("runs")

        if not isinstance(runs, dict):
            self.add_finding(
                "error",
                "INVALID_ACTION_RUNS",
                file_path,
                "Action metadata runs must be a mapping.",
            )
            return

        using = runs.get("using")

        if not isinstance(using, str) or not using:
            self.add_finding(
                "error",
                "ACTION_RUNNER_MISSING",
                file_path,
                "Action metadata must define runs.using.",
            )
            return

        if using not in ACTION_TYPES:
            self.add_finding(
                "warning",
                "UNKNOWN_ACTION_RUNNER",
                file_path,
                f"Unrecognized action runtime: {using!r}.",
            )

        if using == "composite":
            steps = runs.get("steps")

            if not isinstance(steps, list) or not steps:
                self.add_finding(
                    "error",
                    "COMPOSITE_STEPS_MISSING",
                    file_path,
                    (
                        "Composite actions must define a non-empty "
                        "runs.steps list."
                    ),
                )
            else:
                for index, step in enumerate(steps, 1):
                    if not isinstance(step, dict):
                        self.add_finding(
                            "error",
                            "INVALID_COMPOSITE_STEP",
                            file_path,
                            "Composite action step must be a mapping.",
                            step=index,
                        )
                        continue

                    if ("uses" in step) == ("run" in step):
                        self.add_finding(
                            "error",
                            "COMPOSITE_STEP_DEFINITION_INVALID",
                            file_path,
                            (
                                "Composite step must define exactly "
                                "one of uses or run."
                            ),
                            step=index,
                        )

                    if "run" in step and isinstance(
                        step["run"],
                        str,
                    ):
                        self.validate_shell_command(
                            step["run"],
                            file_path,
                            "composite-action",
                            index,
                        )

        elif using == "docker":
            image = runs.get("image")

            if not isinstance(image, str) or not image.strip():
                self.add_finding(
                    "error",
                    "DOCKER_ACTION_IMAGE_MISSING",
                    file_path,
                    "Docker action must define runs.image.",
                )

        elif using in {
            "node12",
            "node16",
            "node20",
            "node24",
        }:
            main = runs.get("main")

            if not isinstance(main, str) or not main.strip():
                self.add_finding(
                    "error",
                    "NODE_ACTION_MAIN_MISSING",
                    file_path,
                    "Node action must define runs.main.",
                )

            if using in {"node12", "node16"}:
                self.add_finding(
                    "warning",
                    "LEGACY_NODE_ACTION_RUNTIME",
                    file_path,
                    (
                        f"Action uses legacy runtime {using}. "
                        "Review current GitHub Actions runtime support."
                    ),
                )

        inputs = document.get("inputs", {})

        if inputs is not None and not isinstance(inputs, dict):
            self.add_finding(
                "error",
                "INVALID_ACTION_INPUTS",
                file_path,
                "Action metadata inputs must be a mapping.",
            )

        if isinstance(inputs, dict):
            for input_name, input_config in inputs.items():
                if not isinstance(input_config, dict):
                    self.add_finding(
                        "error",
                        "INVALID_ACTION_INPUT",
                        file_path,
                        f"Input {input_name!r} must be a mapping.",
                    )
                    continue

                if (
                    "required" in input_config
                    and not isinstance(
                        input_config["required"],
                        bool,
                    )
                ):
                    self.add_finding(
                        "error",
                        "INVALID_ACTION_INPUT_REQUIRED",
                        file_path,
                        (
                            f"Input {input_name!r} required "
                            "must be boolean."
                        ),
                    )

    # -------------------------------------------------------------------------
    # Step validation
    # -------------------------------------------------------------------------

    def validate_checkout_step(
        self,
        step: dict[str, Any],
        reference: str,
        file_path: Path,
        job_id: str,
        step_number: int,
    ) -> None:
        inputs = step.get("with", {})

        if not isinstance(inputs, dict):
            return

        persist = inputs.get("persist-credentials")

        if (
            persist is True
            or (
                isinstance(persist, str)
                and persist.lower() == "true"
            )
        ):
            self.add_finding(
                "warning",
                "CHECKOUT_CREDENTIALS_PERSIST",
                file_path,
                (
                    "actions/checkout persists credentials. "
                    "Set persist-credentials: false when later "
                    "steps do not need Git credentials."
                ),
                job=job_id,
                step=step_number,
            )

        clean = inputs.get("clean")

        if (
            clean is False
            or (
                isinstance(clean, str)
                and clean.lower() == "false"
            )
        ):
            self.add_finding(
                "warning",
                "CHECKOUT_CLEAN_DISABLED",
                file_path,
                (
                    "Checkout clean is disabled. "
                    "Review workspace contamination risks."
                ),
                job=job_id,
                step=step_number,
            )

        if inputs.get("repository"):
            self.add_finding(
                "info",
                "CHECKOUT_EXTERNAL_REPOSITORY",
                file_path,
                (
                    "Checkout targets another repository. "
                    "Review token scope and repository trust."
                ),
                job=job_id,
                step=step_number,
            )

        version = reference.split("@", 1)[-1]

        if not FULL_SHA_PATTERN.fullmatch(version):
            self.add_finding(
                "warning",
                "CHECKOUT_ACTION_NOT_SHA_PINNED",
                file_path,
                (
                    "actions/checkout is not pinned "
                    "to an immutable full commit SHA."
                ),
                job=job_id,
                step=step_number,
            )

    def validate_step(
        self,
        step: Any,
        file_path: Path,
        job_id: str,
        step_number: int,
    ) -> None:
        self.stats.steps_checked += 1

        if not isinstance(step, dict):
            self.add_finding(
                "error",
                "INVALID_STEP",
                file_path,
                "Workflow step must be a mapping.",
                job=job_id,
                step=step_number,
            )
            return

        has_uses = "uses" in step
        has_run = "run" in step

        if has_uses == has_run:
            self.add_finding(
                "error",
                "STEP_ACTION_DEFINITION_INVALID",
                file_path,
                "A step must define exactly one of uses or run.",
                job=job_id,
                step=step_number,
            )

        if "id" in step:
            step_id = step["id"]

            if (
                not isinstance(step_id, str)
                or not JOB_ID_PATTERN.fullmatch(step_id)
            ):
                self.add_finding(
                    "error",
                    "INVALID_STEP_ID",
                    file_path,
                    "Step id must use a valid identifier.",
                    job=job_id,
                    step=step_number,
                )

        if (
            "name" in step
            and not isinstance(step["name"], str)
        ):
            self.add_finding(
                "error",
                "INVALID_STEP_NAME",
                file_path,
                "Step name must be a string.",
                job=job_id,
                step=step_number,
            )

        if has_uses:
            uses = step["uses"]

            if not isinstance(uses, str):
                self.add_finding(
                    "error",
                    "INVALID_STEP_USES",
                    file_path,
                    "Step uses must be a string.",
                    job=job_id,
                    step=step_number,
                )
            else:
                self.validate_action_reference(
                    uses,
                    file_path,
                    job_id,
                    step_number,
                )

                if uses.startswith(CHECKOUT_ACTION_PREFIX):
                    self.validate_checkout_step(
                        step,
                        uses,
                        file_path,
                        job_id,
                        step_number,
                    )

        if has_run:
            run = step["run"]

            if not isinstance(run, str) or not run.strip():
                self.add_finding(
                    "error",
                    "INVALID_RUN_COMMAND",
                    file_path,
                    "Step run must contain a non-empty string.",
                    job=job_id,
                    step=step_number,
                )
            else:
                self.validate_shell_command(
                    run,
                    file_path,
                    job_id,
                    step_number,
                )

        if "shell" in step:
            shell = step["shell"]

            if not isinstance(shell, str) or not shell.strip():
                self.add_finding(
                    "error",
                    "INVALID_STEP_SHELL",
                    file_path,
                    "Step shell must be a non-empty string.",
                    job=job_id,
                    step=step_number,
                )

        for field_name in (
            "with",
            "env",
            "if",
            "name",
        ):
            if field_name in step:
                self.validate_untrusted_expressions(
                    step[field_name],
                    file_path,
                    job_id,
                    step_number,
                )

                self.validate_expression_contexts(
                    step[field_name],
                    file_path,
                    job_id,
                    step_number,
                )

        if "env" in step and not isinstance(
            step["env"],
            dict,
        ):
            self.add_finding(
                "error",
                "INVALID_STEP_ENV",
                file_path,
                "Step env must be a mapping.",
                job=job_id,
                step=step_number,
            )

        if "with" in step and not isinstance(
            step["with"],
            dict,
        ):
            self.add_finding(
                "error",
                "INVALID_STEP_WITH",
                file_path,
                "Step with must be a mapping.",
                job=job_id,
                step=step_number,
            )

        if (
            "continue-on-error" in step
            and not isinstance(
                step["continue-on-error"],
                (bool, str),
            )
        ):
            self.add_finding(
                "error",
                "INVALID_CONTINUE_ON_ERROR",
                file_path,
                (
                    "continue-on-error must be a boolean "
                    "or expression string."
                ),
                job=job_id,
                step=step_number,
            )

        if "timeout-minutes" in step:
            timeout = step["timeout-minutes"]

            if (
                isinstance(timeout, bool)
                or not isinstance(timeout, int)
                or not 1 <= timeout <= 360
            ):
                self.add_finding(
                    "error",
                    "INVALID_STEP_TIMEOUT",
                    file_path,
                    (
                        "Step timeout-minutes must be an integer "
                        "between 1 and 360."
                    ),
                    job=job_id,
                    step=step_number,
                )

    # -------------------------------------------------------------------------
    # Job validation
    # -------------------------------------------------------------------------

    def validate_timeout(
        self,
        job: dict[str, Any],
        file_path: Path,
        job_id: str,
    ) -> None:
        timeout = job.get("timeout-minutes")

        if timeout is None:
            self.add_finding(
                "warning",
                "TIMEOUT_NOT_SET",
                file_path,
                "Job does not specify timeout-minutes.",
                job=job_id,
            )
            return

        if (
            isinstance(timeout, bool)
            or not isinstance(timeout, int)
            or not 1 <= timeout <= 360
        ):
            self.add_finding(
                "error",
                "INVALID_TIMEOUT",
                file_path,
                (
                    "timeout-minutes must be an integer "
                    "between 1 and 360."
                ),
                job=job_id,
            )

    def validate_runner(
        self,
        job: dict[str, Any],
        file_path: Path,
        job_id: str,
    ) -> None:
        if "uses" in job:
            conflicting = {
                "runs-on",
                "steps",
            }.intersection(job)

            if conflicting:
                self.add_finding(
                    "error",
                    "INVALID_REUSABLE_JOB",
                    file_path,
                    (
                        "A reusable workflow job must not define "
                        "runs-on or steps."
                    ),
                    job=job_id,
                )

            return

        if "runs-on" not in job:
            self.add_finding(
                "error",
                "RUNNER_MISSING",
                file_path,
                "Job does not define runs-on.",
                job=job_id,
            )
            return

        runner = job["runs-on"]

        valid = (
            isinstance(runner, str)
            and bool(runner.strip())
        ) or (
            isinstance(runner, list)
            and bool(runner)
            and all(
                isinstance(item, str) and item.strip()
                for item in runner
            )
        ) or (
            isinstance(runner, dict)
            and (
                isinstance(runner.get("group"), str)
                or isinstance(runner.get("labels"), str)
                or (
                    isinstance(runner.get("labels"), list)
                    and bool(runner["labels"])
                    and all(
                        isinstance(item, str)
                        for item in runner["labels"]
                    )
                )
            )
        )

        if not valid:
            self.add_finding(
                "error",
                "INVALID_RUNNER",
                file_path,
                (
                    "runs-on must be a non-empty string, "
                    "string list or runner mapping."
                ),
                job=job_id,
            )

    def validate_job_dependencies(
        self,
        jobs: dict[str, Any],
        file_path: Path,
    ) -> None:
        graph: dict[str, set[str]] = defaultdict(set)

        for job_id, job in jobs.items():
            if not isinstance(job, dict):
                continue

            needs = job.get("needs", [])

            if isinstance(needs, str):
                needs = [needs]

            if not isinstance(needs, list):
                self.add_finding(
                    "error",
                    "INVALID_JOB_NEEDS",
                    file_path,
                    "Job needs must be a string or list of strings.",
                    job=str(job_id),
                )
                continue

            for dependency in needs:
                if not isinstance(dependency, str):
                    self.add_finding(
                        "error",
                        "INVALID_JOB_DEPENDENCY",
                        file_path,
                        "Job dependency names must be strings.",
                        job=str(job_id),
                    )
                    continue

                if dependency not in jobs:
                    self.add_finding(
                        "error",
                        "UNKNOWN_JOB_DEPENDENCY",
                        file_path,
                        (
                            "Job depends on unknown job "
                            f"{dependency!r}."
                        ),
                        job=str(job_id),
                    )
                    continue

                if dependency == job_id:
                    self.add_finding(
                        "error",
                        "SELF_JOB_DEPENDENCY",
                        file_path,
                        "Job cannot depend on itself.",
                        job=str(job_id),
                    )
                    continue

                graph[str(job_id)].add(dependency)

        # Three-colour DFS for cycle detection.
        state: dict[str, int] = {}
        stack: list[str] = []
        reported: set[tuple[str, ...]] = set()

        def visit(node: str) -> None:
            state[node] = 1
            stack.append(node)

            for dependency in sorted(
                graph.get(node, set())
            ):
                if state.get(dependency, 0) == 0:
                    visit(dependency)

                elif state.get(dependency) == 1:
                    start = stack.index(dependency)

                    cycle = tuple(
                        stack[start:] + [dependency]
                    )

                    if cycle not in reported:
                        reported.add(cycle)

                        self.add_finding(
                            "error",
                            "JOB_DEPENDENCY_CYCLE",
                            file_path,
                            (
                                "Circular job dependency detected: "
                                + " -> ".join(cycle)
                            ),
                            job=node,
                        )

            stack.pop()
            state[node] = 2

        for node in sorted(graph):
            if state.get(node, 0) == 0:
                visit(node)

    def validate_job_outputs(
        self,
        job: dict[str, Any],
        file_path: Path,
        job_id: str,
    ) -> None:
        outputs = job.get("outputs")

        if outputs is not None and not isinstance(
            outputs,
            dict,
        ):
            self.add_finding(
                "error",
                "INVALID_JOB_OUTPUTS",
                file_path,
                "Job outputs must be a mapping.",
                job=job_id,
            )

        if isinstance(outputs, dict):
            for name, value in outputs.items():
                if not isinstance(name, str):
                    self.add_finding(
                        "error",
                        "INVALID_JOB_OUTPUT_NAME",
                        file_path,
                        "Job output names must be strings.",
                        job=job_id,
                    )

                if not isinstance(value, str):
                    self.add_finding(
                        "warning",
                        "UNUSUAL_JOB_OUTPUT",
                        file_path,
                        (
                            f"Job output {name!r} should be "
                            "a string or expression."
                        ),
                        job=job_id,
                    )

    def validate_environment(
        self,
        job: dict[str, Any],
        file_path: Path,
        job_id: str,
    ) -> None:
        environment = job.get("environment")

        if environment is None:
            return

        if isinstance(environment, str):
            if not environment.strip():
                self.add_finding(
                    "error",
                    "EMPTY_DEPLOYMENT_ENVIRONMENT",
                    file_path,
                    "Deployment environment cannot be empty.",
                    job=job_id,
                )
            return

        if not isinstance(environment, dict):
            self.add_finding(
                "error",
                "INVALID_DEPLOYMENT_ENVIRONMENT",
                file_path,
                "Job environment must be a string or mapping.",
                job=job_id,
            )
            return

        if not isinstance(environment.get("name"), str):
            self.add_finding(
                "error",
                "DEPLOYMENT_ENVIRONMENT_NAME_MISSING",
                file_path,
                "Environment mapping must define a name.",
                job=job_id,
            )

        url = environment.get("url")

        if url is not None and not isinstance(url, str):
            self.add_finding(
                "warning",
                "INVALID_DEPLOYMENT_ENVIRONMENT_URL",
                file_path,
                "Environment URL should be a string or expression.",
                job=job_id,
            )

    def validate_jobs(
        self,
        workflow: dict[str, Any],
        file_path: Path,
    ) -> None:
        jobs = workflow.get("jobs")

        if not isinstance(jobs, dict) or not jobs:
            self.add_finding(
                "error",
                "JOBS_MISSING",
                file_path,
                "Workflow must define a non-empty jobs mapping.",
            )
            return

        self.validate_job_dependencies(
            jobs,
            file_path,
        )

        for job_id, job in jobs.items():
            job_name = str(job_id)

            self.stats.jobs_checked += 1

            if (
                not isinstance(job_id, str)
                or not JOB_ID_PATTERN.fullmatch(job_name)
            ):
                self.add_finding(
                    "error",
                    "INVALID_JOB_ID",
                    file_path,
                    f"Invalid job identifier: {job_name!r}.",
                    job=job_name,
                )

            if not isinstance(job, dict):
                self.add_finding(
                    "error",
                    "INVALID_JOB_CONFIGURATION",
                    file_path,
                    "Job configuration must be a mapping.",
                    job=job_name,
                )
                continue

            self.validate_runner(
                job,
                file_path,
                job_name,
            )

            if "permissions" in job:
                self.validate_permissions(
                    job["permissions"],
                    file_path,
                    "Job-level",
                    job_name,
                )

            if (
                "env" in job
                and not isinstance(job["env"], dict)
            ):
                self.add_finding(
                    "error",
                    "INVALID_JOB_ENV",
                    file_path,
                    "Job env must be a mapping.",
                    job=job_name,
                )

            self.validate_environment(
                job,
                file_path,
                job_name,
            )

            self.validate_job_outputs(
                job,
                file_path,
                job_name,
            )

            if "uses" in job:
                reference = job["uses"]

                if not isinstance(reference, str):
                    self.add_finding(
                        "error",
                        "INVALID_REUSABLE_WORKFLOW_REFERENCE",
                        file_path,
                        "Reusable workflow uses must be a string.",
                        job=job_name,
                    )
                else:
                    self.validate_reusable_workflow(
                        reference,
                        file_path,
                        job_name,
                    )

                if (
                    "with" in job
                    and not isinstance(job["with"], dict)
                ):
                    self.add_finding(
                        "error",
                        "INVALID_REUSABLE_WORKFLOW_INPUTS",
                        file_path,
                        "Reusable workflow with must be a mapping.",
                        job=job_name,
                    )

                if "secrets" in job and not (
                    isinstance(job["secrets"], dict)
                    or job["secrets"] == "inherit"
                ):
                    self.add_finding(
                        "error",
                        "INVALID_REUSABLE_WORKFLOW_SECRETS",
                        file_path,
                        (
                            "Reusable workflow secrets must be "
                            "a mapping or inherit."
                        ),
                        job=job_name,
                    )

                continue

            self.validate_timeout(
                job,
                file_path,
                job_name,
            )

            steps = job.get("steps")

            if not isinstance(steps, list) or not steps:
                self.add_finding(
                    "error",
                    "JOB_STEPS_MISSING",
                    file_path,
                    (
                        "Executable job must define "
                        "a non-empty steps list."
                    ),
                    job=job_name,
                )
                continue

            for index, step in enumerate(steps, 1):
                self.validate_step(
                    step,
                    file_path,
                    job_name,
                    index,
                )

    # -------------------------------------------------------------------------
    # Workflow concurrency
    # -------------------------------------------------------------------------

    def validate_concurrency(
        self,
        workflow: dict[str, Any],
        file_path: Path,
    ) -> None:
        concurrency = workflow.get("concurrency")

        if concurrency is None:
            self.add_finding(
                "warning",
                "CONCURRENCY_NOT_CONFIGURED",
                file_path,
                "Workflow has no concurrency configuration.",
            )
            return

        if isinstance(concurrency, str):
            if not concurrency.strip():
                self.add_finding(
                    "error",
                    "EMPTY_CONCURRENCY_GROUP",
                    file_path,
                    "Concurrency group cannot be empty.",
                )
            return

        if not isinstance(concurrency, dict):
            self.add_finding(
                "error",
                "INVALID_CONCURRENCY",
                file_path,
                "Concurrency must be a string or mapping.",
            )
            return

        group = concurrency.get("group")

        if not isinstance(group, str) or not group.strip():
            self.add_finding(
                "error",
                "CONCURRENCY_GROUP_MISSING",
                file_path,
                "Concurrency mapping must define a non-empty group.",
            )

        cancel = concurrency.get("cancel-in-progress")

        if cancel is not None and not isinstance(
            cancel,
            (bool, str),
        ):
            self.add_finding(
                "error",
                "INVALID_CANCEL_IN_PROGRESS",
                file_path,
                "cancel-in-progress must be a boolean or expression.",
            )

    # -------------------------------------------------------------------------
    # Workflow validation
    # -------------------------------------------------------------------------

    def validate_workflow(
        self,
        file_path: Path,
    ) -> None:
        self.stats.workflows_checked += 1

        workflow = self.load_yaml(file_path)

        if workflow is None:
            return

        self.workflow_documents[file_path] = workflow

        self.validate_top_level_keys(
            workflow,
            file_path,
        )

        triggers = self.validate_triggers(
            workflow,
            file_path,
        )

        if "permissions" not in workflow:
            self.add_finding(
                "warning",
                "WORKFLOW_PERMISSIONS_UNSPECIFIED",
                file_path,
                (
                    "Workflow does not explicitly declare permissions. "
                    "Consider permissions: {} and grant access per job."
                ),
            )
        else:
            self.validate_permissions(
                workflow["permissions"],
                file_path,
                "Workflow-level",
            )

        self.validate_concurrency(
            workflow,
            file_path,
        )

        self.validate_security_sensitive_triggers(
            triggers,
            workflow,
            file_path,
        )

        self.validate_jobs(
            workflow,
            file_path,
        )

        for key in ("env", "defaults"):
            if key in workflow:
                self.validate_untrusted_expressions(
                    workflow[key],
                    file_path,
                )

                self.validate_expression_contexts(
                    workflow[key],
                    file_path,
                )

    # -------------------------------------------------------------------------
    # Cross-workflow validation
    # -------------------------------------------------------------------------

    def validate_workflow_relationships(self) -> None:
        """Check local reusable workflow references."""

        known_workflows = {
            path.resolve()
            for path in self.workflow_documents
        }

        for file_path, workflow in self.workflow_documents.items():
            jobs = workflow.get("jobs", {})

            if not isinstance(jobs, dict):
                continue

            for job_id, job in jobs.items():
                if not isinstance(job, dict):
                    continue

                reference = job.get("uses")

                if (
                    not isinstance(reference, str)
                    or not reference.startswith("./")
                ):
                    continue

                path_text = reference.partition("@")[0]

                resolved = self.resolve_local_path(
                    path_text,
                    file_path,
                )

                if resolved is None:
                    continue

                if (
                    resolved.is_file()
                    and resolved.resolve() not in known_workflows
                ):
                    self.add_finding(
                        "warning",
                        "REUSABLE_WORKFLOW_NOT_DISCOVERED",
                        file_path,
                        (
                            "Local reusable workflow exists but was "
                            "not included in the workflow discovery set."
                        ),
                        job=str(job_id),
                    )

    # -------------------------------------------------------------------------
    # Optional actionlint
    # -------------------------------------------------------------------------

    def run_actionlint_check(
        self,
        workflows: list[Path],
    ) -> None:
        executable = shutil.which("actionlint")

        self.stats.actionlint_available = bool(executable)

        if not self.run_actionlint:
            return

        if not executable:
            self.add_finding(
                "warning",
                "ACTIONLINT_NOT_INSTALLED",
                self.workflow_root,
                "actionlint was requested but is not installed.",
            )
            return

        if not workflows:
            return

        self.stats.actionlint_executed = True

        command = [
            executable,
            "-color=false",
            *[
                str(path.relative_to(self.root))
                for path in workflows
            ],
        ]

        try:
            completed = subprocess.run(
                command,
                cwd=self.root,
                capture_output=True,
                text=True,
                check=False,
                timeout=DEFAULT_ACTIONLINT_TIMEOUT,
            )

            output = (
                completed.stdout
                + "\n"
                + completed.stderr
            ).strip()

            if completed.returncode == 0:
                return

            if not output:
                output = (
                    "actionlint exited with status "
                    f"{completed.returncode}."
                )

            for line in output.splitlines():
                match = re.match(
                    r"^(.*?):(\d+):(\d+):\s*(.*)$",
                    line.strip(),
                )

                if match:
                    _, raw_line, raw_column, message = (
                        match.groups()
                    )

                    self.add_finding(
                        "error",
                        "ACTIONLINT",
                        workflows[0],
                        message,
                        line=int(raw_line),
                        column=int(raw_column),
                    )
                else:
                    self.add_finding(
                        "error",
                        "ACTIONLINT",
                        workflows[0],
                        line.strip(),
                    )

        except subprocess.TimeoutExpired:
            self.add_finding(
                "error",
                "ACTIONLINT_TIMEOUT",
                self.workflow_root,
                "actionlint execution timed out.",
            )

        except OSError as exc:
            self.add_finding(
                "error",
                "ACTIONLINT_EXECUTION_ERROR",
                self.workflow_root,
                str(exc),
            )

    # -------------------------------------------------------------------------
    # Main validation
    # -------------------------------------------------------------------------

    def run(self) -> bool:
        workflows = self.discover_workflows()

        for workflow in workflows:
            self.validate_workflow(workflow)

        self.validate_workflow_relationships()

        self.run_actionlint_check(workflows)

        if self.strict:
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
                    step=finding.step,
                    line=finding.line,
                    column=finding.column,
                )
                for finding in self.findings
            ]

        self.findings.sort(
            key=lambda item: (
                item.file,
                item.line or 0,
                item.job or "",
                item.step or 0,
                item.code,
                item.message,
            )
        )

        for finding in self.findings:
            self.github_annotation(finding)

        self.write_github_summary()

        return self.error_count() == 0

    # -------------------------------------------------------------------------
    # Report data
    # -------------------------------------------------------------------------

    def report_data(self) -> dict[str, Any]:
        errors = self.error_count()
        warnings = self.warning_count()

        return {
            "tool": (
                "MedOrbits GitHub Actions Workflow Validator"
            ),
            "policy_id": POLICY_ID,
            "version": VERSION,
            "started_at": self.started_at.isoformat(),
            "finished_at": datetime.now(
                timezone.utc
            ).isoformat(),
            "repository": str(self.root),
            "status": (
                "FAILED"
                if errors
                else "PASSED"
            ),
            "strict": self.strict,
            "changed_only": self.changed_only,
            "statistics": asdict(self.stats),
            "summary": {
                "errors": errors,
                "warnings": warnings,
                "info": self.info_count(),
                "passed": errors == 0,
            },
            "findings": [
                finding.to_dict()
                for finding in self.findings
            ],
        }

    # -------------------------------------------------------------------------
    # Report directory safety
    # -------------------------------------------------------------------------

    def safe_report_directory(self) -> Path:
        if self.report_dir.is_absolute():
            raise ValueError(
                "Report directory must be repository-relative."
            )

        if ".." in self.report_dir.parts:
            raise ValueError(
                "Report directory must not contain parent traversal."
            )

        directory = self.root / self.report_dir

        if not self.is_inside_repository(directory):
            raise ValueError(
                "Report directory resolves outside the repository."
            )

        current = self.root

        for part in self.report_dir.parts:
            current = current / part

            if current.is_symlink():
                raise ValueError(
                    "Report directory contains a symbolic link."
                )

        directory.mkdir(
            parents=True,
            exist_ok=True,
        )

        if not directory.is_dir():
            raise ValueError(
                "Report path is not a directory."
            )

        return directory

    def write_report_file(
        self,
        file_path: Path,
        content: str,
    ) -> None:
        if file_path.exists() or file_path.is_symlink():
            raise FileExistsError(
                f"Report already exists: {self.relative(file_path)}"
            )

        if not self.is_inside_repository(file_path):
            raise ValueError(
                "Report file resolves outside the repository."
            )

        if self.has_symlink_component(file_path):
            raise ValueError(
                "Report file path contains a symbolic link."
            )

        encoded = content.encode("utf-8")

        if len(encoded) > MAX_REPORT_SIZE:
            raise ValueError(
                "Generated report exceeds the size limit."
            )

        # Exclusive creation prevents overwriting an existing report.
        with file_path.open(
            "x",
            encoding="utf-8",
            newline="\n",
        ) as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

    def write_reports(self) -> bool:
        if not self.generate_reports:
            return True

        try:
            directory = self.safe_report_directory()

            timestamp = datetime.now(
                timezone.utc
            ).strftime("%Y%m%dT%H%M%SZ")

            suffix = f"{timestamp}-{os.getpid()}"

            json_path = directory / (
                f"workflow-validation-{suffix}.json"
            )

            markdown_path = directory / (
                f"workflow-validation-{suffix}.md"
            )

            data = self.report_data()

            json_content = (
                json.dumps(
                    data,
                    indent=2,
                    ensure_ascii=False,
                )
                + "\n"
            )

            markdown_content = (
                self.render_markdown_report(data)
            )

            self.write_report_file(
                json_path,
                json_content,
            )

            self.write_report_file(
                markdown_path,
                markdown_content,
            )

            LOGGER.info(
                "Reports written to %s",
                self.relative(directory),
            )

            return True

        except (
            OSError,
            ValueError,
            RuntimeError,
        ) as exc:
            LOGGER.error(
                "Unable to write validation reports: %s",
                exc,
            )
            return False

    # -------------------------------------------------------------------------
    # Markdown report
    # -------------------------------------------------------------------------

    def render_markdown_report(
        self,
        data: dict[str, Any],
    ) -> str:
        summary = data["summary"]
        stats = data["statistics"]

        lines = [
            "# MedOrbits Workflow Validation Report",
            "",
            f"- Policy: `{POLICY_ID}`",
            f"- Version: `{VERSION}`",
            f"- Timestamp: `{data['finished_at']}`",
            f"- Repository: `{self.root}`",
            f"- Status: **{data['status']}**",
            f"- Strict mode: `{self.strict}`",
            f"- Changed-only mode: `{self.changed_only}`",
            "",
            "## Statistics",
            "",
            "| Metric | Result |",
            "|---|---:|",
            (
                f"| Workflows discovered | "
                f"{stats['workflows_discovered']} |"
            ),
            (
                f"| Workflows checked | "
                f"{stats['workflows_checked']} |"
            ),
            (
                f"| Jobs checked | "
                f"{stats['jobs_checked']} |"
            ),
            (
                f"| Steps checked | "
                f"{stats['steps_checked']} |"
            ),
            (
                f"| Local actions checked | "
                f"{stats['local_actions_checked']} |"
            ),
            (
                f"| Reusable workflows checked | "
                f"{stats['reusable_workflows_checked']} |"
            ),
            (
                f"| Action metadata checked | "
                f"{stats['action_metadata_checked']} |"
            ),
            f"| Errors | {summary['errors']} |",
            f"| Warnings | {summary['warnings']} |",
            f"| Informational | {summary['info']} |",
            "",
            "## Findings",
            "",
        ]

        if not self.findings:
            lines.append("No findings.")
        else:
            lines.extend([
                "| Severity | Code | Location | Message |",
                "|---|---|---|---|",
            ])

            for finding in self.findings:
                location = finding.file

                if finding.line is not None:
                    location += f":{finding.line}"

                if finding.job:
                    location += f" / {finding.job}"

                if finding.step is not None:
                    location += f" / step {finding.step}"

                message = (
                    finding.message
                    .replace("|", "\\|")
                    .replace("\n", " ")
                )

                lines.append(
                    f"| {finding.severity} "
                    f"| `{finding.code}` "
                    f"| `{location}` "
                    f"| {message} |"
                )

        lines.extend([
            "",
            "## Security coverage",
            "",
            "- Workflow YAML syntax and structure",
            "- Duplicate YAML key detection",
            "- Trigger configuration",
            "- Workflow and job permissions",
            "- Action reference validation and SHA pinning",
            "- Local action paths and metadata",
            "- Reusable workflow references",
            "- Job dependency graph and cycle detection",
            "- Shell command patterns",
            "- Untrusted event expression interpolation",
            "- Checkout credential persistence",
            "- Workflow concurrency and job timeouts",
            "- Deployment environment and job output structure",
            "- Optional actionlint integration",
            "",
            "## Execution limitations",
            "",
            "- Analysis is static and does not execute workflow commands.",
            "- Actions are not executed.",
            "- Remote action source code is not downloaded or inspected.",
            "- GitHub-hosted runtime behavior is not simulated.",
            "- Findings require maintainer review.",
            "- Passing this validator does not establish complete security.",
            "",
        ])

        return "\n".join(lines)

    # -------------------------------------------------------------------------
    # Console output
    # -------------------------------------------------------------------------

    def report_console(
        self,
        json_output: bool = False,
        quiet: bool = False,
    ) -> None:
        data = self.report_data()

        if json_output:
            print(
                json.dumps(
                    data,
                    indent=2,
                    ensure_ascii=False,
                )
            )
            return

        if quiet:
            print(
                f"{data['status']}: "
                f"{self.stats.workflows_checked} workflow(s), "
                f"{self.error_count()} error(s), "
                f"{self.warning_count()} warning(s)"
            )
            return

        print(
            "\nMedOrbits - GitHub Actions Workflow Validation"
        )
        print("=" * 64)

        print(f"Version             : {VERSION}")
        print(f"Repository          : {self.root}")
        print(
            f"Workflows discovered: "
            f"{self.stats.workflows_discovered}"
        )
        print(
            f"Workflows checked   : "
            f"{self.stats.workflows_checked}"
        )
        print(
            f"Jobs checked        : "
            f"{self.stats.jobs_checked}"
        )
        print(
            f"Steps checked       : "
            f"{self.stats.steps_checked}"
        )
        print(
            f"Local actions       : "
            f"{self.stats.local_actions_checked}"
        )
        print(
            f"Reusable workflows  : "
            f"{self.stats.reusable_workflows_checked}"
        )
        print(
            f"Action metadata     : "
            f"{self.stats.action_metadata_checked}"
        )
        print(f"Errors              : {self.error_count()}")
        print(f"Warnings            : {self.warning_count()}")
        print(f"Informational       : {self.info_count()}")

        if self.stats.actionlint_available:
            actionlint_status = (
                "executed"
                if self.stats.actionlint_executed
                else "available"
            )
        else:
            actionlint_status = "not installed"

        print(f"actionlint          : {actionlint_status}")

        for finding in self.findings:
            location = finding.file

            if finding.line is not None:
                location += f":{finding.line}"

            if finding.column is not None:
                location += f":{finding.column}"

            if finding.job:
                location += f" [job: {finding.job}]"

            if finding.step is not None:
                location += f" [step: {finding.step}]"

            print(
                f"\n[{finding.severity.upper()}] "
                f"{finding.code}"
            )
            print(f"  {location}")
            print(f"  {finding.message}")

        print("\n" + "-" * 64)

        print(
            "RESULT: FAILED"
            if self.error_count()
            else "RESULT: PASSED"
        )

        print("=" * 64)


# =============================================================================
# CLI
# =============================================================================

def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Advanced MedOrbits GitHub Actions workflow validator."
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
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
        help="Output machine-readable JSON to stdout.",
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable diagnostic logging.",
    )

    parser.add_argument(
        "--quiet",
        action="store_true",
        help="Print only the final validation summary.",
    )

    parser.add_argument(
        "--changed",
        action="store_true",
        help=(
            "Validate changed and untracked workflow files. "
            "Uses Git diff against HEAD and untracked-file discovery."
        ),
    )

    parser.add_argument(
        "--actionlint",
        action="store_true",
        help="Run actionlint as an additional validator.",
    )

    parser.add_argument(
        "--no-report",
        action="store_true",
        help="Do not write JSON or Markdown reports.",
    )

    parser.add_argument(
        "--report-dir",
        type=Path,
        default=DEFAULT_REPORT_DIRECTORY,
        help="Repository-relative report directory.",
    )

    parser.add_argument(
        "--no-github-annotations",
        action="store_true",
        help="Disable GitHub workflow command annotations.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"MedOrbits Workflow Validator {VERSION}",
    )

    args = parser.parse_args()

    if args.quiet and args.verbose:
        parser.error(
            "--quiet and --verbose cannot be used together."
        )

    if (
        args.report_dir.is_absolute()
        or ".." in args.report_dir.parts
    ):
        parser.error(
            "--report-dir must be a safe repository-relative path."
        )

    return args


# =============================================================================
# Entry point
# =============================================================================

def main() -> int:
    args = parse_arguments()

    logging.basicConfig(
        level=(
            logging.DEBUG
            if args.verbose
            else logging.INFO
        ),
        format="%(levelname)s: %(message)s",
    )

    root = args.root.expanduser().resolve()

    if not root.is_dir():
        print(
            f"ERROR: Repository root is not a directory: {root}",
            file=sys.stderr,
        )
        return 2

    validator = WorkflowValidator(
        root=root,
        strict=args.strict,
        verbose=args.verbose,
        changed_only=args.changed,
        actionlint=args.actionlint,
        report=not args.no_report and not args.json,
        report_dir=args.report_dir,
        github_annotations=not args.no_github_annotations,
    )

    try:
        passed = validator.run()

        validator.report_console(
            json_output=args.json,
            quiet=args.quiet,
        )

        report_ok = True

        if not args.no_report and not args.json:
            report_ok = validator.write_reports()

        if not report_ok:
            return 2

        return 0 if passed else 1

    except KeyboardInterrupt:
        print(
            "\nWorkflow validation interrupted.",
            file=sys.stderr,
        )
        return 130

    except Exception:
        LOGGER.exception(
            "Unexpected MedOrbits workflow validation failure."
        )
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
