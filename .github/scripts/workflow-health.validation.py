#!/usr/bin/env python3
# =============================================================================
# MEDORBITS GLOBAL
# GitHub Actions Workflow Health Validation Engine
# =============================================================================
#
# File:
#   .github/scripts/workflow-health.validation.py
#
# Version:
#   2.0.0
#
# Policy:
#   MO-GITHUB-WORKFLOW-HEALTH-001
#
# Runtime:
#   Python >= 3.10
#
# Dependency:
#   PyYAML >= 6.0
#
# PURPOSE
#   - Discover GitHub Actions workflow YAML files.
#   - Validate YAML syntax and reject duplicate mapping keys.
#   - Validate workflow root structure and triggers.
#   - Validate workflow names, jobs, runners and steps.
#   - Validate local, Docker and external action references.
#   - Detect unpinned third-party actions and reusable workflows.
#   - Validate job dependencies and detect dependency cycles.
#   - Validate workflow-level and job-level permissions.
#   - Detect excessive write permissions.
#   - Review pull_request_target and workflow_run security boundaries.
#   - Validate reusable workflow references.
#   - Validate matrix configurations.
#   - Validate job and step timeouts.
#   - Validate concurrency configuration.
#   - Inspect potentially exposed credentials.
#   - Detect unresolved configuration placeholders.
#   - Inspect GitHub expression references conservatively.
#   - Generate structured JSON and text audit reports.
#   - Support strict mode and warning thresholds.
#   - Support configurable excluded directories.
#
# SECURITY
#   - Does not execute workflow files.
#   - Does not access the network.
#   - Does not retrieve GitHub secrets.
#   - Does not modify workflow files.
#   - Does not update dependencies.
#   - Does not automatically change permissions.
#   - Rejects paths outside the repository.
#   - Rejects symbolic-link workflow files.
#   - Uses PyYAML SafeLoader with duplicate-key detection.
#
# LIMITATIONS
#   - Static analysis cannot prove workflow security.
#   - Action pinning does not establish publisher trust.
#   - Expression validation is conservative, not a complete
#     GitHub Actions expression-language implementation.
#   - Local reusable workflow existence is checked only within
#     the repository when the reference can be resolved.
#   - This tool does not replace CodeQL, zizmor, actionlint,
#     GitHub policy controls or manual security review.
#
# EXIT CODES
#   0   Validation passed.
#   1   Validation failed or strict threshold exceeded.
#   2   Configuration or usage error.
#   130 Interrupted.
# =============================================================================

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import stat
import sys
import tempfile

from collections import defaultdict
from collections.abc import Mapping
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


# =============================================================================
# APPLICATION CONFIGURATION
# =============================================================================

SCRIPT_PATH = Path(__file__).resolve()
REPO_ROOT = SCRIPT_PATH.parents[2].resolve()

TOOL_NAME = "MedOrbits GitHub Actions Workflow Health Validator"
TOOL_VERSION = "2.0.0"
POLICY_ID = "MO-GITHUB-WORKFLOW-HEALTH-001"

DEFAULT_WORKFLOW_DIRECTORY = ".github/workflows"
DEFAULT_MAX_FILE_BYTES = 5 * 1024 * 1024

EXIT_OK = 0
EXIT_ERROR = 1
EXIT_USAGE = 2
EXIT_INTERRUPTED = 130

SUPPORTED_REPORT_FORMATS = {
    "json",
    "text",
}

DEFAULT_EXCLUDED_DIRECTORIES = {
    ".git",
    "node_modules",
    ".venv",
    "venv",
    "__pycache__",
    ".cache",
    "dist",
    "build",
    "coverage",
}

VALID_PERMISSION_VALUES = {
    "read",
    "write",
    "none",
}

# GitHub Actions GITHUB_TOKEN permission names.
VALID_PERMISSIONS = {
    "actions",
    "attestations",
    "artifact-metadata",
    "checks",
    "contents",
    "deployments",
    "discussions",
    "id-token",
    "issues",
    "packages",
    "pages",
    "pull-requests",
    "repository-projects",
    "security-events",
    "statuses",
}

