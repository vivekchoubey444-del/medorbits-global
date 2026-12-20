#!/usr/bin/env python3
# =============================================================================
# MEDORBITS GLOBAL | GITHUB ACTIONS WORKFLOW DEPENDENCY AUDITOR
# File: .github/scripts/check-workflow-dependencies.py
#
# Version: 5.0.0
# Policy: MO-GITHUB-WORKFLOW-DEPENDENCIES-001
# Python: >=3.12
#
# PURPOSE
#   - Audit external GitHub Actions dependencies.
#   - Audit local actions and reusable workflows.
#   - Detect mutable and non-SHA-pinned references.
#   - Validate local dependency paths.
#   - Detect duplicate YAML mapping keys.
#   - Inspect workflow and job permissions.
#   - Inspect risky workflow triggers.
#   - Generate JSON dependency inventories and reports.
#
# POLICY
#   - Third-party and first-party actions are allowed.
#   - Local actions and reusable workflows are allowed.
#   - Version tags are allowed with warnings.
#   - Full commit SHA references are preferred.
#   - Strict mode treats non-SHA references as errors.
#   - No workflow files are modified.
#   - No dependencies are installed.
#   - No workflows are executed.
#
# EXIT CODES
#   0 = Audit passed.
#   1 = Audit findings or policy violations.
#   2 = Configuration or execution error.
#
# DEPENDENCIES
#   PyYAML
#
# INSTALL
#   python -m pip install PyYAML
#
# USAGE
#   python .github/scripts/check-workflow-dependencies.py
#   python .github/scripts/check-workflow-dependencies.py —strict
#   python .github/scripts/check-workflow-dependencies.py —json
#   python .github/scripts/check-workflow-dependencies.py —report ci-reports/workflow-dependencies.json
#   python .github/scripts/check-workflow-dependencies.py —strict —report ci-reports/workflow-dependencies.json
# =============================================================================

from __future__ import annotations

import argparse
import copy
import json
import os
import re
import sys

from collections import Counter
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable

try:
    import yaml
except ImportError:
    print(
        “ERROR: PyYAML is required. Install it with: “
        “python -m pip install PyYAML”,
        file=sys.stderr,
    )
    raise SystemExit(2)


# =============================================================================
# CONSTANTS
# =============================================================================

SCRIPT_VERSION = “5.0.0”
POLICY_ID = “MO-GITHUB-WORKFLOW-DEPENDENCIES-001”

DEFAULT_WORKFLOW_DIR = Path(“.github/workflows”)

WORKFLOW_EXTENSIONS = {“.yml”, “.yaml”}

LOCAL_ACTION_FILE_NAMES = {“action.yml”, “action.yaml”}

EXCLUDED_DIRECTORIES = {
    “.git”,
    “node_modules”,
    “vendor”,
    “dist”,
    “build”,
    “.venv”,
    “venv”,
    “__pycache__”,
    “.next”,
    “coverage”,
}

