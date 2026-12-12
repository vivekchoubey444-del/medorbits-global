#!/usr/bin/env python3
“””
MedOrbits - GitHub Workflow Dependency Validator
File: .github/scripts/check-workflow-dependencies.py
Version: 1.1.0

Purpose:
    Validate dependencies referenced by GitHub Actions workflows.

Checks:
    - Workflow YAML syntax and duplicate mapping keys.
    - GitHub Actions workflow triggers and job definitions.
    - Local action references (uses: ./path).
    - Local reusable workflow references.
    - Composite action dependencies and step definitions.
    - Docker-based action Dockerfile references.
    - Node action entrypoints.
    - Missing and invalid dependency paths.
    - Path traversal and symlink escapes outside the repository.
    - Optional strict validation for warnings.

Requirements:
    Python 3.10+
    PyYAML

Usage:
    python .github/scripts/check-workflow-dependencies.py
    python .github/scripts/check-workflow-dependencies.py —strict
    python .github/scripts/check-workflow-dependencies.py —root .
    python .github/scripts/check-workflow-dependencies.py —json

Exit codes:
    0 = Validation passed
    1 = Validation errors found
    2 = Invalid configuration or execution failure
“””

from __future__ import annotations

import argparse
import json
import re
import sys

from dataclasses import asdict, dataclass
from pathlib import Path, PurePosixPath
from typing import Any

try:
    import yaml
except ImportError:
    print(
        “ERROR: PyYAML is required. Install it with: “
        “python -m pip install PyYAML”,
        file=sys.stderr,
    )
    raise SystemExit(2)


PROJECT_NAME = “MedOrbits”
WORKFLOW_DIRECTORY = Path(“.github/workflows”)
ACTION_METADATA_FILES = (“action.yml”, “action.yaml”)

MAX_WORKFLOW_SIZE = 2 * 1024 * 1024
MAX_ACTION_METADATA_SIZE = 1024 * 1024
MAX_DOCKERFILE_SIZE = 2 * 1024 * 1024

IGNORED_DIRECTORY_NAMES = {
    “.git”,
    “.venv”,
    “venv”,
    “node_modules”,
    “__pycache__”,
    “dist”,
    “build”,
}

