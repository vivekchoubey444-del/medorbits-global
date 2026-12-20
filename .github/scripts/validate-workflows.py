#!/usr/bin/env python3
#
# MedOrbits - Advanced GitHub Actions Workflow Validator
# File: .github/scripts/validate-workflows.py
# Version: 3.0.0
#
# Purpose:
#     - Discover and validate GitHub Actions workflow YAML files.
#     - Reject duplicate YAML keys and malformed workflow documents.
#     - Validate workflow triggers, jobs, steps and reusable workflows.
#     - Validate permissions at workflow and job level.
#     - Detect excessive permissions and missing least-privilege settings.
#     - Validate runners, timeouts, concurrency and job dependencies.
#     - Detect circular job dependencies and unknown needs references.
#     - Validate remote action references and recommend immutable SHA pins.
#     - Validate local action directories and action metadata.
#     - Validate local reusable workflow references.
#     - Inspect action.yml/action.yaml metadata.
#     - Detect suspicious shell commands and deprecated workflow commands.
#     - Detect unsafe GitHub expression interpolation.
#     - Inspect pull_request_target and workflow_run security risks.
#     - Inspect checkout credential persistence and unsafe checkout patterns.
#     - Detect dangerous script injection patterns.
#     - Validate environment, outputs, artifacts and deployment configuration.
#     - Optionally run actionlint when installed.
#     - Support GitHub Actions annotations and job summaries.
#     - Generate JSON and Markdown reports.
#     - Support strict, changed-files, JSON, quiet and CI modes.
#     - Provide deterministic output and non-zero CI exit codes.
#
# Requirements:
#     Python 3.10+
#     PyYAML
#
# Optional:
#     actionlint
#     Git
#
# Install:
#     python -m pip install PyYAML
#
# Usage:
#     python .github/scripts/validate-workflows.py
#     python .github/scripts/validate-workflows.py —strict
#     python .github/scripts/validate-workflows.py —json
#     python .github/scripts/validate-workflows.py —root .
#     python .github/scripts/validate-workflows.py —verbose
#     python .github/scripts/validate-workflows.py —actionlint
#     python .github/scripts/validate-workflows.py —changed
#     python .github/scripts/validate-workflows.py —no-report
#
# Exit codes:
#     0 = Validation passed
#     1 = Validation errors
#     2 = Invalid configuration or execution failure
#     130 = Interrupted
#
# Security:
#     - Does not execute workflow commands.
#     - Does not execute actions.
#     - Does not access GitHub credentials.
#     - Does not modify workflow files.
#     - Does not automatically fix or rewrite YAML.
#     - Does not fetch remote actions or workflows.
#

from __future__ import annotations

import argparse
import fnmatch
import json
import logging
import os
import re
import shutil
import subprocess
import sys

from collections import defaultdict
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath
from typing import Any, Iterable


try:
    import yaml
except ImportError:
    print(
        “ERROR: PyYAML is required. Install with: “
        “python -m pip install PyYAML”,
        file=sys.stderr,
    )
    raise SystemExit(2)


VERSION = “3.0.0”

LOGGER = logging.getLogger(“medorbits.validate_workflows”)

WORKFLOW_DIRECTORY = Path(“.github/workflows”)
MAX_WORKFLOW_SIZE = 2 * 1024 * 1024
MAX_ACTION_METADATA_SIZE = 1024 * 1024
MAX_REPORT_SIZE = 10 * 1024 * 1024

VALID_PERMISSION_LEVELS = {“read”, “write”, “none”}

VALID_PERMISSION_NAMES = {
    “actions”,
    “attestations”,
    “checks”,
    “contents”,
    “deployments”,
    “discussions”,
    “id-token”,
    “issues”,
    “models”,
    “packages”,
    “pages”,
    “pull-requests”,
    “repository-projects”,
    “security-events”,
    “statuses”,
}

KNOWN_TRIGGERS = {
    “branch_protection_rule”,
    “check_run”,
    “check_suite”,
    “create”,
    “delete”,
    “deployment”,
    “deployment_status”,
    “discussion”,
    “discussion_comment”,
    “fork”,
    “gollum”,
    “issue_comment”,
    “issues”,
    “label”,
    “merge_group”,
    “milestone”,
    “page_build”,
    “public”,
    “pull_request”,
    “pull_request_review”,
    “pull_request_review_comment”,
    “pull_request_target”,
    “push”,
    “registry_package”,
    “release”,
    “repository_dispatch”,
    “schedule”,
    “status”,
    “watch”,
    “workflow_call”,
    “workflow_dispatch”,
    “workflow_run”,
}

IGNORED_DIRECTORY_NAMES = {
    “.git”,
    “.venv”,
    “venv”,
    “node_modules”,
    “__pycache__”,
    “dist”,
    “build”,
    “coverage”,
}

JOB_ID_PATTERN = re.compile(r”^[A-Za-z_][A-Za-z0-9_-]*$”)
FULL_SHA_PATTERN = re.compile(r”^[a-fA-F0-9]{40}$”)

REMOTE_ACTION_PATTERN = re.compile(
    r”^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+”
    r”(?:/[^@\s]+)?@([^@\s]+)$”
)

LOCAL_REFERENCE_PATTERN = re.compile(r”^\./“)

EXPRESSION_PATTERN = re.compile(r”\$\{\{.*?\}\}”, re.DOTALL)
UNTERMINATED_EXPRESSION_PATTERN = re.compile(r”\$\{\{|\}\}”)

DEPRECATED_COMMAND_PATTERN = re.compile(
    r”::(?:set-output|save-state)\s+”,
    re.IGNORECASE,
)

SUSPICIOUS_SHELL_PATTERNS = (
    re.compile(r”\bcurl\b[^\n|]*\|\s*(?:sh|bash)\b”, re.IGNORECASE),
    re.compile(r”\bwget\b[^\n|]*\|\s*(?:sh|bash)\b”, re.IGNORECASE),
    re.compile(r”\beval\s+\$”, re.IGNORECASE),
    re.compile(r”\bbase64\s+—decode\b.*\|\s*(?:sh|bash)\b”, re.IGNORECASE),
    re.compile(r”\bchmod\s+\+x\b.*&&.*\b(?:sh|bash)\b”, re.IGNORECASE),
)

UNTRUSTED_CONTEXT_PATTERN = re.compile(
    r”\$\{\{\s*github\.event\.”
    r”(?:issue|comment|pull_request|review|discussion)”
    r”[^}]*\}\}”,
    re.IGNORECASE,
)

SHELL_INJECTION_PATTERN = re.compile(
    r”\$\{\{\s*github\.event\.”
    r”(?:issue|comment|pull_request|review|discussion)”
    r”[^}]*\}\}”,
    re.IGNORECASE,
)

SECRET_EXPOSURE_PATTERN = re.compile(
    r”\$\{\{\s*secrets\.[^}]+\}\}”,
    re.IGNORECASE,
)

ACTION_METADATA_NAMES = (“action.yml”, “action.yaml”)

ACTION_TYPES = {“composite”, “docker”, “node12”, “node16”, “node20”, “node24”}

SUPPORTED_SHELLS = {
    “bash”,
    “sh”,
    “pwsh”,
    “powershell”,
    “cmd”,
    “python”,
}

SAFE_CHECKOUT_MAJOR_VERSIONS = {“v4”, “v5”, “v6”}

DEFAULT_REPORT_DIRECTORY = Path(“.github/reports/workflow-validation”)

DEFAULT_ACTIONLINT_TIMEOUT = 120

KNOWN_GITHUB_CONTEXTS = {
    “github”,
    “env”,
    “vars”,
    “secrets”,
    “inputs”,
    “needs”,
    “strategy”,
    “matrix”,
    “steps”,
    “job”,
    “runner”,
    “secrets”,
}


@dataclass(frozen=True, slots=True)
class Finding:
    “””A workflow validation finding.”””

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


class DuplicateKeyLoader(yaml.SafeLoader):
    “””Safe YAML loader rejecting duplicate keys and preserving GitHub’s on key.”””


DuplicateKeyLoader.yaml_implicit_resolvers = {
    key: list(resolvers)
    for key, resolvers in yaml.SafeLoader.yaml_implicit_resolvers.items()
}

# YAML 1.1 treats “on” as a boolean. GitHub Actions requires a string key.
for initial, resolvers in list(
    DuplicateKeyLoader.yaml_implicit_resolvers.items()
):
    DuplicateKeyLoader.yaml_implicit_resolvers[initial] = [
        (tag, regexp)
        for tag, regexp in resolvers
        if tag != “tag:yaml.org,2002:bool”
    ]

DuplicateKeyLoader.add_implicit_resolver(
    “tag:yaml.org,2002:bool”,
    re.compile(r”^(?:true|false)$”, re.IGNORECASE),
    list(“tTfF”),
)


