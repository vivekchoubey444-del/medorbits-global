#!/usr/bin/env python3
# MedOrbits GitHub Actions Workflow Validator
# ===========================================
#
# File: tools/validate_workflows.py
# Version: 3.1.0
#
# Requirements:
#     Python >= 3.10
#     PyYAML
#
# Install:
#     python -m pip install PyYAML
#
# Run:
#     python tools/validate_workflows.py
#     python tools/validate_workflows.py —strict
#     python tools/validate_workflows.py .github/workflows/ci.yml
#     python tools/validate_workflows.py .github/workflows/
#     python tools/validate_workflows.py —max-files 5000
#
# Exit codes:
#     0 = Validation passed
#     1 = Workflow validation failed
#     2 = Configuration or incomplete scan
#
# Safety:
#     - Read-only.
#     - Does not install dependencies.
#     - Does not execute workflows or application code.
#     - Does not follow symbolic links during discovery.
#     - Rejects paths outside repository/workflow boundaries.
#     - Limits file size and discovery count.
#     - Does not access remote URLs.

from __future__ import annotations

import argparse
import os
import re
import stat
import sys

from pathlib import Path
from typing import Any

try:
    import yaml
    from yaml.constructor import ConstructorError
    from yaml.nodes import MappingNode
    from yaml.resolver import BaseResolver

except ImportError:
    print(
        “ERROR: PyYAML is not installed.\n”
        “Install it with: python -m pip install PyYAML”,
        file=sys.stderr,
    )
    raise SystemExit(2)


# ============================================================
# CONFIGURATION
# ============================================================

VERSION = “3.1.0”

SCRIPT_PATH = Path(__file__).absolute()
ROOT = Path(os.path.abspath(SCRIPT_PATH.parent.parent))
WORKFLOWS_DIR = ROOT / “.github” / “workflows”

MAX_FILE_SIZE = 5 * 1024 * 1024
DEFAULT_MAX_FILES = 20000
READ_CHUNK_SIZE = 65536

WORKFLOW_SUFFIXES = {
    “.yml”,
    “.yaml”,
}

IGNORED_DIRS = {
    “.git”,
    “.hg”,
    “.svn”,
    “node_modules”,
    “.venv”,
    “venv”,
    “vendor”,
    “__pycache__”,
    “dist”,
    “build”,
    “coverage”,
    “.next”,
    “.nuxt”,
    “.cache”,
    “.turbo”,
}

ALLOWED_PERMISSIONS = {
    “actions”,
    “attestations”,
    “checks”,
    “contents”,
    “deployments”,
    “discussions”,
    “id-token”,
    “issues”,
    “packages”,
    “pages”,
    “pull-requests”,
    “repository-projects”,
    “security-events”,
    “statuses”,
}

ERRORS: list[str] = []
WARNINGS: list[str] = []


# ============================================================
# YAML LOADER
# ============================================================

class UniqueKeySafeLoader(yaml.SafeLoader):
    “””
    Safe YAML loader.

    Uses YAML 1.2-style boolean handling for true/false so that
    GitHub Actions’ top-level “on” key remains a string.

    Rejects duplicate explicitly declared mapping keys.
    Supports YAML merge keys.
    “””


# Copy resolver data to avoid modifying PyYAML global state.
UniqueKeySafeLoader.yaml_implicit_resolvers = {
    key: [
        (tag, regex)
        for tag, regex in resolvers
        if tag != “tag:yaml.org,2002:bool”
    ]
    for key, resolvers in yaml.SafeLoader.yaml_implicit_resolvers.items()
}

UniqueKeySafeLoader.add_implicit_resolver(
    “tag:yaml.org,2002:bool”,
    re.compile(r”^(?:true|false)$”, re.IGNORECASE),
    list(“tTfF”),
)


