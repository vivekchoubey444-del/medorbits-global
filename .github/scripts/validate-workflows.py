#!/usr/bin/env python3
“””
MedOrbits - GitHub Actions Workflow Validator
File: .github/scripts/validate-workflows.py

Purpose:
    Validate GitHub Actions workflow YAML files for structural and
    security-related configuration issues.

Requirements:
    Python 3.10+
    PyYAML

Usage:
    python .github/scripts/validate-workflows.py
    python .github/scripts/validate-workflows.py —strict
    python .github/scripts/validate-workflows.py —json
    python .github/scripts/validate-workflows.py —root .
“””

from __future__ import annotations

import argparse
import json
import logging
import re
import sys
from dataclasses import asdict, dataclass
from pathlib import Path, PurePosixPath
from typing import Any

try:
    import yaml
except ImportError:
    print(
        “ERROR: PyYAML is required. Install with: “
        “python -m pip install PyYAML”,
        file=sys.stderr,
    )
    raise SystemExit(2)


LOGGER = logging.getLogger(“medorbits.validate_workflows”)

WORKFLOW_DIRECTORY = Path(“.github/workflows”)
MAX_WORKFLOW_SIZE = 2 * 1024 * 1024

VALID_PERMISSION_LEVELS = {“read”, “write”, “none”}

VALID_PERMISSION_NAMES = {
    “actions”, “attestations”, “checks”, “contents”,
    “deployments”, “discussions”, “id-token”, “issues”,
    “models”, “packages”, “pages”, “pull-requests”,
    “repository-projects”, “security-events”, “statuses”,
}

KNOWN_TRIGGERS = {
    “branch_protection_rule”, “check_run”, “check_suite”,
    “create”, “delete”, “deployment”, “deployment_status”,
    “discussion”, “discussion_comment”, “fork”, “gollum”,
    “issue_comment”, “issues”, “label”, “merge_group”,
    “milestone”, “page_build”, “public”, “pull_request”,
    “pull_request_review”, “pull_request_review_comment”,
    “pull_request_target”, “push”, “registry_package”,
    “release”, “repository_dispatch”, “schedule”, “status”,
    “watch”, “workflow_call”, “workflow_dispatch”,
    “workflow_run”,
}

IGNORED_DIRECTORY_NAMES = {
    “.git”, “.venv”, “venv”, “node_modules”,
    “__pycache__”, “dist”, “build”,
}

JOB_ID_PATTERN = re.compile(r”^[A-Za-z_][A-Za-z0-9_-]*$”)
FULL_SHA_PATTERN = re.compile(r”^[a-fA-F0-9]{40}$”)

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
)

DANGEROUS_EXPRESSION_CONTEXT = re.compile(
    r”\$\{\{\s*github\.event\.”
    r”(?:issue|comment|pull_request|review)”
    r”[^}]*\}\}”,
    re.IGNORECASE,
)

LOCAL_REFERENCE_PATTERN = re.compile(r”^\./“)

REMOTE_ACTION_PATTERN = re.compile(
    r”^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+”
    r”(?:/[^@\s]+)?@([^@\s]+)$”
)

ACTION_METADATA_NAMES = (“action.yml”, “action.yaml”)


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

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


class DuplicateKeyLoader(yaml.SafeLoader):
    “””Safe YAML loader that rejects duplicate keys and preserves ‘on’.”””


# Avoid changing PyYAML’s global SafeLoader configuration.
DuplicateKeyLoader.yaml_implicit_resolvers = {
    key: list(resolvers)
    for key, resolvers in yaml.SafeLoader.yaml_implicit_resolvers.items()
}

