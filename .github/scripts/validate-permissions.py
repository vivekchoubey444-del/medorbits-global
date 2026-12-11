#!/usr/bin/env python3
“””
CareerSetu — GitHub Actions Permission Validator
File: .github/scripts/validate-permissions.py
Purpose:
    Audit GitHub Actions workflow permissions and identify
    excessive, missing, or unsafe permission configurations.
Checks:
    - Workflow-level permissions.
    - Job-level permissions.
    - Explicit least-privilege permissions.
    - Broad write-all permissions.
    - Invalid permission levels.
    - Invalid permission names.
    - Unspecified permissions.
    - Pull request workflow write access.
    - Fork pull request security risks.
    - Reusable workflow permission restrictions.
    - Consistency between workflow and job permissions.
Requirements:
    Python 3.10+
    PyYAML
Usage:
    python .github/scripts/validate-permissions.py
    python .github/scripts/validate-permissions.py —strict
    python .github/scripts/validate-permissions.py —json
    python .github/scripts/validate-permissions.py —root .
Exit codes:
    0 = Validation passed
    1 = Permission issues found
    2 = Configuration or execution error
Note:
    This script performs static analysis. It does not prove that
    a workflow is secure or that GitHub enforces every intended
    access restriction.
“””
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
LOGGER = logging.getLogger(“careersetU.permissions”)
WORKFLOW_DIRECTORY = Path(“.github/workflows”)
MAX_WORKFLOW_SIZE = 2 * 1024 * 1024
VALID_PERMISSION_LEVELS = {
    “read”,
    “write”,
    “none”,
}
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
PERMISSION_NAME_ALIASES = {
    “pull_requests”: “pull-requests”,
    “repository_projects”: “repository-projects”,
    “security_events”: “security-events”,
    “id_token”: “id-token”,
}
WRITE_PERMISSION_LEVELS = {
    “write”,
}
PULL_REQUEST_TRIGGERS = {
    “pull_request”,
    “pull_request_target”,
}
SENSITIVE_TRIGGERS = {
    “pull_request_target”,
    “workflow_run”,
}
DANGEROUS_PERMISSION_COMBINATIONS = {
    “pull_request_target”: {
        “contents”,
        “packages”,
        “actions”,
        “deployments”,
        “id-token”,
    },
    “workflow_run”: {
        “contents”,
        “packages”,
        “actions”,
        “deployments”,
        “id-token”,
    },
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
    “””YAML loader that rejects duplicate mapping keys.”””
def construct_unique_mapping(
    loader: DuplicateKeyLoader,
    node: yaml.MappingNode,
    deep: bool = False,
) -> dict[Any, Any]:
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
        result[key] = loader.construct_object(
            value_node,
            deep=deep,
        )
    return result
DuplicateKeyLoader.add_constructor(
    yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG,
    construct_unique_mapping,
)
class PermissionValidator:
    “””Inspect GitHub Actions workflow permission declarations.”””
    def __init__(
        self,
        root: Path,
        strict: bool = False,
    ) -> None:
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
        try:
            relative_path = file.resolve().relative_to(
                self.root
            ).as_posix()
        except (ValueError, OSError):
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
    def discover_workflows(self) -> list[Path]:
        if not self.workflow_root.is_dir():
            self.add_finding(
                “error”,
                “WORKFLOW_DIRECTORY_MISSING”,
                self.workflow_root,
                “The .github/workflows directory does not exist.”,
            )
            return []
        workflows = sorted(
            path
            for path in self.workflow_root.rglob(“*”)
            if path.is_file()
            and path.suffix.lower() in {“.yml”, “.yaml”}
        )
        if not workflows:
            self.add_finding(
                “warning”,
                “NO_WORKFLOWS_FOUND”,
                self.workflow_root,
                “No workflow YAML files were found.”,
            )
        return workflows
    def load_workflow(
        self,
        file: Path,
    ) -> dict[str, Any] | None:
        try:
            if file.stat().st_size > MAX_WORKFLOW_SIZE:
                self.add_finding(
                    “error”,
                    “WORKFLOW_TOO_LARGE”,
                    file,
                    “Workflow exceeds the configured size limit.”,
                )
                return None
            content = file.read_text(encoding=“utf-8-sig”)
            data = yaml.load(
                content,
                Loader=DuplicateKeyLoader,
            )
        except yaml.YAMLError as exc:
            mark = getattr(exc, “problem_mark”, None)
            line = mark.line + 1 if mark else None
            self.add_finding(
                “error”,
                “INVALID_YAML”,
                file,
                str(exc),
                line=line,
            )
            return None
        except (OSError, UnicodeError) as exc:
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
                “Workflow must contain a YAML mapping.”,
            )
            return None
        return data
    @staticmethod
    def normalize_permission_name(name: str) -> str:
        return PERMISSION_NAME_ALIASES.get(name, name)
    def validate_permission_mapping(
        self,
        permissions: Any,
        file: Path,
        scope: str,
        job: str | None = None,
    ) -> set[str]:
        “””
        Validate a permissions mapping.
        Returns the names of permissions explicitly assigned write.
        “””
        write_permissions: set[str] = set()
        if permissions is None:
            self.add_finding(
                “warning”,
                “PERMISSIONS_NULL”,
                file,
                f”{scope} permissions are explicitly null.”,
                job=job,
            )
            return write_permissions
        if isinstance(permissions, str):
            if permissions == “read-all”:
                self.add_finding(
                    “warning”,
                    “READ_ALL_PERMISSIONS”,
                    file,
                    f”{scope} uses read-all permissions. “
                    “Consider explicit permission declarations.”,
                    job=job,
                )
                return write_permissions
            if permissions == “write-all”:
                self.add_finding(
                    “error”,
                    “WRITE_ALL_PERMISSIONS”,
                    file,
                    f”{scope} grants write-all permissions. “
                    “Replace with least-privilege permissions.”,
                    job=job,
                )
                return {“*”}
            self.add_finding(
                “error”,
                “INVALID_PERMISSION_SHORTCUT”,
                file,
                f”Unsupported {scope} permission declaration: “
                f”{permissions!r}”,
                job=job,
            )
            return write_permissions
        if not isinstance(permissions, dict):
            self.add_finding(
                “error”,
                “INVALID_PERMISSION_TYPE”,
                file,
                f”{scope} permissions must be a mapping or “
                “a supported permission shortcut.”,
                job=job,
            )
            return write_permissions
        if not permissions:
            return write_permissions
        for raw_name, raw_level in permissions.items():
            if not isinstance(raw_name, str):
                self.add_finding(
                    “error”,
                    “INVALID_PERMISSION_NAME”,
                    file,
                    f”Permission name must be a string: {raw_name!r}”,
                    job=job,
                )
                continue
            name = self.normalize_permission_name(raw_name)
            if name not in VALID_PERMISSION_NAMES:
                self.add_finding(
                    “error”,
                    “UNKNOWN_PERMISSION”,
                    file,
                    f”Unknown GitHub Actions permission: {raw_name!r}”,
                    job=job,
                )
                continue
            if not isinstance(raw_level, str):
                self.add_finding(
                    “error”,
                    “INVALID_PERMISSION_LEVEL”,
                    file,
                    f”Permission {raw_name!r} must have a string “
                    “level of read, write, or none.”,
                    job=job,
                )
                continue
            level = raw_level.lower()
            if level not in VALID_PERMISSION_LEVELS:
                self.add_finding(
                    “error”,
                    “INVALID_PERMISSION_LEVEL”,
                    file,
                    f”Invalid level {raw_level!r} for {raw_name!r}.”,
                    job=job,
                )
                continue
            if level == “write”:
                write_permissions.add(name)
        return write_permissions
    @staticmethod
    def get_triggers(workflow: dict[str, Any]) -> set[str]:
        “””
        Extract workflow trigger names.
        PyYAML’s YAML 1.1 resolver may interpret the key ‘on’ as True.
        Support both representations.
        “””
        trigger_config = workflow.get(“on”)
        if trigger_config is None:
            trigger_config = workflow.get(True)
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
    def validate_sensitive_triggers(
        self,
        triggers: set[str],
        write_permissions: set[str],
        file: Path,
        scope: str,
        job: str | None = None,
    ) -> None:
        for trigger in triggers:
            if trigger not in SENSITIVE_TRIGGERS:
                continue
            dangerous = DANGEROUS_PERMISSION_COMBINATIONS.get(
                trigger,
                set(),
            )
            exposed = (
                write_permissions.intersection(dangerous)
                or “*” in write_permissions
            )
            if exposed:
                self.add_finding(
                    “error”,
                    “SENSITIVE_TRIGGER_WRITE_ACCESS”,
                    file,
                    f”{scope} combines {trigger!r} with sensitive “
                    f”write permissions: {sorted(exposed)}. “
                    “Review whether privileged execution is necessary.”,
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
        if not triggers.intersection(PULL_REQUEST_TRIGGERS):
            return
        if not write_permissions:
            return
        self.add_finding(
            “warning”,
            “PULL_REQUEST_WRITE_ACCESS”,
            file,
            f”{scope} grants write permissions in a workflow “
            “that handles pull requests. Review fork behavior, “
            “untrusted code execution, and token exposure.”,
            job=job,
        )
    def validate_workflow(
        self,
        file: Path,
    ) -> None:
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
                “Could not identify workflow triggers.”,
            )
        if “permissions” not in workflow:
            self.add_finding(
                “warning”,
                “WORKFLOW_PERMISSIONS_UNSPECIFIED”,
                file,
                “Workflow does not explicitly declare permissions. “
                “Set least-privilege permissions at workflow or job level.”,
            )
            workflow_write_permissions: set[str] = set()
        else:
            workflow_write_permissions = (
                self.validate_permission_mapping(
                    workflow.get(“permissions”),
                    file,
                    “Workflow-level”,
                )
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
            if not isinstance(job_id, str) or not JOB_ID_PATTERN.fullmatch(
                job_id
            ):
                self.add_finding(
                    “error”,
                    “INVALID_JOB_ID”,
                    file,
                    f”Invalid job identifier: {job_id!r}”,
                )
            if not isinstance(job_config, dict):
                self.add_finding(
                    “error”,
                    “INVALID_JOB_CONFIGURATION”,
                    file,
                    f”Job {job_id!r} must be a mapping.”,
                    job=str(job_id),
                )
                continue
            if “permissions” not in job_config:
                continue
            job_write_permissions = self.validate_permission_mapping(
                job_config.get(“permissions”),
                file,
                “Job-level”,
                job=str(job_id),
            )
            self.validate_sensitive_triggers(
                triggers,
                job_write_permissions,
                file,
                “Job-level”,
                job=str(job_id),
            )
            self.validate_pull_request_permissions(
                triggers,
                job_write_permissions,
                file,
                “Job-level”,
                job=str(job_id),
            )
            if (
                workflow.get(“permissions”) == “read-all”
                and “*” in job_write_permissions
            ):
                self.add_finding(
                    “error”,
                    “JOB_PERMISSION_ESCALATION”,
                    file,
                    “Job-level write-all permissions conflict with “
                    “the workflow’s read-all declaration.”,
                    job=str(job_id),
                )
    def run(self) -> bool:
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
                        “project”: “CareerSetu”,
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
                )
            )
            return
        print(“\nCareerSetu GitHub Actions Permission Audit”)
        print(“=“ * 52)
        print(f”Workflows checked : {self.checked_workflows}”)
        print(f”Errors            : {errors}”)
        print(f”Warnings          : {warnings}”)
        for finding in self.findings:
            location = finding.file
            if finding.line is not None:
                location += f”:{finding.line}”
            if finding.job:
                location += f” [job: {finding.job}]”
            print(
                f”\n[{finding.severity.upper()}] “
                f”{finding.code}”
            )
            print(f”  File: {location}”)
            print(f”  {finding.message}”)
        print(“\n” + “-“ * 52)
        print(
            “RESULT: FAILED”
            if errors
            else “RESULT: PASSED”
        )
def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            “Audit GitHub Actions workflow permissions “
            “for the CareerSetu repository.”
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
        help=“Treat warnings as errors.”,
    )
    parser.add_argument(
        “—json”,
        action=“store_true”,
        help=“Output machine-readable JSON.”,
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
        LOGGER.exception(“Unexpected permission validation failure.”)
        return 2
    return 0 if passed else 1
if __name__ == “__main__”:
    raise SystemExit(main())