def construct_unique_mapping(
    loader: DuplicateKeyLoader,
    node: yaml.MappingNode,
    deep: bool = False,
) -> dict[Any, Any]:
    “””Construct mappings and reject duplicate or unhashable keys.”””

    mapping: dict[Any, Any] = {}

    for key_node, value_node in node.value:
        key = loader.construct_object(key_node, deep=deep)

        try:
            duplicate = key in mapping
        except TypeError as exc:
            raise yaml.constructor.ConstructorError(
                “while constructing a mapping”,
                node.start_mark,
                “unhashable mapping key”,
                key_node.start_mark,
            ) from exc

        if duplicate:
            raise yaml.constructor.ConstructorError(
                “while constructing a mapping”,
                node.start_mark,
                f”duplicate key {key!r}”,
                key_node.start_mark,
            )

        mapping[key] = loader.construct_object(value_node, deep=deep)

    return mapping


DuplicateKeyLoader.add_constructor(
    yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG,
    construct_unique_mapping,
)


class WorkflowValidator:
    “””Advanced static validator for GitHub Actions workflows.”””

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

        self.workflow_documents: dict[Path, dict[str, Any]] = {}
        self.workflow_lines: dict[Path, list[str]] = {}
        self.action_documents: dict[Path, dict[str, Any]] = {}

        self.started_at = datetime.now(timezone.utc)
        self.changed_workflows: set[Path] | None = None

    # ——————————————————————
    # Reporting and finding management
    # ——————————————————————

    def relative(self, path: Path) -> str:
        try:
            return path.resolve(strict=False).relative_to(self.root).as_posix()
        except (ValueError, OSError, RuntimeError):
            return str(path)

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
        if severity not in {“error”, “warning”, “info”}:
            severity = “warning”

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
                “%s %s %s: %s”,
                severity.upper(),
                code,
                finding.file,
                message,
            )

    def is_inside_repository(self, path: Path) -> bool:
        try:
            path.resolve(strict=False).relative_to(self.root)
            return True
        except (ValueError, OSError, RuntimeError):
            return False

    def safe_read_text(
        self,
        path: Path,
        max_size: int,
    ) -> str:
        if not self.is_inside_repository(path):
            raise ValueError(“File resolves outside the repository.”)

        if path.is_symlink():
            raise ValueError(“Symbolic links are not permitted for workflow input.”)

        if not path.is_file():
            raise ValueError(“Expected a regular file.”)

        if path.stat().st_size > max_size:
            raise ValueError(f”File exceeds the {max_size}-byte size limit.”)

        return path.read_text(encoding=“utf-8-sig”)

    def error_count(self) -> int:
        return sum(item.severity == “error” for item in self.findings)

    def warning_count(self) -> int:
        return sum(item.severity == “warning” for item in self.findings)

    def info_count(self) -> int:
        return sum(item.severity == “info” for item in self.findings)

    # ——————————————————————
    # GitHub Actions integration
    # ——————————————————————

    def github_annotation(self, finding: Finding) -> None:
        if not self.github_annotations:
            return

        if not os.environ.get(“GITHUB_ACTIONS”):
            return

        level = {
            “error”: “error”,
            “warning”: “warning”,
            “info”: “notice”,
        }.get(finding.severity, “notice”)

        properties = [
            f”file={finding.file}”,
        ]

        if finding.line is not None:
            properties.append(f”line={finding.line}”)

        if finding.column is not None:
            properties.append(f”col={finding.column}”)

        if finding.job:
            properties.append(f”title={finding.code} ({finding.job})”)
        else:
            properties.append(f”title={finding.code}”)

        message = (
            finding.message
            .replace(“%”, “%25”)
            .replace(“\r”, “%0D”)
            .replace(“\n”, “%0A”)
            .replace(“:”, “%3A”)
            .replace(“,”, “%2C”)
        )

        print(
            f”::{level} {‘,’.join(properties)}::{message}”,
            flush=True,
        )

    def write_github_summary(self) -> None:
        summary_path = os.environ.get(“GITHUB_STEP_SUMMARY”)

        if not summary_path:
            return

        errors = self.error_count()
        warnings = self.warning_count()
        status = “FAILED” if errors else “PASSED”

        lines = [
            “# MedOrbits Workflow Validation”,
            “”,
            f”**Status:** {status}”,
            “”,
            “| Metric | Result |”,
            “|—|—:|”,
            f”| Workflows discovered | {self.stats.workflows_discovered} |”,
            f”| Workflows checked | {self.stats.workflows_checked} |”,
            f”| Jobs checked | {self.stats.jobs_checked} |”,
            f”| Steps checked | {self.stats.steps_checked} |”,
            f”| Errors | {errors} |”,
            f”| Warnings | {warnings} |”,
            “”,
        ]

        if self.findings:
            lines.extend([
                “## Findings”,
                “”,
                “| Severity | Code | File | Message |”,
                “|—|—|—|—|”,
            ])

            for finding in self.findings[:200]:
                safe_message = (
                    finding.message
                    .replace(“|”, “\\|”)
                    .replace(“\n”, “ “)
                )
                lines.append(
                    f”| {finding.severity} | `{finding.code}` “
                    f”| `{finding.file}` | {safe_message} |”
                )

        try:
            with Path(summary_path).open(“a”, encoding=“utf-8”) as handle:
                handle.write(“\n”.join(lines) + “\n”)
        except OSError as exc:
            LOGGER.warning(“Unable to write GitHub step summary: %s”, exc)

    # ——————————————————————
    # Discovery
    # ——————————————————————

    def discover_changed_workflows(self) -> set[Path] | None:
        if not self.changed_only:
            return None

        git = shutil.which(“git”)

        if not git:
            self.add_finding(
                “error”,
                “GIT_NOT_AVAILABLE”,
                self.workflow_root,
                “—changed requires Git to be installed.”,
            )
            return set()

        try:
            completed = subprocess.run(
                [
                    git,
                    “diff”,
                    “—name-only”,
                    “—diff-filter=ACMR”,
                    “HEAD”,
                ],
                cwd=self.root,
                capture_output=True,
                text=True,
                check=False,
                timeout=30,
            )

            if completed.returncode != 0:
                raise RuntimeError(
                    (completed.stderr or “Git diff failed”).strip()
                )

            changed: set[Path] = set()

            for raw in completed.stdout.splitlines():
                candidate = (self.root / raw.strip()).resolve(strict=False)

                if (
                    candidate.suffix.lower() in {“.yml”, “.yaml”}
                    and candidate.is_relative_to(self.workflow_root.resolve())
                    and candidate.is_file()
                ):
                    changed.add(candidate)

            return changed

        except (OSError, RuntimeError, subprocess.TimeoutExpired) as exc:
            self.add_finding(
                “error”,
                “CHANGED_FILE_DISCOVERY_FAILED”,
                self.workflow_root,
                str(exc),
            )
            return set()

    def discover_workflows(self) -> list[Path]:
        if not self.workflow_root.is_dir():
            self.add_finding(
                “error”,
                “WORKFLOW_DIRECTORY_MISSING”,
                self.workflow_root,
                “Missing .github/workflows directory.”,
            )
            return []

        self.changed_workflows = self.discover_changed_workflows()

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
                    if Path(filename).suffix.lower() not in {“.yml”, “.yaml”}:
                        continue

                    path = current_path / filename

                    if path.is_symlink():
                        self.add_finding(
                            “error”,
                            “WORKFLOW_SYMLINK”,
                            path,
                            “Workflow files must not be symbolic links.”,
                        )
                        continue

                    if not self.is_inside_repository(path):
                        self.add_finding(
                            “error”,
                            “WORKFLOW_PATH_ESCAPE”,
                            path,
                            “Workflow file resolves outside the repository.”,
                        )
                        continue

                    if (
                        self.changed_workflows is not None
                        and path.resolve() not in self.changed_workflows
                    ):
                        continue

                    workflows.append(path)

        except OSError as exc:
            self.add_finding(
                “error”,
                “WORKFLOW_SCAN_ERROR”,
                self.workflow_root,
                str(exc),
            )

        workflows.sort(key=lambda item: self.relative(item))

        self.stats.workflows_discovered = len(workflows)

        if not workflows:
            self.add_finding(
                “warning”,
                “NO_WORKFLOWS_FOUND”,
                self.workflow_root,
                “No workflow YAML files were discovered for validation.”,
            )

        return workflows

    # ——————————————————————
    # YAML parsing and structural validation
    # ——————————————————————

    def load_yaml(
        self,
        file: Path,
        max_size: int = MAX_WORKFLOW_SIZE,
    ) -> dict[str, Any] | None:
        try:
            content = self.safe_read_text(file, max_size)
            data = yaml.load(content, Loader=DuplicateKeyLoader)

            self.workflow_lines[file] = content.splitlines()

        except yaml.YAMLError as exc:
            mark = getattr(exc, “problem_mark”, None)

            self.add_finding(
                “error”,
                “YAML_SYNTAX_ERROR”,
                file,
                str(exc),
                line=mark.line + 1 if mark else None,
                column=mark.column + 1 if mark else None,
            )
            return None

        except (OSError, UnicodeError, ValueError, RuntimeError) as exc:
            self.add_finding(
                “error”,
                “FILE_READ_ERROR”,
                file,
                str(exc),
            )
            return None

        if not isinstance(data, dict):
            self.add_finding(
                “error”,
                “INVALID_WORKFLOW_ROOT”,
                file,
                “Workflow YAML must contain a mapping at its root.”,
            )
            return None

        return data

    def validate_top_level_keys(
        self,
        workflow: dict[str, Any],
        file: Path,
    ) -> None:
        allowed = {
            “name”,
            “run-name”,
            “on”,
            “permissions”,
            “env”,
            “defaults”,
            “concurrency”,
            “jobs”,
        }

        for key in workflow:
            if key not in allowed:
                self.add_finding(
                    “warning”,
                    “UNKNOWN_WORKFLOW_KEY”,
                    file,
                    f”Unrecognized top-level workflow key: {key!r}.”,
                )

        if “name” in workflow and not isinstance(workflow[“name”], str):
            self.add_finding(
                “error”,
                “INVALID_WORKFLOW_NAME”,
                file,
                “Workflow name must be a string.”,
            )

        for key in (“env”, “defaults”):
            if key in workflow and not isinstance(workflow[key], dict):
                self.add_finding(
                    “error”,
                    “INVALID_WORKFLOW_MAPPING”,
                    file,
                    f”Workflow {key} must be a mapping.”,
                )

    def validate_triggers(
        self,
        workflow: dict[str, Any],
        file: Path,
    ) -> set[str]:
        config = workflow.get(“on”)

        if config is None:
            self.add_finding(
                “error”,
                “TRIGGERS_MISSING”,
                file,
                “Workflow must declare at least one trigger under on.”,
            )
            return set()

        if isinstance(config, str):
            triggers = {config}

        elif isinstance(config, list):
            if not config or not all(isinstance(item, str) for item in config):
                self.add_finding(
                    “error”,
                    “INVALID_TRIGGER_LIST”,
                    file,
                    “Trigger list must contain string event names.”,
                )
                return set()
            triggers = set(config)

        elif isinstance(config, dict):
            if not config or not all(isinstance(item, str) for item in config):
                self.add_finding(
                    “error”,
                    “INVALID_TRIGGER_MAPPING”,
                    file,
                    “Trigger mapping must contain string event names.”,
                )
                return set()
            triggers = set(config)

        else:
            self.add_finding(
                “error”,
                “INVALID_TRIGGER_CONFIGURATION”,
                file,
                “The on declaration must be a string, list, or mapping.”,
            )
            return set()

        for trigger in sorted(triggers):
            if trigger not in KNOWN_TRIGGERS:
                self.add_finding(
                    “warning”,
                    “UNKNOWN_TRIGGER”,
                    file,
                    f”Unrecognized workflow trigger: {trigger!r}.”,
                )

        return triggers

    # ——————————————————————
    # Permissions and security
    # ——————————————————————

    def validate_permissions(
        self,
        permissions: Any,
        file: Path,
        scope: str,
        job: str | None = None,
    ) -> None:
        if isinstance(permissions, str):
            if permissions == “write-all”:
                self.add_finding(
                    “error”,
                    “WRITE_ALL_PERMISSIONS”,
                    file,
                    f”{scope} uses write-all permissions.”,
                    job=job,
                )
            elif permissions == “read-all”:
                self.add_finding(
                    “warning”,
                    “READ_ALL_PERMISSIONS”,
                    file,
                    f”{scope} uses read-all permissions. Prefer explicit permissions.”,
                    job=job,
                )
            else:
                self.add_finding(
                    “error”,
                    “INVALID_PERMISSION_SHORTCUT”,
                    file,
                    f”Invalid permission shortcut: {permissions!r}.”,
                    job=job,
                )
            return

        if not isinstance(permissions, dict):
            self.add_finding(
                “error”,
                “INVALID_PERMISSION_TYPE”,
                file,
                f”{scope} permissions must be a mapping, read-all or write-all.”,
                job=job,
            )
            return

        for name, level in permissions.items():
            if not isinstance(name, str) or name not in VALID_PERMISSION_NAMES:
                self.add_finding(
                    “error”,
                    “UNKNOWN_PERMISSION”,
                    file,
                    f”Unknown permission name: {name!r}.”,
                    job=job,
                )
                continue

            if not isinstance(level, str) or level.lower() not in VALID_PERMISSION_LEVELS:
                self.add_finding(
                    “error”,
                    “INVALID_PERMISSION_LEVEL”,
                    file,
                    f”Invalid permission level for {name!r}: {level!r}.”,
                    job=job,
                )

            elif level.lower() == “write”:
                self.add_finding(
                    “info”,
                    “WRITE_PERMISSION_REVIEW”,
                    file,
                    f”{scope} grants write access to {name!r}; verify it is required.”,
                    job=job,
                )

    def validate_security_sensitive_triggers(
        self,
        triggers: set[str],
        workflow: dict[str, Any],
        file: Path,
    ) -> None:
        if “pull_request_target” in triggers:
            self.add_finding(
                “warning”,
                “PULL_REQUEST_TARGET_TRIGGER”,
                file,
                “Review privileged execution and untrusted pull request code. “
                “Never check out and execute untrusted PR code with privileged tokens.”,
            )

            jobs = workflow.get(“jobs”, {})
            if isinstance(jobs, dict):
                for job_id, job in jobs.items():
                    if not isinstance(job, dict):
                        continue

                    for step_index, step in enumerate(job.get(“steps”, []), 1):
                        if not isinstance(step, dict):
                            continue

                        uses = step.get(“uses”, “”)
                        run = step.get(“run”, “”)

                        if (
                            isinstance(uses, str)
                            and uses.startswith(“actions/checkout@“)
                        ) or isinstance(run, str):
                            self.add_finding(
                                “warning”,
                                “PR_TARGET_EXECUTION_REVIEW”,
                                file,
                                “pull_request_target workflow contains checkout “
                                “or shell execution. Verify no untrusted pull request “
                                “content is executed.”,
                                job=str(job_id),
                                step=step_index,
                            )

        if “workflow_run” in triggers:
            self.add_finding(
                “warning”,
                “WORKFLOW_RUN_TRIGGER”,
                file,
                “Review artifact handling and privileged token exposure. “
                “Artifacts from untrusted workflows must not be executed.”,
            )

        if “issue_comment” in triggers:
            self.add_finding(
                “info”,
                “ISSUE_COMMENT_TRIGGER_REVIEW”,
                file,
                “Ensure issue_comment workflows restrict privileged actions “
                “to trusted actors and intended event types.”,
            )

    def validate_untrusted_expressions(
        self,
        value: Any,
        file: Path,
        job_id: str | None = None,
        step_number: int | None = None,
        shell_context: bool = False,
    ) -> None:
        if isinstance(value, str):
            if UNTERMINATED_EXPRESSION_PATTERN.search(
                EXPRESSION_PATTERN.sub(“”, value)
            ):
                self.add_finding(
                    “warning”,
                    “POSSIBLE_INVALID_EXPRESSION”,
                    file,
                    “Possible malformed GitHub Actions expression delimiters.”,
                    job=job_id,
                    step=step_number,
                )

            if UNTRUSTED_CONTEXT_PATTERN.search(value):
                severity = “error” if shell_context else “warning”

                self.add_finding(
                    severity,
                    “UNTRUSTED_EVENT_EXPRESSION”,
                    file,
                    “Potentially untrusted GitHub event data is referenced. “
                    “Pass untrusted values through environment variables and “
                    “quote them instead of interpolating directly into shell.”,
                    job=job_id,
                    step=step_number,
                )

            if shell_context and SHELL_INJECTION_PATTERN.search(value):
                self.add_finding(
                    “error”,
                    “POTENTIAL_SHELL_INJECTION”,
                    file,
                    “Untrusted GitHub event data is interpolated into a shell “
                    “command. Use a step environment variable and safe quoting.”,
                    job=job_id,
                    step=step_number,
                )

            return

        if isinstance(value, dict):
            for nested in value.values():
                self.validate_untrusted_expressions(
                    nested,
                    file,
                    job_id,
                    step_number,
                    shell_context,
                )

        elif isinstance(value, list):
            for nested in value:
                self.validate_untrusted_expressions(
                    nested,
                    file,
                    job_id,
                    step_number,
                    shell_context,
                )

    def validate_shell_command(
        self,
        command: str,
        file: Path,
        job_id: str,
        step_number: int,
    ) -> None:
        if DEPRECATED_COMMAND_PATTERN.search(command):
            self.add_finding(
                “warning”,
                “DEPRECATED_WORKFLOW_COMMAND”,
                file,
                “Deprecated set-output/save-state command found. “
                “Use GITHUB_OUTPUT or GITHUB_STATE.”,
                job=job_id,
                step=step_number,
            )

        for pattern in SUSPICIOUS_SHELL_PATTERNS:
            if pattern.search(command):
                self.add_finding(
                    “warning”,
                    “SUSPICIOUS_SHELL_COMMAND”,
                    file,
                    “Potentially unsafe shell execution pattern detected. “
                    “Review downloaded scripts and dynamic command execution.”,
                    job=job_id,
                    step=step_number,
                )

        self.validate_untrusted_expressions(
            command,
            file,
            job_id,
            step_number,
            shell_context=True,
        )

    # ——————————————————————
    # Expressions and contexts
    # ——————————————————————

    def validate_expression_contexts(
        self,
        value: Any,
        file: Path,
        job_id: str | None = None,
        step_number: int | None = None,
    ) -> None:
        if isinstance(value, str):
            for expression in EXPRESSION_PATTERN.findall(value):
                contexts = re.findall(
                    r”\b([A-Za-z_][A-Za-z0-9_]*)\s*\.”,
                    expression,
                )

                for context in contexts:
                    if context not in KNOWN_GITHUB_CONTEXTS:
                        self.add_finding(
                            “warning”,
                            “UNKNOWN_EXPRESSION_CONTEXT”,
                            file,
                            f”Expression uses an unfamiliar context: {context!r}.”,
                            job=job_id,
                            step=step_number,
                        )

            return

        if isinstance(value, dict):
            for nested in value.values():
                self.validate_expression_contexts(
                    nested, file, job_id, step_number
                )

        elif isinstance(value, list):
            for nested in value:
                self.validate_expression_contexts(
                    nested, file, job_id, step_number
                )

    # ——————————————————————
    # Action references and local actions
    # ——————————————————————

    def resolve_local_path(
        self,
        reference: str,
        source_file: Path,
    ) -> Path | None:
        normalized = reference.replace(“\\”, “/“).strip()

        if not normalized.startswith(“./“) or “\x00” in normalized:
            self.add_finding(
                “error”,
                “INVALID_LOCAL_PATH”,
                source_file,
                f”Invalid local dependency path: {reference!r}.”,
            )
            return None

        pure = PurePosixPath(normalized[2:])

        if pure.is_absolute() or “..” in pure.parts or not pure.parts:
            self.add_finding(
                “error”,
                “LOCAL_PATH_TRAVERSAL”,
                source_file,
                f”Unsafe local dependency path: {reference!r}.”,
            )
            return None

        candidate = self.root.joinpath(*pure.parts)

        try:
            resolved = candidate.resolve(strict=False)
            resolved.relative_to(self.root)
        except (ValueError, OSError, RuntimeError):
            self.add_finding(
                “error”,
                “LOCAL_ACTION_PATH_ESCAPE”,
                source_file,
                f”Local dependency resolves outside the repository: {reference}.”,
            )
            return None

        current = self.root
        for part in pure.parts:
            current = current / part
            if current.is_symlink():
                self.add_finding(
                    “error”,
                    “LOCAL_ACTION_SYMLINK”,
                    source_file,
                    f”Local dependency contains a symbolic link: {reference}.”,
                )
                return None

        return resolved

    def validate_action_reference(
        self,
        reference: str,
        file: Path,
        job_id: str,
        step_number: int,
    ) -> None:
        if not reference or reference.strip() != reference:
            self.add_finding(
                “error”,
                “INVALID_ACTION_REFERENCE”,
                file,
                f”Invalid action reference: {reference!r}.”,
                job=job_id,
                step=step_number,
            )
            return

        if LOCAL_REFERENCE_PATTERN.match(reference):
            if “@“ in reference:
                self.add_finding(
                    “error”,
                    “LOCAL_ACTION_HAS_REF”,
                    file,
                    “Local action references must not include @ref.”,
                    job=job_id,
                    step=step_number,
                )
                return

            resolved = self.resolve_local_path(reference, file)

            if resolved is None:
                return

            self.stats.local_actions_checked += 1

            if not resolved.is_dir():
                self.add_finding(
                    “error”,
                    “LOCAL_ACTION_MISSING”,
                    file,
                    f”Local action directory does not exist: {reference}.”,
                    job=job_id,
                    step=step_number,
                )
                return

            metadata = [
                resolved / name
                for name in ACTION_METADATA_NAMES
                if (resolved / name).is_file()
            ]

            if not metadata:
                self.add_finding(
                    “error”,
                    “LOCAL_ACTION_METADATA_MISSING”,
                    file,
                    f”Local action has no action.yml/action.yaml: {reference}.”,
                    job=job_id,
                    step=step_number,
                )
            else:
                for metadata_file in metadata:
                    self.validate_action_metadata(metadata_file)

            return

        if reference.lower().startswith(“docker://“):
            image = reference[len(“docker://“):].strip()
            last_component = image.rsplit(“/“, 1)[-1]

            if not image:
                self.add_finding(
                    “error”,
                    “EMPTY_DOCKER_ACTION”,
                    file,
                    “Docker action image reference is empty.”,
                    job=job_id,
                    step=step_number,
                )
            elif “:” not in last_component and “@“ not in image:
                self.add_finding(
                    “warning”,
                    “DOCKER_ACTION_TAG_MISSING”,
                    file,
                    “Docker action should use an explicit tag or immutable digest.”,
                    job=job_id,
                    step=step_number,
                )

            return

        match = REMOTE_ACTION_PATTERN.fullmatch(reference)

        if not match:
            self.add_finding(
                “error”,
                “INVALID_ACTION_REFERENCE”,
                file,
                f”Invalid action reference: {reference!r}.”,
                job=job_id,
                step=step_number,
            )
            return

        version = match.group(1)

        if not FULL_SHA_PATTERN.fullmatch(version):
            self.add_finding(
                “warning”,
                “ACTION_NOT_SHA_PINNED”,
                file,
                f”Remote action is not pinned to a full commit SHA: {reference}.”,
                job=job_id,
                step=step_number,
            )

    # ——————————————————————
    # Action metadata validation
    # ——————————————————————

    def validate_action_metadata(self, path: Path) -> None:
        self.stats.action_metadata_checked += 1

        document = self.load_yaml(path, MAX_ACTION_METADATA_SIZE)

        if document is None:
            return

        self.action_documents[path] = document

        required = (“name”, “description”, “runs”)

        for key in required:
            if key not in document:
                self.add_finding(
                    “error”,
                    “ACTION_METADATA_REQUIRED_FIELD”,
                    path,
                    f”Action metadata is missing required field {key!r}.”,
                )

        if “name” in document and not isinstance(document[“name”], str):
            self.add_finding(
                “error”,
                “INVALID_ACTION_METADATA_NAME”,
                path,
                “Action metadata name must be a string.”,
            )

        if “description” in document and not isinstance(
            document[“description”], str
        ):
            self.add_finding(
                “error”,
                “INVALID_ACTION_METADATA_DESCRIPTION”,
                path,
                “Action metadata description must be a string.”,
            )

        runs = document.get(“runs”)

        if not isinstance(runs, dict):
            self.add_finding(
                “error”,
                “INVALID_ACTION_RUNS”,
                path,
                “Action metadata runs must be a mapping.”,
            )
            return

        using = runs.get(“using”)

        if not isinstance(using, str) or not using:
            self.add_finding(
                “error”,
                “ACTION_RUNNER_MISSING”,
                path,
                “Action metadata must define runs.using.”,
            )
            return

        if using not in ACTION_TYPES:
            self.add_finding(
                “warning”,
                “UNKNOWN_ACTION_RUNNER”,
                path,
                f”Unrecognized action runtime: {using!r}.”,
            )

        if using == “composite”:
            steps = runs.get(“steps”)

            if not isinstance(steps, list) or not steps:
                self.add_finding(
                    “error”,
                    “COMPOSITE_STEPS_MISSING”,
                    path,
                    “Composite actions must define a non-empty runs.steps list.”,
                )
            else:
                for index, step in enumerate(steps, 1):
                    if not isinstance(step, dict):
                        self.add_finding(
                            “error”,
                            “INVALID_COMPOSITE_STEP”,
                            path,
                            “Composite action step must be a mapping.”,
                            step=index,
                        )
                        continue

                    if (“uses” in step) == (“run” in step):
                        self.add_finding(
                            “error”,
                            “COMPOSITE_STEP_DEFINITION_INVALID”,
                            path,
                            “Composite step must define exactly one of uses or run.”,
                            step=index,
                        )

        elif using == “docker”:
            image = runs.get(“image”)

            if not isinstance(image, str) or not image.strip():
                self.add_finding(
                    “error”,
                    “DOCKER_ACTION_IMAGE_MISSING”,
                    path,
                    “Docker action must define runs.image.”,
                )

        elif using in {“node12”, “node16”, “node20”, “node24”}:
            main = runs.get(“main”)

            if not isinstance(main, str) or not main.strip():
                self.add_finding(
                    “error”,
                    “NODE_ACTION_MAIN_MISSING”,
                    path,
                    “Node action must define runs.main.”,
                )

        inputs = document.get(“inputs”, {})

        if inputs is not None and not isinstance(inputs, dict):
            self.add_finding(
                “error”,
                “INVALID_ACTION_INPUTS”,
                path,
                “Action metadata inputs must be a mapping.”,
            )

        if isinstance(inputs, dict):
            for input_name, input_config in inputs.items():
                if not isinstance(input_config, dict):
                    self.add_finding(
                        “error”,
                        “INVALID_ACTION_INPUT”,
                        path,
                        f”Input {input_name!r} must be a mapping.”,
                    )
                    continue

                if “required” in input_config and not isinstance(
                    input_config[“required”], bool
                ):
                    self.add_finding(
                        “error”,
                        “INVALID_ACTION_INPUT_REQUIRED”,
                        path,
                        f”Input {input_name!r} required must be boolean.”,
                    )

    # ——————————————————————
    # Steps
    # ——————————————————————

    def validate_step(
        self,
        step: Any,
        file: Path,
        job_id: str,
        step_number: int,
    ) -> None:
        self.stats.steps_checked += 1

        if not isinstance(step, dict):
            self.add_finding(
                “error”,
                “INVALID_STEP”,
                file,
                “Workflow step must be a mapping.”,
                job=job_id,
                step=step_number,
            )
            return

        has_uses = “uses” in step
        has_run = “run” in step

        if has_uses == has_run:
            self.add_finding(
                “error”,
                “STEP_ACTION_DEFINITION_INVALID”,
                file,
                “A step must define exactly one of uses or run.”,
                job=job_id,
                step=step_number,
            )

        if “id” in step:
            step_id = step[“id”]
            if not isinstance(step_id, str) or not JOB_ID_PATTERN.fullmatch(step_id):
                self.add_finding(
                    “error”,
                    “INVALID_STEP_ID”,
                    file,
                    f”Invalid step id: {step_id!r}.”,
                    job=job_id,
                    step=step_number,
                )

        if “name” in step and not isinstance(step[“name”], str):
            self.add_finding(
                “error”,
                “INVALID_STEP_NAME”,
                file,
                “Step name must be a string.”,
                job=job_id,
                step=step_number,
            )

        if has_uses:
            uses = step[“uses”]

            if not isinstance(uses, str):
                self.add_finding(
                    “error”,
                    “INVALID_STEP_USES”,
                    file,
                    “Step uses must be a string.”,
                    job=job_id,
                    step=step_number,
                )
            else:
                self.validate_action_reference(
                    uses, file, job_id, step_number
                )

                if uses.startswith(“actions/checkout@“):
                    self.validate_checkout_step(
                        step, uses, file, job_id, step_number
                    )

        if has_run:
            run = step[“run”]

            if not isinstance(run, str) or not run.strip():
                self.add_finding(
                    “error”,
                    “INVALID_RUN_COMMAND”,
                    file,
                    “Step run must contain a non-empty string.”,
                    job=job_id,
                    step=step_number,
                )
            else:
                self.validate_shell_command(
                    run, file, job_id, step_number
                )

        if “shell” in step:
            shell = step[“shell”]

            if not isinstance(shell, str) or not shell.strip():
                self.add_finding(
                    “error”,
                    “INVALID_STEP_SHELL”,
                    file,
                    “Step shell must be a non-empty string.”,
                    job=job_id,
                    step=step_number,
                )

        for field_name in (“with”, “env”, “if”, “name”):
            if field_name in step:
                self.validate_untrusted_expressions(
                    step[field_name],
                    file,
                    job_id,
                    step_number,
                )
                self.validate_expression_contexts(
                    step[field_name],
                    file,
                    job_id,
                    step_number,
                )

        if “env” in step and not isinstance(step[“env”], dict):
            self.add_finding(
                “error”,
                “INVALID_STEP_ENV”,
                file,
                “Step env must be a mapping.”,
                job=job_id,
                step=step_number,
            )

        if “with” in step and not isinstance(step[“with”], dict):
            self.add_finding(
                “error”,
                “INVALID_STEP_WITH”,
                file,
                “Step with must be a mapping.”,
                job=job_id,
                step=step_number,
            )

        if “continue-on-error” in step and not isinstance(
            step[“continue-on-error”], (bool, str)
        ):
            self.add_finding(
                “error”,
                “INVALID_CONTINUE_ON_ERROR”,
                file,
                “continue-on-error must be a boolean or expression string.”,
                job=job_id,
                step=step_number,
            )

        if “timeout-minutes” in step:
            timeout = step[“timeout-minutes”]

            if (
                isinstance(timeout, bool)
                or not isinstance(timeout, int)
                or not 1 <= timeout <= 360
            ):
                self.add_finding(
                    “error”,
                    “INVALID_STEP_TIMEOUT”,
                    file,
                    “Step timeout-minutes must be an integer between 1 and 360.”,
                    job=job_id,
                    step=step_number,
                )

    def validate_checkout_step(
        self,
        step: dict[str, Any],
        reference: str,
        file: Path,
        job_id: str,
        step_number: int,
    ) -> None:
        inputs = step.get(“with”, {})

        if not isinstance(inputs, dict):
            return

        persist = inputs.get(“persist-credentials”)

        if persist is True or str(persist).lower() == “true”:
            self.add_finding(
                “warning”,
                “CHECKOUT_CREDENTIALS_PERSIST”,
                file,
                “actions/checkout persists credentials by default. “
                “Set persist-credentials: false when later steps do not need Git access.”,
                job=job_id,
                step=step_number,
            )

        if inputs.get(“clean”) is False or str(inputs.get(“clean”, “”)).lower() == “false”:
            self.add_finding(
                “warning”,
                “CHECKOUT_CLEAN_DISABLED”,
                file,
                “Checkout clean is disabled. Review workspace contamination risks.”,
                job=job_id,
                step=step_number,
            )

        if inputs.get(“repository”):
            self.add_finding(
                “info”,
                “CHECKOUT_EXTERNAL_REPOSITORY”,
                file,
                “Checkout targets another repository. Review token scope and trust.”,
                job=job_id,
                step=step_number,
            )

        if not FULL_SHA_PATTERN.fullmatch(reference.split(“@“, 1)[-1]):
            self.add_finding(
                “warning”,
                “CHECKOUT_ACTION_NOT_SHA_PINNED”,
                file,
                “actions/checkout is not pinned to an immutable full commit SHA.”,
                job=job_id,
                step=step_number,
            )

    # ——————————————————————
    # Jobs and dependency graph
    # ——————————————————————

    def validate_timeout(
        self,
        job: dict[str, Any],
        file: Path,
        job_id: str,
    ) -> None:
        timeout = job.get(“timeout-minutes”)

        if timeout is None:
            self.add_finding(
                “warning”,
                “TIMEOUT_NOT_SET”,
                file,
                “Job does not specify timeout-minutes.”,
                job=job_id,
            )
            return

        if (
            isinstance(timeout, bool)
            or not isinstance(timeout, int)
            or not 1 <= timeout <= 360
        ):
            self.add_finding(
                “error”,
                “INVALID_TIMEOUT”,
                file,
                “timeout-minutes must be an integer between 1 and 360.”,
                job=job_id,
            )

    def validate_runner(
        self,
        job: dict[str, Any],
        file: Path,
        job_id: str,
    ) -> None:
        if “uses” in job:
            conflicting = {“runs-on”, “steps”}.intersection(job)

            if conflicting:
                self.add_finding(
                    “error”,
                    “INVALID_REUSABLE_JOB”,
                    file,
                    “A reusable workflow job must not define runs-on or steps.”,
                    job=job_id,
                )
            return

        if “runs-on” not in job:
            self.add_finding(
                “error”,
                “RUNNER_MISSING”,
                file,
                “Job does not define runs-on.”,
                job=job_id,
            )
            return

        runner = job[“runs-on”]

        valid = (
            isinstance(runner, str) and bool(runner.strip())
        ) or (
            isinstance(runner, list)
            and bool(runner)
            and all(isinstance(item, str) and item.strip() for item in runner)
        ) or (
            isinstance(runner, dict)
            and (
                isinstance(runner.get(“group”), str)
                or isinstance(runner.get(“labels”), str)
                or (
                    isinstance(runner.get(“labels”), list)
                    and bool(runner[“labels”])
                    and all(isinstance(item, str) for item in runner[“labels”])
                )
            )
        )

        if not valid:
            self.add_finding(
                “error”,
                “INVALID_RUNNER”,
                file,
                “runs-on must be a non-empty string, string list or runner mapping.”,
                job=job_id,
            )

    def validate_job_dependencies(
        self,
        jobs: dict[str, Any],
        file: Path,
    ) -> None:
        graph: dict[str, set[str]] = defaultdict(set)

        for job_id, job in jobs.items():
            if not isinstance(job, dict):
                continue

            needs = job.get(“needs”, [])

            if isinstance(needs, str):
                needs = [needs]

            if not isinstance(needs, list):
                self.add_finding(
                    “error”,
                    “INVALID_JOB_NEEDS”,
                    file,
                    “Job needs must be a string or list of strings.”,
                    job=str(job_id),
                )
                continue

            for dependency in needs:
                if not isinstance(dependency, str):
                    self.add_finding(
                        “error”,
                        “INVALID_JOB_DEPENDENCY”,
                        file,
                        “Job dependency names must be strings.”,
                        job=str(job_id),
                    )
                    continue

                if dependency not in jobs:
                    self.add_finding(
                        “error”,
                        “UNKNOWN_JOB_DEPENDENCY”,
                        file,
                        f”Job depends on unknown job {dependency!r}.”,
                        job=str(job_id),
                    )
                    continue

                if dependency == job_id:
                    self.add_finding(
                        “error”,
                        “SELF_JOB_DEPENDENCY”,
                        file,
                        “Job cannot depend on itself.”,
                        job=str(job_id),
                    )
                    continue

                graph[str(job_id)].add(dependency)

        # Three-colour DFS for dependency cycle detection.
        state: dict[str, int] = {}
        stack: list[str] = []
        reported: set[tuple[str, ...]] = set()

        def visit(node: str) -> None:
            state[node] = 1
            stack.append(node)

            for dependency in sorted(graph.get(node, set())):
                if state.get(dependency, 0) == 0:
                    visit(dependency)
                elif state.get(dependency) == 1:
                    try:
                        start = stack.index(dependency)
                        cycle = tuple(stack[start:] + [dependency])
                    except ValueError:
                        cycle = (node, dependency)

                    if cycle not in reported:
                        reported.add(cycle)
                        self.add_finding(
                            “error”,
                            “JOB_DEPENDENCY_CYCLE”,
                            file,
                            “Circular job dependency detected: “
                            + “ -> “.join(cycle),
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
        file: Path,
        job_id: str,
    ) -> None:
        outputs = job.get(“outputs”)

        if outputs is not None and not isinstance(outputs, dict):
            self.add_finding(
                “error”,
                “INVALID_JOB_OUTPUTS”,
                file,
                “Job outputs must be a mapping.”,
                job=job_id,
            )

        if isinstance(outputs, dict):
            for name, value in outputs.items():
                if not isinstance(name, str) or not isinstance(value, (str, int, float, bool)):
                    self.add_finding(
                        “warning”,
                        “UNUSUAL_JOB_OUTPUT”,
                        file,
                        f”Job output {name!r} should be a string or expression.”,
                        job=job_id,
                    )

    def validate_environment(
        self,
        job: dict[str, Any],
        file: Path,
        job_id: str,
    ) -> None:
        environment = job.get(“environment”)

        if environment is None:
            return

        if isinstance(environment, str):
            if not environment.strip():
                self.add_finding(
                    “error”,
                    “EMPTY_DEPLOYMENT_ENVIRONMENT”,
                    file,
                    “Deployment environment cannot be empty.”,
                    job=job_id,
                )
            return

        if not isinstance(environment, dict):
            self.add_finding(
                “error”,
                “INVALID_DEPLOYMENT_ENVIRONMENT”,
                file,
                “Job environment must be a string or mapping.”,
                job=job_id,
            )
            return

        if not isinstance(environment.get(“name”), str):
            self.add_finding(
                “error”,
                “DEPLOYMENT_ENVIRONMENT_NAME_MISSING”,
                file,
                “Environment mapping must define a name.”,
                job=job_id,
            )

        url = environment.get(“url”)

        if url is not None and not isinstance(url, str):
            self.add_finding(
                “warning”,
                “INVALID_DEPLOYMENT_ENVIRONMENT_URL”,
                file,
                “Environment URL should be a string or expression.”,
                job=job_id,
            )

    def validate_reusable_workflow(
        self,
        reference: str,
        file: Path,
        job_id: str,
    ) -> None:
        self.stats.reusable_workflows_checked += 1

        if LOCAL_REFERENCE_PATTERN.match(reference):
            path_text, separator, ref = reference.partition(“@“)

            if not separator or not ref.strip():
                self.add_finding(
                    “error”,
                    “REUSABLE_WORKFLOW_REF_MISSING”,
                    file,
                    “Local reusable workflows must include a non-empty @ref.”,
                    job=job_id,
                )
                return

            resolved = self.resolve_local_path(path_text, file)

            if resolved is None:
                return

            if not resolved.is_file():
                self.add_finding(
                    “error”,
                    “REUSABLE_WORKFLOW_MISSING”,
                    file,
                    f”Reusable workflow file does not exist: {path_text}.”,
                    job=job_id,
                )
                return

            if resolved.suffix.lower() not in {“.yml”, “.yaml”}:
                self.add_finding(
                    “error”,
                    “REUSABLE_WORKFLOW_EXTENSION”,
                    file,
                    “Reusable workflow must be a YAML file.”,
                    job=job_id,
                )
            return

        match = REMOTE_ACTION_PATTERN.fullmatch(reference)

        if not match:
            self.add_finding(
                “error”,
                “INVALID_REUSABLE_WORKFLOW_REFERENCE”,
                file,
                f”Invalid reusable workflow reference: {reference!r}.”,
                job=job_id,
            )
        elif not FULL_SHA_PATTERN.fullmatch(match.group(1)):
            self.add_finding(
                “warning”,
                “REUSABLE_WORKFLOW_NOT_SHA_PINNED”,
                file,
                “Remote reusable workflow is not pinned to a full commit SHA.”,
                job=job_id,
            )

    def validate_jobs(
        self,
        workflow: dict[str, Any],
        file: Path,
    ) -> None:
        jobs = workflow.get(“jobs”)

        if not isinstance(jobs, dict) or not jobs:
            self.add_finding(
                “error”,
                “JOBS_MISSING”,
                file,
                “Workflow must define a non-empty jobs mapping.”,
            )
            return

        self.validate_job_dependencies(jobs, file)

        for job_id, job in jobs.items():
            job_name = str(job_id)
            self.stats.jobs_checked += 1

            if not isinstance(job_id, str) or not JOB_ID_PATTERN.fullmatch(job_name):
                self.add_finding(
                    “error”,
                    “INVALID_JOB_ID”,
                    file,
                    f”Invalid job identifier: {job_name!r}.”,
                    job=job_name,
                )

            if not isinstance(job, dict):
                self.add_finding(
                    “error”,
                    “INVALID_JOB_CONFIGURATION”,
                    file,
                    “Job configuration must be a mapping.”,
                    job=job_name,
                )
                continue

            self.validate_runner(job, file, job_name)

            if “permissions” in job:
                self.validate_permissions(
                    job[“permissions”],
                    file,
                    “Job-level”,
                    job_name,
                )

            if “env” in job and not isinstance(job[“env”], dict):
                self.add_finding(
                    “error”,
                    “INVALID_JOB_ENV”,
                    file,
                    “Job env must be a mapping.”,
                    job=job_name,
                )

            self.validate_environment(job, file, job_name)
            self.validate_job_outputs(job, file, job_name)

            if “uses” in job:
                reference = job[“uses”]

                if not isinstance(reference, str):
                    self.add_finding(
                        “error”,
                        “INVALID_REUSABLE_WORKFLOW_REFERENCE”,
                        file,
                        “Reusable workflow uses must be a string.”,
                        job=job_name,
                    )
                else:
                    self.validate_reusable_workflow(
                        reference, file, job_name
                    )

                if “with” in job and not isinstance(job[“with”], dict):
                    self.add_finding(
                        “error”,
                        “INVALID_REUSABLE_WORKFLOW_INPUTS”,
                        file,
                        “Reusable workflow with must be a mapping.”,
                        job=job_name,
                    )

                if “secrets” in job and not (
                    isinstance(job[“secrets”], dict)
                    or job[“secrets”] == “inherit”
                ):
                    self.add_finding(
                        “error”,
                        “INVALID_REUSABLE_WORKFLOW_SECRETS”,
                        file,
                        “Reusable workflow secrets must be a mapping or inherit.”,
                        job=job_name,
                    )

                continue

            self.validate_timeout(job, file, job_name)

            steps = job.get(“steps”)

            if not isinstance(steps, list) or not steps:
                self.add_finding(
                    “error”,
                    “JOB_STEPS_MISSING”,
                    file,
                    “Executable job must define a non-empty steps list.”,
                    job=job_name,
                )
                continue

            for index, step in enumerate(steps, start=1):
                self.validate_step(step, file, job_name, index)

    # ——————————————————————
    # Workflow-level validation
    # ——————————————————————

    def validate_concurrency(
        self,
        workflow: dict[str, Any],
        file: Path,
    ) -> None:
        concurrency = workflow.get(“concurrency”)

        if concurrency is None:
            self.add_finding(
                “warning”,
                “CONCURRENCY_NOT_CONFIGURED”,
                file,
                “Workflow has no concurrency configuration.”,
            )
            return

        if isinstance(concurrency, str):
            if not concurrency.strip():
                self.add_finding(
                    “error”,
                    “EMPTY_CONCURRENCY_GROUP”,
                    file,
                    “Concurrency group cannot be empty.”,
                )
            return

        if not isinstance(concurrency, dict):
            self.add_finding(
                “error”,
                “INVALID_CONCURRENCY”,
                file,
                “Concurrency must be a string or mapping.”,
            )
            return

        group = concurrency.get(“group”)

        if not isinstance(group, str) or not group.strip():
            self.add_finding(
                “error”,
                “CONCURRENCY_GROUP_MISSING”,
                file,
                “Concurrency mapping must define a non-empty group.”,
            )

        cancel = concurrency.get(“cancel-in-progress”)

        if cancel is not None and not isinstance(cancel, (bool, str)):
            self.add_finding(
                “error”,
                “INVALID_CANCEL_IN_PROGRESS”,
                file,
                “cancel-in-progress must be a boolean or expression string.”,
            )

    def validate_workflow(self, file: Path) -> None:
        self.stats.workflows_checked += 1

        workflow = self.load_yaml(file)

        if workflow is None:
            return

        self.workflow_documents[file] = workflow

        self.validate_top_level_keys(workflow, file)
        triggers = self.validate_triggers(workflow, file)

        if “permissions” not in workflow:
            self.add_finding(
                “warning”,
                “WORKFLOW_PERMISSIONS_UNSPECIFIED”,
                file,
                “Workflow does not explicitly declare permissions. “
                “Consider permissions: {} and grant access per job.”,
            )
        else:
            self.validate_permissions(
                workflow[“permissions”],
                file,
                “Workflow-level”,
            )

        self.validate_concurrency(workflow, file)
        self.validate_security_sensitive_triggers(
            triggers,
            workflow,
            file,
        )
        self.validate_jobs(workflow, file)

        if “env” in workflow:
            self.validate_untrusted_expressions(workflow[“env”], file)
            self.validate_expression_contexts(workflow[“env”], file)

    # ——————————————————————
    # Cross-workflow checks
    # ——————————————————————

    def validate_workflow_relationships(self) -> None:
        “””Check reusable workflow files and shared workflow conventions.”””

        known_workflows = {
            path.resolve()
            for path in self.workflow_root.rglob(“*”)
            if path.is_file()
            and path.suffix.lower() in {“.yml”, “.yaml”}
            and not path.is_symlink()
            and self.is_inside_repository(path)
        }

        for file, workflow in self.workflow_documents.items():
            jobs = workflow.get(“jobs”, {})

            if not isinstance(jobs, dict):
                continue

            for job_id, job in jobs.items():
                if not isinstance(job, dict):
                    continue

                reference = job.get(“uses”)

                if not isinstance(reference, str) or not reference.startswith(“./“):
                    continue

                path_text = reference.partition(“@“)[0]
                resolved = self.resolve_local_path(path_text, file)

                if resolved is not None and resolved.is_file():
                    if resolved.resolve() not in known_workflows:
                        self.add_finding(
                            “warning”,
                            “REUSABLE_WORKFLOW_NOT_DISCOVERED”,
                            file,
                            “Local reusable workflow exists but was not found “
                            “in the workflow discovery set.”,
                            job=str(job_id),
                        )

    # ——————————————————————
    # Optional actionlint
    # ——————————————————————

    def run_actionlint_check(self, workflows: list[Path]) -> None:
        executable = shutil.which(“actionlint”)

        self.stats.actionlint_available = bool(executable)

        if not self.run_actionlint:
            return

        if not executable:
            self.add_finding(
                “warning”,
                “ACTIONLINT_NOT_INSTALLED”,
                self.workflow_root,
                “actionlint was requested but is not installed.”,
            )
            return

        self.stats.actionlint_executed = True

        for workflow in workflows:
            try:
                completed = subprocess.run(
                    [executable, “-color=false”, str(workflow)],
                    cwd=self.root,
                    capture_output=True,
                    text=True,
                    check=False,
                    timeout=DEFAULT_ACTIONLINT_TIMEOUT,
                )

                output = (completed.stdout + “\n” + completed.stderr).strip()

                if completed.returncode == 0:
                    continue

                if not output:
                    output = f”actionlint exited with status {completed.returncode}.”

                for line in output.splitlines():
                    match = re.match(
                        r”^(.*?):(\d+):(\d+):\s*(.*)$”,
                        line.strip(),
                    )

                    if match:
                        raw_file, raw_line, raw_column, message = match.groups()

                        self.add_finding(
                            “error”,
                            “ACTIONLINT”,
                            workflow,
                            message,
                            line=int(raw_line),
                            column=int(raw_column),
                        )
                    else:
                        self.add_finding(
                            “error”,
                            “ACTIONLINT”,
                            workflow,
                            line.strip(),
                        )

            except subprocess.TimeoutExpired:
                self.add_finding(
                    “error”,
                    “ACTIONLINT_TIMEOUT”,
                    workflow,
                    “actionlint execution timed out.”,
                )

            except OSError as exc:
                self.add_finding(
                    “error”,
                    “ACTIONLINT_EXECUTION_ERROR”,
                    workflow,
                    str(exc),
                )

    # ——————————————————————
    # Main validation
    # ——————————————————————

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
                        “error”
                        if finding.severity == “warning”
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
                item.job or “”,
                item.step or 0,
                item.code,
                item.message,
            )
        )

        for finding in self.findings:
            self.github_annotation(finding)

        self.write_github_summary()

        return self.error_count() == 0

    # ——————————————————————
    # Reports
    # ——————————————————————

    def report_data(self) -> dict[str, Any]:
        errors = self.error_count()
        warnings = self.warning_count()

        return {
            “tool”: “MedOrbits GitHub Actions Workflow Validator”,
            “version”: VERSION,
            “timestamp”: datetime.now(timezone.utc).isoformat(),
            “repository”: str(self.root),
            “status”: “FAILED” if errors else “PASSED”,
            “strict”: self.strict,
            “changed_only”: self.changed_only,
            “statistics”: asdict(self.stats),
            “summary”: {
                “errors”: errors,
                “warnings”: warnings,
                “info”: self.info_count(),
                “passed”: errors == 0,
            },
            “findings”: [
                finding.to_dict()
                for finding in self.findings
            ],
        }

    def write_reports(self) -> None:
        if not self.generate_reports:
            return

        directory = self.root / self.report_dir

        try:
            directory.mkdir(parents=True, exist_ok=True)

            if directory.is_symlink() or not self.is_inside_repository(directory):
                raise ValueError(“Report directory is not a safe repository path.”)

            timestamp = datetime.now(timezone.utc).strftime(“%Y%m%dT%H%M%SZ”)

            json_path = directory / f”workflow-validation-{timestamp}.json”
            markdown_path = directory / f”workflow-validation-{timestamp}.md”

            data = self.report_data()

            json_content = json.dumps(
                data,
                indent=2,
                ensure_ascii=False,
            ) + “\n”

            if len(json_content.encode(“utf-8”)) > MAX_REPORT_SIZE:
                raise ValueError(“Generated report exceeds the size limit.”)

            markdown_content = self.render_markdown_report(data)

            self.write_report_file(json_path, json_content)
            self.write_report_file(markdown_path, markdown_content)

            self.prune_old_reports(directory)

            LOGGER.info(“Reports written to %s”, self.relative(directory))

        except (OSError, ValueError, RuntimeError) as exc:
            LOGGER.error(“Unable to write validation reports: %s”, exc)

    def write_report_file(self, path: Path, content: str) -> None:
        if path.exists():
            LOGGER.warning(“Preserving existing report: %s”, self.relative(path))
            return

        temporary = path.with_name(f”.{path.name}.tmp”)

        try:
            with temporary.open(“x”, encoding=“utf-8”, newline=“\n”) as handle:
                handle.write(content)
                handle.flush()
                os.fsync(handle.fileno())

            os.link(temporary, path)

        except FileExistsError:
            LOGGER.warning(“Report already exists: %s”, self.relative(path))

        finally:
            temporary.unlink(missing_ok=True)

    def prune_old_reports(self, directory: Path) -> None:
        “””Remove no files: report retention is intentionally non-destructive.”””

        reports = sorted(
            directory.glob(“workflow-validation-*”),
            key=lambda item: item.stat().st_mtime if item.is_file() else 0,
            reverse=True,
        )

        if len(reports) > MAX_REPORTS:
            LOGGER.info(
                “%d reports exist. Older reports are retained; no files were deleted.”,
                len(reports),
            )

    def render_markdown_report(self, data: dict[str, Any]) -> str:
        summary = data[“summary”]
        stats = data[“statistics”]

        lines = [
            “# MedOrbits Workflow Validation Report”,
            “”,
            f”- Version: `{VERSION}`”,
            f”- Timestamp: `{data[‘timestamp’]}`”,
            f”- Repository: `{self.root}`”,
            f”- Status: **{data[‘status’]}**”,
            f”- Strict mode: `{self.strict}`”,
            f”- Changed-only mode: `{self.changed_only}`”,
            “”,
            “## Statistics”,
            “”,
            “| Metric | Result |”,
            “|—|—:|”,
            f”| Workflows discovered | {stats[‘workflows_discovered’]} |”,
            f”| Workflows checked | {stats[‘workflows_checked’]} |”,
            f”| Jobs checked | {stats[‘jobs_checked’]} |”,
            f”| Steps checked | {stats[‘steps_checked’]} |”,
            f”| Local actions checked | {stats[‘local_actions_checked’]} |”,
            f”| Reusable workflows checked | {stats[‘reusable_workflows_checked’]} |”,
            f”| Action metadata checked | {stats[‘action_metadata_checked’]} |”,
            f”| Errors | {summary[‘errors’]} |”,
            f”| Warnings | {summary[‘warnings’]} |”,
            f”| Informational | {summary[‘info’]} |”,
            “”,
            “## Findings”,
            “”,
        ]

        if not self.findings:
            lines.append(“No findings.”)
        else:
            lines.extend([
                “| Severity | Code | Location | Message |”,
                “|—|—|—|—|”,
            ])

            for finding in self.findings:
                location = finding.file

                if finding.line is not None:
                    location += f”:{finding.line}”

                if finding.job:
                    location += f” / {finding.job}”

                if finding.step is not None:
                    location += f” / step {finding.step}”

                message = (
                    finding.message
                    .replace(“|”, “\\|”)
                    .replace(“\n”, “ “)
                )

                lines.append(
                    f”| {finding.severity} | `{finding.code}` “
                    f”| `{location}` | {message} |”
                )

        lines.extend([
            “”,
            “## Security coverage”,
            “”,
            “- Workflow structure and YAML syntax”,
            “- Duplicate YAML keys”,
            “- Trigger configuration”,
            “- Workflow and job permissions”,
            “- Action reference pinning”,
            “- Local action paths and metadata”,
            “- Reusable workflow references”,
            “- Job dependency graph and cycles”,
            “- Shell command patterns”,
            “- Untrusted event expression interpolation”,
            “- Checkout credential persistence”,
            “- Concurrency and timeout configuration”,
            “- Optional actionlint integration”,
            “”,
            “## Execution limitations”,
            “”,
            “- This report is based on static analysis.”,
            “- Workflow commands are not executed.”,
            “- Remote action code is not downloaded or inspected.”,
            “- GitHub-hosted runtime behavior is not simulated.”,
            “- Review warnings and security findings before merging.”,
            “”,
        ])

        return “\n”.join(lines)

    # ——————————————————————
    # Console output
    # ——————————————————————

    def report_console(self, json_output: bool = False, quiet: bool = False) -> None:
        data = self.report_data()

        if json_output:
            print(json.dumps(data, indent=2, ensure_ascii=False))
            return

        if quiet:
            print(
                f”{data[‘status’]}: “
                f”{self.stats.workflows_checked} workflow(s), “
                f”{self.error_count()} error(s), “
                f”{self.warning_count()} warning(s)”
            )
            return

        print(“\nMedOrbits - GitHub Actions Workflow Validation”)
        print(“=“ * 64)
        print(f”Version             : {VERSION}”)
        print(f”Repository          : {self.root}”)
        print(f”Workflows discovered: {self.stats.workflows_discovered}”)
        print(f”Workflows checked   : {self.stats.workflows_checked}”)
        print(f”Jobs checked        : {self.stats.jobs_checked}”)
        print(f”Steps checked       : {self.stats.steps_checked}”)
        print(f”Local actions       : {self.stats.local_actions_checked}”)
        print(f”Reusable workflows  : {self.stats.reusable_workflows_checked}”)
        print(f”Action metadata     : {self.stats.action_metadata_checked}”)
        print(f”Errors              : {self.error_count()}”)
        print(f”Warnings            : {self.warning_count()}”)
        print(f”Informational       : {self.info_count()}”)

        if self.stats.actionlint_available:
            print(
                “actionlint          : “
                + (“executed” if self.stats.actionlint_executed else “available”)
            )
        else:
            print(“actionlint          : not installed”)

        for finding in self.findings:
            location = finding.file

            if finding.line is not None:
                location += f”:{finding.line}”

            if finding.column is not None:
                location += f”:{finding.column}”

            if finding.job:
                location += f” [job: {finding.job}]”

            if finding.step is not None:
                location += f” [step: {finding.step}]”

            print(f”\n[{finding.severity.upper()}] {finding.code}”)
            print(f”  {location}”)
            print(f”  {finding.message}”)

        print(“\n” + “-“ * 64)
        print(“RESULT: FAILED” if self.error_count() else “RESULT: PASSED”)
        print(“=“ * 64)


# -———————————————————————
# CLI
# -———————————————————————

def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=“Advanced MedOrbits GitHub Actions workflow validator.”,
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=Path.cwd(),
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Treat all warnings as errors.”,
    )

    parser.add_argument(
        “—json”,
        action=“store_true”,
        help=“Output a machine-readable JSON report to stdout.”,
    )

    parser.add_argument(
        “—verbose”,
        action=“store_true”,
        help=“Enable diagnostic logging.”,
    )

    parser.add_argument(
        “—quiet”,
        action=“store_true”,
        help=“Print only the final validation summary.”,
    )

    parser.add_argument(
        “—changed”,
        action=“store_true”,
        help=“Validate changed workflow files reported by Git diff against HEAD.”,
    )

    parser.add_argument(
        “—actionlint”,
        action=“store_true”,
        help=“Run actionlint as an additional validator when installed.”,
    )

    parser.add_argument(
        “—no-report”,
        action=“store_true”,
        help=“Do not write JSON or Markdown reports.”,
    )

    parser.add_argument(
        “—report-dir”,
        type=Path,
        default=DEFAULT_REPORT_DIRECTORY,
        help=“Repository-relative report directory.”,
    )

    parser.add_argument(
        “—no-github-annotations”,
        action=“store_true”,
        help=“Disable GitHub workflow command annotations.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits Workflow Validator {VERSION}”,
    )

    args = parser.parse_args()

    if args.quiet and args.verbose:
        parser.error(“—quiet and —verbose cannot be used together.”)

    if args.report_dir.is_absolute() or “..” in args.report_dir.parts:
        parser.error(“—report-dir must be a safe repository-relative path.”)

    return args


def main() -> int:
    args = parse_arguments()

    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format=“%(levelname)s: %(message)s”,
    )

    root = args.root.expanduser().resolve()

    if not root.is_dir():
        print(
            f”ERROR: Repository root is not a directory: {root}”,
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

        if not args.no_report and not args.json:
            validator.write_reports()

    except KeyboardInterrupt:
        print(
            “\nWorkflow validation interrupted.”,
            file=sys.stderr,
        )
        return 130

    except Exception:
        LOGGER.exception(
            “Unexpected MedOrbits workflow validation failure.”
        )
        return 2

    return 0 if passed else 1


if __name__ == “__main__”:
    raise SystemExit(main())