def construct_unique_mapping(
    loader: UniqueKeySafeLoader,
    node: MappingNode,
    deep: bool = False,
) -> dict[Any, Any]:
    “””Reject duplicate explicitly declared mapping keys.”””

    if not isinstance(node, MappingNode):
        raise ConstructorError(
            None,
            None,
            “Expected a YAML mapping node”,
            node.start_mark,
        )

    explicit_keys: set[Any] = set()

    for key_node, _value_node in node.value:
        if key_node.tag == “tag:yaml.org,2002:merge”:
            continue

        key = loader.construct_object(
            key_node,
            deep=deep,
        )

        try:
            if key in explicit_keys:
                raise ConstructorError(
                    “while constructing a mapping”,
                    node.start_mark,
                    f”duplicate key {key!r}”,
                    key_node.start_mark,
                )

            explicit_keys.add(key)

        except TypeError as exc:
            raise ConstructorError(
                “while constructing a mapping”,
                node.start_mark,
                “unhashable mapping key”,
                key_node.start_mark,
            ) from exc

    loader.flatten_mapping(node)

    try:
        return yaml.SafeLoader.construct_mapping(
            loader,
            node,
            deep=deep,
        )

    except TypeError as exc:
        raise ConstructorError(
            “while constructing a mapping”,
            node.start_mark,
            “unhashable mapping key”,
            node.start_mark,
        ) from exc


UniqueKeySafeLoader.add_constructor(
    BaseResolver.DEFAULT_MAPPING_TAG,
    construct_unique_mapping,
)


# ============================================================
# REPORTING
# ============================================================

def display_path(path: Path) -> str:
    “””Return a repository-relative path when possible.”””

    try:
        return path.relative_to(ROOT).as_posix()

    except ValueError:
        return path.as_posix()


def add_error(
    path: Path,
    message: str,
) -> None:
    ERRORS.append(
        f”{display_path(path)}: {message}”
    )


def add_warning(
    path: Path,
    message: str,
) -> None:
    WARNINGS.append(
        f”{display_path(path)}: {message}”
    )


# ============================================================
# PATH SECURITY
# ============================================================

def lexical_absolute(path: Path) -> Path:
    “””Make a path absolute without resolving symbolic links.”””

    if not path.is_absolute():
        path = ROOT / path

    return Path(
        os.path.abspath(
            os.fspath(path)
        )
    )


def is_inside(
    path: Path,
    boundary: Path,
) -> bool:
    “””Check lexical path containment.”””

    try:
        path.relative_to(boundary)
        return True

    except ValueError:
        return False


def has_symlink_component(path: Path) -> bool:
    “””Check every existing path component for symbolic links.”””

    path = lexical_absolute(path)
    current = Path(path.anchor)

    for component in path.parts[1:]:
        current = current / component

        try:
            mode = current.lstat().st_mode

        except FileNotFoundError:
            return False

        except OSError:
            return True

        if stat.S_ISLNK(mode):
            return True

    return False


def contains_symlink(
    path: Path,
    boundary: Path,
) -> bool:
    “””Reject symbolic links in path components below a boundary.”””

    path = lexical_absolute(path)
    boundary = lexical_absolute(boundary)

    if not is_inside(path, boundary):
        return True

    if has_symlink_component(boundary):
        return True

    current = boundary

    try:
        relative = path.relative_to(boundary)

        for part in relative.parts:
            current = current / part

            try:
                mode = current.lstat().st_mode

            except FileNotFoundError:
                return False

            if stat.S_ISLNK(mode):
                return True

    except (OSError, ValueError):
        return True

    return False


def safe_repository_path(path: Path) -> Path:
    “””Validate a path under the repository root.”””

    candidate = lexical_absolute(path)
    root = lexical_absolute(ROOT)

    if not is_inside(candidate, root):
        raise ValueError(
            f”Path escapes repository root: {path}”
        )

    if has_symlink_component(root):
        raise ValueError(
            “Repository root contains a symbolic-link component.”
        )

    if contains_symlink(candidate, root):
        raise ValueError(
            f”Symbolic-link path rejected: {path}”
        )

    return candidate


def safe_workflow_path(path: Path) -> Path:
    “””Validate a path under .github/workflows.”””

    candidate = safe_repository_path(path)
    workflows = safe_repository_path(WORKFLOWS_DIR)

    if not is_inside(candidate, workflows):
        raise ValueError(
            f”Workflow path must be inside .github/workflows: {path}”
        )

    return candidate


# ============================================================
# SAFE FILE READING
# ============================================================