# GitHub Actions uses “on” as a mapping key.
# YAML 1.1 otherwise interprets “on” as a boolean.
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
    “””Validate GitHub Actions workflow files.”””

    def __init__(self, root: Path, strict: bool = False) -> None:
        self.root = root.resolve()
        self.workflow_root = self.root / WORKFLOW_DIRECTORY
        self.strict = strict
        self.findings: list[Finding] = []
        self.checked_workflows = 0

    def add_finding(
        self,
        severity: str,
        code: str,
        file: Path,
        message: str,
        job: str | None = None,
        step: int | None = None,
        line: int | None = None,
    ) -> None:
        try:
            relative_file = (
                file.resolve(strict=False)
                .relative_to(self.root)
                .as_posix()
            )
        except (ValueError, OSError, RuntimeError):
            relative_file = str(file)

        self.findings.append(
            Finding(
                severity=severity,
                code=code,
                file=relative_file,
                message=message,
                job=job,
                step=step,
                line=line,
            )
        )

    def is_inside_repository(self, path: Path) -> bool:
        try:
            path.resolve(strict=False).relative_to(self.root)
            return True
        except (ValueError, OSError, RuntimeError):
            return False

    def resolve_local_path(
        self,
        reference: str,
        source_file: Path,
    ) -> Path | None:
        “””Resolve local paths and reject traversal and symlink escapes.”””

        normalized = reference.replace(“\\”, “/“).strip()

        if not normalized.startswith(“./“) or “\x00” in normalized:
            self.add_finding(
                “error”,
                “INVALID_LOCAL_PATH”,
                source_file,
                f”Invalid local dependency path: {reference!r}”,
            )
            return None

        pure = PurePosixPath(normalized[2:])

        if pure.is_absolute() or “..” in pure.parts or not pure.parts:
            self.add_finding(
                “error”,
                “LOCAL_PATH_TRAVERSAL”,
                source_file,
                f”Unsafe local dependency path: {reference!r}”,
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
                f”Local dependency resolves outside the repository: {reference}”,
            )
            return None

        return resolved

    def discover_workflows(self) -> list[Path]:
        if not self.workflow_root.is_dir():
            self.add_finding(
                “error”,
                “WORKFLOW_DIRECTORY_MISSING”,
                self.workflow_root,
                “Missing .github/workflows directory.”,
            )
            return []

        workflows: list[Path] = []

        try:
            candidates = sorted(self.workflow_root.rglob(“*”))
        except OSError as exc:
            self.add_finding(
                “error”,
                “WORKFLOW_SCAN_ERROR”,
                self.workflow_root,
                str(exc),
            )
            return []

        for path in candidates:
            relative = path.relative_to(self.workflow_root)

            if any(
                part in IGNORED_DIRECTORY_NAMES
                for part in relative.parts
            ):
                continue

            if path.is_symlink() and not self.is_inside_repository(path):
                self.add_finding(
                    “error”,
                    “WORKFLOW_SYMLINK_ESCAPE”,
                    path,
                    “Workflow path resolves outside the repository.”,
                )
                continue

            if (
                path.is_file()
                and path.suffix.lower() in {“.yml”, “.yaml”}
            ):
                if self.is_inside_repository(path):
                    workflows.append(path)
                else:
                    self.add_finding(
                        “error”,
                        “WORKFLOW_PATH_ESCAPE”,
                        path,
                        “Workflow file resolves outside the repository.”,
                    )

        if not workflows:
            self.add_finding(
                “warning”,
                “NO_WORKFLOWS_FOUND”,
                self.workflow_root,
                “No workflow YAML files were discovered.”,
            )

        return workflows

    def load_yaml(self, file: Path) -> dict[str, Any] | None:
        try:
            if not self.is_inside_repository(file):
                self.add_finding(
                    “error”,
                    “WORKFLOW_PATH_ESCAPE”,
                    file,
                    “Workflow file resolves outside the repository.”,
                )
                return None

            if file.stat().st_size > MAX_WORKFLOW_SIZE:
                self.add_finding(
                    “error”,
                    “WORKFLOW_TOO_LARGE”,
                    file,
                    f”Workflow exceeds {MAX_WORKFLOW_SIZE} bytes.”,
                )
                return None

            content = file.read_text(encoding=“utf-8-sig”)
            data = yaml.load(content, Loader=DuplicateKeyLoader)

        except yaml.YAMLError as exc:
            mark = getattr(exc, “problem_mark”, None)
            self.add_finding(
                “error”,
                “YAML_SYNTAX_ERROR”,
                file,
                str(exc),
                line=mark.line + 1 if mark else None,
            )
            return None

        except (OSError, UnicodeError, RuntimeError) as exc:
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
            if not config or not all(
                isinstance(item, str) for item in config
            ):
                self.add_finding(
                    “error”,
                    “INVALID_TRIGGER_LIST”,
                    file,
                    “Trigger list must contain string event names.”,
                )
                return set()

            triggers = set(config)

        elif isinstance(config, dict):
            if not config or not all(
                isinstance(item, str) for item in config
            ):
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

        for trigger in triggers:
            if trigger not in KNOWN_TRIGGERS:
                self.add_finding(
                    “warning”,
                    “UNKNOWN_TRIGGER”,
                    file,
                    f”Unrecognized workflow trigger: {trigger!r}”,
                )

        return triggers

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
                    f”{scope} uses read-all permissions.”,
                    job=job,
                )
            else:
                self.add_finding(
                    “error”,
                    “INVALID_PERMISSION_SHORTCUT”,
                    file,
                    f”Invalid permission shortcut: {permissions!r}”,
                    job=job,
                )
            return

        if not isinstance(permissions, dict):
            self.add_finding(
                “error”,
                “INVALID_PERMISSION_TYPE”,
                file,
                f”{scope} permissions must be a mapping, read-all, or write-all.”,
                job=job,
            )
            return

        for name, level in permissions.items():
            if (
                not isinstance(name, str)
                or name not in VALID_PERMISSION_NAMES
            ):
                self.add_finding(
                    “error”,
                    “UNKNOWN_PERMISSION”,
                    file,
                    f”Unknown permission name: {name!r}”,
                    job=job,
                )
                continue

            if (
                not isinstance(level, str)
                or level.lower() not in VALID_PERMISSION_LEVELS
            ):
                self.add_finding(
                    “error”,
                    “INVALID_PERMISSION_LEVEL”,
                    file,
                    f”Invalid permission level for {name!r}: {level!r}”,
                    job=job,
                )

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
            and all(
                isinstance(item, str) and item.strip()
                for item in runner
            )
        ) or (
            isinstance(runner, dict)
            and (
                isinstance(runner.get(“group”), str)
                or isinstance(runner.get(“labels”), str)
                or (
                    isinstance(runner.get(“labels”), list)
                    and bool(runner[“labels”])
                    and all(
                        isinstance(item, str)
                        for item in runner[“labels”]
                    )
                )
            )
        )

        if not valid:
            self.add_finding(
                “error”,
                “INVALID_RUNNER”,
                file,
                “runs-on must be a non-empty string, string list, “
                “or supported runner mapping.”,
                job=job_id,
            )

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
                f”Invalid action reference: {reference!r}”,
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

            if not resolved.is_dir():
                self.add_finding(
                    “error”,
                    “LOCAL_ACTION_MISSING”,
                    file,
                    f”Local action directory does not exist: {reference}”,
                    job=job_id,
                    step=step_number,
                )
                return

            metadata_found = any(
                (resolved / name).is_file()
                and self.is_inside_repository(resolved / name)
                for name in ACTION_METADATA_NAMES
            )

            if not metadata_found:
                self.add_finding(
                    “error”,
                    “LOCAL_ACTION_METADATA_MISSING”,
                    file,
                    f”Local action has no action.yml/action.yaml: {reference}”,
                    job=job_id,
                    step=step_number,
                )
            return

        if reference.lower().startswith(“docker://“):
            image = reference[len(“docker://“):].strip()
            last_component = image.rsplit(“/“, 1)[-1]

            if not image or (
                “:” not in last_component and “@“ not in image
            ):
                self.add_finding(
                    “warning”,
                    “DOCKER_ACTION_TAG_MISSING”,
                    file,
                    f”Docker action should use an explicit tag or digest: {reference}”,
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
                f”Invalid action reference: {reference!r}”,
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
                f”Remote action is not pinned to a full SHA: {reference}”,
                job=job_id,
                step=step_number,
            )

    def validate_expression_usage(
        self,
        value: str,
        file: Path,
        job_id: str,
        step_number: int,
    ) -> None:
        remaining = EXPRESSION_PATTERN.sub(“”, value)

        if UNTERMINATED_EXPRESSION_PATTERN.search(remaining):
            self.add_finding(
                “warning”,
                “POSSIBLE_INVALID_EXPRESSION”,
                file,
                “Possible malformed GitHub Actions expression delimiters.”,
                job=job_id,
                step=step_number,
            )

        if DANGEROUS_EXPRESSION_CONTEXT.search(value):
            self.add_finding(
                “warning”,
                “UNTRUSTED_EVENT_EXPRESSION”,
                file,
                “Potentially untrusted GitHub event data is referenced. “
                “Avoid direct interpolation into shell commands.”,
                job=job_id,
                step=step_number,
            )

    def validate_nested_expressions(
        self,
        value: Any,
        file: Path,
        job_id: str,
        step_number: int,
    ) -> None:
        if isinstance(value, str):
            self.validate_expression_usage(
                value, file, job_id, step_number
            )

        elif isinstance(value, dict):
            for nested in value.values():
                self.validate_nested_expressions(
                    nested, file, job_id, step_number
                )

        elif isinstance(value, list):
            for nested in value:
                self.validate_nested_expressions(
                    nested, file, job_id, step_number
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
                    “Potentially unsafe shell execution pattern detected.”,
                    job=job_id,
                    step=step_number,
                )

    def validate_step(
        self,
        step: Any,
        file: Path,
        job_id: str,
        step_number: int,
    ) -> None:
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

        for field in (“name”, “if”, “with”, “env”, “shell”):
            if field in step:
                self.validate_nested_expressions(
                    step[field], file, job_id, step_number
                )

        if (
            “continue-on-error” in step
            and not isinstance(step[“continue-on-error”], (bool, str))
        ):
            self.add_finding(
                “error”,
                “INVALID_CONTINUE_ON_ERROR”,
                file,
                “continue-on-error must be a boolean or expression string.”,
                job=job_id,
                step=step_number,
            )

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

    def validate_reusable_workflow(
        self,
        reference: str,
        file: Path,
        job_id: str,
    ) -> None:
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
                    f”Reusable workflow file does not exist: {path_text}”,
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
                f”Invalid reusable workflow reference: {reference!r}”,
                job=job_id,
            )
        elif not FULL_SHA_PATTERN.fullmatch(match.group(1)):
            self.add_finding(
                “warning”,
                “REUSABLE_WORKFLOW_NOT_SHA_PINNED”,
                file,
                “Remote reusable workflow is not pinned to a full SHA.”,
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

        for job_id, job in jobs.items():
            job_name = str(job_id)

            if (
                not isinstance(job_id, str)
                or not JOB_ID_PATTERN.fullmatch(job_name)
            ):
                self.add_finding(
                    “error”,
                    “INVALID_JOB_ID”,
                    file,
                    f”Invalid job identifier: {job_name!r}”,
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

    def validate_workflow(self, file: Path) -> None:
        self.checked_workflows += 1
        workflow = self.load_yaml(file)

        if workflow is None:
            return

        triggers = self.validate_triggers(workflow, file)

        if “permissions” not in workflow:
            self.add_finding(
                “warning”,
                “WORKFLOW_PERMISSIONS_UNSPECIFIED”,
                file,
                “Workflow does not explicitly declare permissions.”,
            )
        else:
            self.validate_permissions(
                workflow[“permissions”],
                file,
                “Workflow-level”,
            )

        self.validate_concurrency(workflow, file)

        if “pull_request_target” in triggers:
            self.add_finding(
                “warning”,
                “PULL_REQUEST_TARGET_TRIGGER”,
                file,
                “Review privileged execution and untrusted pull request code.”,
            )

        if “workflow_run” in triggers:
            self.add_finding(
                “warning”,
                “WORKFLOW_RUN_TRIGGER”,
                file,
                “Review artifact handling and privileged token exposure.”,
            )

        self.validate_jobs(workflow, file)

    def run(self) -> bool:
        for workflow in self.discover_workflows():
            self.validate_workflow(workflow)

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
                )
                for finding in self.findings
            ]

        return not any(
            finding.severity == “error”
            for finding in self.findings
        )

    def report(self, json_output: bool = False) -> None:
        errors = sum(
            item.severity == “error” for item in self.findings
        )
        warnings = sum(
            item.severity == “warning” for item in self.findings
        )

        if json_output:
            print(json.dumps({
                “project”: “MedOrbits”,
                “checked_workflows”: self.checked_workflows,
                “errors”: errors,
                “warnings”: warnings,
                “passed”: errors == 0,
                “findings”: [
                    item.to_dict() for item in self.findings
                ],
            }, indent=2, ensure_ascii=False))
            return

        print(“\nMedOrbits - GitHub Actions Workflow Validation”)
        print(“=“ * 56)
        print(f”Workflows checked : {self.checked_workflows}”)
        print(f”Errors            : {errors}”)
        print(f”Warnings          : {warnings}”)

        for finding in self.findings:
            location = finding.file

            if finding.line is not None:
                location += f”:{finding.line}”

            if finding.job:
                location += f” [job: {finding.job}]”

            if finding.step is not None:
                location += f” [step: {finding.step}]”

            print(f”\n[{finding.severity.upper()}] {finding.code}”)
            print(f”  {location}”)
            print(f”  {finding.message}”)

        print(“\n” + “-“ * 56)
        print(“RESULT: FAILED” if errors else “RESULT: PASSED”)


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=“Validate MedOrbits GitHub Actions workflows.”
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
        help=“Output a machine-readable JSON report.”,
    )

    parser.add_argument(
        “—verbose”,
        action=“store_true”,
        help=“Enable diagnostic logging.”,
    )

    return parser.parse_args()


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
    )

    try:
        passed = validator.run()
        validator.report(json_output=args.json)

    except KeyboardInterrupt:
        print(
            “\nWorkflow validation interrupted.”,
            file=sys.stderr,
        )
        return 2

    except Exception:
        LOGGER.exception(
            “Unexpected MedOrbits workflow validation failure.”
        )
        return 2

    return 0 if passed else 1


if __name__ == “__main__”:
    raise SystemExit(main())
