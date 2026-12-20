#!/usr/bin/env python3
#
# MedOrbits - GitHub Actions Permission Validator
# File: .github/scripts/validate-permissions.py
#
# Purpose:
#     Audit GitHub Actions workflow permissions and identify excessive,
#     missing, invalid, or risky permission configurations.
#
# Checks:
#     - Workflow-level and job-level permissions.
#     - Explicit least-privilege permission declarations.
#     - Broad read-all and write-all permission shortcuts.
#     - Invalid permission names and levels.
#     - Unspecified permissions.
#     - Pull request write access and privileged trigger risks.
#     - Reusable workflow permission declarations.
#     - Job-level permission overrides and potential escalation.
#     - Duplicate YAML mapping keys.
#     - Workflow paths and symlink escapes outside the repository.
#
# Requirements:
#     Python 3.10+
#     PyYAML
#
# Usage:
#     python .github/scripts/validate-permissions.py
#     python .github/scripts/validate-permissions.py —strict
#     python .github/scripts/validate-permissions.py —json
#     python .github/scripts/validate-permissions.py —root .
#
# Exit codes:
#     0 = Validation passed
#     1 = Permission issues found
#     2 = Configuration or execution error
#
# Note:
#     Static analysis cannot prove that a workflow is secure or replace
#     review of GitHub’s effective token permissions and event behavior.
#

from __future__ import annotations

import argparse
import json
import logging
import re
import sys

from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

try:
    import yaml
except ImportError:
    print(
        “ERROR: PyYAML is required. Install it using: “
        “python -m pip install PyYAML”,
        file=sys.stderr,
    )
    raise SystemExit(2)


LOGGER = logging.getLogger(“medorbits.permissions”)

PROJECT_NAME = “MedOrbits”
WORKFLOW_DIRECTORY = Path(“.github/workflows”)
MAX_WORKFLOW_SIZE = 2 * 1024 * 1024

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

PULL_REQUEST_TRIGGERS = {
    “pull_request”,
    “pull_request_target”,
    “pull_request_review”,
    “pull_request_review_comment”,
    “issue_comment”,
}

PRIVILEGED_TRIGGERS = {
    “pull_request_target”,
    “workflow_run”,
}

IGNORED_DIRECTORY_NAMES = {
    “.git”,
    “.venv”,
    “venv”,
    “node_modules”,
    “__pycache__”,
}

JOB_ID_PATTERN = re.compile(r”^[A-Za-z_][A-Za-z0-9_-]*$”)


@dataclass(frozen=True, slots=True)
class Finding:
    “””A permission validation finding.”””

    severity: str
    code: str
    file: str
    message: str
    job: str | None = None
    line: int | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


class DuplicateKeyLoader(yaml.SafeLoader):
    “””Safe YAML loader that rejects duplicate keys and preserves ‘on’.”””


# Use an isolated resolver table so the global SafeLoader is not modified.
DuplicateKeyLoader.yaml_implicit_resolvers = {
    key: list(resolvers)
    for key, resolvers in yaml.SafeLoader.yaml_implicit_resolvers.items()
}