JOB_ID_PATTERN = re.compile(r”^[A-Za-z_][A-Za-z0-9_-]*$”)
REMOTE_ACTION_PATTERN = re.compile(
    r”^[A-Za-z0-9_.-]+/“
    r”[A-Za-z0-9_.-]+”
    r”(?:/[^@\s]+)?”
    r”@[^@\s]+$”
)
DOCKER_REFERENCE_PATTERN = re.compile(r”^docker://“, re.IGNORECASE)
LOCAL_REFERENCE_PATTERN = re.compile(r”^\./“)
VALID_ACTION_RUNTIMES = {“composite”, “docker”, “node12”, “node16”, “node20”, “node24”}


@dataclass(frozen=True, slots=True)
class Issue:
    “””A single workflow validation issue.”””

    severity: str
    code: str
    file: str
    message: str
    line: int | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


class DuplicateKeyLoader(yaml.SafeLoader):
    “””Safe YAML loader that rejects duplicate keys and preserves GitHub’s ‘on’.”””


# Copy resolver definitions to avoid modifying the global SafeLoader.
DuplicateKeyLoader.yaml_implicit_resolvers = {
    key: list(resolvers)
    for key, resolvers in yaml.SafeLoader.yaml_implicit_resolvers.items()
}

# YAML 1.1 treats on/off/yes/no as booleans. GitHub workflow “on”
# must remain a string, while true/false remain booleans.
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
    “””Construct a mapping and reject duplicate or unhashable keys.”””

    mapping: dict[Any, Any] = {}

    for key_node, value_node in node.value:
        key = loader.construct_object(key_node, deep=deep)

        try:
            duplicate = key in mapping
        except TypeError as error:
            raise yaml.constructor.ConstructorError(
                “while constructing a mapping”,
                node.start_mark,
                “found an unhashable mapping key”,
                key_node.start_mark,
            ) from error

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


class WorkflowDependencyChecker:
    “””Validate local dependencies referenced by GitHub Actions workflows.”””

    def __init__(self, root: Path, strict: bool = False) -> None:
        self.root = root.resolve()
        self.workflow_root = self.root / WORKFLOW_DIRECTORY
        self.strict = strict
        self.issues: list[Issue] = []
        self.checked_files = 0
        self.checked_actions = 0

    def add_issue(
        self,
        severity: str,
        code: str,
        file: Path,
        message: str,
        line: int | None = None,
    ) -> None:
        “””Record an issue using a repository-relative filename.”””

        try:
            relative_file = (
                file.resolve(strict=False)
                .relative_to(self.root)
                .as_posix()
            )
        except (ValueError, OSError, RuntimeError):
            relative_file = str(file)

        self.issues.append(
            Issue(
                severity=severity,
                code=code,
                file=relative_file,
                message=message,
                line=line,
            )
        )

    def is_inside_repository(self, path: Path) -> bool:
        “””Return whether the resolved path remains inside the repository.”””

        try:
            path.resolve(strict=False).relative_to(self.root)
            return True
        except (ValueError, OSError, RuntimeError):
            return False

    def resolve_repository_path(
        self,
        reference: str,
        source_file: Path,
        *,
        base: Path | None = None,
    ) -> Path | None:
        “””Resolve a repository path while rejecting traversal and escapes.”””

        normalized = reference.replace(“\\”, “/“).strip()

        if (
            not normalized
            or “\x00” in normalized
            or normalized.startswith(“/“)
        ):
            self.add_issue(
                “error”,
                “INVALID_PATH”,
                source_file,
                f”Invalid dependency path: {reference!r}”,
            )
            return None

        pure_path = PurePosixPath(normalized)

        if pure_path.is_absolute():
            self.add_issue(
                “error”,
                “ABSOLUTE_PATH”,
                source_file,
                f”Absolute dependency paths are not allowed: {reference}”,
            )
            return None

        if “..” in pure_path.parts:
            self.add_issue(
                “error”,
                “PATH_TRAVERSAL”,
                source_file,
                f”Path traversal is not allowed: {reference}”,
            )
            return None

        anchor = base or self.root

        try:
            resolved = anchor.joinpath(*pure_path.parts).resolve(strict=False)
            resolved.relative_to(self.root)
        except (ValueError, OSError, RuntimeError):
            self.add_issue(
                “error”,
                “PATH_OUTSIDE_REPOSITORY”,
                source_file,
                f”Dependency resolves outside the repository: {reference}”,
            )
            return None

        return resolved

    def check_regular_file(
        self,
        path: Path,
        source_file: Path,
        missing_code: str,
        missing_message: str,
    ) -> bool:
        “””Check that a dependency is a regular, in-repository file.”””

        if path.is_symlink():
            self.add_issue(
                “error”,
                “SYMLINK_DEPENDENCY”,
                source_file,
                f”Dependency must not be a symbolic link: {path}”,
            )
            return False

        if not self.is_inside_repository(path):
            self.add_issue(
                “error”,
                “PATH_OUTSIDE_REPOSITORY”,
                source_file,
                f”Dependency resolves outside the repository: {path}”,
            )
            return False

        if not path.exists():
            self.add_issue(
                “error”,
                missing_code,
                source_file,
                missing_message,
            )
            return False

        if not path.is_file():
            self.add_issue(
                “error”,
                “DEPENDENCY_NOT_FILE”,
                source_file,
                f”Dependency is not a regular file: {path}”,
            )
            return False

        return True

    def find_workflows(self) -> list[Path]:
        “””Find YAML workflow files without following external symlinks.”””

        if not self.workflow_root.is_dir():
            self.add_issue(
                “error”,
                “WORKFLOW_DIRECTORY_MISSING”,
                self.workflow_root,
                “The .github/workflows directory does not exist.”,
            )
            return []

        workflows: list[Path] = []

        try:
            candidates = sorted(self.workflow_root.rglob(“*”))
        except OSError as error:
            self.add_issue(
                “error”,
                “WORKFLOW_SCAN_ERROR”,
                self.workflow_root,
                str(error),
            )
            return []

        for path in candidates:
            try:
                relative = path.relative_to(self.workflow_root)
            except ValueError:
                continue

            if any(
                part in IGNORED_DIRECTORY_NAMES
                for part in relative.parts
            ):
                continue

            if path.is_symlink():
                self.add_issue(
                    “error”,
                    “WORKFLOW_SYMLINK”,
                    path,
                    “Workflow paths must not be symbolic links.”,
                )
                continue

            if not path.is_file():
                continue

            if path.suffix.lower() not in {“.yml”, “.yaml”}:
                continue

            if not self.is_inside_repository(path):
                self.add_issue(
                    “error”,
                    “PATH_OUTSIDE_REPOSITORY”,
                    path,
                    “Workflow file resolves outside the repository.”,
                )
                continue

            workflows.append(path)

        if not workflows:
            self.add_issue(
                “warning”,
                “NO_WORKFLOWS”,
                self.workflow_root,
                “No YAML workflow files were found.”,
            )

        return workflows

    def load_yaml(
        self,
        file: Path,
        max_size: int,
    ) -> dict[str, Any] | None:
        “””Load a bounded YAML mapping and report actionable diagnostics.”””

        try:
            if file.is_symlink():
                self.add_issue(
                    “error”,
                    “YAML_SYMLINK”,
                    file,
                    “YAML files must not be symbolic links.”,
                )
                return None

            if not self.is_inside_repository(file):
                self.add_issue(
                    “error”,
                    “PATH_OUTSIDE_REPOSITORY”,
                    file,
                    “YAML file resolves outside the repository.”,
                )
                return None

            if not file.is_file():
                self.add_issue(
                    “error”,
                    “YAML_FILE_MISSING”,
                    file,
                    “YAML file does not exist or is not a regular file.”,
                )
                return None

            if file.stat().st_size > max_size:
                self.add_issue(
                    “error”,
                    “FILE_TOO_LARGE”,
                    file,
                    f”YAML file exceeds the {max_size}-byte size limit.”,
                )
                return None

            content = file.read_text(encoding=“utf-8-sig”)
            data = yaml.load(content, Loader=DuplicateKeyLoader)

        except yaml.YAMLError as error:
            mark = getattr(error, “problem_mark”, None)
            line = mark.line + 1 if mark else None

            self.add_issue(
                “error”,
                “YAML_SYNTAX”,
                file,
                str(error),
                line,
            )
            return None

        except (OSError, UnicodeError, RuntimeError) as error:
            self.add_issue(
                “error”,
                “FILE_READ_ERROR”,
                file,
                str(error),
            )
            return None

        if data is None:
            self.add_issue(
                “error”,
                “EMPTY_YAML”,
                file,
                “YAML file is empty.”,
            )
            return None

        if not isinstance(data, dict):
            self.add_issue(
                “error”,
                “INVALID_YAML_ROOT”,
                file,
                “Expected a YAML mapping at the document root.”,
            )
            return None

        return data

    def check_workflow_trigger(
        self,
        workflow: dict[str, Any],
        file: Path,
    ) -> None:
        “””Validate the workflow trigger declaration.”””

        if “on” not in workflow:
            self.add_issue(
                “error”,
                “WORKFLOW_TRIGGER_MISSING”,
                file,
                “Workflow does not define an on trigger.”,
            )
            return

        trigger = workflow[“on”]

        if not isinstance(trigger, (str, list, dict)):
            self.add_issue(
                “error”,
                “INVALID_WORKFLOW_TRIGGER”,
                file,
                “Workflow on must be a string, list, or mapping.”,
            )
            return

        if isinstance(trigger, list) and not all(
            isinstance(item, str) and item.strip()
            for item in trigger
        ):
            self.add_issue(
                “error”,
                “INVALID_WORKFLOW_TRIGGER”,
                file,
                “Every workflow trigger in an on list must be a non-empty string.”,
            )

        if isinstance(trigger, dict) and not trigger:
            self.add_issue(
                “error”,
                “EMPTY_WORKFLOW_TRIGGER”,
                file,
                “Workflow on mapping must not be empty.”,
            )

    def check_job_identifiers(
        self,
        workflow: dict[str, Any],
        file: Path,
    ) -> None:
        “””Validate workflow job identifiers and job mappings.”””

        jobs = workflow.get(“jobs”)

        if not isinstance(jobs, dict):
            self.add_issue(
                “error”,
                “INVALID_JOBS”,
                file,
                “Workflow must define a jobs mapping.”,
            )
            return

        if not jobs:
            self.add_issue(
                “error”,
                “EMPTY_JOBS”,
                file,
                “Workflow jobs mapping is empty.”,
            )
            return

        for job_id, job in jobs.items():
            if (
                not isinstance(job_id, str)
                or not JOB_ID_PATTERN.fullmatch(job_id)
            ):
                self.add_issue(
                    “error”,
                    “INVALID_JOB_ID”,
                    file,
                    f”Invalid workflow job identifier: {job_id!r}”,
                )

            if not isinstance(job, dict):
                self.add_issue(
                    “error”,
                    “INVALID_JOB_DEFINITION”,
                    file,
                    f”Job {job_id!r} must be a mapping.”,
                )

    def find_action_metadata(self, directory: Path) -> Path | None:
        “””Find action metadata in a local action directory.”””

        for filename in ACTION_METADATA_FILES:
            candidate = directory / filename

            if candidate.is_symlink():
                self.add_issue(
                    “error”,
                    “ACTION_METADATA_SYMLINK”,
                    candidate,
                    “Action metadata must not be a symbolic link.”,
                )
                continue

            if candidate.is_file() and self.is_inside_repository(candidate):
                return candidate

        return None

    def check_local_action(
        self,
        reference: str,
        source_file: Path,
    ) -> None:
        “””Validate a local action directory and its metadata.”””

        action_reference = reference.strip()

        if not LOCAL_REFERENCE_PATTERN.match(action_reference):
            return

        if “@“ in action_reference:
            self.add_issue(
                “error”,
                “INVALID_LOCAL_ACTION_REF”,
                source_file,
                f”Local action references must not contain @ref: {reference}”,
            )
            return

        resolved = self.resolve_repository_path(
            action_reference[2:],
            source_file,
        )

        if resolved is None:
            return

        if resolved.is_symlink():
            self.add_issue(
                “error”,
                “LOCAL_ACTION_SYMLINK”,
                source_file,
                f”Local action directory must not be a symbolic link: {reference}”,
            )
            return

        if not resolved.exists():
            self.add_issue(
                “error”,
                “LOCAL_ACTION_MISSING”,
                source_file,
                f”Referenced local action does not exist: {reference}”,
            )
            return

        if not resolved.is_dir():
            self.add_issue(
                “error”,
                “LOCAL_ACTION_NOT_DIRECTORY”,
                source_file,
                f”Local action reference must identify a directory: {reference}”,
            )
            return

        metadata = self.find_action_metadata(resolved)

        if metadata is None:
            self.add_issue(
                “error”,
                “ACTION_METADATA_MISSING”,
                source_file,
                f”No action.yml or action.yaml found in {action_reference}.”,
            )
            return

        self.check_action_metadata(metadata)

    def resolve_action_entrypoint(
        self,
        entrypoint: str,
        metadata_file: Path,
    ) -> Path | None:
        “””Resolve a Node action entrypoint relative to its action directory.”””

        normalized = entrypoint.replace(“\\”, “/“).strip()
        pure_path = PurePosixPath(normalized)

        if (
            not normalized
            or “\x00” in normalized
            or pure_path.is_absolute()
            or “..” in pure_path.parts
        ):
            self.add_issue(
                “error”,
                “INVALID_ACTION_ENTRYPOINT”,
                metadata_file,
                f”Invalid action entrypoint: {entrypoint!r}”,
            )
            return None

        try:
            resolved = (
                metadata_file.parent
                .joinpath(*pure_path.parts)
                .resolve(strict=False)
            )
            resolved.relative_to(self.root)
        except (ValueError, OSError, RuntimeError):
            self.add_issue(
                “error”,
                “ACTION_ENTRYPOINT_OUTSIDE_REPOSITORY”,
                metadata_file,
                f”Action entrypoint escapes the repository: {entrypoint}”,
            )
            return None

        return resolved

    def check_composite_steps(
        self,
        steps: Any,
        metadata_file: Path,
    ) -> None:
        “””Validate composite action steps and their dependencies.”””

        if not isinstance(steps, list):
            self.add_issue(
                “error”,
                “COMPOSITE_STEPS_MISSING”,
                metadata_file,
                “Composite action must define runs.steps as a list.”,
            )
            return

        if not steps:
            self.add_issue(
                “error”,
                “COMPOSITE_STEPS_EMPTY”,
                metadata_file,
                “Composite action runs.steps must not be empty.”,
            )
            return

        for index, step in enumerate(steps):
            if not isinstance(step, dict):
                self.add_issue(
                    “error”,
                    “INVALID_COMPOSITE_STEP”,
                    metadata_file,
                    f”Composite action step {index} must be a mapping.”,
                )
                continue

            if “uses” in step:
                uses = step[“uses”]

                if not isinstance(uses, str) or not uses.strip():
                    self.add_issue(
                        “error”,
                        “INVALID_STEP_USES”,
                        metadata_file,
                        f”Composite action step {index} has an invalid uses value.”,
                    )
                else:
                    self.check_action_reference(uses, metadata_file)

            elif “run” not in step:
                self.add_issue(
                    “error”,
                    “COMPOSITE_STEP_COMMAND_MISSING”,
                    metadata_file,
                    f”Composite action step {index} must define uses or run.”,
                )

            if “run” in step and (
                not isinstance(step[“run”], str)
                or not step[“run”].strip()
            ):
                self.add_issue(
                    “error”,
                    “INVALID_COMPOSITE_STEP_RUN”,
                    metadata_file,
                    f”Composite action step {index} has an invalid run value.”,
                )

    def check_docker_action(
        self,
        runs: dict[str, Any],
        metadata_file: Path,
    ) -> None:
        “””Validate Docker action image and Dockerfile references.”””

        image = runs.get(“image”)

        if not isinstance(image, str) or not image.strip():
            self.add_issue(
                “error”,
                “DOCKER_IMAGE_MISSING”,
                metadata_file,
                “Docker action must define a non-empty runs.image.”,
            )
            return

        image = image.strip()

        if DOCKER_REFERENCE_PATTERN.match(image):
            return

        if image.startswith(“./“):
            dockerfile_reference = image[2:]
        else:
            dockerfile_reference = image

        resolved = self.resolve_action_entrypoint(
            dockerfile_reference,
            metadata_file,
        )

        if resolved is None:
            return

        if not self.check_regular_file(
            resolved,
            metadata_file,
            “DOCKERFILE_MISSING”,
            f”Docker action references a missing Dockerfile: {image}”,
        ):
            return

        try:
            if resolved.stat().st_size > MAX_DOCKERFILE_SIZE:
                self.add_issue(
                    “error”,
                    “DOCKERFILE_TOO_LARGE”,
                    metadata_file,
                    “Referenced Dockerfile exceeds the size limit.”,
                )
                return

            dockerfile_text = resolved.read_text(encoding=“utf-8”)
        except (OSError, UnicodeError) as error:
            self.add_issue(
                “error”,
                “DOCKERFILE_READ_ERROR”,
                metadata_file,
                str(error),
            )
            return

        if not dockerfile_text.strip():
            self.add_issue(
                “warning”,
                “DOCKERFILE_EMPTY”,
                metadata_file,
                f”Referenced Dockerfile is empty: {image}”,
            )

    def check_node_action(
        self,
        runs: dict[str, Any],
        metadata_file: Path,
    ) -> None:
        “””Validate Node action main, pre, and post entrypoints.”””

        for field in (“main”, “pre”, “post”):
            entrypoint = runs.get(field)

            if entrypoint is None:
                if field == “main”:
                    self.add_issue(
                        “error”,
                        “ACTION_MAIN_MISSING”,
                        metadata_file,
                        “Node action must define a non-empty runs.main.”,
                    )
                continue

            if not isinstance(entrypoint, str) or not entrypoint.strip():
                self.add_issue(
                    “error”,
                    “INVALID_ACTION_ENTRYPOINT”,
                    metadata_file,
                    f”Node action runs.{field} must be a non-empty string.”,
                )
                continue

            resolved = self.resolve_action_entrypoint(
                entrypoint,
                metadata_file,
            )

            if resolved is None:
                continue

            if not self.check_regular_file(
                resolved,
                metadata_file,
                “ACTION_ENTRYPOINT_MISSING”,
                f”Node action runs.{field} file does not exist: {entrypoint}”,
            ):
                continue

            if resolved.suffix.lower() not in {
                “.js”,
                “.mjs”,
                “.cjs”,
            }:
                self.add_issue(
                    “warning”,
                    “ACTION_ENTRYPOINT_EXTENSION”,
                    metadata_file,
                    f”Node action entrypoint has an unusual extension: {entrypoint}”,
                )

    def check_action_metadata(self, metadata_file: Path) -> None:
        “””Validate composite, Docker, and Node action metadata.”””

        self.checked_actions += 1

        metadata = self.load_yaml(
            metadata_file,
            MAX_ACTION_METADATA_SIZE,
        )

        if metadata is None:
            return

        name = metadata.get(“name”)
        description = metadata.get(“description”)

        if not isinstance(name, str) or not name.strip():
            self.add_issue(
                “error”,
                “ACTION_NAME_MISSING”,
                metadata_file,
                “Action metadata must define a non-empty name.”,
            )

        if not isinstance(description, str) or not description.strip():
            self.add_issue(
                “warning”,
                “ACTION_DESCRIPTION_MISSING”,
                metadata_file,
                “Action metadata should define a description.”,
            )

        runs = metadata.get(“runs”)

        if not isinstance(runs, dict):
            self.add_issue(
                “error”,
                “ACTION_RUNS_MISSING”,
                metadata_file,
                “Action metadata must contain a runs mapping.”,
            )
            return

        using = runs.get(“using”)

        if not isinstance(using, str):
            self.add_issue(
                “error”,
                “ACTION_RUNTIME_MISSING”,
                metadata_file,
                “Action metadata must define runs.using.”,
            )
            return

        if using == “composite”:
            self.check_composite_steps(
                runs.get(“steps”),
                metadata_file,
            )

        elif using == “docker”:
            self.check_docker_action(
                runs,
                metadata_file,
            )

        elif using in {“node12”, “node16”, “node20”, “node24”}:
            self.check_node_action(
                runs,
                metadata_file,
            )

        else:
            self.add_issue(
                “error”,
                “UNKNOWN_ACTION_RUNTIME”,
                metadata_file,
                f”Unsupported action runtime: {using!r}”,
            )

        if “branding” in metadata and not isinstance(
            metadata[“branding”],
            dict,
        ):
            self.add_issue(
                “error”,
                “INVALID_ACTION_BRANDING”,
                metadata_file,
                “Action branding must be a mapping.”,
            )

    def check_action_reference(
        self,
        reference: str,
        source_file: Path,
    ) -> None:
        “””Classify and validate a step-level uses reference.”””

        reference = reference.strip()

        if not reference:
            self.add_issue(
                “error”,
                “EMPTY_ACTION_REFERENCE”,
                source_file,
                “Action uses reference must not be empty.”,
            )
            return

        if LOCAL_REFERENCE_PATTERN.match(reference):
            self.check_local_action(reference, source_file)
            return

        if DOCKER_REFERENCE_PATTERN.match(reference):
            if not reference[len(“docker://“):].strip():
                self.add_issue(
                    “error”,
                    “INVALID_DOCKER_ACTION_REFERENCE”,
                    source_file,
                    “Docker action reference must include an image.”,
                )
            return

        if not REMOTE_ACTION_PATTERN.fullmatch(reference):
            self.add_issue(
                “error”,
                “INVALID_ACTION_REFERENCE”,
                source_file,
                f”Invalid or unsupported action reference: {reference}”,
            )

    def check_reusable_workflow(
        self,
        reference: str,
        source_file: Path,
    ) -> None:
        “””
        Validate a local reusable workflow reference.

        GitHub syntax:
            uses: ./.github/workflows/name.yml

        Local reusable workflows do not use @ref.
        “””

        if not LOCAL_REFERENCE_PATTERN.match(reference):
            if not REMOTE_ACTION_PATTERN.fullmatch(reference):
                self.add_issue(
                    “error”,
                    “INVALID_REUSABLE_WORKFLOW_REFERENCE”,
                    source_file,
                    f”Invalid reusable workflow reference: {reference}”,
                )
            return

        if “@“ in reference:
            self.add_issue(
                “error”,
                “INVALID_LOCAL_WORKFLOW_REF”,
                source_file,
                f”Local reusable workflow references must not include @ref: {reference}”,
            )
            return

        resolved = self.resolve_repository_path(
            reference[2:],
            source_file,
        )

        if resolved is None:
            return

        if not self.check_regular_file(
            resolved,
            source_file,
            “REUSABLE_WORKFLOW_MISSING”,
            f”Reusable workflow file does not exist: {reference}”,
        ):
            return

        if resolved.suffix.lower() not in {“.yml”, “.yaml”}:
            self.add_issue(
                “error”,
                “REUSABLE_WORKFLOW_EXTENSION”,
                source_file,
                f”Reusable workflow must be a YAML file: {reference}”,
            )
            return

        reusable = self.load_yaml(
            resolved,
            MAX_WORKFLOW_SIZE,
        )

        if reusable is None:
            return

        trigger = reusable.get(“on”)

        if not isinstance(trigger, dict) or “workflow_call” not in trigger:
            self.add_issue(
                “error”,
                “REUSABLE_WORKFLOW_CALL_MISSING”,
                resolved,
                “A reusable workflow must define on.workflow_call.”,
            )

        self.check_job_identifiers(
            reusable,
            resolved,
        )

    def inspect_workflow(self, workflow_file: Path) -> None:
        “””Inspect a single GitHub Actions workflow.”””

        self.checked_files += 1

        workflow = self.load_yaml(
            workflow_file,
            MAX_WORKFLOW_SIZE,
        )

        if workflow is None:
            return

        self.check_workflow_trigger(
            workflow,
            workflow_file,
        )

        self.check_job_identifiers(
            workflow,
            workflow_file,
        )

        jobs = workflow.get(“jobs”)

        if not isinstance(jobs, dict):
            return

        for job_id, job in jobs.items():
            if not isinstance(job, dict):
                continue

            if “uses” in job:
                reusable = job[“uses”]

                if not isinstance(reusable, str) or not reusable.strip():
                    self.add_issue(
                        “error”,
                        “INVALID_REUSABLE_WORKFLOW_REFERENCE”,
                        workflow_file,
                        f”Job {job_id!r} has an invalid uses value.”,
                    )
                else:
                    self.check_reusable_workflow(
                        reusable,
                        workflow_file,
                    )

                if “steps” in job:
                    self.add_issue(
                        “error”,
                        “REUSABLE_WORKFLOW_HAS_STEPS”,
                        workflow_file,
                        f”Reusable workflow job {job_id!r} must not define steps.”,
                    )

                continue

            steps = job.get(“steps”, [])

            if not isinstance(steps, list):
                self.add_issue(
                    “error”,
                    “INVALID_STEPS”,
                    workflow_file,
                    f”Steps for job {job_id!r} must be a list.”,
                )
                continue

            for index, step in enumerate(steps):
                if not isinstance(step, dict):
                    self.add_issue(
                        “error”,
                        “INVALID_STEP”,
                        workflow_file,
                        f”Step {index} in job {job_id!r} must be a mapping.”,
                    )
                    continue

                if “uses” in step:
                    uses = step[“uses”]

                    if not isinstance(uses, str) or not uses.strip():
                        self.add_issue(
                            “error”,
                            “INVALID_STEP_USES”,
                            workflow_file,
                            f”Step {index} in job {job_id!r} has an invalid uses value.”,
                        )
                    else:
                        self.check_action_reference(
                            uses,
                            workflow_file,
                        )

                elif “run” not in step:
                    self.add_issue(
                        “error”,
                        “STEP_COMMAND_MISSING”,
                        workflow_file,
                        f”Step {index} in job {job_id!r} must define uses or run.”,
                    )

    def run(self) -> bool:
        “””Run all workflow dependency checks.”””

        for workflow in self.find_workflows():
            self.inspect_workflow(workflow)

        if self.strict:
            self.issues = [
                Issue(
                    severity=“error”,
                    code=issue.code,
                    file=issue.file,
                    message=issue.message,
                    line=issue.line,
                )
                if issue.severity == “warning”
                else issue
                for issue in self.issues
            ]

        return not any(
            issue.severity == “error”
            for issue in self.issues
        )

    def report(self, json_output: bool = False) -> None:
        “””Print a human-readable or machine-readable validation report.”””

        errors = sum(
            issue.severity == “error”
            for issue in self.issues
        )
        warnings = sum(
            issue.severity == “warning”
            for issue in self.issues
        )
        passed = errors == 0

        if json_output:
            print(
                json.dumps(
                    {
                        “project”: PROJECT_NAME,
                        “checked_workflows”: self.checked_files,
                        “checked_actions”: self.checked_actions,
                        “errors”: errors,
                        “warnings”: warnings,
                        “passed”: passed,
                        “issues”: [
                            issue.to_dict()
                            for issue in self.issues
                        ],
                    },
                    indent=2,
                    ensure_ascii=False,
                )
            )
            return

        print()
        print(
            f”{PROJECT_NAME} GitHub Workflow Dependency Validation”
        )
        print(“=“ * 68)
        print(f”Workflows checked : {self.checked_files}”)
        print(f”Actions checked   : {self.checked_actions}”)
        print(f”Errors            : {errors}”)
        print(f”Warnings          : {warnings}”)

        for issue in self.issues:
            location = issue.file

            if issue.line is not None:
                location += f”:{issue.line}”

            print(
                f”[{issue.severity.upper()}] “
                f”{issue.code} - {location}”
            )
            print(f”  {issue.message}”)

        print(“-“ * 68)
        print(
            “RESULT: PASSED”
            if passed
            else “RESULT: FAILED”
        )


def parse_arguments() -> argparse.Namespace:
    “””Parse command-line arguments.”””

    parser = argparse.ArgumentParser(
        description=(
            f”Validate local dependencies referenced by “
            f”{PROJECT_NAME} GitHub Actions workflows.”
        )
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=Path.cwd(),
        help=“Repository root directory (default: current directory).”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Treat warnings as errors.”,
    )

    parser.add_argument(
        “—json”,
        action=“store_true”,
        help=“Print machine-readable JSON output.”,
    )

    parser.add_argument(
        “—verbose”,
        action=“store_true”,
        help=“Enable verbose diagnostic logging.”,
    )

    return parser.parse_args()


def main() -> int:
    “””Application entrypoint.”””

    args = parse_arguments()

    root = args.root.expanduser().resolve()

    if not root.is_dir():
        print(
            f”ERROR: Repository root is not a directory: {root}”,
            file=sys.stderr,
        )
        return 2

    checker = WorkflowDependencyChecker(
        root=root,
        strict=args.strict,
    )

    try:
        passed = checker.run()
        checker.report(json_output=args.json)

    except KeyboardInterrupt:
        print(
            “\nValidation interrupted.”,
            file=sys.stderr,
        )
        return 2

    except Exception as error:
        print(
            f”ERROR: Unexpected validation failure: “
            f”{type(error).__name__}: {error}”,
            file=sys.stderr,
        )

        if args.verbose:
            import traceback
            traceback.print_exc()

        return 2

    return 0 if passed else 1


if __name__ == “__main__”:
    raise SystemExit(main())