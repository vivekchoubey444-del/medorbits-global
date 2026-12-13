#!/usr/bin/env python3
# ============================================================
# MedOrbits — GitHub Actions Workflow Dependency Auditor
# File: /.github/scripts/check-workflow-dependencies.py
#
# Version: 2.0.0
# Python:  >=3.12
#
# Purpose:
#   Audit GitHub Actions workflow dependencies for:
#     - Third-party and first-party action references
#     - Local action references
#     - Reusable workflow dependencies
#     - Mutable and unpinned action references
#     - Invalid dependency references
#     - Missing local workflow/action paths
#     - Duplicate dependencies
#     - Dependency inventory and JSON reporting
#
# Exit codes:
#   0 = Audit passed
#   1 = Dependency policy violations found
#   2 = Invalid configuration or execution error
#
# Dependencies:
#   PyYAML
#
# Install:
#   python -m pip install PyYAML
#
# Usage:
#   python .github/scripts/check-workflow-dependencies.py
#   python .github/scripts/check-workflow-dependencies.py —strict
#   python .github/scripts/check-workflow-dependencies.py —json
#   python .github/scripts/check-workflow-dependencies.py —report reports/workflow-dependencies.json
# ============================================================

from __future__ import annotations

import argparse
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


SCRIPT_VERSION = “2.0.0”

DEFAULT_WORKFLOW_DIR = Path(“.github/workflows”)

WORKFLOW_EXTENSIONS = {“.yml”, “.yaml”}

LOCAL_ACTION_FILE_NAMES = {
    “action.yml”,
    “action.yaml”,
}