# YAML 1.1 treats on/off as booleans. GitHub Actions uses “on” as a key.
# Keep standard true/false boolean parsing without changing SafeLoader.
for initial, resolvers in list(
    DuplicateKeyLoader.yaml_implicit_resolvers.items()
):
    DuplicateKeyLoader.yaml_implicit_resolvers[initial] = [
        (tag, pattern)
        for tag, pattern in resolvers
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
    “””Construct a YAML mapping and reject duplicate or unhashable keys.”””

    result: dict[Any, Any] = {}

    for key_node, value_node in node.value:
        key = loader.construct_object(key_node, deep=deep)

        try:
            duplicate = key in result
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

        result[key] = loader.construct_object(value_node, deep=deep)

    return result


DuplicateKeyLoader.add_constructor(
    yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG,
    construct_unique_mapping,
)


class PermissionValidator:
    “””Inspect GitHub Actions workflow permission declarations.”””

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
        line: int | None = None,
    ) -> None:
        “””Append a finding with a repository-relative file path.”””

        try:
            relative_path = (
                file.resolve(strict=False)
                .relative_to(self.root)
                .as_posix()
            )
        except (ValueError, OSError, RuntimeError):
            relative_path = str(file)

        self.findings.append(
            Finding(
                severity=severity,
                code=code,
                file=relative_path,
                message=message,
                job=job,
                line=line,
            )
        )

    def is_inside_repository(self, path: Path) -> bool:
        “””Return whether a path resolves inside the repository root.”””

        try:
            path.resolve(strict=False).relative_to(self.root)
            return True
        except (ValueError, OSError, RuntimeError):
            return False

    def discover_workflows(self) -> list[Path]:
        “””Discover workflow YAML files without accepting external symlinks.”””

        if not self.workflow_root.is_dir():
            self.add_finding(
                “error”,
                “WORKFLOW_DIRECTORY_MISSING”,
                self.workflow_root,
                “The .github/workflows directory does not exist.”,
            )
            return []

        workflows: list[Path] = []

        try:
            candidates = sorted(self.workflow_root.rglob(“*”))
        except OSError as exc:
            self.add_finding(
                “error”,
                “WORKFLOW_DISCOVERY_ERROR”,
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
                    “WORKFLOW_PATH_OUTSIDE_REPOSITORY”,
                    path,
                    “Workflow path resolves outside the repository.”,
                )
                continue

            if path.suffix.lower() not in {“.yml”, “.yaml”}:
                continue

            if not path.is_file():
                continue

            if not self.is_inside_repository(path):
                self.add_finding(
                    “error”,
                    “WORKFLOW_PATH_OUTSIDE_REPOSITORY”,
                    path,
                    “Workflow path resolves outside the repository.”,
                )
                continue

            workflows.append(path)

        if not workflows:
            self.add_finding(
                “warning”,
                “NO_WORKFLOWS_FOUND”,
                self.workflow_root,
                “No workflow YAML files were found.”,
            )

        return workflows

    def load_workflow(self, file: Path) -> dict[str, Any] | None:
        “””Read and parse one workflow with size and path safeguards.”””

        try:
            if not self.is_inside_repository(file):
                self.add_finding(
                    “error”,
                    “WORKFLOW_PATH_OUTSIDE_REPOSITORY”,
                    file,
                    “Workflow path resolves outside the repository.”,
                )
                return None

            if file.stat().st_size > MAX_WORKFLOW_SIZE:
                self.add_finding(
                    “error”,
                    “WORKFLOW_TOO_LARGE”,
                    file,
                    f”Workflow exceeds the {MAX_WORKFLOW_SIZE}-byte limit.”,
                )
                return None

            content = file.read_text(encoding=“utf-8-sig”)
            data = yaml.load(content, Loader=DuplicateKeyLoader)

        except yaml.YAMLError as exc:
            mark = getattr(exc, “problem_mark”, None)
            self.add_finding(
                “error”,
                “INVALID_YAML”,
                file,
                str(exc),
                line=mark.line + 1 if mark else None,
            )
            return None

        except (OSError, UnicodeError, RuntimeError) as exc:
            self.add_finding(
                “error”,
                “WORKFLOW_READ_ERROR”,
                file,
                str(exc),
            )
            return None

        if not isinstance(data, dict):
            self.add_finding(
                “error”,
                “INVALID_WORKFLOW_ROOT”,
                file,
                “Workflow must contain a YAML mapping at its root.”,
            )
            return None

        return data

    @staticmethod
    def get_triggers(workflow: dict[str, Any]) -> set[str]:
        “””Extract trigger names from the GitHub Actions on declaration.”””

        trigger_config = workflow.get(“on”)

        if isinstance(trigger_config, str):
            return {trigger_config}

        if isinstance(trigger_config, list):
            return {
                item for item in trigger_config
                if isinstance(item, str)
            }

        if isinstance(trigger_config, dict):
            return {
                item for item in trigger_config
                if isinstance(item, str)
            }

        return set()

    def validate_permission_mapping(
        self,
        permissions: Any,
        file: Path,
        scope: str,
        job: str | None = None,
    ) -> set[str]:
        “””Validate a permission declaration and return explicit write scopes.”””

        write_permissions: set[str] = set()

        if permissions is None:
            self.add_finding(
                “warning”,
                “PERMISSIONS_NULL”,
                file,
                f”{scope} permissions are null; verify intended token access.”,
                job=job,
            )
            return write_permissions

        if isinstance(permissions, str):
            if permissions == “read-all”:
                self.add_finding(
                    “warning”,
                    “READ_ALL_PERMISSIONS”,
                    file,
                    f”{scope} uses read-all. Prefer explicit least-privilege scopes.”,
                    job=job,
                )
                return write_permissions

            if permissions == “write-all”:
                self.add_finding(
                    “error”,
                    “WRITE_ALL_PERMISSIONS”,
                    file,
                    f”{scope} grants write-all permissions. “
                    “Replace it with explicit scopes.”,
                    job=job,
                )
                return {“*”}

            self.add_finding(
                “error”,
                “INVALID_PERMISSION_SHORTCUT”,
                file,
                f”Unsupported {scope} permission declaration: {permissions!r}.”,
                job=job,
            )
            return write_permissions

        if not isinstance(permissions, dict):
            self.add_finding(
                “error”,
                “INVALID_PERMISSION_TYPE”,
                file,
                f”{scope} permissions must be a mapping, read-all, or write-all.”,
                job=job,
            )
            return write_permissions

        # An empty mapping is valid GitHub syntax and grants no permissions.
        for raw_name, raw_level in permissions.items():
            if not isinstance(raw_name, str):
                self.add_finding(
                    “error”,
                    “INVALID_PERMISSION_NAME”,
                    file,
                    f”Permission name must be a string: {raw_name!r}.”,
                    job=job,
                )
                continue

            if raw_name not in VALID_PERMISSION_NAMES:
                self.add_finding(
                    “error”,
                    “UNKNOWN_PERMISSION”,
                    file,
                    f”Unknown GitHub Actions permission: {raw_name!r}.”,
                    job=job,
                )
                continue

            if not isinstance(raw_level, str):
                self.add_finding(
                    “error”,
                    “INVALID_PERMISSION_LEVEL”,
                    file,
                    f”Permission {raw_name!r} must be read, write, or none.”,
                    job=job,
                )
                continue

            level = raw_level.lower()

            if level not in VALID_PERMISSION_LEVELS:
                self.add_finding(
                    “error”,
                    “INVALID_PERMISSION_LEVEL”,
                    file,
                    f”Invalid level {raw_level!r} for permission {raw_name!r}.”,
                    job=job,
                )
                continue

            if level == “write”:
                write_permissions.add(raw_name)

        return write_permissions

    def validate_sensitive_triggers(
        self,
        triggers: set[str],
        write_permissions: set[str],
        file: Path,
        scope: str,
        job: str | None = None,
    ) -> None:
        “””Flag write access combined with privileged event contexts.”””

        if not write_permissions:
            return

        if “pull_request_target” in triggers:
            self.add_finding(
                “error”,
                “PULL_REQUEST_TARGET_WRITE_ACCESS”,
                file,
                f”{scope} combines pull_request_target with write access: “
                f”{sorted(write_permissions)}. Do not execute untrusted “
                “pull request code with privileged credentials.”,
                job=job,
            )

        if “workflow_run” in triggers:
            self.add_finding(
                “warning”,
                “WORKFLOW_RUN_WRITE_ACCESS”,
                file,
                f”{scope} combines workflow_run with write access: “
                f”{sorted(write_permissions)}. Validate artifacts and “
                “triggering workflow data before privileged use.”,
                job=job,
            )

    def validate_pull_request_permissions(
        self,
        triggers: set[str],
        write_permissions: set[str],
        file: Path,
        scope: str,
        job: str | None = None,
    ) -> None:
        “””Warn when write scopes coexist with pull-request-related triggers.”””

        if not triggers.intersection(PULL_REQUEST_TRIGGERS):
            return

        if not write_permissions:
            return

        self.add_finding(
            “warning”,
            “PULL_REQUEST_WRITE_ACCESS”,
            file,
            f”{scope} grants write permissions in a pull-request-related “
            f”workflow: {sorted(write_permissions)}. Review fork behavior, “
            “untrusted code execution, and token exposure.”,
            job=job,
        )

    def validate_job_permissions(
        self,
        job_config: dict[str, Any],
        workflow_permissions_present: bool,
        triggers: set[str],
        file: Path,
        job_id: str,
    ) -> None:
        “””Validate job-level permission overrides and risk combinations.”””

        if “permissions” not in job_config:
            return

        job_write_permissions = self.validate_permission_mapping(
            job_config.get(“permissions”),
            file,
            “Job-level”,
            job=job_id,
        )

        self.validate_sensitive_triggers(
            triggers,
            job_write_permissions,
            file,
            “Job-level”,
            job=job_id,
        )

        self.validate_pull_request_permissions(
            triggers,
            job_write_permissions,
            file,
            “Job-level”,
            job=job_id,
        )

        if not workflow_permissions_present and job_write_permissions:
            self.add_finding(
                “warning”,
                “JOB_WRITE_WITHOUT_WORKFLOW_POLICY”,
                file,
                “This job grants write permissions while the workflow has “
                “no explicit permissions policy. Consider declaring a “
                “restrictive workflow-level baseline.”,
                job=job_id,
            )

    def validate_workflow(self, file: Path) -> None:
        “””Audit one workflow’s workflow-level and job-level permissions.”””

        self.checked_workflows += 1
        workflow = self.load_workflow(file)

        if workflow is None:
            return

        triggers = self.get_triggers(workflow)

        if not triggers:
            self.add_finding(
                “warning”,
                “TRIGGER_NOT_RECOGNIZED”,
                file,
                “Could not identify workflow triggers under the on key.”,
            )

        workflow_permissions_present = “permissions” in workflow

        if not workflow_permissions_present:
            self.add_finding(
                “warning”,
                “WORKFLOW_PERMISSIONS_UNSPECIFIED”,
                file,
                “Workflow does not explicitly declare permissions. Set a “
                “least-privilege workflow-level baseline or document why “
                “job-level declarations are sufficient.”,
            )
            workflow_write_permissions: set[str] = set()
        else:
            workflow_write_permissions = self.validate_permission_mapping(
                workflow.get(“permissions”),
                file,
                “Workflow-level”,
            )

        self.validate_sensitive_triggers(
            triggers,
            workflow_write_permissions,
            file,
            “Workflow-level”,
        )

        self.validate_pull_request_permissions(
            triggers,
            workflow_write_permissions,
            file,
            “Workflow-level”,
        )

        jobs = workflow.get(“jobs”)

        if not isinstance(jobs, dict):
            self.add_finding(
                “error”,
                “INVALID_JOBS_MAPPING”,
                file,
                “Workflow must contain a jobs mapping.”,
            )
            return

        if not jobs:
            self.add_finding(
                “error”,
                “EMPTY_JOBS_MAPPING”,
                file,
                “Workflow contains no jobs.”,
            )
            return

        for job_id, job_config in jobs.items():
            job_name = str(job_id)

            if (
                not isinstance(job_id, str)
                or not JOB_ID_PATTERN.fullmatch(job_name)
            ):
                self.add_finding(
                    “error”,
                    “INVALID_JOB_ID”,
                    file,
                    f”Invalid job identifier: {job_id!r}.”,
                    job=job_name,
                )

            if not isinstance(job_config, dict):
                self.add_finding(
                    “error”,
                    “INVALID_JOB_CONFIGURATION”,
                    file,
                    f”Job {job_id!r} must be a mapping.”,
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

            if “uses” in job_config and “permissions” not in job_config:
                self.add_finding(
                    “warning”,
                    “REUSABLE_WORKFLOW_PERMISSIONS_INHERITED”,
                    file,
                    “Reusable workflow job does not specify permissions. “
                    “It receives the caller’s permissions; review the “
                    “called workflow’s requirements.”,
                    job=job_name,
                )

    def run(self) -> bool:
        “””Run the permission audit across discovered workflows.”””

        for workflow_file in self.discover_workflows():
            self.validate_workflow(workflow_file)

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
                    line=finding.line,
                )
                for finding in self.findings
            ]

        return not any(
            finding.severity == “error”
            for finding in self.findings
        )

    def report(self, json_output: bool = False) -> None:
        “””Print a human-readable or JSON audit report.”””

        errors = sum(
            finding.severity == “error”
            for finding in self.findings
        )
        warnings = sum(
            finding.severity == “warning”
            for finding in self.findings
        )

        if json_output:
            print(
                json.dumps(
                    {
                        “project”: PROJECT_NAME,
                        “checked_workflows”: self.checked_workflows,
                        “errors”: errors,
                        “warnings”: warnings,
                        “passed”: errors == 0,
                        “findings”: [
                            finding.to_dict()
                            for finding in self.findings
                        ],
                    },
                    indent=2,
                    ensure_ascii=False,
                )
            )
            return

        print()
        print(f”{PROJECT_NAME} GitHub Actions Permission Audit”)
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

            print(f”\n[{finding.severity.upper()}] {finding.code}”)
            print(f”  File: {location}”)
            print(f”  {finding.message}”)

        print(“\n” + “-“ * 56)
        print(“RESULT: FAILED” if errors else “RESULT: PASSED”)


def parse_arguments() -> argparse.Namespace:
    “””Parse command-line arguments.”””

    parser = argparse.ArgumentParser(
        description=(
            “Audit GitHub Actions workflow permissions “
            “for the MedOrbits repository.”
        )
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
    “””Program entrypoint.”””

    args = parse_arguments()

    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format=“%(levelname)s: %(message)s”,
    )

    root = args.root.expanduser().resolve()

    if not root.is_dir():
        print(
            f”ERROR: Repository root does not exist: {root}”,
            file=sys.stderr,
        )
        return 2

    validator = PermissionValidator(
        root=root,
        strict=args.strict,
    )

    try:
        passed = validator.run()
        validator.report(json_output=args.json)

    except KeyboardInterrupt:
        print(
            “\nPermission validation interrupted.”,
            file=sys.stderr,
        )
        return 2

    except Exception:
        LOGGER.exception(
            “Unexpected permission validation failure.”
        )
        return 2

    return 0 if passed else 1


if __name__ == “__main__”:
    raise SystemExit(main())