ACTION_REFERENCE_PATTERN = re.compile(
    r”^(?P<repository>[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)”
    r”(?P<path>/[^@\s]+)?”
    r”@(?P<ref>[^@\s]+)$”
)

REUSABLE_WORKFLOW_PATTERN = re.compile(
    r”^(?P<repository>[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)”
    r”/(?P<path>[^@\s]+\.ya?ml)”
    r”@(?P<ref>[^@\s]+)$”,
    re.IGNORECASE,
)

SHA_PATTERN = re.compile(r”^[a-fA-F0-9]{40}$”)

DOCKER_DIGEST_PATTERN = re.compile(
    r”@sha256:[a-fA-F0-9]{64}$”,
    re.IGNORECASE,
)

SEMVER_PATTERN = re.compile(
    r”^v?\d+\.\d+(?:\.\d+)?(?:[-+][A-Za-z0-9.-]+)?$”
)

EXPRESSION_PATTERN = re.compile(r”\$\{\{.*?\}\}”)

SECRET_REFERENCE_PATTERN = re.compile(
    r”\bsecrets\.[A-Za-z0-9_]+”
)

VALID_PERMISSION_VALUES = {“read”, “write”, “none”}

VALID_WORKFLOW_PERMISSION_SCOPES = {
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

MUTABLE_REFERENCES = {
    “main”,
    “master”,
    “latest”,
    “head”,
    “develop”,
    “development”,
    “stable”,
    “nightly”,
}


# =============================================================================
# DATA MODELS
# =============================================================================

@dataclass
class Finding:
    severity: str
    code: str
    message: str
    file: str
    line: int | None = None
    dependency: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class Dependency:
    kind: str
    name: str
    reference: str
    file: str
    line: int | None = None
    pinned_to_sha: bool = False
    local: bool = False

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class AuditResult:
    repository: str
    generated_at: str
    script_version: str

    workflows_scanned: int = 0
    dependencies_scanned: int = 0

    findings: list[Finding] = field(default_factory=list)
    dependencies: list[Dependency] = field(default_factory=list)
    skipped_files: list[str] = field(default_factory=list)

    @property
    def error_count(self) -> int:
        return sum(
            finding.severity == “error”
            for finding in self.findings
        )

    @property
    def warning_count(self) -> int:
        return sum(
            finding.severity == “warning”
            for finding in self.findings
        )

    @property
    def info_count(self) -> int:
        return sum(
            finding.severity == “info”
            for finding in self.findings
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            “schema_version”: “2.0.0”,
            “tool”: “medorbits-workflow-dependency-auditor”,
            “policy”: POLICY_ID,
            “script_version”: self.script_version,
            “repository”: self.repository,
            “generated_at”: self.generated_at,
            “summary”: {
                “workflows_scanned”: self.workflows_scanned,
                “dependencies_scanned”: self.dependencies_scanned,
                “errors”: self.error_count,
                “warnings”: self.warning_count,
                “info”: self.info_count,
                “passed”: self.error_count == 0,
            },
            “dependency_types”: summarize_dependencies(
                self.dependencies
            ),
            “dependencies”: [
                dependency.to_dict()
                for dependency in self.dependencies
            ],
            “findings”: [
                finding.to_dict()
                for finding in self.findings
            ],
            “skipped_files”: sorted(self.skipped_files),
        }


# =============================================================================
# YAML LOADER: DUPLICATE KEY DETECTION
# =============================================================================

class UniqueKeyLoader(yaml.SafeLoader):
    “””Safe YAML loader that rejects duplicate mapping keys.”””


# Copy resolver data so changes do not mutate SafeLoader’s shared state.
UniqueKeyLoader.yaml_implicit_resolvers = copy.deepcopy(
    yaml.SafeLoader.yaml_implicit_resolvers
)


def construct_unique_mapping(
    loader: UniqueKeyLoader,
    node: yaml.nodes.MappingNode,
    deep: bool = False,
) -> dict[Any, Any]:
    loader.flatten_mapping(node)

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
                f”duplicate key: {key!r}”,
                key_node.start_mark,
            )

        mapping[key] = loader.construct_object(
            value_node,
            deep=deep,
        )

    return mapping


UniqueKeyLoader.add_constructor(
    yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG,
    construct_unique_mapping,
)

# GitHub Actions uses the unquoted YAML key “on”.
# Restrict boolean resolution to true/false rather than YAML 1.1
# values such as on/off/yes/no.
for first_character, resolvers in list(
    UniqueKeyLoader.yaml_implicit_resolvers.items()
):
    UniqueKeyLoader.yaml_implicit_resolvers[first_character] = [
        (tag, regexp)
        for tag, regexp in resolvers
        if tag != “tag:yaml.org,2002:bool”
    ]

UniqueKeyLoader.add_implicit_resolver(
    “tag:yaml.org,2002:bool”,
    re.compile(r”^(?:true|false)$”, re.IGNORECASE),
    list(“tTfF”),
)


# =============================================================================
# GENERAL UTILITIES
# =============================================================================

def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def is_expression(value: str) -> bool:
    return bool(EXPRESSION_PATTERN.search(value))


def is_commit_sha(reference: str) -> bool:
    return bool(SHA_PATTERN.fullmatch(reference))


def is_mutable_reference(reference: str) -> bool:
    normalized = reference.strip().lower()

    if is_commit_sha(reference):
        return False

    if normalized in MUTABLE_REFERENCES:
        return True

    if normalized.startswith(“refs/heads/“):
        return True

    if normalized.startswith(“refs/tags/“):
        return False

    return not bool(SEMVER_PATTERN.fullmatch(reference))


def relative_path(path: Path, root: Path) -> str:
    try:
        return path.resolve().relative_to(
            root.resolve()
        ).as_posix()
    except ValueError:
        return path.as_posix()


def get_line_number(
    source: str,
    search_value: str,
) -> int | None:
    if not search_value:
        return None

    for number, line in enumerate(source.splitlines(), start=1):
        if search_value in line:
            return number

    return None


def add_finding(
    result: AuditResult,
    severity: str,
    code: str,
    message: str,
    file_path: Path,
    root: Path,
    line: int | None = None,
    dependency: str | None = None,
) -> None:
    result.findings.append(
        Finding(
            severity=severity,
            code=code,
            message=message,
            file=relative_path(file_path, root),
            line=line,
            dependency=dependency,
        )
    )


def is_inside(candidate: Path, parent: Path) -> bool:
    try:
        candidate.resolve().relative_to(parent.resolve())
        return True
    except ValueError:
        return False


def is_safe_relative_path(value: str) -> bool:
    if not value or “\x00” in value:
        return False

    path = Path(value)

    return (
        not path.is_absolute()
        and bool(path.parts)
        and “..” not in path.parts
    )


# =============================================================================
# REPOSITORY DISCOVERY
# =============================================================================

def discover_repository_root(start: Path) -> Path:
    current = start.resolve()

    for candidate in (current, *current.parents):
        if (
            (candidate / “.git”).exists()
            or (candidate / “package.json”).is_file()
            or (candidate / “.github”).is_dir()
        ):
            return candidate

    return current


def discover_workflows(
    workflow_dir: Path,
    root: Path,
) -> list[Path]:
    if not workflow_dir.exists():
        return []

    if workflow_dir.is_symlink():
        raise ValueError(
            “Workflow directory must not be a symbolic link.”
        )

    if not workflow_dir.is_dir():
        raise ValueError(
            f”Workflow path is not a directory: {workflow_dir}”
        )

    resolved_workflow_dir = workflow_dir.resolve()

    if not is_inside(resolved_workflow_dir, root):
        raise ValueError(
            “Workflow directory must remain inside the repository.”
        )

    workflows: list[Path] = []

    for current_root, directories, filenames in os.walk(
        resolved_workflow_dir,
        followlinks=False,
    ):
        current = Path(current_root)

        directories[:] = sorted(
            directory
            for directory in directories
            if directory not in EXCLUDED_DIRECTORIES
            and not (current / directory).is_symlink()
        )

        for filename in sorted(filenames):
            candidate = current / filename

            if candidate.suffix.lower() not in WORKFLOW_EXTENSIONS:
                continue

            if candidate.is_symlink() or not candidate.is_file():
                continue

            workflows.append(candidate)

    return sorted(workflows)


# =============================================================================
# YAML LOADING
# =============================================================================

def load_yaml_document(
    file_path: Path,
    root: Path,
    result: AuditResult,
) -> tuple[dict[str, Any] | None, str]:
    try:
        source = file_path.read_text(encoding=“utf-8”)
    except (OSError, UnicodeError) as exc:
        add_finding(
            result,
            “error”,
            “WORKFLOW_READ_ERROR”,
            f”Unable to read workflow: {exc}”,
            file_path,
            root,
        )
        return None, “”

    try:
        document = yaml.load(source, Loader=UniqueKeyLoader)
    except yaml.YAMLError as exc:
        mark = getattr(exc, “problem_mark”, None)
        line = mark.line + 1 if mark else None

        add_finding(
            result,
            “error”,
            “INVALID_YAML”,
            f”Invalid workflow YAML: {exc}”,
            file_path,
            root,
            line=line,
        )
        return None, source

    if not isinstance(document, dict):
        add_finding(
            result,
            “error”,
            “INVALID_WORKFLOW_STRUCTURE”,
            “Workflow document must contain a YAML mapping.”,
            file_path,
            root,
        )
        return None, source

    return document, source


# =============================================================================
# DEPENDENCY INVENTORY
# =============================================================================

def add_dependency(
    result: AuditResult,
    kind: str,
    name: str,
    reference: str,
    file_path: Path,
    root: Path,
    source: str,
    pinned_to_sha: bool = False,
    local: bool = False,
) -> None:
    result.dependencies.append(
        Dependency(
            kind=kind,
            name=name,
            reference=reference,
            file=relative_path(file_path, root),
            line=get_line_number(source, name),
            pinned_to_sha=pinned_to_sha,
            local=local,
        )
    )


# =============================================================================
# EXTERNAL ACTION VALIDATION
# =============================================================================

def validate_external_action(
    value: str,
    file_path: Path,
    root: Path,
    result: AuditResult,
    strict: bool,
    source: str,
) -> None:
    if is_expression(value):
        add_finding(
            result,
            “warning”,
            “DYNAMIC_ACTION_REFERENCE”,
            “Action reference uses an expression and cannot “
            “be fully verified statically.”,
            file_path,
            root,
            line=get_line_number(source, value),
            dependency=value,
        )

        add_dependency(
            result,
            “dynamic-action”,
            value,
            value,
            file_path,
            root,
            source,
        )
        return

    match = ACTION_REFERENCE_PATTERN.fullmatch(value)

    if not match:
        add_finding(
            result,
            “error”,
            “INVALID_ACTION_REFERENCE”,
            “Action reference must use owner/repository@ref “
            “or owner/repository/path@ref format.”,
            file_path,
            root,
            line=get_line_number(source, value),
            dependency=value,
        )
        return

    repository = match.group(“repository”)
    action_path = match.group(“path”) or “”
    reference = match.group(“ref”)

    dependency_name = f”{repository}{action_path}”
    pinned = is_commit_sha(reference)

    add_dependency(
        result,
        “action”,
        dependency_name,
        reference,
        file_path,
        root,
        source,
        pinned_to_sha=pinned,
    )

    if pinned:
        return

    severity = “error” if strict else “warning”

    if is_mutable_reference(reference):
        add_finding(
            result,
            severity,
            “MUTABLE_ACTION_REFERENCE”,
            f”Action uses mutable or unverified reference “
            f”’{reference}’. Prefer a full 40-character commit SHA.”,
            file_path,
            root,
            line=get_line_number(source, value),
            dependency=value,
        )
    else:
        add_finding(
            result,
            severity,
            “ACTION_NOT_SHA_PINNED”,
            f”Action is version-tagged as ‘{reference}’, “
            “but is not pinned to a full commit SHA.”,
            file_path,
            root,
            line=get_line_number(source, value),
            dependency=value,
        )


# =============================================================================
# LOCAL ACTION VALIDATION
# =============================================================================

def validate_local_action(
    value: str,
    file_path: Path,
    root: Path,
    result: AuditResult,
    source: str,
) -> None:
    if not is_safe_relative_path(value):
        add_finding(
            result,
            “error”,
            “INVALID_LOCAL_ACTION_PATH”,
            f”Local action path is absolute, empty or contains “
            f”traversal: {value}”,
            file_path,
            root,
            line=get_line_number(source, value),
            dependency=value,
        )
        return

    action_path = root / value

    if action_path.is_symlink():
        add_finding(
            result,
            “error”,
            “LOCAL_ACTION_SYMLINK”,
            f”Local action path must not be a symbolic link: {value}”,
            file_path,
            root,
            line=get_line_number(source, value),
            dependency=value,
        )
        return

    resolved = action_path.resolve()

    if not is_inside(resolved, root):
        add_finding(
            result,
            “error”,
            “LOCAL_ACTION_OUTSIDE_REPOSITORY”,
            f”Local action path escapes the repository: {value}”,
            file_path,
            root,
            line=get_line_number(source, value),
            dependency=value,
        )
        return

    if not resolved.is_dir():
        add_finding(
            result,
            “error”,
            “LOCAL_ACTION_DIRECTORY_MISSING”,
            f”Local action directory does not exist: {value}”,
            file_path,
            root,
            line=get_line_number(source, value),
            dependency=value,
        )
        return

    metadata_found = False

    for filename in sorted(LOCAL_ACTION_FILE_NAMES):
        candidate = resolved / filename

        if candidate.is_file() and not candidate.is_symlink():
            metadata_found = True
            break

    if not metadata_found:
        add_finding(
            result,
            “error”,
            “LOCAL_ACTION_METADATA_MISSING”,
            f”Local action ‘{value}’ has no action.yml or action.yaml.”,
            file_path,
            root,
            line=get_line_number(source, value),
            dependency=value,
        )

    add_dependency(
        result,
        “local-action”,
        value,
        “local”,
        file_path,
        root,
        source,
        local=True,
    )


# =============================================================================
# REUSABLE WORKFLOW VALIDATION
# =============================================================================

def validate_reusable_workflow(
    value: str,
    file_path: Path,
    root: Path,
    result: AuditResult,
    strict: bool,
    source: str,
) -> None:
    line = get_line_number(source, value)

    if value.startswith(“./“):
        if not is_safe_relative_path(value):
            add_finding(
                result,
                “error”,
                “INVALID_LOCAL_WORKFLOW_PATH”,
                f”Local workflow path contains traversal: {value}”,
                file_path,
                root,
                line=line,
                dependency=value,
            )
            return

        workflow_path = root / value

        if workflow_path.is_symlink():
            add_finding(
                result,
                “error”,
                “LOCAL_WORKFLOW_SYMLINK”,
                f”Local reusable workflow must not be a symbolic link: {value}”,
                file_path,
                root,
                line=line,
                dependency=value,
            )
            return

        resolved = workflow_path.resolve()

        if not is_inside(resolved, root):
            add_finding(
                result,
                “error”,
                “LOCAL_WORKFLOW_OUTSIDE_REPOSITORY”,
                f”Local workflow path escapes repository: {value}”,
                file_path,
                root,
                line=line,
                dependency=value,
            )
            return

        expected_directory = (
            root / “.github” / “workflows”
        ).resolve()

        if resolved.parent != expected_directory:
            add_finding(
                result,
                “error”,
                “LOCAL_WORKFLOW_LOCATION”,
                “Reusable local workflows must be stored directly “
                “inside .github/workflows.”,
                file_path,
                root,
                line=line,
                dependency=value,
            )
            return

        if not resolved.is_file():
            add_finding(
                result,
                “error”,
                “LOCAL_WORKFLOW_MISSING”,
                f”Reusable local workflow does not exist: {value}”,
                file_path,
                root,
                line=line,
                dependency=value,
            )
            return

        if resolved.suffix.lower() not in WORKFLOW_EXTENSIONS:
            add_finding(
                result,
                “error”,
                “LOCAL_WORKFLOW_EXTENSION”,
                “Reusable workflow must use .yml or .yaml.”,
                file_path,
                root,
                line=line,
                dependency=value,
            )
            return

        add_dependency(
            result,
            “local-reusable-workflow”,
            value,
            “local”,
            file_path,
            root,
            source,
            local=True,
        )
        return

    if is_expression(value):
        add_finding(
            result,
            “warning”,
            “DYNAMIC_REUSABLE_WORKFLOW”,
            “Reusable workflow reference is dynamic and cannot “
            “be verified statically.”,
            file_path,
            root,
            line=line,
            dependency=value,
        )

        add_dependency(
            result,
            “dynamic-reusable-workflow”,
            value,
            value,
            file_path,
            root,
            source,
        )
        return

    match = REUSABLE_WORKFLOW_PATTERN.fullmatch(value)

    if not match:
        add_finding(
            result,
            “error”,
            “INVALID_REUSABLE_WORKFLOW_REFERENCE”,
            “Reusable workflow reference must use “
            “owner/repository/path.yml@ref format.”,
            file_path,
            root,
            line=line,
            dependency=value,
        )
        return

    repository = match.group(“repository”)
    workflow_name = match.group(“path”)
    reference = match.group(“ref”)

    pinned = is_commit_sha(reference)

    add_dependency(
        result,
        “reusable-workflow”,
        f”{repository}/{workflow_name}”,
        reference,
        file_path,
        root,
        source,
        pinned_to_sha=pinned,
    )

    if not pinned:
        add_finding(
            result,
            “error” if strict else “warning”,
            “REUSABLE_WORKFLOW_NOT_SHA_PINNED”,
            f”Reusable workflow uses ‘{reference}’ instead of “
            “a full commit SHA.”,
            file_path,
            root,
            line=line,
            dependency=value,
        )


# =============================================================================
# DOCKER ACTION VALIDATION
# =============================================================================

def validate_docker_action(
    value: str,
    file_path: Path,
    root: Path,
    result: AuditResult,
    strict: bool,
    source: str,
) -> None:
    image = value.removeprefix(“docker://“)

    if not image or any(character.isspace() for character in image):
        add_finding(
            result,
            “error”,
            “INVALID_DOCKER_ACTION_REFERENCE”,
            “Docker action must specify a valid image reference.”,
            file_path,
            root,
            line=get_line_number(source, value),
            dependency=value,
        )
        return

    digest_pinned = bool(
        DOCKER_DIGEST_PATTERN.search(image)
    )

    add_dependency(
        result,
        “docker-action”,
        image,
        “sha256-digest” if digest_pinned else “mutable”,
        file_path,
        root,
        source,
        pinned_to_sha=digest_pinned,
    )

    if not digest_pinned:
        add_finding(
            result,
            “error” if strict else “warning”,
            “DOCKER_ACTION_NOT_DIGEST_PINNED”,
            “Docker-based action is not pinned to an immutable “
            “SHA-256 image digest.”,
            file_path,
            root,
            line=get_line_number(source, value),
            dependency=value,
        )


# =============================================================================
# WORKFLOW STEP AND JOB INSPECTION
# =============================================================================

def inspect_step(
    step: Any,
    file_path: Path,
    root: Path,
    result: AuditResult,
    strict: bool,
    source: str,
) -> None:
    if not isinstance(step, dict):
        add_finding(
            result,
            “error”,
            “INVALID_STEP_STRUCTURE”,
            “Workflow step must be a YAML mapping.”,
            file_path,
            root,
        )
        return

    if “uses” not in step:
        return

    uses = step.get(“uses”)

    if not isinstance(uses, str):
        add_finding(
            result,
            “error”,
            “INVALID_ACTION_REFERENCE_TYPE”,
            “Step uses value must be a string.”,
            file_path,
            root,
        )
        return

    uses = uses.strip()

    if not uses:
        add_finding(
            result,
            “error”,
            “EMPTY_ACTION_REFERENCE”,
            “Workflow step contains an empty uses reference.”,
            file_path,
            root,
        )
        return

    if uses.startswith(“./“):
        validate_local_action(
            uses,
            file_path,
            root,
            result,
            source,
        )
        return

    if uses.startswith(“docker://“):
        validate_docker_action(
            uses,
            file_path,
            root,
            result,
            strict,
            source,
        )
        return

    validate_external_action(
        uses,
        file_path,
        root,
        result,
        strict,
        source,
    )


# =============================================================================
# PERMISSION VALIDATION
# =============================================================================

def inspect_permission_mapping(
    permissions: Any,
    scope: str,
    file_path: Path,
    root: Path,
    result: AuditResult,
) -> None:
    if permissions == “write-all”:
        add_finding(
            result,
            “error”,
            “WRITE_ALL_PERMISSIONS”,
            f”{scope} grants write-all permissions.”,
            file_path,
            root,
        )
        return

    if permissions == “read-all”:
        return

    if not isinstance(permissions, dict):
        add_finding(
            result,
            “error”,
            “INVALID_PERMISSIONS_STRUCTURE”,
            f”{scope} permissions must be a mapping, read-all, “
            “or write-all.”,
            file_path,
            root,
        )
        return

    for permission_scope, permission in permissions.items():
        if permission_scope not in VALID_WORKFLOW_PERMISSION_SCOPES:
            add_finding(
                result,
                “error”,
                “UNKNOWN_PERMISSION_SCOPE”,
                f”Unknown GitHub Actions permission scope: “
                f”{permission_scope!r}.”,
                file_path,
                root,
            )
            continue

        if not isinstance(permission, str):
            add_finding(
                result,
                “error”,
                “INVALID_PERMISSION_VALUE”,
                f”Invalid permission value for “
                f”’{permission_scope}’: {permission!r}”,
                file_path,
                root,
            )
            continue

        if permission not in VALID_PERMISSION_VALUES:
            add_finding(
                result,
                “error”,
                “INVALID_PERMISSION_VALUE”,
                f”Invalid permission value for “
                f”’{permission_scope}’: {permission!r}”,
                file_path,
                root,
            )
            continue

        if permission == “write”:
            add_finding(
                result,
                “info”,
                “WRITE_PERMISSION_REVIEW”,
                f”{scope} requests write permission for “
                f”’{permission_scope}’. Verify that it is required.”,
                file_path,
                root,
            )


def inspect_permissions(
    document: dict[str, Any],
    file_path: Path,
    root: Path,
    result: AuditResult,
) -> None:
    if “permissions” not in document:
        add_finding(
            result,
            “warning”,
            “WORKFLOW_PERMISSIONS_UNSPECIFIED”,
            “Workflow does not explicitly declare GITHUB_TOKEN “
            “permissions. Consider least-privilege permissions.”,
            file_path,
            root,
        )
    else:
        inspect_permission_mapping(
            document.get(“permissions”),
            “Workflow”,
            file_path,
            root,
            result,
        )


# =============================================================================
# JOB INSPECTION
# =============================================================================

def inspect_job(
    job_name: str,
    job: Any,
    file_path: Path,
    root: Path,
    result: AuditResult,
    strict: bool,
    source: str,
) -> None:
    if not isinstance(job, dict):
        add_finding(
            result,
            “error”,
            “INVALID_JOB_STRUCTURE”,
            f”Job ‘{job_name}’ must be a YAML mapping.”,
            file_path,
            root,
        )
        return

    if “permissions” in job:
        inspect_permission_mapping(
            job.get(“permissions”),
            f”Job ‘{job_name}’”,
            file_path,
            root,
            result,
        )

    reusable = job.get(“uses”)

    if reusable is not None:
        if not isinstance(reusable, str):
            add_finding(
                result,
                “error”,
                “INVALID_REUSABLE_WORKFLOW_TYPE”,
                f”Reusable workflow reference in job ‘{job_name}’ “
                “must be a string.”,
                file_path,
                root,
            )
        else:
            validate_reusable_workflow(
                reusable.strip(),
                file_path,
                root,
                result,
                strict,
                source,
            )
        return

    steps = job.get(“steps”, [])

    if steps is not None and not isinstance(steps, list):
        add_finding(
            result,
            “error”,
            “INVALID_STEPS_STRUCTURE”,
            f”Job ‘{job_name}’ has a steps value that is not a list.”,
            file_path,
            root,
        )
        return

    for step in steps or []:
        inspect_step(
            step,
            file_path,
            root,
            result,
            strict,
            source,
        )


# =============================================================================
# WORKFLOW POLICY VALIDATION
# =============================================================================

def validate_workflow_structure(
    document: dict[str, Any],
    file_path: Path,
    root: Path,
    result: AuditResult,
) -> None:
    jobs = document.get(“jobs”)

    if not isinstance(jobs, dict) or not jobs:
        add_finding(
            result,
            “error”,
            “INVALID_JOBS_MAPPING”,
            “Workflow must define a non-empty jobs mapping.”,
            file_path,
            root,
        )

    if “on” not in document:
        add_finding(
            result,
            “warning”,
            “WORKFLOW_TRIGGERS_UNSPECIFIED”,
            “Workflow does not declare an ‘on’ trigger.”,
            file_path,
            root,
        )


def inspect_expression_usage(
    document: dict[str, Any],
    source: str,
    file_path: Path,
    root: Path,
    result: AuditResult,
) -> None:
    if SECRET_REFERENCE_PATTERN.search(source):
        add_finding(
            result,
            “info”,
            “SECRET_USAGE_DETECTED”,
            “Workflow references secrets. Verify that secrets are “
            “scoped appropriately and are never printed.”,
            file_path,
            root,
        )

    triggers = document.get(“on”)

    if isinstance(triggers, str):
        trigger_names = {triggers}
    elif isinstance(triggers, dict):
        trigger_names = set(triggers)
    elif isinstance(triggers, list):
        trigger_names = set(triggers)
    else:
        trigger_names = set()

    if “pull_request_target” in trigger_names:
        add_finding(
            result,
            “warning”,
            “PULL_REQUEST_TARGET_REVIEW”,
            “Workflow uses pull_request_target. Review untrusted “
            “pull-request code execution and token permissions.”,
            file_path,
            root,
        )


# =============================================================================
# WORKFLOW AUDIT
# =============================================================================

def inspect_workflow(
    file_path: Path,
    root: Path,
    result: AuditResult,
    strict: bool,
) -> None:
    document, source = load_yaml_document(
        file_path,
        root,
        result,
    )

    if document is None:
        return

    result.workflows_scanned += 1

    validate_workflow_structure(
        document,
        file_path,
        root,
        result,
    )

    inspect_permissions(
        document,
        file_path,
        root,
        result,
    )

    inspect_expression_usage(
        document,
        source,
        file_path,
        root,
        result,
    )

    jobs = document.get(“jobs”)

    if not isinstance(jobs, dict):
        return

    for job_name, job in jobs.items():
        inspect_job(
            str(job_name),
            job,
            file_path,
            root,
            result,
            strict,
            source,
        )


# =============================================================================
# DUPLICATE DETECTION
# =============================================================================

def detect_duplicates(result: AuditResult) -> None:
    seen: set[tuple[str, str, str, str]] = set()

    for dependency in result.dependencies:
        key = (
            dependency.kind,
            dependency.name,
            dependency.reference,
            dependency.file,
        )

        if key in seen:
            result.findings.append(
                Finding(
                    severity=“info”,
                    code=“DUPLICATE_DEPENDENCY”,
                    message=(
                        “The same dependency is referenced more “
                        “than once in this workflow.”
                    ),
                    file=dependency.file,
                    line=dependency.line,
                    dependency=dependency.name,
                )
            )
        else:
            seen.add(key)


def summarize_dependencies(
    dependencies: Iterable[Dependency],
) -> dict[str, int]:
    return dict(
        sorted(
            Counter(
                dependency.kind
                for dependency in dependencies
            ).items()
        )
    )


# =============================================================================
# AUDIT ORCHESTRATION
# =============================================================================

def run_audit(
    root: Path,
    workflow_dir: Path,
    strict: bool,
) -> AuditResult:
    result = AuditResult(
        repository=str(root),
        generated_at=utc_now(),
        script_version=SCRIPT_VERSION,
    )

    workflows = discover_workflows(workflow_dir, root)

    if not workflows:
        add_finding(
            result,
            “error”,
            “NO_WORKFLOWS_FOUND”,
            f”No GitHub Actions workflows found in {workflow_dir}.”,
            workflow_dir,
            root,
        )
        return result

    for workflow in workflows:
        inspect_workflow(
            workflow,
            root,
            result,
            strict,
        )

    result.dependencies_scanned = len(result.dependencies)

    detect_duplicates(result)

    result.findings.sort(
        key=lambda finding: (
            finding.file,
            finding.line or 0,
            finding.severity,
            finding.code,
        )
    )

    result.dependencies.sort(
        key=lambda dependency: (
            dependency.file,
            dependency.kind,
            dependency.name,
            dependency.reference,
            dependency.line or 0,
        )
    )

    return result


# =============================================================================
# REPORTING
# =============================================================================

def print_text_report(result: AuditResult) -> None:
    print()
    print(“=“ * 72)
    print(“ MEDORBITS - GITHUB ACTIONS DEPENDENCY AUDIT”)
    print(“=“ * 72)

    print(f”Repository:          {result.repository}”)
    print(f”Generated:           {result.generated_at}”)
    print(f”Script version:      {result.script_version}”)
    print(f”Workflows scanned:   {result.workflows_scanned}”)
    print(f”Dependencies:        {result.dependencies_scanned}”)

    print(“-“ * 72)
    print(f”Errors:              {result.error_count}”)
    print(f”Warnings:            {result.warning_count}”)
    print(f”Informational:       {result.info_count}”)
    print(“-“ * 72)

    if result.dependencies:
        print(“\nDEPENDENCY INVENTORY”)

        for kind, count in summarize_dependencies(
            result.dependencies
        ).items():
            print(f”  {kind:<32} {count}”)

    if result.findings:
        print(“\nFINDINGS”)

        for finding in result.findings:
            location = finding.file

            if finding.line is not None:
                location += f”:{finding.line}”

            print(
                f”[{finding.severity.upper()}] “
                f”{finding.code} - {location}”
            )

            print(f”  {finding.message}”)

            if finding.dependency:
                print(f”  Dependency: {finding.dependency}”)

    print()
    print(“=“ * 72)

    if result.error_count:
        print(“RESULT: FAILED”)
    else:
        print(“RESULT: PASSED”)

    print(“=“ * 72)
    print()


def validate_report_destination(
    output_path: Path,
    root: Path,
) -> Path:
    root_resolved = root.resolve()

    if output_path.is_symlink():
        raise ValueError(
            “Report output must not be a symbolic link.”
        )

    output_resolved = output_path.resolve()

    if output_resolved == root_resolved:
        raise ValueError(
            “Report output must be a file inside the repository.”
        )

    if not is_inside(output_resolved, root_resolved):
        raise ValueError(
            “Report output must remain inside the repository.”
        )

    if output_resolved.exists() and not output_resolved.is_file():
        raise ValueError(
            “Report output must be a regular file.”
        )

    parent = output_resolved.parent

    if not is_inside(parent, root_resolved):
        raise ValueError(
            “Report directory must remain inside the repository.”
        )

    current = parent

    while current != root_resolved:
        if current.is_symlink():
            raise ValueError(
                “Report directory path must not contain symbolic links.”
            )
        current = current.parent

    if parent.is_symlink():
        raise ValueError(
            “Report directory must not be a symbolic link.”
        )

    return output_resolved


def write_json_report(
    result: AuditResult,
    output_path: Path,
    root: Path,
) -> None:
    output_resolved = validate_report_destination(
        output_path,
        root,
    )

    output_resolved.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    temporary = output_resolved.with_name(
        output_resolved.name + “.tmp”
    )

    if temporary.is_symlink():
        raise ValueError(
            “Temporary report path must not be a symbolic link.”
        )

    try:
        temporary.write_text(
            json.dumps(
                result.to_dict(),
                indent=2,
                ensure_ascii=False,
            ) + “\n”,
            encoding=“utf-8”,
        )

        os.replace(temporary, output_resolved)

    finally:
        if temporary.exists() or temporary.is_symlink():
            temporary.unlink()

    print(
        “JSON report written: “
        f”{relative_path(output_resolved, root)}”,
        file=sys.stderr,
    )


# =============================================================================
# COMMAND-LINE INTERFACE
# =============================================================================

def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            “Audit GitHub Actions workflow dependencies “
            “and security-related configuration.”
        )
    )

    parser.add_argument(
        “—root”,
        type=Path,
        help=“Repository root. Auto-detected by default.”,
    )

    parser.add_argument(
        “—workflow-dir”,
        type=Path,
        default=DEFAULT_WORKFLOW_DIR,
        help=“Workflow directory relative to repository root.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=(
            “Treat non-SHA action and reusable workflow “
            “references as errors.”
        ),
    )

    parser.add_argument(
        “—json”,
        action=“store_true”,
        help=“Print machine-readable JSON instead of text.”,
    )

    parser.add_argument(
        “—report”,
        type=Path,
        help=“Write a JSON report inside the repository.”,
    )

    parser.add_argument(
        “—quiet”,
        action=“store_true”,
        help=“Suppress standard output. Exit status is preserved.”,
    )

    return parser.parse_args()


# =============================================================================
# MAIN
# =============================================================================

def main() -> int:
    args = parse_arguments()

    try:
        root = (
            args.root.resolve()
            if args.root
            else discover_repository_root(Path(__file__).parent)
        )

        if not root.is_dir():
            raise ValueError(
                f”Repository root does not exist: {root}”
            )

        workflow_dir = (
            args.workflow_dir
            if args.workflow_dir.is_absolute()
            else root / args.workflow_dir
        )

        result = run_audit(
            root=root,
            workflow_dir=workflow_dir,
            strict=args.strict,
        )

        if args.report:
            report_path = (
                args.report
                if args.report.is_absolute()
                else root / args.report
            )

            write_json_report(
                result,
                report_path,
                root,
            )

        if not args.quiet:
            if args.json:
                print(
                    json.dumps(
                        result.to_dict(),
                        indent=2,
                        ensure_ascii=False,
                    )
                )
            else:
                print_text_report(result)

        return 1 if result.error_count else 0

    except (OSError, ValueError) as exc:
        print(
            f”ERROR: {exc}”,
            file=sys.stderr,
        )
        return 2


if __name__ == “__main__”:
    raise SystemExit(main())