def read_regular_file(path: Path) -> bytes:
    “””Read a bounded regular file without following its final symlink.”””

    safe_path = safe_repository_path(path)

    flags = os.O_RDONLY
    flags |= getattr(os, “O_BINARY”, 0)
    flags |= getattr(os, “O_NOFOLLOW”, 0)

    descriptor: int | None = None

    try:
        descriptor = os.open(
            safe_path,
            flags,
        )

        file_stat = os.fstat(descriptor)

        if not stat.S_ISREG(file_stat.st_mode):
            raise ValueError(
                “Workflow must be a regular file.”
            )

        if file_stat.st_size > MAX_FILE_SIZE:
            raise ValueError(
                f”File exceeds {MAX_FILE_SIZE // (1024 * 1024)} MB limit.”
            )

        chunks: list[bytes] = []
        total = 0

        while True:
            remaining = MAX_FILE_SIZE + 1 - total

            if remaining <= 0:
                raise ValueError(
                    “File exceeds configured size limit.”
                )

            chunk = os.read(
                descriptor,
                min(READ_CHUNK_SIZE, remaining),
            )

            if not chunk:
                break

            chunks.append(chunk)
            total += len(chunk)

            if total > MAX_FILE_SIZE:
                raise ValueError(
                    “File exceeds configured size limit.”
                )

        return b””.join(chunks)

    except OSError as exc:
        raise ValueError(
            f”Cannot safely read file: {exc}”
        ) from exc

    finally:
        if descriptor is not None:
            os.close(descriptor)


# ============================================================
# DISCOVERY
# ============================================================

def discover_workflows(
    directory: Path,
    max_files: int,
) -> tuple[list[Path], bool]:
    “””
    Find workflow YAML files without following symbolic links.

    Returns:
        (files, truncated)
    “””

    directory = safe_workflow_path(directory)

    if not directory.is_dir():
        raise FileNotFoundError(
            f”Workflow directory does not exist: {directory}”
        )

    results: list[Path] = []
    pending = [directory]
    truncated = False

    while pending:
        current = pending.pop()

        # Recheck directory before scanning it.
        current = safe_workflow_path(current)

        try:
            with os.scandir(current) as iterator:
                entries = sorted(
                    iterator,
                    key=lambda entry: entry.name.lower(),
                )

        except OSError as exc:
            raise ValueError(
                f”Cannot read directory {current}: {exc}”
            ) from exc

        for entry in entries:
            entry_path = Path(entry.path)

            try:
                if entry.is_symlink():
                    add_warning(
                        entry_path,
                        “symbolic link skipped”,
                    )
                    continue

                if entry.is_dir(follow_symlinks=False):
                    if entry.name not in IGNORED_DIRS:
                        pending.append(entry_path)

                    continue

                if (
                    entry.is_file(follow_symlinks=False)
                    and entry_path.suffix.lower() in WORKFLOW_SUFFIXES
                ):
                    if len(results) >= max_files:
                        truncated = True
                        return sorted(results), truncated

                    results.append(entry_path)

            except OSError as exc:
                add_error(
                    entry_path,
                    f”cannot inspect entry: {exc}”,
                )

    return sorted(results), truncated


def resolve_targets(
    targets: list[str],
    max_files: int,
) -> tuple[list[Path], bool]:
    “””Resolve explicitly requested workflow files or directories.”””

    if not targets:
        return discover_workflows(
            WORKFLOWS_DIR,
            max_files,
        )

    files: set[Path] = set()
    truncated = False

    for target_text in targets:
        candidate = Path(target_text)

        if not candidate.is_absolute():
            candidate = ROOT / candidate

        candidate = safe_workflow_path(candidate)

        if not candidate.exists():
            raise FileNotFoundError(
                f”Target does not exist: {target_text}”
            )

        if candidate.is_file():
            if candidate.suffix.lower() not in WORKFLOW_SUFFIXES:
                raise ValueError(
                    f”Unsupported workflow extension: {target_text}”
                )

            files.add(candidate)

        elif candidate.is_dir():
            remaining = max_files - len(files)

            if remaining <= 0:
                truncated = True
                break

            discovered, was_truncated = discover_workflows(
                candidate,
                remaining,
            )

            files.update(discovered)

            if was_truncated:
                truncated = True
                break

        else:
            raise ValueError(
                f”Unsupported target type: {target_text}”
            )

        if len(files) > max_files:
            truncated = True
            break

    ordered = sorted(files)

    if len(ordered) > max_files:
        ordered = ordered[:max_files]
        truncated = True

    return ordered, truncated


# ============================================================
# YAML LOADING
# ============================================================

def load_yaml(path: Path) -> Any:
    “””Load exactly one YAML document using the safe loader.”””

    raw = read_regular_file(path)

    try:
        content = raw.decode(“utf-8-sig”)

    except UnicodeDecodeError as exc:
        raise ValueError(
            f”Workflow is not valid UTF-8: {exc}”
        ) from exc

    documents = list(
        yaml.load_all(
            content,
            Loader=UniqueKeySafeLoader,
        )
    )

    if len(documents) != 1:
        raise ValueError(
            f”Expected exactly one YAML document, found {len(documents)}”
        )

    return documents[0]


# ============================================================
# GENERAL VALIDATION
# ============================================================

def validate_non_empty_string(
    path: Path,
    value: Any,
    label: str,
) -> None:
    if not isinstance(value, str) or not value.strip():
        add_error(
            path,
            f”{label} must be a non-empty string”,
        )


def validate_permissions(
    path: Path,
    value: Any,
    label: str,
) -> None:
    “””Validate GitHub Actions permission configuration.”””

    if isinstance(value, str):
        if value not in {“read-all”, “write-all”}:
            add_error(
                path,
                f”{label} must be read-all, write-all, or a mapping”,
            )

        elif value == “write-all”:
            add_warning(
                path,
                f”{label} grants broad write permissions; review necessity”,
            )

        return

    if not isinstance(value, dict):
        add_error(
            path,
            f”{label} must be a mapping or supported string”,
        )
        return

    for permission, access in value.items():
        if not isinstance(permission, str):
            add_error(
                path,
                f”{label} contains a non-string permission name”,
            )
            continue

        if permission not in ALLOWED_PERMISSIONS:
            add_error(
                path,
                f”{label} contains unknown permission: {permission}”,
            )
            continue

        if (
            not isinstance(access, str)
            or access not in {“read”, “write”, “none”}
        ):
            add_error(
                path,
                f”{label}.{permission} must be read, write, or none”,
            )


def validate_concurrency(
    path: Path,
    value: Any,
    label: str,
) -> None:
    if isinstance(value, str):
        validate_non_empty_string(
            path,
            value,
            label,
        )
        return

    if not isinstance(value, dict):
        add_error(
            path,
            f”{label} must be a string or mapping”,
        )
        return

    if “group” not in value:
        add_error(
            path,
            f”{label} requires a group”,
        )

    else:
        validate_non_empty_string(
            path,
            value[“group”],
            f”{label}.group”,
        )

    if “cancel-in-progress” in value:
        cancel = value[“cancel-in-progress”]

        if not isinstance(cancel, (bool, str)):
            add_error(
                path,
                f”{label}.cancel-in-progress must be a boolean or expression”,
            )


def validate_needs(
    path: Path,
    job_id: str,
    job: dict[Any, Any],
    job_ids: set[str],
) -> None:
    needs = job.get(“needs”)

    if needs is None:
        return

    if isinstance(needs, str):
        dependencies = [needs]

    elif isinstance(needs, list):
        dependencies = needs

    else:
        add_error(
            path,
            f”job ‘{job_id}’ needs must be a string or list”,
        )
        return

    for dependency in dependencies:
        if (
            not isinstance(dependency, str)
            or not dependency.strip()
        ):
            add_error(
                path,
                f”job ‘{job_id}’ has an invalid dependency identifier”,
            )

        elif dependency not in job_ids:
            add_error(
                path,
                f”job ‘{job_id}’ references unknown dependency ‘{dependency}’”,
            )


# ============================================================
# LOCAL ACTION VALIDATION
# ============================================================

def validate_local_action(
    path: Path,
    uses: str,
    prefix: str,
) -> None:
    “””Check a local action anywhere inside the repository.”””

    try:
        candidate = safe_repository_path(
            ROOT / uses[2:]
        )

    except ValueError as exc:
        add_error(
            path,
            f”{prefix} local action path rejected: {exc}”,
        )
        return

    try:
        if not candidate.is_dir():
            add_error(
                path,
                f”{prefix} local action directory does not exist: {uses}”,
            )
            return

        action_files = (
            candidate / “action.yml”,
            candidate / “action.yaml”,
            candidate / “Dockerfile”,
        )

        valid_entrypoint = False

        for item in action_files:
            try:
                safe_repository_path(item)

                if item.is_file():
                    valid_entrypoint = True
                    break

            except (OSError, ValueError):
                continue

        if not valid_entrypoint:
            add_error(
                path,
                f”{prefix} local action has no action.yml, action.yaml, or Dockerfile: {uses}”,
            )

    except OSError as exc:
        add_error(
            path,
            f”{prefix} cannot inspect local action {uses}: {exc}”,
        )


def validate_local_reusable_workflow(
    path: Path,
    uses: str,
    prefix: str,
) -> None:
    “””Check local reusable workflow path and YAML extension.”””

    try:
        candidate = safe_workflow_path(
            ROOT / uses[2:]
        )

    except ValueError as exc:
        add_error(
            path,
            f”{prefix} local reusable workflow path rejected: {exc}”,
        )
        return

    if candidate.suffix.lower() not in WORKFLOW_SUFFIXES:
        add_error(
            path,
            f”{prefix} local reusable workflow must end in .yml or .yaml”,
        )
        return

    try:
        if not candidate.is_file():
            add_error(
                path,
                f”{prefix} local reusable workflow does not exist: {uses}”,
            )

    except OSError as exc:
        add_error(
            path,
            f”{prefix} cannot inspect reusable workflow {uses}: {exc}”,
        )


# ============================================================
# STEP VALIDATION
# ============================================================

def validate_step(
    path: Path,
    job_id: str,
    index: int,
    step: Any,
) -> None:
    prefix = f”job ‘{job_id}’, step {index}”

    if not isinstance(step, dict):
        add_error(
            path,
            f”{prefix} must be a mapping”,
        )
        return

    has_uses = “uses” in step
    has_run = “run” in step

    if has_uses == has_run:
        add_error(
            path,
            f”{prefix} must specify exactly one of ‘uses’ or ‘run’”,
        )
        return

    if has_uses:
        uses = step[“uses”]

        validate_non_empty_string(
            path,
            uses,
            f”{prefix} uses”,
        )

        if isinstance(uses, str) and uses.strip():
            if uses.startswith(“./“):
                validate_local_action(
                    path,
                    uses,
                    prefix,
                )

            elif “@“ not in uses:
                add_warning(
                    path,
                    f”{prefix} action reference has no explicit version: {uses}”,
                )

            elif uses.count(“@“) > 1:
                add_warning(
                    path,
                    f”{prefix} action reference contains multiple @ characters: {uses}”,
                )

            elif not uses.rsplit(“@“, 1)[1].strip():
                add_error(
                    path,
                    f”{prefix} action reference has an empty version”,
                )

    if has_run:
        validate_non_empty_string(
            path,
            step[“run”],
            f”{prefix} run”,
        )

    if “name” in step and not isinstance(step[“name”], str):
        add_error(
            path,
            f”{prefix} name must be a string”,
        )

    for field in (“env”, “with”):
        if field in step and not isinstance(step[field], dict):
            add_error(
                path,
                f”{prefix} {field} must be a mapping”,
            )

    if “timeout-minutes” in step:
        timeout = step[“timeout-minutes”]

        if (
            isinstance(timeout, bool)
            or not isinstance(timeout, (int, float))
            or timeout <= 0
        ):
            add_error(
                path,
                f”{prefix} timeout-minutes must be a positive number”,
            )

    if “continue-on-error” in step and not isinstance(
        step[“continue-on-error”],
        (bool, str),
    ):
        add_error(
            path,
            f”{prefix} continue-on-error must be a boolean or expression”,
        )

    if “if” in step and not isinstance(step[“if”], str):
        add_error(
            path,
            f”{prefix} if condition must be a string”,
        )


# ============================================================
# JOB VALIDATION
# ============================================================

def validate_job(
    path: Path,
    job_id: Any,
    job: Any,
    job_ids: set[str],
) -> None:
    prefix = f”job ‘{job_id}’”

    if not isinstance(job_id, str) or not job_id.strip():
        add_error(
            path,
            “job identifiers must be non-empty strings”,
        )
        return

    if not isinstance(job, dict):
        add_error(
            path,
            f”{prefix} must be a mapping”,
        )
        return

    validate_needs(
        path,
        job_id,
        job,
        job_ids,
    )

    if “permissions” in job:
        validate_permissions(
            path,
            job[“permissions”],
            f”{prefix} permissions”,
        )

    if “concurrency” in job:
        validate_concurrency(
            path,
            job[“concurrency”],
            f”{prefix} concurrency”,
        )

    if “if” in job and not isinstance(job[“if”], str):
        add_error(
            path,
            f”{prefix} if condition must be a string”,
        )

    if “uses” in job:
        uses = job[“uses”]

        validate_non_empty_string(
            path,
            uses,
            f”{prefix} reusable workflow uses”,
        )

        if isinstance(uses, str) and uses.strip():
            if uses.startswith(“./“):
                validate_local_reusable_workflow(
                    path,
                    uses,
                    prefix,
                )

            elif “@“ not in uses:
                add_error(
                    path,
                    f”{prefix} reusable workflow must include a ref after @“,
                )

            elif not uses.rsplit(“@“, 1)[1].strip():
                add_error(
                    path,
                    f”{prefix} reusable workflow has an empty ref”,
                )

        for forbidden in (
            “steps”,
            “runs-on”,
            “environment”,
            “container”,
            “services”,
        ):
            if forbidden in job:
                add_error(
                    path,
                    f”{prefix} reusable workflow cannot define ‘{forbidden}’”,
                )

        if “with” in job and not isinstance(job[“with”], dict):
            add_error(
                path,
                f”{prefix} with must be a mapping”,
            )

        if “secrets” in job and not (
            isinstance(job[“secrets”], dict)
            or job[“secrets”] == “inherit”
        ):
            add_error(
                path,
                f”{prefix} secrets must be a mapping or ‘inherit’”,
            )

        return

    runs_on = job.get(“runs-on”)

    valid_runs_on = (
        isinstance(runs_on, str)
        and bool(runs_on.strip())
    ) or (
        isinstance(runs_on, list)
        and bool(runs_on)
        and all(
            isinstance(item, str) and item.strip()
            for item in runs_on
        )
    )

    if not valid_runs_on:
        add_error(
            path,
            f”{prefix} is missing a valid runs-on value”,
        )

    steps = job.get(“steps”)

    if not isinstance(steps, list):
        add_error(
            path,
            f”{prefix} steps must be a list”,
        )
        return

    if not steps:
        add_warning(
            path,
            f”{prefix} has an empty steps list”,
        )

    for index, step in enumerate(steps, start=1):
        validate_step(
            path,
            job_id,
            index,
            step,
        )


# ============================================================
# WORKFLOW VALIDATION
# ============================================================

def validate_triggers(
    path: Path,
    triggers: Any,
) -> None:
    if isinstance(triggers, str):
        validate_non_empty_string(
            path,
            triggers,
            “’on’ trigger”,
        )
        return

    if isinstance(triggers, list):
        if not triggers:
            add_error(
                path,
                “’on’ trigger list must not be empty”,
            )
            return

        for trigger in triggers:
            validate_non_empty_string(
                path,
                trigger,
                “’on’ trigger entry”,
            )

        return

    if isinstance(triggers, dict):
        if not triggers:
            add_error(
                path,
                “’on’ trigger mapping must not be empty”,
            )

        for trigger, configuration in triggers.items():
            if not isinstance(trigger, str) or not trigger.strip():
                add_error(
                    path,
                    “’on’ trigger names must be non-empty strings”,
                )
                continue

            if configuration is not None and not isinstance(
                configuration,
                (dict, list),
            ):
                add_error(
                    path,
                    f”trigger ‘{trigger}’ configuration must be a mapping, list, or null”,
                )

        return

    add_error(
        path,
        “’on’ must be a string, list, or mapping”,
    )


def validate_workflow(
    path: Path,
    strict: bool = False,
) -> None:
    print(
        f”[CHECK] {display_path(path)}”
    )

    try:
        data = load_yaml(path)

    except (
        OSError,
        UnicodeError,
        yaml.YAMLError,
        ValueError,
        RecursionError,
    ) as exc:
        add_error(
            path,
            f”invalid YAML or file structure: {exc}”,
        )
        return

    if not isinstance(data, dict):
        add_error(
            path,
            “workflow must be a YAML mapping”,
        )
        return

    if “name” in data:
        validate_non_empty_string(
            path,
            data[“name”],
            “workflow name”,
        )

    else:
        add_warning(
            path,
            “workflow has no name”,
        )

    if “on” not in data:
        add_error(
            path,
            “missing ‘on’ trigger configuration”,
        )

    else:
        validate_triggers(
            path,
            data[“on”],
        )

    jobs = data.get(“jobs”)

    if not isinstance(jobs, dict) or not jobs:
        add_error(
            path,
            “missing or empty jobs mapping”,
        )
        return

    job_ids = {
        job_id
        for job_id in jobs
        if isinstance(job_id, str)
    }

    for job_id, job in jobs.items():
        validate_job(
            path,
            job_id,
            job,
            job_ids,
        )

    if “permissions” in data:
        validate_permissions(
            path,
            data[“permissions”],
            “workflow permissions”,
        )

    if “concurrency” in data:
        validate_concurrency(
            path,
            data[“concurrency”],
            “workflow concurrency”,
        )

    if “defaults” in data and not isinstance(data[“defaults”], dict):
        add_error(
            path,
            “workflow defaults must be a mapping”,
        )

    if “env” in data and not isinstance(data[“env”], dict):
        add_error(
            path,
            “workflow env must be a mapping”,
        )

    if strict:
        strict_phrases = (
            “grants broad write permissions”,
            “has no explicit version”,
            “has an empty steps list”,
        )

        matching = [
            warning
            for warning in WARNINGS
            if warning.startswith(f”{display_path(path)}:”)
            and any(
                phrase in warning
                for phrase in strict_phrases
            )
        ]

        for warning in matching:
            ERRORS.append(
                warning.replace(
                    “: “,
                    “: strict mode: “,
                    1,
                )
            )


# ============================================================
# COMMAND LINE
# ============================================================

def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=“Validate MedOrbits GitHub Actions workflows.”
    )

    parser.add_argument(
        “targets”,
        nargs=“*”,
        help=“Workflow files or directories under .github/workflows.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Treat selected security and quality warnings as failures.”,
    )

    parser.add_argument(
        “—max-files”,
        type=int,
        default=DEFAULT_MAX_FILES,
        help=(
            “Maximum number of workflows to scan “
            f”(default: {DEFAULT_MAX_FILES}).”
        ),
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits Workflow Validator {VERSION}”,
    )

    return parser


