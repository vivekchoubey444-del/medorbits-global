#!/usr/bin/env python3
“””
MedOrbits — GitHub Workflow Dependency Validator
File: .github/scripts/check-workflow-dependencies.py

Purpose:
    Validate dependencies referenced by GitHub Actions workflows.

Checks:
    - Workflow YAML syntax and duplicate mapping keys.
    - GitHub Actions workflow triggers and job definitions.
    - Local action references (uses: ./path).
    - Local reusable workflow references (uses: ./.github/workflows/file.yml).
    - Composite action dependencies.
    - Dockerfile references in Docker-based actions.
    - Node action entrypoints.
    - Missing and invalid dependency paths.
    - Path traversal and symlink escapes outside the repository.
    - Optional strict validation for warnings.

Dependencies:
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
        “ERROR: PyYAML is required. Install it with: “
        “python -m pip install PyYAML”,
        file=sys.stderr,
    )
    raise SystemExit(2)


LOGGER = logging.getLogger(“medorbits.workflow_dependencies”)
PROJECT_NAME = “MedOrbits”
WORKFLOW_DIRECTORY = Path(“.github/workflows”)
ACTION_METADATA_FILES = (“action.yml”, “action.yaml”)

MAX_WORKFLOW_SIZE = 2 * 1024 * 1024
MAX_ACTION_METADATA_SIZE = 1024 * 1024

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
LOCAL_ACTION_PATTERN = re.compile(r”^\./“)
DOCKER_REFERENCE_PATTERN = re.compile(r”^docker://“, re.IGNORECASE)
REMOTE_ACTION_PATTERN = re.compile(
    r”^[A-Za-z0-9_.-]+/“
    r”[A-Za-z0-9_.-]+”
    r”(?:/[^@\s]+)?”
    r”@[^@\s]+$”
)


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
    “””Safe YAML loader rejecting duplicate keys and preserving GitHub’s `on`.”””


# Use an isolated resolver map so changing this loader does not affect SafeLoader.
DuplicateKeyLoader.yaml_implicit_resolvers = {
    key: list(resolvers)
    for key, resolvers in yaml.SafeLoader.yaml_implicit_resolvers.items()
}

# YAML 1.1 treats on/off/yes/no as booleans. GitHub workflow `on` must remain a string.
for initial, resolvers in list(DuplicateKeyLoader.yaml_implicit_resolvers.items()):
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


def _construct_mapping(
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
        except TypeError as exc:
            raise yaml.constructor.ConstructorError(
                “while constructing a mapping”,
                node.start_mark,
                “found an unhashable mapping key”,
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
    _construct_mapping,
)


class WorkflowDependencyChecker:
    “””Validate local dependencies referenced by MedOrbits workflows.”””

    def __init__(self, root: Path, strict: bool = False) -> None:
        self.root = root.resolve()
        self.workflow_root = self.root / WORKFLOW_DIRECTORY
        self.strict = strict
        self.issues: list[Issue] = []
        self.checked_files = 0

    def add_issue(
        self,
        severity: str,
        code: str,
        file: Path,
        message: str,
        line: int | None = None,
    ) -> None:
        “””Record a validation issue using a repository-relative filename.”””

        try:
            relative_file = file.resolve(strict=False).relative_to(self.root).as_posix()
        except (ValueError, OSError, RuntimeError):
            relative_file = str(file)
        self.issues.append(Issue(severity, code, relative_file, message, line))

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
    ) -> Path | None:
        “””Resolve a repository-relative dependency while rejecting traversal.”””

        normalized = reference.replace(“\\”, “/“).strip()
        if not normalized or “\x00” in normalized or normalized.startswith(“/“):
            self.add_issue(
                “error”, “INVALID_PATH”, source_file,
                f”Invalid dependency path: {reference!r}”,
            )
            return None

        pure_path = PurePosixPath(normalized)
        if pure_path.is_absolute():
            self.add_issue(
                “error”, “ABSOLUTE_PATH”, source_file,
                f”Absolute dependency paths are not allowed: {reference}”,
            )
            return None
        if “..” in pure_path.parts:
            self.add_issue(
                “error”, “PATH_TRAVERSAL”, source_file,
                f”Path traversal is not allowed: {reference}”,
            )
            return None

        try:
            resolved = self.root.joinpath(*pure_path.parts).resolve(strict=False)
            resolved.relative_to(self.root)
        except (ValueError, OSError, RuntimeError):
            self.add_issue(
                “error”, “PATH_OUTSIDE_REPOSITORY”, source_file,
                f”Dependency resolves outside the repository: {reference}”,
            )
            return None
        return resolved

    def find_workflows(self) -> list[Path]:
        “””Find YAML workflow files without following external symlinks.”””

        if not self.workflow_root.is_dir():
            self.add_issue(
                “error”, “WORKFLOW_DIRECTORY_MISSING”, self.workflow_root,
                “The .github/workflows directory does not exist.”,
            )
            return []

        workflows: list[Path] = []
        try:
            candidates = sorted(self.workflow_root.rglob(“*”))
        except OSError as exc:
            self.add_issue(“error”, “WORKFLOW_SCAN_ERROR”, self.workflow_root, str(exc))
            return []

        for path in candidates:
            relative = path.relative_to(self.workflow_root)
            if any(part in IGNORED_DIRECTORY_NAMES for part in relative.parts):
                continue
            if path.is_symlink() and not self.is_inside_repository(path):
                self.add_issue(
                    “error”, “SYMLINK_OUTSIDE_REPOSITORY”, path,
                    “Workflow symlink resolves outside the repository.”,
                )
                continue
            if not path.is_file() or path.suffix.lower() not in {“.yml”, “.yaml”}:
                continue
            if not self.is_inside_repository(path):
                self.add_issue(
                    “error”, “PATH_OUTSIDE_REPOSITORY”, path,
                    “Workflow file resolves outside the repository.”,
                )
                continue
            workflows.append(path)

        if not workflows:
            self.add_issue(
                “warning”, “NO_WORKFLOWS”, self.workflow_root,
                “No YAML workflow files were found.”,
            )
        return workflows

    def load_yaml(self, file: Path, max_size: int) -> dict[str, Any] | None:
        “””Load one bounded YAML mapping and report actionable diagnostics.”””

        try:
            if not self.is_inside_repository(file):
                self.add_issue(
                    “error”, “PATH_OUTSIDE_REPOSITORY”, file,
                    “YAML file resolves outside the repository.”,
                )
                return None
            if file.stat().st_size > max_size:
                self.add_issue(
                    “error”, “FILE_TOO_LARGE”, file,
                    f”YAML file exceeds the {max_size}-byte size limit.”,
                )
                return None
            content = file.read_text(encoding=“utf-8-sig”)
            data = yaml.load(content, Loader=DuplicateKeyLoader)
        except yaml.YAMLError as exc:
            mark = getattr(exc, “problem_mark”, None)
            line = mark.line + 1 if mark else None
            self.add_issue(“error”, “YAML_SYNTAX”, file, str(exc), line)
            return None
        except (OSError, UnicodeError, RuntimeError) as exc:
            self.add_issue(“error”, “FILE_READ_ERROR”, file, str(exc))
            return None

        if data is None:
            self.add_issue(“error”, “EMPTY_YAML”, file, “YAML file is empty.”)
            return None
        if not isinstance(data, dict):
            self.add_issue(
                “error”, “INVALID_YAML_ROOT”, file,
                “Expected a YAML mapping at the document root.”,
            )
            return None
        return data

    def check_job_identifiers(self, workflow: dict[str, Any], file: Path) -> None:
        “””Validate workflow job identifiers and job mappings.”””

        jobs = workflow.get(“jobs”)
        if not isinstance(jobs, dict):
            self.add_issue(“error”, “INVALID_JOBS”, file, “Workflow must define a jobs mapping.”)
            return
        if not jobs:
            self.add_issue(“error”, “EMPTY_JOBS”, file, “Workflow jobs mapping is empty.”)
            return

        for job_id, job in jobs.items():
            if not isinstance(job_id, str) or not JOB_ID_PATTERN.fullmatch(job_id):
                self.add_issue(“error”, “INVALID_JOB_ID”, file, f”Invalid workflow job identifier: {job_id!r}”)
            if not isinstance(job, dict):
                self.add_issue(“error”, “INVALID_JOB_DEFINITION”, file, f”Job {job_id!r} must be a mapping.”)

    def check_local_action(self, reference: str, source_file: Path) -> None:
        “””Validate a local action directory and its action metadata.”””

        action_path = reference.strip()
        if not LOCAL_ACTION_PATTERN.match(action_path):
            return
        if “@“ in action_path:
            self.add_issue(
                “error”, “INVALID_LOCAL_ACTION_REF”, source_file,
                f”Local action references must not contain @ref: {reference}”,
            )
            return

        resolved = self.resolve_repository_path(action_path[2:], source_file)
        if resolved is None:
            return
        if not resolved.exists():
            self.add_issue(“error”, “LOCAL_ACTION_MISSING”, source_file, f”Referenced local action does not exist: {reference}”)
            return
        if not resolved.is_dir():
            self.add_issue(“error”, “LOCAL_ACTION_NOT_DIRECTORY”, source_file, f”Local action reference must identify a directory: {reference}”)
            return

        metadata = self.find_action_metadata(resolved)
        if metadata is None:
            self.add_issue(“error”, “ACTION_METADATA_MISSING”, source_file, f”No action.yml or action.yaml found in {action_path}.”)
            return
        self.check_action_metadata(metadata)

    def find_action_metadata(self, directory: Path) -> Path | None:
        “””Find action metadata while ensuring it stays inside the repository.”””

        for filename in ACTION_METADATA_FILES:
            candidate = directory / filename
            if candidate.is_file() and self.is_inside_repository(candidate):
                return candidate
        return None

    def resolve_action_entrypoint(self, entrypoint: str, metadata_file: Path) -> Path | None:
        “””Resolve a Node action entrypoint relative to its action directory.”””

        normalized = entrypoint.replace(“\\”, “/“).strip()
        pure_path = PurePosixPath(normalized)
        if (
            not normalized
            or “\x00” in normalized
            or pure_path.is_absolute()
            or “..” in pure_path.parts
        ):
            self.add_issue(“error”, “INVALID_ACTION_ENTRYPOINT”, metadata_file, f”Invalid action entrypoint: {entrypoint!r}”)
            return None
        try:
            resolved = metadata_file.parent.joinpath(*pure_path.parts).resolve(strict=False)
            resolved.relative_to(self.root)
        except (ValueError, OSError, RuntimeError):
            self.add_issue(
                “error”, “ACTION_ENTRYPOINT_OUTSIDE_REPOSITORY”, metadata_file,
                f”Action entrypoint escapes the repository: {entrypoint}”,
            )
            return None
        return resolved

    def check_action_metadata(self, metadata_file: Path) -> None:
        “””Validate composite, Docker, and Node action metadata.”””

        metadata = self.load_yaml(metadata_file, MAX_ACTION_METADATA_SIZE)
        if metadata is None:
            return
        runs = metadata.get(“runs”)
        if not isinstance(runs, dict):
            self.add_issue(“error”, “ACTION_RUNS_MISSING”, metadata_file, “Action metadata must contain a runs mapping.”)
            return

        using = runs.get(“using”)
        if using == “composite”:
            steps = runs.get(“steps”)
            if not isinstance(steps, list):
                self.add_issue(“error”, “COMPOSITE_STEPS_MISSING”, metadata_file, “Composite action must define runs.steps as a list.”)
                return
            for index, step in enumerate(steps):
                if not isinstance(step, dict):
                    self.add_issue(“error”, “INVALID_COMPOSITE_STEP”, metadata_file, f”Composite action step {index} must be a mapping.”)
                    continue
                uses = step.get(“uses”)
                if isinstance(uses, str):
                    self.check_action_reference(uses, metadata_file)

        elif using == “docker”:
            image = runs.get(“image”)
            if image == “Dockerfile”:
                dockerfile = metadata_file.parent / “Dockerfile”
                if not self.is_inside_repository(dockerfile):
                    self.add_issue(“error”, “DOCKERFILE_OUTSIDE_REPOSITORY”, metadata_file, “Dockerfile resolves outside the repository.”)
                elif not dockerfile.is_file():
                    self.add_issue(“error”, “DOCKERFILE_MISSING”, metadata_file, “Docker-based action references a missing Dockerfile.”)
            elif isinstance(image, str) and DOCKER_REFERENCE_PATTERN.match(image):
                pass
            else:
                self.add_issue(“warning”, “DOCKER_IMAGE_REFERENCE”, metadata_file, f”Review Docker action image reference: {image!r}”)

        elif isinstance(using, str) and using.startswith(“node”):
            main = runs.get(“main”)
            if not isinstance(main, str) or not main.strip():
                self.add_issue(“error”, “ACTION_MAIN_MISSING”, metadata_file, “Node action must define a non-empty runs.main.”)
                return
            main_path = self.resolve_action_entrypoint(main, metadata_file)
            if main_path is not None and not main_path.is_file():
                self.add_issue(“error”, “ACTION_MAIN_FILE_MISSING”, metadata_file, f”Action entrypoint does not exist: {main}”)
        else:
            self.add_issue(“warning”, “UNKNOWN_ACTION_RUNTIME”, metadata_file, f”Unrecognized action runtime: {using!r}”)

    def check_action_reference(self, reference: str, source_file: Path) -> None:
        “””Classify and validate a step-level `uses` reference.”””

        reference = reference.strip()
        if LOCAL_ACTION_PATTERN.match(reference):
            self.check_local_action(reference, source_file)
            return
        if DOCKER_REFERENCE_PATTERN.match(reference):
            return
        if not REMOTE_ACTION_PATTERN.fullmatch(reference):
            self.add_issue(“warning”, “UNRECOGNIZED_ACTION_REFERENCE”, source_file, f”Could not classify action reference: {reference}”)

    def check_reusable_workflow(self, reference: str, source_file: Path) -> None:
        “””Validate a local reusable workflow reference.

        GitHub syntax is `uses: ./.github/workflows/name.yml`.
        Unlike remote reusable workflows, local references do not use `@ref`.
        “””

        if not LOCAL_ACTION_PATTERN.match(reference):
            return
        if “@“ in reference:
            self.add_issue(
                “error”, “INVALID_LOCAL_WORKFLOW_REF”, source_file,
                f”Local reusable workflow references must not include @ref: {reference}”,
            )
            return

        resolved = self.resolve_repository_path(reference[2:], source_file)
        if resolved is None:
            return
        if not resolved.is_file():
            self.add_issue(“error”, “REUSABLE_WORKFLOW_MISSING”, source_file, f”Reusable workflow file does not exist: {reference}”)
            return
        if resolved.suffix.lower() not in {“.yml”, “.yaml”}:
            self.add_issue(“error”, “REUSABLE_WORKFLOW_EXTENSION”, source_file, f”Reusable workflow must be a YAML file: {reference}”)
            return

        # A reusable workflow must itself be a valid workflow with jobs.
        reusable = self.load_yaml(resolved, MAX_WORKFLOW_SIZE)
        if reusable is not None:
            if “on” not in reusable:
                self.add_issue(“error”, “REUSABLE_WORKFLOW_TRIGGER_MISSING”, resolved, “Reusable workflow does not define an on trigger.”)
            self.check_job_identifiers(reusable, resolved)

    def inspect_workflow(self, workflow_file: Path) -> None:
        “””Inspect a single GitHub Actions workflow.”””

        self.checked_files += 1
        workflow = self.load_yaml(workflow_file, MAX_WORKFLOW_SIZE)
        if workflow is None:
            return
        if “on” not in workflow:
            self.add_issue(“error”, “WORKFLOW_TRIGGER_MISSING”, workflow_file, “Workflow does not define an on trigger.”)

        self.check_job_identifiers(workflow, workflow_file)
        jobs = workflow.get(“jobs”, {})
        if not isinstance(jobs, dict):
            return

        for job_id, job in jobs.items():
            if not isinstance(job, dict):
                continue
            reusable = job.get(“uses”)
            if isinstance(reusable, str):
                self.check_reusable_workflow(reusable, workflow_file)
                continue
            steps = job.get(“steps”, [])
            if not isinstance(steps, list):
                self.add_issue(“error”, “INVALID_STEPS”, workflow_file, f”Steps for job {job_id!r} must be a list.”)
                continue
            for step in steps:
                if not isinstance(step, dict):
                    continue
                uses = step.get(“uses”)
                if isinstance(uses, str):
                    self.check_action_reference(uses, workflow_file)

    def run(self) -> bool:
        “””Run all workflow dependency checks.”””

        for workflow in self.find_workflows():
            self.inspect_workflow(workflow)
        if self.strict:
            self.issues = [
                Issue(“error”, issue.code, issue.file, issue.message, issue.line)
                if issue.severity == “warning”
                else issue
                for issue in self.issues
            ]
        return not any(issue.severity == “error” for issue in self.issues)

    def report(self, json_output: bool = False) -> None:
        “””Print a human-readable or machine-readable validation report.”””

        errors = sum(issue.severity == “error” for issue in self.issues)
        warnings = sum(issue.severity == “warning” for issue in self.issues)
        passed = errors == 0

        if json_output:
            print(json.dumps({
                “project”: PROJECT_NAME,
                “checked_workflows”: self.checked_files,
                “errors”: errors,
                “warnings”: warnings,
                “passed”: passed,
                “issues”: [issue.to_dict() for issue in self.issues],
            }, indent=2, ensure_ascii=False))
            return

        print()
        print(f”{PROJECT_NAME} GitHub Workflow Dependency Validation”)
        print(“=“ * 56)
        print(f”Workflows checked : {self.checked_files}”)
        print(f”Errors            : {errors}”)
        print(f”Warnings          : {warnings}”)
        for issue in self.issues:
            location = issue.file
            if issue.line is not None:
                location += f”:{issue.line}”
            print(f”[{issue.severity.upper()}] {issue.code} — {location}”)
            print(f”  {issue.message}”)
        print(“-“ * 56)
        print(“RESULT: PASSED” if passed else “RESULT: FAILED”)


def parse_arguments() -> argparse.Namespace:
    “””Parse command-line arguments.”””

    parser = argparse.ArgumentParser(
        description=f”Validate local dependencies referenced by {PROJECT_NAME} GitHub Actions workflows.”
    )
    parser.add_argument(
        “—root”, type=Path, default=Path.cwd(),
        help=“Repository root directory (default: current directory).”,
    )
    parser.add_argument(“—strict”, action=“store_true”, help=“Treat warnings as errors.”)
    parser.add_argument(“—json”, action=“store_true”, help=“Print machine-readable JSON output.”)
    parser.add_argument(“—verbose”, action=“store_true”, help=“Enable verbose diagnostic logging.”)
    return parser.parse_args()


def main() -> int:
    “””Application entrypoint.”””

    args = parse_arguments()
    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format=“%(levelname)s: %(message)s”,
    )
    root = args.root.expanduser().resolve()
    if not root.is_dir():
        print(f”ERROR: Repository root is not a directory: {root}”, file=sys.stderr)
        return 2

    checker = WorkflowDependencyChecker(root=root, strict=args.strict)
    try:
        passed = checker.run()
        checker.report(json_output=args.json)
    except KeyboardInterrupt:
        print(“\nValidation interrupted.”, file=sys.stderr)
        return 2
    except Exception as exc:
        LOGGER.exception(“Unexpected validation failure: %s”, exc)
        return 2
    return 0 if passed else 1


if __name__ == “__main__”:
    raise SystemExit(main())