ACTION_REFERENCE_PATTERN = re.compile(
    r”^(?P<repository>[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)”
    r”/(?P<path>.+)@(?P<ref>[^@\s]+)$”
)

REPOSITORY_REFERENCE_PATTERN = re.compile(
    r”^(?P<repository>[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)”
    r”@(?P<ref>[^@\s]+)$”
)

SHA_PATTERN = re.compile(r”^[a-fA-F0-9]{40}$”)

SEMVER_PATTERN = re.compile(
    r”^v?\d+\.\d+(?:\.\d+)?(?:[-+][A-Za-z0-9.-]+)?$”
)

ENVIRONMENT_VARIABLE_PATTERN = re.compile(
    r”\$\{\{.*?\}\}”
)

DEFAULT_EXCLUDED_DIRECTORIES = {
    “.git”,
    “node_modules”,
    “vendor”,
    “dist”,
    “build”,
    “.venv”,
    “venv”,
    “__pycache__”,
}

TRUSTED_GITHUB_HOSTS = {
    “github.com”,
}

GITHUB_ACTIONS_CONTEXTS = {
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
            “schema_version”: “1.0.0”,
            “tool”: “medorbits-workflow-dependency-auditor”,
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
            “dependencies”: [
                dependency.to_dict()
                for dependency in self.dependencies
            ],
            “findings”: [
                finding.to_dict()
                for finding in self.findings
            ],
            “skipped_files”: self.skipped_files,
        }


class UniqueKeyLoader(yaml.SafeLoader):
    “””YAML loader that rejects duplicate mapping keys.”””


def construct_unique_mapping(
    loader: UniqueKeyLoader,
    node: yaml.nodes.MappingNode,
    deep: bool = False,
) -> dict[Any, Any]:
    mapping: dict[Any, Any] = {}

    for key_node, value_node in node.value:
        key = loader.construct_object(key_node, deep=deep)

        if key in mapping:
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


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def relative_path(path: Path, root: Path) -> str:
    try:
        return path.resolve().relative_to(root.resolve()).as_posix()
    except ValueError:
        return path.as_posix()


def add_finding(
    result: AuditResult,
    severity: str,
    code: str,
    message: str,
    file: Path,
    root: Path,
    line: int | None = None,
    dependency: str | None = None,
) -> None:
    result.findings.append(
        Finding(
            severity=severity,
            code=code,
            message=message,
            file=relative_path(file, root),
            line=line,
            dependency=dependency,
        )
    )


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


def discover_workflows(workflow_dir: Path) -> list[Path]:
    if not workflow_dir.exists():
        return []

    if not workflow_dir.is_dir():
        raise ValueError(
            f”Workflow path is not a directory: {workflow_dir}”
        )

    workflows = [
        path
        for path in workflow_dir.rglob(“*”)
        if path.is_file()
        and path.suffix.lower() in WORKFLOW_EXTENSIONS
        and not any(
            part in DEFAULT_EXCLUDED_DIRECTORIES
            for part in path.parts
        )
    ]

    return sorted(workflows)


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
        document = yaml.load(
            source,
            Loader=UniqueKeyLoader,
        )
    except yaml.YAMLError as exc:
        add_finding(
            result,
            “error”,
            “INVALID_YAML”,
            f”Invalid workflow YAML: {exc}”,
            file_path,
            root,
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


def is_expression(value: str) -> bool:
    return bool(ENVIRONMENT_VARIABLE_PATTERN.search(value))


def is_commit_sha(reference: str) -> bool:
    return bool(SHA_PATTERN.fullmatch(reference))


def is_mutable_reference(reference: str) -> bool:
    normalized = reference.strip().lower()

    if is_commit_sha(reference):
        return False

    if normalized in {
        “main”,
        “master”,
        “latest”,
        “head”,
        “develop”,
        “development”,
    }:
        return True

    if normalized.startswith(“refs/heads/“):
        return True

    if normalized.startswith(“refs/tags/“):
        return False

    return not bool(SEMVER_PATTERN.fullmatch(reference))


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
            “Action reference uses an expression and cannot be “
            “fully verified statically.”,
            file_path,
            root,
            line=get_line_number(source, value),
            dependency=value,
        )
        result.dependencies.append(
            Dependency(
                kind=“dynamic-action”,
                name=value,
                reference=value,
                file=relative_path(file_path, root),
            )
        )
        return

    match = ACTION_REFERENCE_PATTERN.fullmatch(value)

    if not match:
        add_finding(
            result,
            “error”,
            “INVALID_ACTION_REFERENCE”,
            “Action reference must use owner/repository/path@ref format.”,
            file_path,
            root,
            line=get_line_number(source, value),
            dependency=value,
        )
        return

    repository = (
        f”{match.group(‘repository’)}/{match.group(‘path’)}”
    )
    reference = match.group(“ref”)
    pinned = is_commit_sha(reference)

    result.dependencies.append(
        Dependency(
            kind=“action”,
            name=repository,
            reference=reference,
            file=relative_path(file_path, root),
            line=get_line_number(source, value),
            pinned_to_sha=pinned,
            local=False,
        )
    )

    if pinned:
        return

    severity = “error” if strict else “warning”

    if is_mutable_reference(reference):
        add_finding(
            result,
            severity,
            “MUTABLE_ACTION_REFERENCE”,
            f”Action uses mutable or unverified reference ‘{reference}’. “
            “Prefer a full 40-character commit SHA.”,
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
            f”Action is version-tagged as ‘{reference}’, but is not “
            “pinned to a full commit SHA.”,
            file_path,
            root,
            line=get_line_number(source, value),
            dependency=value,
        )


def validate_local_action(
    value: str,
    file_path: Path,
    root: Path,
    result: AuditResult,
    source: str,
) -> None:
    action_path = (root / value).resolve()

    try:
        action_path.relative_to(root.resolve())
    except ValueError:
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

    if not action_path.is_dir():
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

    metadata_files = [
        action_path / “action.yml”,
        action_path / “action.yaml”,
    ]

    if not any(candidate.is_file() for candidate in metadata_files):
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

    result.dependencies.append(
        Dependency(
            kind=“local-action”,
            name=value,
            reference=“local”,
            file=relative_path(file_path, root),
            line=get_line_number(source, value),
            pinned_to_sha=False,
            local=True,
        )
    )


def validate_reusable_workflow(
    value: str,
    file_path: Path,
    root: Path,
    result: AuditResult,
    strict: bool,
    source: str,
) -> None:
    if value.startswith(“./“):
        workflow_path = (root / value).resolve()

        try:
            workflow_path.relative_to(root.resolve())
        except ValueError:
            add_finding(
                result,
                “error”,
                “LOCAL_WORKFLOW_OUTSIDE_REPOSITORY”,
                f”Local workflow path escapes repository: {value}”,
                file_path,
                root,
                line=get_line_number(source, value),
                dependency=value,
            )
            return

        if not workflow_path.is_file():
            add_finding(
                result,
                “error”,
                “LOCAL_WORKFLOW_MISSING”,
                f”Reusable local workflow does not exist: {value}”,
                file_path,
                root,
                line=get_line_number(source, value),
                dependency=value,
            )
            return

        if workflow_path.parent.resolve() != (
            root / “.github” / “workflows”
        ).resolve():
            add_finding(
                result,
                “warning”,
                “LOCAL_WORKFLOW_LOCATION”,
                “Local reusable workflows should be stored in “
                “.github/workflows.”,
                file_path,
                root,
                line=get_line_number(source, value),
                dependency=value,
            )

        result.dependencies.append(
            Dependency(
                kind=“local-reusable-workflow”,
                name=value,
                reference=“local”,
                file=relative_path(file_path, root),
                line=get_line_number(source, value),
                local=True,
            )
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
            line=get_line_number(source, value),
            dependency=value,
        )
        return

    match = REPOSITORY_REFERENCE_PATTERN.fullmatch(value)

    if not match:
        add_finding(
            result,
            “error”,
            “INVALID_REUSABLE_WORKFLOW_REFERENCE”,
            “Reusable workflow reference must use “
            “owner/repository/path.yml@ref format.”,
            file_path,
            root,
            line=get_line_number(source, value),
            dependency=value,
        )
        return

    reference = match.group(“ref”)

    result.dependencies.append(
        Dependency(
            kind=“reusable-workflow”,
            name=match.group(“repository”),
            reference=reference,
            file=relative_path(file_path, root),
            line=get_line_number(source, value),
            pinned_to_sha=is_commit_sha(reference),
            local=False,
        )
    )

    if not is_commit_sha(reference):
        add_finding(
            result,
            “error” if strict else “warning”,
            “REUSABLE_WORKFLOW_NOT_SHA_PINNED”,
            f”Reusable workflow uses ‘{reference}’ instead of “
            “a full commit SHA.”,
            file_path,
            root,
            line=get_line_number(source, value),
            dependency=value,
        )


def inspect_step(
    step: Any,
    file_path: Path,
    root: Path,
    result: AuditResult,
    strict: bool,
    source: str,
) -> None:
    if not isinstance(step, dict):
        return

    uses = step.get(“uses”)

    if not isinstance(uses, str):
        return

    uses = uses.strip()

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
        image = uses.removeprefix(“docker://“)

        if “@sha256:” not in image:
            add_finding(
                result,
                “error” if strict else “warning”,
                “DOCKER_ACTION_NOT_DIGEST_PINNED”,
                “Docker-based action is not pinned to an immutable “
                “image digest.”,
                file_path,
                root,
                line=get_line_number(source, uses),
                dependency=uses,
            )

        result.dependencies.append(
            Dependency(
                kind=“docker-action”,
                name=image,
                reference=“digest” if “@sha256:” in image else “mutable”,
                file=relative_path(file_path, root),
                line=get_line_number(source, uses),
                pinned_to_sha=“@sha256:” in image,
            )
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

    reusable = job.get(“uses”)

    if isinstance(reusable, str):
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


def validate_workflow_structure(
    document: dict[str, Any],
    file_path: Path,
    root: Path,
    result: AuditResult,
) -> None:
    if “jobs” not in document:
        add_finding(
            result,
            “error”,
            “WORKFLOW_JOBS_MISSING”,
            “Workflow must define a jobs mapping.”,
            file_path,
            root,
        )
        return

    jobs = document.get(“jobs”)

    if not isinstance(jobs, dict) or not jobs:
        add_finding(
            result,
            “error”,
            “INVALID_JOBS_MAPPING”,
            “Workflow jobs must be a non-empty mapping.”,
            file_path,
            root,
        )


def inspect_permissions(
    document: dict[str, Any],
    file_path: Path,
    root: Path,
    result: AuditResult,
) -> None:
    permissions = document.get(“permissions”)

    if permissions is None:
        add_finding(
            result,
            “warning”,
            “WORKFLOW_PERMISSIONS_UNSPECIFIED”,
            “Workflow does not explicitly declare GITHUB_TOKEN permissions. “
            “Consider setting least-privilege permissions.”,
            file_path,
            root,
        )
        return

    if permissions == “write-all”:
        add_finding(
            result,
            “error”,
            “WORKFLOW_WRITE_ALL_PERMISSIONS”,
            “Workflow grants write-all permissions. Use explicit “
            “least-privilege permissions instead.”,
            file_path,
            root,
        )
        return

    if not isinstance(permissions, dict):
        add_finding(
            result,
            “error”,
            “INVALID_WORKFLOW_PERMISSIONS”,
            “Workflow permissions must be a mapping or ‘read-all’.”,
            file_path,
            root,
        )
        return

    allowed_values = {“read”, “write”, “none”}

    for scope, permission in permissions.items():
        if permission not in allowed_values:
            add_finding(
                result,
                “error”,
                “INVALID_PERMISSION_VALUE”,
                f”Invalid permission value for ‘{scope}’: {permission!r}”,
                file_path,
                root,
            )

        if permission == “write”:
            add_finding(
                result,
                “info”,
                “WRITE_PERMISSION_REVIEW”,
                f”Workflow requests write permission for ‘{scope}’. “
                “Verify that this permission is required.”,
                file_path,
                root,
            )


def inspect_expression_usage(
    source: str,
    file_path: Path,
    root: Path,
    result: AuditResult,
) -> None:
    if re.search(r”\bsecrets\.[A-Za-z0-9_]+”, source):
        add_finding(
            result,
            “info”,
            “SECRET_USAGE_DETECTED”,
            “Workflow references secrets. Verify that secrets are “
            “scoped appropriately and are never printed.”,
            file_path,
            root,
        )

    if re.search(r”pull_request_target\s*:”, source):
        add_finding(
            result,
            “warning”,
            “PULL_REQUEST_TARGET_REVIEW”,
            “Workflow uses pull_request_target. Review untrusted “
            “pull-request code execution and token permissions.”,
            file_path,
            root,
        )

    if re.search(r”\bpermissions\s*:\s*write-all\b”, source):
        add_finding(
            result,
            “error”,
            “WRITE_ALL_TEXTUAL_PERMISSION”,
            “Workflow contains permissions: write-all.”,
            file_path,
            root,
        )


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
        source,
        file_path,
        root,
        result,
    )

    jobs = document.get(“jobs”, {})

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


def detect_duplicates(
    result: AuditResult,
    root: Path,
) -> None:
    seen: dict[tuple[str, str, str], Dependency] = {}

    for dependency in result.dependencies:
        key = (
            dependency.kind,
            dependency.name,
            dependency.reference,
        )

        if key in seen:
            result.findings.append(
                Finding(
                    severity=“info”,
                    code=“DUPLICATE_DEPENDENCY”,
                    message=(
                        “The same dependency is referenced more than once.”
                    ),
                    file=dependency.file,
                    line=dependency.line,
                    dependency=dependency.name,
                )
            )
        else:
            seen[key] = dependency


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

    workflows = discover_workflows(workflow_dir)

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

    detect_duplicates(
        result,
        root,
    )

    return result


def print_text_report(
    result: AuditResult,
) -> None:
    print()
    print(“=“ * 68)
    print(“ MEDORBITS — GITHUB ACTIONS DEPENDENCY AUDIT”)
    print(“=“ * 68)

    print(f”Repository:          {result.repository}”)
    print(f”Generated:           {result.generated_at}”)
    print(f”Script version:      {result.script_version}”)
    print(f”Workflows scanned:   {result.workflows_scanned}”)
    print(f”Dependencies:        {result.dependencies_scanned}”)

    print(“-“ * 68)
    print(f”Errors:              {result.error_count}”)
    print(f”Warnings:            {result.warning_count}”)
    print(f”Informational:       {result.info_count}”)
    print(“-“ * 68)

    if result.dependencies:
        print(“\nDEPENDENCY INVENTORY”)

        for kind, count in summarize_dependencies(
            result.dependencies
        ).items():
            print(f”  {kind:<30} {count}”)

    if result.findings:
        print(“\nFINDINGS”)

        for finding in result.findings:
            location = finding.file

            if finding.line is not None:
                location += f”:{finding.line}”

            print(
                f”[{finding.severity.upper()}] “
                f”{finding.code} — {location}”
            )
            print(f”  {finding.message}”)

            if finding.dependency:
                print(f”  Dependency: {finding.dependency}”)

    print()
    print(“=“ * 68)

    if result.error_count:
        print(“RESULT: FAILED”)
    else:
        print(“RESULT: PASSED”)

    print(“=“ * 68)
    print()


def write_json_report(
    result: AuditResult,
    output_path: Path,
    root: Path,
) -> None:
    resolved = output_path.resolve()

    try:
        resolved.relative_to(root.resolve())
    except ValueError as exc:
        raise ValueError(
            “Report output must remain inside the repository.”
        ) from exc

    resolved.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    temporary = resolved.with_suffix(
        resolved.suffix + “.tmp”
    )

    temporary.write_text(
        json.dumps(
            result.to_dict(),
            indent=2,
            ensure_ascii=False,
        )
        + “\n”,
        encoding=“utf-8”,
    )

    os.replace(
        temporary,
        resolved,
    )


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
            “Treat non-SHA action and reusable workflow references “
            “as errors.”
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
        help=“Suppress text output. Exit status is preserved.”,
    )

    return parser.parse_args()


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