# ============================================================
# MAIN
# ============================================================

def main() -> int:
    parser = build_parser()
    args = parser.parse_args()

    if args.max_files < 1:
        parser.error(
            “—max-files must be a positive integer”
        )

    try:
        root = safe_repository_path(ROOT)
        workflows_dir = safe_workflow_path(WORKFLOWS_DIR)

        if not root.is_dir():
            raise FileNotFoundError(
                f”Repository root unavailable: {root}”
            )

        if not workflows_dir.is_dir():
            raise FileNotFoundError(
                f”Workflow directory not found: {workflows_dir}”
            )

        workflow_files, truncated = resolve_targets(
            args.targets,
            args.max_files,
        )

    except (OSError, ValueError) as exc:
        print(
            f”ERROR: {exc}”,
            file=sys.stderr,
        )
        return 2

    if not workflow_files:
        print(
            “ERROR: No workflow YAML files found.”,
            file=sys.stderr,
        )
        return 1

    print(“=“ * 68)
    print(“MedOrbits GitHub Actions Workflow Validation”)
    print(“=“ * 68)
    print(f”Repository: {root}”)
    print(f”Version:    {VERSION}”)
    print(f”Strict:     {‘ON’ if args.strict else ‘OFF’}”)
    print(f”Files:      {len(workflow_files)}”)
    print(“=“ * 68)

    for workflow in workflow_files:
        validate_workflow(
            workflow,
            strict=args.strict,
        )

    if truncated:
        ERRORS.append(
            f”Scan incomplete: maximum file limit reached ({args.max_files}).”
        )

    print(“\n” + “=“ * 68)
    print(“MedOrbits Workflow Validation Summary”)
    print(“=“ * 68)
    print(f”Files checked: {len(workflow_files)}”)
    print(f”Errors:        {len(ERRORS)}”)
    print(f”Warnings:      {len(WARNINGS)}”)
    print(“=“ * 68)

    for warning in WARNINGS:
        print(f”[WARNING] {warning}”)

    for error in ERRORS:
        print(f”[ERROR] {error}”)

    if ERRORS:
        print(“\nRESULT: FAILED”)
        return 1

    print(“\nRESULT: YAML and basic workflow structure passed.”)
    print(
        “NOTE: This does not validate GitHub expressions, remote action “
        “inputs, runner behavior, or actual workflow execution.”
    )
    print(
        “RECOMMENDED: Run actionlint and review workflow permissions.”
    )

    return 0


if __name__ == “__main__”:
    raise SystemExit(main())