VALID_WORKFLOW_EVENTS = {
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
    "pull_request_comment",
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

ACTION_REFERENCE_PATTERN = re.compile(
    r"^(?P<owner>[A-Za-z0-9_.-]+)/"
    r"(?P<repository>[A-Za-z0-9_.-]+)"
    r"@(?P<ref>.+)$"
)

COMMIT_SHA_PATTERN = re.compile(
    r"^[0-9a-fA-F]{40}$"
)

PLACEHOLDER_PATTERN = re.compile(
    r"^(?:TODO|FIXME|CHANGEME|PLACEHOLDER|REPLACE_ME)(?:\b|$)",
    re.IGNORECASE,
)

SECRET_ASSIGNMENT_PATTERN = re.compile(
    r"""(?ix)
    \b
    (?P<name>
        password |
        passwd |
        secret |
        api[_-]?key |
        access[_-]?token |
        private[_-]?key |
        client[_-]?secret
    )
    \b
    \s*[:=]\s*
    (?P<quote>["']?)
    (?P<value>[^\s"'`]{8,})
    """
)

SECRET_EXPRESSION_PATTERN = re.compile(
    r"\$\{\{\s*secrets\.([A-Za-z_][A-Za-z0-9_]*)\s*\}\}"
)

ENV_EXPRESSION_PATTERN = re.compile(
    r"\$\{\{\s*env\.([A-Za-z_][A-Za-z0-9_]*)\s*\}\}"
)

GITHUB_EXPRESSION_PATTERN = re.compile(
    r"\$\{\{(.*?)\}\}",
    re.DOTALL,
)

JOB_OUTPUT_PATTERN = re.compile(
    r"\$\{\{\s*needs\.([A-Za-z0-9_-]+)\.outputs\."
    r"([A-Za-z0-9_-]+)\s*\}\}"
)

JOB_RESULT_PATTERN = re.compile(
    r"\$\{\{\s*needs\.([A-Za-z0-9_-]+)\.result\s*\}\}"
)

STEP_OUTPUT_PATTERN = re.compile(
    r"\$\{\{\s*steps\.([A-Za-z0-9_-]+)\.outputs\."
    r"([A-Za-z0-9_-]+)\s*\}\}"
)

# =============================================================================
# EXCEPTIONS AND DATA MODELS
# =============================================================================


class WorkflowValidationError(Exception):
    """Expected workflow validation error."""


@dataclass
class Finding:
    severity: str
    code: str
    message: str
    file: str
    location: str | None = None
    recommendation: str | None = None


@dataclass
class WorkflowResult:
    file: str
    sha256: str
    size_bytes: int
    status: str
    workflow_name: str | None
    job_count: int
    step_count: int
    findings: list[Finding]


# =============================================================================
# GENERAL UTILITIES
# =============================================================================


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def log(message: str) -> None:
    print(
        f"[MedOrbits Workflow Health] {message}",
        file=sys.stderr,
    )


def emit_json(value: Any) -> None:
    print(
        json.dumps(
            value,
            ensure_ascii=False,
            indent=2,
            sort_keys=True,
        )
    )


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def relative_path(path: Path) -> str:
    try:
        return path.relative_to(REPO_ROOT).as_posix()
    except ValueError as exc:
        raise WorkflowValidationError(
            f"Path escapes repository root: {path}"
        ) from exc


def validate_repository() -> None:
    if not REPO_ROOT.is_dir():
        raise WorkflowValidationError(
            f"Repository root does not exist: {REPO_ROOT}"
        )


def is_expression(value: Any) -> bool:
    return isinstance(value, str) and "${{" in value


def is_positive_integer(value: Any) -> bool:
    return (
        isinstance(value, int)
        and not isinstance(value, bool)
        and value > 0
    )


# =============================================================================
# OPTIONAL YAML DEPENDENCY
# =============================================================================


def load_yaml_library() -> Any:
    try:
        import yaml

    except ImportError as exc:
        raise WorkflowValidationError(
            "PyYAML is required. Install it using: "
            'python -m pip install "PyYAML>=6.0"'
        ) from exc

    return yaml


# =============================================================================
# STRICT YAML LOADER
# =============================================================================


def create_strict_yaml_loader(yaml: Any) -> Any:
    """
    Create a SafeLoader that rejects duplicate mapping keys.

    YAML aliases and anchors remain supported.
    Arbitrary Python object constructors are not enabled.

    PyYAML uses YAML 1.1 implicit boolean resolution by default.
    The resolver below prevents the GitHub Actions key "on"
    from being interpreted as boolean True.
    """

    class StrictSafeLoader(yaml.SafeLoader):
        pass

    # Copy resolver collections so changes do not affect the global loader.
    StrictSafeLoader.yaml_implicit_resolvers = {
        key: list(value)
        for key, value in yaml.SafeLoader.yaml_implicit_resolvers.items()
    }

    # Remove YAML 1.1 boolean resolver.
    # Reintroduce only true/false, not yes/no/on/off.
    for initial, resolvers in list(
        StrictSafeLoader.yaml_implicit_resolvers.items()
    ):
        StrictSafeLoader.yaml_implicit_resolvers[initial] = [
            item
            for item in resolvers
            if item[0] != "tag:yaml.org,2002:bool"
        ]

    StrictSafeLoader.add_implicit_resolver(
        "tag:yaml.org,2002:bool",
        re.compile(
            r"^(?:true|True|TRUE|false|False|FALSE)$"
        ),
        list("tTfF"),
    )

    def construct_mapping(
        loader: Any,
        node: Any,
        deep: bool = False,
    ) -> dict[Any, Any]:

        loader.flatten_mapping(node)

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

    StrictSafeLoader.add_constructor(
        yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG,
        construct_mapping,
    )

    return StrictSafeLoader


# =============================================================================
# PATH SECURITY
# =============================================================================


def resolve_repo_path(
    value: str,
    *,
    must_exist: bool,
) -> Path:

    if not value:
        raise WorkflowValidationError(
            "Path cannot be empty."
        )

    raw = Path(value).expanduser()

    candidate = (
        raw
        if raw.is_absolute()
        else REPO_ROOT / raw
    )

    candidate = Path(
        os.path.abspath(candidate)
    )

    try:
        relative = candidate.relative_to(REPO_ROOT)
    except ValueError as exc:
        raise WorkflowValidationError(
            f"Path outside repository: {value}"
        ) from exc

    current = REPO_ROOT

    for part in relative.parts:
        current = current / part

        if current.is_symlink():
            raise WorkflowValidationError(
                f"Symbolic links are prohibited: {current}"
            )

    if must_exist:
        if not candidate.exists():
            raise WorkflowValidationError(
                f"Path does not exist: {candidate}"
            )

        if not candidate.is_file() and not candidate.is_dir():
            raise WorkflowValidationError(
                f"Unsupported filesystem object: {candidate}"
            )

        try:
            candidate.resolve(
                strict=True
            ).relative_to(REPO_ROOT)

        except (ValueError, OSError) as exc:
            raise WorkflowValidationError(
                f"Path resolves outside repository: {candidate}"
            ) from exc

    return candidate


# =============================================================================
# WORKFLOW DISCOVERY
# =============================================================================


def discover_workflows(
    directory: Path,
    *,
    excluded: set[str],
) -> list[Path]:

    if not directory.exists():
        raise WorkflowValidationError(
            f"Workflow directory does not exist: {directory}"
        )

    if not directory.is_dir():
        raise WorkflowValidationError(
            f"Expected a workflow directory: {directory}"
        )

    discovered: list[Path] = []

    for root, directories, filenames in os.walk(
        directory,
        followlinks=False,
    ):
        root_path = Path(root)

        directories[:] = sorted(
            name
            for name in directories
            if (
                name not in excluded
                and not (root_path / name).is_symlink()
            )
        )

        for filename in sorted(filenames):
            if Path(filename).suffix.lower() not in {
                ".yml",
                ".yaml",
            }:
                continue

            candidate = root_path / filename

            if candidate.is_symlink():
                continue

            discovered.append(candidate)

    return sorted(discovered)


# =============================================================================
# INPUT HANDLING
# =============================================================================


def read_workflow(
    path: Path,
    *,
    max_bytes: int,
) -> bytes:

    if path.is_symlink():
        raise WorkflowValidationError(
            f"Symbolic-link workflow rejected: {path}"
        )

    try:
        metadata = path.stat()
    except OSError as exc:
        raise WorkflowValidationError(
            f"Cannot inspect workflow: {exc}"
        ) from exc

    if not stat.S_ISREG(metadata.st_mode):
        raise WorkflowValidationError(
            "Workflow must be a regular file."
        )

    if metadata.st_size > max_bytes:
        raise WorkflowValidationError(
            f"Workflow exceeds maximum size of {max_bytes} bytes."
        )

    try:
        with path.open("rb") as source:
            data = source.read(max_bytes + 1)

    except OSError as exc:
        raise WorkflowValidationError(
            f"Cannot read workflow: {exc}"
        ) from exc

    if len(data) > max_bytes:
        raise WorkflowValidationError(
            "Workflow grew beyond its permitted size."
        )

    return data


# =============================================================================
# FINDING MANAGEMENT
# =============================================================================


class FindingCollector:

    def __init__(
        self,
        filename: str,
    ) -> None:
        self.filename = filename
        self.findings: list[Finding] = []

    def add(
        self,
        severity: str,
        code: str,
        message: str,
        *,
        location: str | None = None,
        recommendation: str | None = None,
    ) -> None:

        self.findings.append(
            Finding(
                severity=severity,
                code=code,
                message=message,
                file=self.filename,
                location=location,
                recommendation=recommendation,
            )
        )

    def error(
        self,
        code: str,
        message: str,
        **kwargs: Any,
    ) -> None:
        self.add(
            "error",
            code,
            message,
            **kwargs,
        )

    def warning(
        self,
        code: str,
        message: str,
        **kwargs: Any,
    ) -> None:
        self.add(
            "warning",
            code,
            message,
            **kwargs,
        )

    def info(
        self,
        code: str,
        message: str,
        **kwargs: Any,
    ) -> None:
        self.add(
            "info",
            code,
            message,
            **kwargs,
        )


# =============================================================================
# YAML DOCUMENT VALIDATION
# =============================================================================


def parse_workflow(
    path: Path,
    *,
    max_bytes: int,
    yaml: Any,
) -> tuple[Any, bytes]:

    content = read_workflow(
        path,
        max_bytes=max_bytes,
    )

    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise WorkflowValidationError(
            "Workflow is not valid UTF-8."
        ) from exc

    loader = create_strict_yaml_loader(yaml)

    try:
        document = yaml.load(
            text,
            Loader=loader,
        )

    except yaml.YAMLError as exc:
        raise WorkflowValidationError(
            f"YAML syntax or structure error: {exc}"
        ) from exc

    except RecursionError as exc:
        raise WorkflowValidationError(
            "YAML nesting is too deep."
        ) from exc

    return document, content


# =============================================================================
# ROOT STRUCTURE VALIDATION
# =============================================================================


def validate_root_structure(
    document: Any,
    collector: FindingCollector,
) -> bool:

    if not isinstance(document, Mapping):
        collector.error(
            "WF001",
            "Workflow root must be a YAML mapping.",
        )
        return False

    if not document:
        collector.error(
            "WF002",
            "Workflow document is empty.",
        )
        return False

    allowed_keys = {
        "name",
        "run-name",
        "on",
        "permissions",
        "env",
        "defaults",
        "concurrency",
        "jobs",
    }

    for key in document:
        if key not in allowed_keys:
            collector.warning(
                "WF003",
                f"Unrecognized top-level workflow key: {key}",
                location=str(key),
            )

    if "jobs" not in document:
        collector.error(
            "WF004",
            "Workflow is missing the required jobs mapping.",
            location="jobs",
        )
        return False

    if not isinstance(document["jobs"], Mapping):
        collector.error(
            "WF005",
            "The jobs field must be a mapping.",
            location="jobs",
        )
        return False

    if not document["jobs"]:
        collector.error(
            "WF006",
            "Workflow contains no jobs.",
            location="jobs",
        )
        return False

    if "name" not in document:
        collector.warning(
            "WF007",
            "Workflow has no explicit name.",
            location="name",
        )

    if "on" not in document:
        collector.error(
            "WF008",
            "Workflow is missing its trigger configuration.",
            location="on",
        )

    return True


# =============================================================================
# TRIGGER VALIDATION
# =============================================================================


def validate_triggers(
    events: Any,
    collector: FindingCollector,
) -> set[str]:

    if events is None:
        collector.error(
            "WF009",
            "Workflow trigger is empty or missing.",
            location="on",
        )
        return set()

    if isinstance(events, str):
        event_names = [events]

    elif isinstance(events, list):
        event_names = events

    elif isinstance(events, Mapping):
        event_names = list(events.keys())

    else:
        collector.error(
            "WF010",
            "Workflow triggers must be a string, list or mapping.",
            location="on",
        )
        return set()

    normalized: set[str] = set()

    for event in event_names:
        if not isinstance(event, str):
            collector.error(
                "WF011",
                "Workflow event names must be strings.",
                location="on",
            )
            continue

        normalized.add(event)

        if event not in VALID_WORKFLOW_EVENTS:
            collector.warning(
                "WF012",
                f"Unrecognized GitHub Actions event: {event}",
                location=f"on.{event}",
            )

    if not normalized:
        collector.error(
            "WF013",
            "No valid workflow events were detected.",
            location="on",
        )

    if "pull_request_target" in normalized:
        collector.warning(
            "SEC001",
            "Workflow uses pull_request_target. Review fork-controlled "
            "input handling, checkout behavior and token exposure.",
            location="on.pull_request_target",
            recommendation=(
                "Do not execute untrusted pull-request code with "
                "privileged repository credentials."
            ),
        )

    if "workflow_run" in normalized:
        collector.warning(
            "SEC002",
            "Workflow uses workflow_run. Review artifact provenance "
            "and privilege boundaries between workflows.",
            location="on.workflow_run",
        )

    return normalized


# =============================================================================
# PERMISSION VALIDATION
# =============================================================================


def validate_permissions(
    permissions: Any,
    collector: FindingCollector,
    *,
    location: str,
) -> None:

    if permissions is None:
        return

    if permissions == "read-all":
        collector.warning(
            "SEC003",
            "read-all grants broad read permissions.",
            location=location,
        )
        return

    if permissions == "write-all":
        collector.error(
            "SEC004",
            "write-all grants excessively broad permissions.",
            location=location,
            recommendation=(
                "Declare only the minimum permissions required "
                "by each workflow or job."
            ),
        )
        return

    if not isinstance(permissions, Mapping):
        collector.error(
            "SEC005",
            "Permissions must be a mapping or a supported permission string.",
            location=location,
        )
        return

    for permission, value in permissions.items():
        if not isinstance(permission, str):
            collector.error(
                "SEC006",
                "Permission names must be strings.",
                location=location,
            )
            continue

        if permission not in VALID_PERMISSIONS:
            collector.error(
                "SEC007",
                f"Unknown GitHub token permission: {permission}",
                location=f"{location}.{permission}",
            )

        if value not in VALID_PERMISSION_VALUES:
            collector.error(
                "SEC008",
                f"Invalid permission value for {permission}: {value}",
                location=f"{location}.{permission}",
            )
            continue

        if value == "write":
            collector.warning(
                "SEC009",
                f"Write permission enabled: {permission}",
                location=f"{location}.{permission}",
                recommendation=(
                    "Confirm the permission is necessary and "
                    "restrict it to the smallest possible scope."
                ),
            )


# =============================================================================
# ACTION REFERENCE VALIDATION
# =============================================================================


def validate_action_reference(
    reference: str,
    collector: FindingCollector,
    *,
    location: str,
) -> None:

    reference = reference.strip()

    if not reference:
        collector.error(
            "ACT001",
            "Action reference cannot be empty.",
            location=location,
        )
        return

    # Local action.
    if reference.startswith("./"):
        target = Path(reference[2:])

        if ".." in target.parts:
            collector.error(
                "ACT002",
                "Local action reference contains path traversal.",
                location=location,
            )
            return

        if not target.parts:
            collector.error(
                "ACT003",
                "Local action reference has no target.",
                location=location,
            )
            return

        if not (target / "action.yml").exists() and not (
            target / "action.yaml"
        ).exists():
            collector.warning(
                "ACT004",
                "Local action metadata file was not found relative "
                "to the workflow directory.",
                location=location,
            )

        return

    # Docker container action.
    if reference.startswith("docker://"):
        image = reference[len("docker://"):]

        if not image:
            collector.error(
                "ACT005",
                "Docker action image reference is empty.",
                location=location,
            )
            return

        if "@sha256:" not in image:
            collector.warning(
                "SEC010",
                "Docker action is not pinned to an image digest.",
                location=location,
            )

        return

    match = ACTION_REFERENCE_PATTERN.fullmatch(reference)

    if not match:
        collector.error(
            "ACT006",
            f"Invalid action reference: {reference}",
            location=location,
        )
        return

    version = match.group("ref")

    if COMMIT_SHA_PATTERN.fullmatch(version):
        collector.info(
            "ACT007",
            "Action reference uses a full 40-character commit SHA.",
            location=location,
        )
        return

    collector.warning(
        "SEC011",
        f"Action is not pinned to a full commit SHA: {reference}",
        location=location,
        recommendation=(
            "Pin third-party actions to a verified full commit SHA "
            "and retain a human-readable version comment."
        ),
    )

    if version.lower() in {
        "main",
        "master",
        "latest",
        "develop",
        "dev",
    }:
        collector.error(
            "SEC012",
            f"Action uses a floating branch or mutable tag: {version}",
            location=location,
        )


# =============================================================================
# REUSABLE WORKFLOW VALIDATION
# =============================================================================


def validate_reusable_workflow(
    reference: str,
    collector: FindingCollector,
    *,
    location: str,
    workflow_path: Path,
) -> None:

    if reference.startswith("./"):
        target = Path(reference[2:])

        if ".." in target.parts:
            collector.error(
                "WF014",
                "Local reusable workflow reference contains path traversal.",
                location=location,
            )
            return

        if target.suffix.lower() not in {
            ".yml",
            ".yaml",
        }:
            collector.error(
                "WF015",
                "Local reusable workflow must reference a YAML file.",
                location=location,
            )
            return

        resolved_target = (
            workflow_path.parent / target
        )

        try:
            resolved_target.resolve(
                strict=False
            ).relative_to(REPO_ROOT)

        except ValueError:
            collector.error(
                "WF016",
                "Local reusable workflow resolves outside the repository.",
                location=location,
            )
            return

        if resolved_target.is_symlink():
            collector.error(
                "WF017",
                "Local reusable workflow target is a symbolic link.",
                location=location,
            )
            return

        if not resolved_target.is_file():
            collector.warning(
                "WF018",
                "Local reusable workflow file was not found.",
                location=location,
            )

        return

    if "@" not in reference:
        collector.error(
            "WF019",
            "External reusable workflow reference must include a version.",
            location=location,
        )
        return

    owner_repository, version = reference.rsplit("@", 1)

    parts = owner_repository.split("/")

    if len(parts) != 2 or not all(parts):
        collector.error(
            "WF020",
            "Invalid external reusable workflow reference.",
            location=location,
        )
        return

    if not version:
        collector.error(
            "WF021",
            "Reusable workflow reference has an empty version.",
            location=location,
        )
        return

    if not COMMIT_SHA_PATTERN.fullmatch(version):
        collector.warning(
            "SEC013",
            "External reusable workflow is not pinned to a full commit SHA.",
            location=location,
        )


# =============================================================================
# STRING AND SECRET INSPECTION
# =============================================================================


def inspect_string(
    value: str,
    collector: FindingCollector,
    *,
    location: str,
) -> None:

    if PLACEHOLDER_PATTERN.match(value.strip()):
        collector.warning(
            "CFG001",
            "Configuration contains an unresolved placeholder.",
            location=location,
        )

    for match in SECRET_EXPRESSION_PATTERN.finditer(value):
        collector.info(
            "SEC014",
            f"GitHub secret reference detected: {match.group(1)}",
            location=location,
        )

    assignment = SECRET_ASSIGNMENT_PATTERN.search(value)

    if assignment:
        candidate = assignment.group("value")

        safe_prefixes = (
            "${{",
            "$",
            "YOUR_",
            "REPLACE_",
            "CHANGEME",
            "PLACEHOLDER",
            "<",
        )

        if not candidate.startswith(safe_prefixes):
            collector.error(
                "SEC015",
                "Potential hardcoded credential detected. "
                "The possible credential value is not included in this report.",
                location=location,
                recommendation=(
                    "Use GitHub Actions secrets or an approved "
                    "external secret-management integration."
                ),
            )


# =============================================================================
# NESTED CONFIGURATION INSPECTION
# =============================================================================


def inspect_nested_values(
    value: Any,
    collector: FindingCollector,
    *,
    location: str,
    depth: int = 0,
) -> None:

    if depth > 80:
        collector.warning(
            "CFG002",
            "Nested configuration inspection depth limit reached.",
            location=location,
        )
        return

    if isinstance(value, str):
        inspect_string(
            value,
            collector,
            location=location,
        )

    elif isinstance(value, Mapping):
        for key, item in value.items():
            inspect_nested_values(
                item,
                collector,
                location=f"{location}.{key}",
                depth=depth + 1,
            )

    elif isinstance(value, list):
        for index, item in enumerate(value):
            inspect_nested_values(
                item,
                collector,
                location=f"{location}[{index}]",
                depth=depth + 1,
            )


# =============================================================================
# EXPRESSION REFERENCE VALIDATION
# =============================================================================


def validate_expression_references(
    document: Mapping[str, Any],
    collector: FindingCollector,
) -> None:

    jobs = document.get("jobs", {})

    if not isinstance(jobs, Mapping):
        return

    job_ids = {
        key
        for key in jobs
        if isinstance(key, str)
    }

    for job_id, job in jobs.items():
        if not isinstance(job, Mapping):
            continue

        needs = job.get("needs", [])

        if isinstance(needs, str):
            declared_needs = {needs}
        elif isinstance(needs, list):
            declared_needs = {
                item
                for item in needs
                if isinstance(item, str)
            }
        else:
            declared_needs = set()

        for key, value in job.items():
            if not isinstance(value, (str, list, Mapping)):
                continue

            text = json.dumps(
                value,
                ensure_ascii=False,
                default=str,
            )

            for match in JOB_OUTPUT_PATTERN.finditer(text):
                dependency = match.group(1)

                if dependency not in job_ids:
                    collector.error(
                        "EXP001",
                        f"Expression references unknown job: {dependency}",
                        location=f"jobs.{job_id}.{key}",
                    )

                elif dependency not in declared_needs:
                    collector.warning(
                        "EXP002",
                        f"Job output references {dependency}, "
                        "but it is not declared in needs.",
                        location=f"jobs.{job_id}.{key}",
                    )

            for match in JOB_RESULT_PATTERN.finditer(text):
                dependency = match.group(1)

                if dependency not in job_ids:
                    collector.error(
                        "EXP003",
                        f"Job result references unknown job: {dependency}",
                        location=f"jobs.{job_id}.{key}",
                    )

                elif dependency not in declared_needs:
                    collector.warning(
                        "EXP004",
                        f"Job result references {dependency}, "
                        "but it is not declared in needs.",
                        location=f"jobs.{job_id}.{key}",
                    )


# =============================================================================
# JOB DEPENDENCY GRAPH
# =============================================================================


def validate_dependencies(
    jobs: Mapping[str, Any],
    collector: FindingCollector,
) -> None:

    graph: dict[str, list[str]] = defaultdict(list)

    for job_id, job in jobs.items():
        if not isinstance(job, Mapping):
            continue

        needs = job.get("needs", [])

        if isinstance(needs, str):
            dependencies = [needs]

        elif isinstance(needs, list):
            dependencies = needs

        elif needs is None:
            dependencies = []

        else:
            collector.error(
                "JOB001",
                f"Invalid needs declaration for job {job_id}.",
                location=f"jobs.{job_id}.needs",
            )
            continue

        for dependency in dependencies:
            if not isinstance(dependency, str):
                collector.error(
                    "JOB002",
                    "Job dependency names must be strings.",
                    location=f"jobs.{job_id}.needs",
                )
                continue

            if dependency not in jobs:
                collector.error(
                    "JOB003",
                    f"Job dependency does not exist: {dependency}",
                    location=f"jobs.{job_id}.needs",
                )
                continue

            graph[job_id].append(dependency)

    # Iterative depth-first traversal avoids recursive stack exhaustion.
    state: dict[str, int] = {}

    for start in jobs:
        if state.get(start, 0) != 0:
            continue

        stack: list[tuple[str, int]] = [(start, 0)]
        path: list[str] = []
        positions: dict[str, int] = {}

        while stack:
            node, index = stack[-1]

            if state.get(node, 0) == 0:
                state[node] = 1
                positions[node] = len(path)
                path.append(node)

            dependencies = graph[node]

            if index >= len(dependencies):
                state[node] = 2
                stack.pop()
                positions.pop(node, None)

                if path and path[-1] == node:
                    path.pop()

                continue

            dependency = dependencies[index]

            stack[-1] = (
                node,
                index + 1,
            )

            if state.get(dependency, 0) == 1:
                cycle_start = positions.get(dependency, 0)
                cycle = path[cycle_start:] + [dependency]

                collector.error(
                    "JOB004",
                    "Circular job dependency detected: "
                    + " -> ".join(cycle),
                    location=f"jobs.{node}.needs",
                )

            elif state.get(dependency, 0) == 0:
                stack.append(
                    (dependency, 0)
                )


# =============================================================================
# JOB RUNNER VALIDATION
# =============================================================================


def validate_runner(
    job: Mapping[str, Any],
    collector: FindingCollector,
    *,
    job_id: str,
) -> None:

    location = f"jobs.{job_id}.runs-on"

    if "uses" in job:
        return

    runner = job.get("runs-on")

    if runner is None:
        collector.error(
            "JOB005",
            "Job is missing runs-on or reusable workflow uses.",
            location=location,
        )
        return

    if isinstance(runner, str):
        if not runner.strip():
            collector.error(
                "JOB006",
                "Runner name cannot be empty.",
                location=location,
            )

    elif isinstance(runner, list):
        if not runner:
            collector.error(
                "JOB007",
                "Runner label array cannot be empty.",
                location=location,
            )

        if not all(
            isinstance(item, str) and item.strip()
            for item in runner
        ):
            collector.error(
                "JOB008",
                "Runner labels must be non-empty strings.",
                location=location,
            )

    else:
        collector.error(
            "JOB009",
            "runs-on must be a string or an array of strings.",
            location=location,
        )


# =============================================================================
# MATRIX VALIDATION
# =============================================================================


def validate_matrix(
    strategy: Any,
    collector: FindingCollector,
    *,
    job_id: str,
) -> None:

    if strategy is None:
        return

    if not isinstance(strategy, Mapping):
        collector.error(
            "MAT001",
            "Job strategy must be a mapping.",
            location=f"jobs.{job_id}.strategy",
        )
        return

    matrix = strategy.get("matrix")

    if matrix is None:
        return

    if not isinstance(matrix, Mapping):
        collector.error(
            "MAT002",
            "Matrix configuration must be a mapping.",
            location=f"jobs.{job_id}.strategy.matrix",
        )
        return

    dimensions = [
        key
        for key in matrix
        if key not in {
            "include",
            "exclude",
        }
    ]

    if not dimensions:
        collector.error(
            "MAT003",
            "Matrix contains no matrix dimensions.",
            location=f"jobs.{job_id}.strategy.matrix",
        )

    for field_name in ("include", "exclude"):
        entries = matrix.get(field_name, [])

        if entries is None:
            continue

        if not isinstance(entries, list):
            collector.error(
                "MAT004",
                f"Matrix {field_name} must be an array.",
                location=f"jobs.{job_id}.strategy.matrix.{field_name}",
            )
            continue

        for index, item in enumerate(entries):
            if not isinstance(item, Mapping):
                collector.error(
                    "MAT005",
                    f"Matrix {field_name} entries must be mappings.",
                    location=(
                        f"jobs.{job_id}.strategy.matrix."
                        f"{field_name}[{index}]"
                    ),
                )

    max_parallel = strategy.get("max-parallel")

    if max_parallel is not None and not is_positive_integer(
        max_parallel
    ):
        collector.error(
            "MAT006",
            "strategy.max-parallel must be a positive integer.",
            location=f"jobs.{job_id}.strategy.max-parallel",
        )

    fail_fast = strategy.get("fail-fast")

    if fail_fast is not None and not isinstance(
        fail_fast,
        bool,
    ):
        collector.error(
            "MAT007",
            "strategy.fail-fast must be a boolean.",
            location=f"jobs.{job_id}.strategy.fail-fast",
        )


# =============================================================================
# STEP VALIDATION
# =============================================================================


def validate_steps(
    steps: Any,
    collector: FindingCollector,
    *,
    job_id: str,
    workflow_path: Path,
) -> int:

    if not isinstance(steps, list):
        collector.error(
            "STEP001",
            "Job steps must be an array.",
            location=f"jobs.{job_id}.steps",
        )
        return 0

    if not steps:
        collector.warning(
            "STEP002",
            "Job has an empty steps array.",
            location=f"jobs.{job_id}.steps",
        )
        return 0

    count = 0
    step_ids: set[str] = set()

    for index, step in enumerate(steps):
        location = f"jobs.{job_id}.steps[{index}]"

        if not isinstance(step, Mapping):
            collector.error(
                "STEP003",
                "Step must be a mapping.",
                location=location,
            )
            continue

        count += 1

        uses = step.get("uses")
        run = step.get("run")

        has_uses = uses is not None
        has_run = run is not None

        if has_uses == has_run:
            collector.error(
                "STEP004",
                "Step must define exactly one of uses or run.",
                location=location,
            )

        if has_uses:
            if not isinstance(uses, str):
                collector.error(
                    "STEP005",
                    "Action uses must be a string.",
                    location=f"{location}.uses",
                )
            else:
                validate_action_reference(
                    uses,
                    collector,
                    location=f"{location}.uses",
                )

        if has_run:
            if not isinstance(run, str):
                collector.error(
                    "STEP006",
                    "Run command must be a string.",
                    location=f"{location}.run",
                )
            elif not run.strip():
                collector.error(
                    "STEP007",
                    "Run command cannot be empty.",
                    location=f"{location}.run",
                )

        timeout = step.get("timeout-minutes")

        if timeout is None:
            collector.warning(
                "STEP008",
                "Step does not specify timeout-minutes.",
                location=location,
                recommendation=(
                    "Set an explicit timeout for commands "
                    "that could hang indefinitely."
                ),
            )

        elif not is_positive_integer(timeout):
            collector.error(
                "STEP009",
                "timeout-minutes must be a positive integer.",
                location=f"{location}.timeout-minutes",
            )

        if "id" in step:
            step_id = step["id"]

            if (
                not isinstance(step_id, str)
                or not re.fullmatch(
                    r"[A-Za-z_][A-Za-z0-9_-]*",
                    step_id,
                )
            ):
                collector.error(
                    "STEP010",
                    "Step ID has an invalid format.",
                    location=f"{location}.id",
                )

            elif step_id in step_ids:
                collector.error(
                    "STEP011",
                    f"Duplicate step ID: {step_id}",
                    location=f"{location}.id",
                )

            else:
                step_ids.add(step_id)

    # Validate references to step outputs within the same job.
    for index, step in enumerate(steps):
        if not isinstance(step, Mapping):
            continue

        value = json.dumps(
            step,
            ensure_ascii=False,
            default=str,
        )

        for match in STEP_OUTPUT_PATTERN.finditer(value):
            referenced_step = match.group(1)

            if referenced_step not in step_ids:
                collector.warning(
                    "EXP005",
                    f"Expression references unknown step ID: "
                    f"{referenced_step}",
                    location=f"jobs.{job_id}.steps[{index}]",
                )

    return count


# =============================================================================
# JOB VALIDATION
# =============================================================================


def validate_jobs(
    jobs: Mapping[str, Any],
    collector: FindingCollector,
    *,
    workflow_path: Path,
) -> tuple[int, int]:

    total_steps = 0

    for job_id, job in jobs.items():
        location = f"jobs.{job_id}"

        if not isinstance(job_id, str) or not job_id:
            collector.error(
                "JOB010",
                "Job identifiers must be non-empty strings.",
                location="jobs",
            )
            continue

        if not isinstance(job, Mapping):
            collector.error(
                "JOB011",
                f"Job {job_id} must be a mapping.",
                location=location,
            )
            continue

        if "uses" in job:
            reference = job["uses"]

            if not isinstance(reference, str):
                collector.error(
                    "WF022",
                    "Reusable workflow uses must be a string.",
                    location=f"{location}.uses",
                )
            else:
                validate_reusable_workflow(
                    reference,
                    collector,
                    location=f"{location}.uses",
                    workflow_path=workflow_path,
                )

            if "steps" in job:
                collector.error(
                    "WF023",
                    "A reusable workflow job cannot define steps.",
                    location=f"{location}.steps",
                )

            if "runs-on" in job:
                collector.error(
                    "WF024",
                    "A reusable workflow job cannot define runs-on.",
                    location=f"{location}.runs-on",
                )

        else:
            validate_runner(
                job,
                collector,
                job_id=job_id,
            )

            if "steps" not in job:
                collector.error(
                    "JOB012",
                    "Executable job is missing steps.",
                    location=f"{location}.steps",
                )
            else:
                total_steps += validate_steps(
                    job["steps"],
                    collector,
                    job_id=job_id,
                    workflow_path=workflow_path,
                )

        validate_permissions(
            job.get("permissions"),
            collector,
            location=f"{location}.permissions",
        )

        validate_matrix(
            job.get("strategy"),
            collector,
            job_id=job_id,
        )

        timeout = job.get("timeout-minutes")

        if timeout is None:
            collector.warning(
                "JOB013",
                "Job does not define timeout-minutes.",
                location=location,
            )

        elif not is_positive_integer(timeout):
            collector.error(
                "JOB014",
                "Job timeout-minutes must be a positive integer.",
                location=f"{location}.timeout-minutes",
            )

        if "environment" in job:
            environment = job["environment"]

            if not isinstance(environment, (str, Mapping)):
                collector.error(
                    "JOB015",
                    "Job environment must be a string or mapping.",
                    location=f"{location}.environment",
                )

    validate_dependencies(
        jobs,
        collector,
    )

    return (
        len(jobs),
        total_steps,
    )


# =============================================================================
# CONCURRENCY VALIDATION
# =============================================================================


def validate_concurrency(
    document: Mapping[str, Any],
    collector: FindingCollector,
) -> None:

    concurrency = document.get("concurrency")

    if concurrency is None:
        collector.warning(
            "CFG003",
            "Workflow does not define concurrency controls.",
            location="concurrency",
            recommendation=(
                "Consider a concurrency group to prevent redundant "
                "runs and conflicting deployments."
            ),
        )
        return

    if isinstance(concurrency, str):
        if not concurrency.strip():
            collector.error(
                "CFG004",
                "Concurrency group cannot be empty.",
                location="concurrency",
            )
        return

    if not isinstance(concurrency, Mapping):
        collector.error(
            "CFG005",
            "Concurrency must be a string or mapping.",
            location="concurrency",
        )
        return

    group = concurrency.get("group")

    if not isinstance(group, str) or not group.strip():
        collector.error(
            "CFG006",
            "Concurrency mapping requires a non-empty group.",
            location="concurrency.group",
        )

    cancel = concurrency.get("cancel-in-progress")

    if cancel is not None and not isinstance(cancel, (bool, str)):
        collector.error(
            "CFG007",
            "cancel-in-progress must be a boolean or expression string.",
            location="concurrency.cancel-in-progress",
        )


# =============================================================================
# ENVIRONMENT VALIDATION
# =============================================================================


def validate_environment(
    environment: Any,
    collector: FindingCollector,
    *,
    location: str,
) -> None:

    if environment is None:
        return

    if not isinstance(environment, Mapping):
        collector.error(
            "CFG008",
            "Environment configuration must be a mapping.",
            location=location,
        )
        return

    for key, value in environment.items():
        if not isinstance(key, str):
            collector.error(
                "CFG009",
                "Environment variable names must be strings.",
                location=location,
            )
            continue

        if not re.fullmatch(
            r"[A-Za-z_][A-Za-z0-9_]*",
            key,
        ):
            collector.error(
                "CFG010",
                f"Invalid environment variable name: {key}",
                location=f"{location}.{key}",
            )

        if not isinstance(value, (str, int, float, bool)):
            collector.error(
                "CFG011",
                f"Unsupported environment value type for {key}.",
                location=f"{location}.{key}",
            )


# =============================================================================
# WORKFLOW DOCUMENT VALIDATION
# =============================================================================


def validate_workflow_document(
    document: Any,
    collector: FindingCollector,
    *,
    workflow_path: Path,
) -> tuple[str | None, int, int]:

    if not validate_root_structure(
        document,
        collector,
    ):
        return (
            None,
            0,
            0,
        )

    workflow_name = document.get("name")

    if workflow_name is not None:
        if not isinstance(workflow_name, str):
            collector.error(
                "WF025",
                "Workflow name must be a string.",
                location="name",
            )
            workflow_name = None

        elif not workflow_name.strip():
            collector.error(
                "WF026",
                "Workflow name cannot be empty.",
                location="name",
            )

    validate_triggers(
        document.get("on"),
        collector,
    )

    validate_permissions(
        document.get("permissions"),
        collector,
        location="permissions",
    )

    validate_environment(
        document.get("env"),
        collector,
        location="env",
    )

    validate_concurrency(
        document,
        collector,
    )

    jobs = document.get("jobs", {})

    job_count, step_count = validate_jobs(
        jobs,
        collector,
        workflow_path=workflow_path,
    )

    validate_expression_references(
        document,
        collector,
    )

    inspect_nested_values(
        document,
        collector,
        location="$",
    )

    return (
        workflow_name,
        job_count,
        step_count,
    )


# =============================================================================
# SINGLE WORKFLOW AUDIT
# =============================================================================


def audit_workflow(
    path: Path,
    *,
    max_bytes: int,
    yaml: Any,
) -> WorkflowResult:

    filename = relative_path(path)

    collector = FindingCollector(filename)

    content = b""

    try:
        document, content = parse_workflow(
            path,
            max_bytes=max_bytes,
            yaml=yaml,
        )

        (
            workflow_name,
            job_count,
            step_count,
        ) = validate_workflow_document(
            document,
            collector,
            workflow_path=path,
        )

    except WorkflowValidationError as exc:
        collector.error(
            "WF999",
            str(exc),
        )

        workflow_name = None
        job_count = 0
        step_count = 0

    errors = sum(
        finding.severity == "error"
        for finding in collector.findings
    )

    warnings = sum(
        finding.severity == "warning"
        for finding in collector.findings
    )

    status = (
        "failed"
        if errors
        else "warning"
        if warnings
        else "passed"
    )

    return WorkflowResult(
        file=filename,
        sha256=sha256_bytes(content),
        size_bytes=len(content),
        status=status,
        workflow_name=workflow_name,
        job_count=job_count,
        step_count=step_count,
        findings=collector.findings,
    )


# =============================================================================
# REPORT AGGREGATION
# =============================================================================


def build_report(
    results: list[WorkflowResult],
) -> dict[str, Any]:

    findings = [
        finding
        for result in results
        for finding in result.findings
    ]

    error_count = sum(
        finding.severity == "error"
        for finding in findings
    )

    warning_count = sum(
        finding.severity == "warning"
        for finding in findings
    )

    info_count = sum(
        finding.severity == "info"
        for finding in findings
    )

    failed_files = sum(
        result.status == "failed"
        for result in results
    )

    warning_files = sum(
        result.status == "warning"
        for result in results
    )

    passed_files = sum(
        result.status == "passed"
        for result in results
    )

    return {
        "tool": TOOL_NAME,
        "version": TOOL_VERSION,
        "policy": POLICY_ID,
        "status": (
            "failed"
            if error_count
            else "warning"
            if warning_count
            else "passed"
        ),
        "checked_at": utc_now(),
        "repository": ".",
        "summary": {
            "workflows_scanned": len(results),
            "workflows_passed": passed_files,
            "workflows_with_warnings": warning_files,
            "workflows_failed": failed_files,
            "jobs_detected": sum(
                result.job_count
                for result in results
            ),
            "steps_detected": sum(
                result.step_count
                for result in results
            ),
            "errors": error_count,
            "warnings": warning_count,
            "informational": info_count,
        },
        "security": {
            "network_access": False,
            "workflow_execution": False,
            "secrets_retrieved": False,
            "workflow_files_modified": False,
        },
        "limitations": [
            "Static analysis cannot prove workflow security.",
            "Action pinning does not establish publisher trust.",
            "Expression analysis is not a complete GitHub Actions parser.",
            "Local action metadata is not fully interpreted.",
            "Third-party action behavior is not executed or inspected.",
            "Manual security review remains necessary.",
        ],
        "workflows": [
            {
                **asdict(result),
                "findings": [
                    asdict(finding)
                    for finding in result.findings
                ],
            }
            for result in results
        ],
        "findings": [
            asdict(finding)
            for finding in findings
        ],
    }


# =============================================================================
# TEXT REPORT
# =============================================================================


def print_text_report(
    report: Mapping[str, Any],
) -> None:

    summary = report["summary"]

    print()
    print("=" * 72)
    print("MEDORBITS GLOBAL | WORKFLOW HEALTH REPORT")
    print("=" * 72)

    print(f"Version: {report['version']}")
    print(f"Policy:  {report['policy']}")
    print(f"Status:  {report['status'].upper()}")
    print(f"Checked: {report['checked_at']}")

    print("-" * 72)

    for key, value in summary.items():
        print(
            f"{key.replace('_', ' ').title():32} {value}"
        )

    print("-" * 72)

    for workflow in report["workflows"]:
        print(
            f"\n[{workflow['status'].upper()}] {workflow['file']}"
        )

        print(
            f"  Name: {workflow['workflow_name'] or 'Unnamed'}"
        )

        print(
            f"  Jobs: {workflow['job_count']} | "
            f"Steps: {workflow['step_count']}"
        )

        for finding in workflow["findings"]:
            print(
                f"  {finding['severity'].upper()} "
                f"{finding['code']}: {finding['message']}"
            )

            if finding["location"]:
                print(
                    f"    Location: {finding['location']}"
                )

            if finding["recommendation"]:
                print(
                    f"    Recommendation: "
                    f"{finding['recommendation']}"
                )

    print()
    print("=" * 72)


# =============================================================================
# REPORT OUTPUT
# =============================================================================


def write_report(
    destination: Path,
    content: bytes,
    *,
    force: bool,
) -> None:

    destination = resolve_repo_path(
        str(destination),
        must_exist=False,
    )

    if destination.exists():
        if not force:
            raise WorkflowValidationError(
                f"Report already exists: {destination}. "
                "Use --force to replace it."
            )

        if not destination.is_file():
            raise WorkflowValidationError(
                "Report destination must be a regular file."
            )

    parent = destination.parent

    relative = parent.relative_to(REPO_ROOT)

    current = REPO_ROOT

    for part in relative.parts:
        current = current / part

        if current.is_symlink():
            raise WorkflowValidationError(
                f"Symbolic-link report directory rejected: {current}"
            )

        if not current.exists():
            current.mkdir()

        if not current.is_dir():
            raise WorkflowValidationError(
                f"Invalid report directory: {current}"
            )

    destination = resolve_repo_path(
        str(destination),
        must_exist=False,
    )

    if destination.exists() and not force:
        raise WorkflowValidationError(
            "Report destination appeared during operation."
        )

    temporary_path: Path | None = None

    try:
        descriptor, temporary_name = tempfile.mkstemp(
            prefix=f".{destination.name}.",
            suffix=".tmp",
            dir=str(parent),
        )

        temporary_path = Path(temporary_name)

        with os.fdopen(
            descriptor,
            "wb",
        ) as output:
            output.write(content)
            output.flush()
            os.fsync(output.fileno())

        if temporary_path.read_bytes() != content:
            raise WorkflowValidationError(
                "Report temporary-file integrity check failed."
            )

        if destination.is_symlink():
            raise WorkflowValidationError(
                "Report destination became a symbolic link."
            )

        if destination.exists() and not force:
            raise WorkflowValidationError(
                "Report destination already exists."
            )

        os.replace(
            temporary_path,
            destination,
        )

        temporary_path = None

    except OSError as exc:
        raise WorkflowValidationError(
            f"Cannot write report: {exc}"
        ) from exc

    finally:
        if temporary_path is not None:
            temporary_path.unlink(missing_ok=True)


# =============================================================================
# VALIDATION COMMAND
# =============================================================================


def command_validate(
    args: argparse.Namespace,
) -> int:

    yaml = load_yaml_library()

    directory = resolve_repo_path(
        args.path,
        must_exist=True,
    )

    excluded = (
        DEFAULT_EXCLUDED_DIRECTORIES
        | set(args.exclude)
    )

    workflows = discover_workflows(
        directory,
        excluded=excluded,
    )

    if not workflows:
        raise WorkflowValidationError(
            f"No workflow YAML files found in {directory}."
        )

    results = [
        audit_workflow(
            path,
            max_bytes=args.max_file_mib * 1024 * 1024,
            yaml=yaml,
        )
        for path in workflows
    ]

    report = build_report(results)

    has_errors = report["summary"]["errors"] > 0
    has_warnings = report["summary"]["warnings"] > 0

    if args.strict and has_warnings:
        report["strict_mode"] = True
        report["status"] = "failed"

    if args.fail_on_warning and has_warnings:
        report["status"] = "failed"

    if args.format == "json":
        emit_json(report)
    else:
        print_text_report(report)

    if args.output:
        destination = resolve_repo_path(
            args.output,
            must_exist=False,
        )

        if destination.suffix.lower() != ".json":
            raise WorkflowValidationError(
                "Report output must use the .json extension."
            )

        report_bytes = (
            json.dumps(
                report,
                ensure_ascii=False,
                indent=2,
                sort_keys=True,
                allow_nan=False,
            )
            + "\n"
        ).encode("utf-8")

        write_report(
            destination,
            report_bytes,
            force=args.force,
        )

        log(
            f"JSON report written: {relative_path(destination)}"
        )

    if has_errors:
        return EXIT_ERROR

    if args.strict and has_warnings:
        return EXIT_ERROR

    if args.fail_on_warning and has_warnings:
        return EXIT_ERROR

    return EXIT_OK


# =============================================================================
# CLI
# =============================================================================


def build_parser() -> argparse.ArgumentParser:

    parser = argparse.ArgumentParser(
        prog="workflow-health.validation",
        description=(
            "MedOrbits GitHub Actions workflow health "
            "and security validation engine."
        ),
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"{TOOL_NAME} {TOOL_VERSION}",
    )

    subparsers = parser.add_subparsers(
        dest="command",
        required=True,
    )

    validate_parser = subparsers.add_parser(
        "validate",
        help="Validate GitHub Actions workflow files.",
    )

    validate_parser.add_argument(
        "--path",
        default=DEFAULT_WORKFLOW_DIRECTORY,
        help="Workflow directory relative to repository root.",
    )

    validate_parser.add_argument(
        "--format",
        choices=sorted(SUPPORTED_REPORT_FORMATS),
        default="text",
        help="Console report format.",
    )

    validate_parser.add_argument(
        "--output",
        help="Optional repository-relative JSON report destination.",
    )

    validate_parser.add_argument(
        "--force",
        action="store_true",
        help="Allow replacing an existing JSON report.",
    )

    validate_parser.add_argument(
        "--strict",
        action="store_true",
        help="Treat warnings as validation failures.",
    )

    validate_parser.add_argument(
        "--fail-on-warning",
        action="store_true",
        help="Return a failure exit code if any warnings exist.",
    )

    validate_parser.add_argument(
        "--max-file-mib",
        type=int,
        default=5,
        help="Maximum workflow file size in MiB.",
    )

    validate_parser.add_argument(
        "--exclude",
        action="append",
        default=[],
        help="Additional directory name to exclude during discovery.",
    )

    validate_parser.set_defaults(
        handler=command_validate
    )

    return parser


# =============================================================================
# MAIN
# =============================================================================


def main() -> int:

    try:
        validate_repository()

        parser = build_parser()
        args = parser.parse_args()

        if args.command == "validate":

            if args.max_file_mib < 1:
                raise WorkflowValidationError(
                    "--max-file-mib must be at least 1."
                )

            for item in args.exclude:
                if (
                    not item
                    or Path(item).name != item
                    or item in {".", ".."}
                ):
                    raise WorkflowValidationError(
                        "Exclude entries must be individual directory names."
                    )

        return int(
            args.handler(args)
        )

    except WorkflowValidationError as exc:
        log(str(exc))
        return EXIT_ERROR

    except KeyboardInterrupt:
        log(
            "Interrupted. No further operations will be started."
        )
        return EXIT_INTERRUPTED

    except BrokenPipeError:
        return EXIT_ERROR

    except OSError as exc:
        log(
            f"Operating system error: {exc}"
        )
        return EXIT_ERROR


if __name__ == "__main__":
    raise SystemExit(main())
