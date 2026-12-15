#!/usr/bin/env python3
“””
MedOrbits Local Agent
File: /local-agent/agent.py
Version: 2.0.0

Purpose:
    Validate MedOrbits project configuration, load the local-agent workflow,
    inspect the repository, execute an explicit automation plan, generate
    missing pages and modules, and perform explicitly authorized deletions.

Runtime:
    Python >= 3.12

Dependency:
    PyYAML >= 6.0

Commands:
    python local-agent/agent.py start
    python local-agent/agent.py start —apply
    python local-agent/agent.py start —apply —force
    python local-agent/agent.py start —apply —allow-delete
    python local-agent/agent.py plan
    python local-agent/agent.py validate
    python local-agent/agent.py inventory
    python local-agent/agent.py status

Safety:
    - Repository-relative paths only.
    - No arbitrary shell execution.
    - No network access.
    - No dependency installation.
    - No Git commit or push.
    - No deployment.
    - File generation is controlled by autobot-plan.json.
    - Existing files are skipped unless —force is supplied.
    - Replacements and deletions are backed up.
    - Deletion requires —allow-delete.
“””

from __future__ import annotations

import argparse
import ast
import datetime as dt
import json
import os
import re
import shutil
import stat
import sys
import tempfile

from pathlib import Path, PureWindowsPath
from typing import Any

try:
    import yaml
except ImportError:
    yaml = None


# =============================================================================
# CONFIGURATION
# =============================================================================

VERSION = “2.0.0”
MIN_PYTHON = (3, 12)

PACKAGE_FILE = “package.json”
PLAN_FILE = “scripts/autobot-plan.json”
WORKFLOW_FILE = “local-agent/workflows/start.yml”

REPORT_DIRECTORY = “.medorbits-local-agent/reports”
LOG_DIRECTORY = “.medorbits-local-agent/logs”
BACKUP_DIRECTORY = “.local-agent/backups”

MAX_JSON_BYTES = 5_000_000
MAX_WORKFLOW_BYTES = 2_000_000
MAX_FILES_PER_PLAN = 500
MAX_GENERATED_FILE_BYTES = 5_000_000
MAX_INVENTORY_FILES = 100_000

SKIP_DIRECTORIES = {
    “.git”,
    “.hg”,
    “.svn”,
    “.venv”,
    “venv”,
    “node_modules”,
    “vendor”,
    “__pycache__”,
    “dist”,
    “build”,
    “.next”,
    “.nuxt”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “.tox”,
    “.nox”,
    “.cache”,
    “.turbo”,
    “.local-agent”,
    “.medorbits-local-agent”,
    “coverage”,
}

SENSITIVE_NAMES = {
    “.env”,
    “.npmrc”,
    “.pypirc”,
    “.netrc”,
    “credentials.json”,
    “secrets.json”,
    “service-account.json”,
    “id_rsa”,
    “id_ed25519”,
    “id_ecdsa”,
    “known_hosts”,
}

SENSITIVE_SUFFIXES = {
    “.pem”,
    “.key”,
    “.p12”,
    “.pfx”,
    “.keystore”,
}

ALLOWED_HANDLERS = {
    “config.validate”,
    “repository.resolve_root”,
    “handlers.register”,
    “repository.inventory”,
    “workflow.validate”,
    “tasks.prepare”,
    “tasks.execute”,
    “reports.write”,
    “logs.write”,
}

PLAN_FIELDS = {
    “version”,
    “project”,
    “pages”,
    “python_modules”,
    “javascript_modules”,
    “delete_files”,
}


# =============================================================================
# EXCEPTIONS AND GENERAL UTILITIES
# =============================================================================

class AgentError(Exception):
    “””Raised when an agent operation is invalid or unsafe.”””


def timestamp() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat()


def print_error(message: str) -> None:
    print(f”ERROR: {message}”, file=sys.stderr)


def write_json_atomic(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=“.medorbits-agent-“,
        suffix=“.tmp”,
        dir=str(path.parent),
    )

    temporary = Path(temporary_name)

    try:
        with os.fdopen(descriptor, “w”, encoding=“utf-8”) as stream:
            json.dump(
                data,
                stream,
                ensure_ascii=False,
                indent=2,
            )
            stream.write(“\n”)
            stream.flush()
            os.fsync(stream.fileno())

        os.replace(temporary, path)

    except Exception:
        temporary.unlink(missing_ok=True)
        raise


def append_jsonl(path: Path, records: list[dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)

    with path.open(“a”, encoding=“utf-8”) as stream:
        for record in records:
            stream.write(
                json.dumps(record, ensure_ascii=False) + “\n”
            )


# =============================================================================
# PATH SECURITY
# =============================================================================

def safe_root(value: str | Path) -> Path:
    try:
        root = Path(value).expanduser().resolve(strict=True)
    except (OSError, RuntimeError) as exc:
        raise AgentError(
            f”Cannot resolve repository root: {exc}”
        ) from exc

    if not root.is_dir():
        raise AgentError(f”Not a repository directory: {root}”)

    return root


def validate_relative_path(relative: str) -> Path:
    if not isinstance(relative, str) or not relative.strip():
        raise AgentError(“A non-empty relative path is required.”)

    if “\x00” in relative:
        raise AgentError(“Null characters are prohibited in paths.”)

    if “\\” in relative:
        raise AgentError(
            f”Use forward slashes in repository paths: {relative}”
        )

    if relative.startswith(“/“):
        raise AgentError(
            f”Absolute paths are prohibited: {relative}”
        )

    windows_path = PureWindowsPath(relative)

    if windows_path.is_absolute() or windows_path.drive:
        raise AgentError(
            f”Drive-qualified paths are prohibited: {relative}”
        )

    parts = relative.split(“/“)

    if any(part in {“”, “.”, “..”} for part in parts):
        raise AgentError(
            f”Invalid path component: {relative}”
        )

    return Path(*parts)


def safe_target(root: Path, relative: str) -> Path:
    candidate = validate_relative_path(relative)
    resolved_root = root.resolve(strict=True)

    current = resolved_root

    for part in candidate.parts:
        current = current / part

        if current.is_symlink():
            raise AgentError(
                f”Symbolic-link path prohibited: {relative}”
            )

    output = current.resolve(strict=False)

    try:
        output.relative_to(resolved_root)
    except ValueError as exc:
        raise AgentError(
            f”Path escapes repository root: {relative}”
        ) from exc

    return output


def ensure_regular_file(path: Path) -> None:
    try:
        metadata = path.lstat()
    except OSError as exc:
        raise AgentError(
            f”Cannot inspect file {path}: {exc}”
        ) from exc

    if stat.S_ISLNK(metadata.st_mode):
        raise AgentError(
            f”Symbolic links are prohibited: {path}”
        )

    if not stat.S_ISREG(metadata.st_mode):
        raise AgentError(
            f”Not a regular file: {path}”
        )


def is_sensitive(path: Path) -> bool:
    name = path.name.lower()

    if name in SENSITIVE_NAMES:
        return True

    if name.startswith(“.env”):
        return True

    if (
        name.startswith(“service-account”)
        and name.endswith(“.json”)
    ):
        return True

    return path.suffix.lower() in SENSITIVE_SUFFIXES


def ensure_allowed_target(
    relative: str,
    category: str,
) -> None:
    path = validate_relative_path(relative)
    normalized = path.as_posix()

    allowed = {
        “page”: (
            normalized.startswith(“pages/“)
            and normalized.endswith(“.html”)
        ),
        “python”: (
            normalized.startswith(“src/modules/“)
            and normalized.endswith(“.py”)
        ),
        “javascript”: (
            normalized.startswith(“src/modules/“)
            and normalized.endswith(“.js”)
        ),
        “delete”: (
            normalized.startswith(“pages/“)
            and normalized.endswith(“.html”)
        ),
    }

    if category not in allowed or not allowed[category]:
        raise AgentError(
            f”Path is not permitted for {category}: {relative}”
        )

    if is_sensitive(path):
        raise AgentError(
            f”Sensitive paths cannot be automated: {relative}”
        )


# =============================================================================
# STRICT JSON LOADING
# =============================================================================

def reject_duplicate_json_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise AgentError(
                f”Duplicate JSON key: {key}”
            )

        result[key] = value

    return result


def reject_json_constant(value: str) -> None:
    raise AgentError(
        f”Non-standard JSON constant is prohibited: {value}”
    )


def parse_json(raw: str, source: str) -> Any:
    try:
        return json.loads(
            raw,
            object_pairs_hook=reject_duplicate_json_keys,
            parse_constant=reject_json_constant,
        )

    except (
        json.JSONDecodeError,
        RecursionError,
        AgentError,
    ) as exc:
        raise AgentError(
            f”Invalid JSON in {source}: {exc}”
        ) from exc


def load_json_file(
    root: Path,
    relative: str,
) -> Any:
    path = safe_target(root, relative)

    if not path.is_file():
        raise AgentError(
            f”Required file not found: {relative}”
        )

    ensure_regular_file(path)

    if path.stat().st_size > MAX_JSON_BYTES:
        raise AgentError(
            f”JSON file exceeds size limit: {relative}”
        )

    try:
        raw = path.read_text(encoding=“utf-8”)
    except (OSError, UnicodeError) as exc:
        raise AgentError(
            f”Cannot read {relative}: {exc}”
        ) from exc

    return parse_json(raw, relative)


# =============================================================================
# PACKAGE.JSON VALIDATION
# =============================================================================

def validate_package(root: Path) -> dict[str, Any]:
    package = load_json_file(root, PACKAGE_FILE)

    if not isinstance(package, dict):
        raise AgentError(“package.json must contain a JSON object.”)

    required = {
        “name”,
        “version”,
        “type”,
        “scripts”,
        “engines”,
    }

    missing = sorted(required - set(package))

    if missing:
        raise AgentError(
            “package.json is missing fields: “
            + “, “.join(missing)
        )

    if package[“name”] != “medorbits”:
        raise AgentError(
            “Unexpected package name. Expected ‘medorbits’.”
        )

    if not isinstance(package[“version”], str):
        raise AgentError(“Package version must be a string.”)

    if not re.fullmatch(
        r”\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?”,
        package[“version”],
    ):
        raise AgentError(
            f”Invalid package version: {package[‘version’]}”
        )

    if package[“type”] != “module”:
        raise AgentError(
            “MedOrbits package type must be ‘module’.”
        )

    if not isinstance(package[“scripts”], dict):
        raise AgentError(
            “package.json scripts must be an object.”
        )

    if not isinstance(package[“engines”], dict):
        raise AgentError(
            “package.json engines must be an object.”
        )

    return package


def inspect_package_scripts(
    root: Path,
    package: dict[str, Any],
) -> list[dict[str, str]]:
    “””
    Inspect common local script targets.

    This reports missing referenced scripts. It does not execute them.
    “””

    missing: list[dict[str, str]] = []

    script_pattern = re.compile(
        r”(?:node|python3?|vite|vitest|playwright|eslint|prettier)”
        r”\s+(?:—[A-Za-z0-9_-]+\s+)*”
        r”([A-Za-z0-9_./-]+\.(?:js|mjs|cjs|py))”
    )

    for script_name, command in package.get(“scripts”, {}).items():
        if not isinstance(command, str):
            continue

        for match in script_pattern.finditer(command):
            target = match.group(1)

            try:
                candidate = safe_target(root, target)
            except AgentError:
                continue

            if not candidate.exists():
                missing.append({
                    “script”: script_name,
                    “target”: target,
                })

    return missing


# =============================================================================
# AUTOMATION PLAN VALIDATION
# =============================================================================

def validate_string_list(
    plan: dict[str, Any],
    field: str,
    category: str,
) -> list[str]:
    values = plan.get(field, [])

    if not isinstance(values, list):
        raise AgentError(
            f”Plan field ‘{field}’ must be an array.”
        )

    if len(values) > MAX_FILES_PER_PLAN:
        raise AgentError(
            f”Plan field ‘{field}’ exceeds the file limit.”
        )

    seen: set[str] = set()

    for value in values:
        if not isinstance(value, str):
            raise AgentError(
                f”All entries in ‘{field}’ must be strings.”
            )

        ensure_allowed_target(value, category)

        key = value.casefold()

        if key in seen:
            raise AgentError(
                f”Duplicate path in ‘{field}’: {value}”
            )

        seen.add(key)

    return values


def load_plan(root: Path) -> dict[str, Any]:
    plan = load_json_file(root, PLAN_FILE)

    if not isinstance(plan, dict):
        raise AgentError(
            “autobot-plan.json must contain a JSON object.”
        )

    unknown_fields = set(plan) - PLAN_FIELDS

    if unknown_fields:
        raise AgentError(
            “Unknown automation plan fields: “
            + “, “.join(sorted(unknown_fields))
        )

    if plan.get(“project”) != “medorbits”:
        raise AgentError(
            “Automation plan project must be ‘medorbits’.”
        )

    version = plan.get(“version”, “1.0.0”)

    if not isinstance(version, str):
        raise AgentError(
            “Automation plan version must be a string.”
        )

    pages = validate_string_list(
        plan,
        “pages”,
        “page”,
    )

    python_modules = validate_string_list(
        plan,
        “python_modules”,
        “python”,
    )

    javascript_modules = validate_string_list(
        plan,
        “javascript_modules”,
        “javascript”,
    )

    delete_files = validate_string_list(
        plan,
        “delete_files”,
        “delete”,
    )

    all_paths = (
        pages
        + python_modules
        + javascript_modules
        + delete_files
    )

    normalized = [path.casefold() for path in all_paths]

    if len(normalized) != len(set(normalized)):
        raise AgentError(
            “A path cannot appear in multiple automation categories.”
        )

    return {
        “version”: version,
        “project”: “medorbits”,
        “pages”: pages,
        “python_modules”: python_modules,
        “javascript_modules”: javascript_modules,
        “delete_files”: delete_files,
    }


# =============================================================================
# WORKFLOW LOADING AND VALIDATION
# =============================================================================

def load_workflow(root: Path) -> dict[str, Any]:
    if yaml is None:
        raise AgentError(
            “PyYAML is required to load start.yml. “
            “Install it with: python -m pip install PyYAML”
        )

    path = safe_target(root, WORKFLOW_FILE)

    if not path.is_file():
        raise AgentError(
            f”Workflow not found: {WORKFLOW_FILE}”
        )

    ensure_regular_file(path)

    if path.stat().st_size > MAX_WORKFLOW_BYTES:
        raise AgentError(
            “Workflow exceeds permitted file size.”
        )

    try:
        data = yaml.safe_load(
            path.read_text(encoding=“utf-8”)
        )
    except (OSError, UnicodeError, yaml.YAMLError) as exc:
        raise AgentError(
            f”Cannot load startup workflow: {exc}”
        ) from exc

    if not isinstance(data, dict):
        raise AgentError(
            “Workflow must contain a YAML mapping.”
        )

    return data


def validate_workflow(
    workflow: dict[str, Any],
) -> list[dict[str, Any]]:
    metadata = workflow.get(“workflow”)

    if not isinstance(metadata, dict):
        raise AgentError(
            “Workflow is missing its workflow configuration.”
        )

    if metadata.get(“enabled”) is not True:
        raise AgentError(
            “Startup workflow is disabled.”
        )

    tasks = metadata.get(“tasks”)

    if not isinstance(tasks, list) or not tasks:
        raise AgentError(
            “Workflow must contain a non-empty tasks array.”
        )

    if len(tasks) > MAX_FILES_PER_PLAN:
        raise AgentError(
            “Workflow contains too many tasks.”
        )

    seen: set[str] = set()

    for task in tasks:
        if not isinstance(task, dict):
            raise AgentError(
                “Every workflow task must be an object.”
            )

        task_id = task.get(“id”)
        handler = task.get(“handler”)
        dependencies = task.get(“depends_on”, [])

        if not isinstance(task_id, str) or not task_id.strip():
            raise AgentError(
                “Every workflow task requires an id.”
            )

        if task_id in seen:
            raise AgentError(
                f”Duplicate workflow task id: {task_id}”
            )

        seen.add(task_id)

        if handler not in ALLOWED_HANDLERS:
            raise AgentError(
                f”Handler is not allowlisted: {handler}”
            )

        if not isinstance(dependencies, list):
            raise AgentError(
                f”Task dependencies must be a list: {task_id}”
            )

        if not all(isinstance(item, str) for item in dependencies):
            raise AgentError(
                f”Invalid task dependency: {task_id}”
            )

    for task in tasks:
        for dependency in task.get(“depends_on”, []):
            if dependency not in seen:
                raise AgentError(
                    f”Unknown dependency ‘{dependency}’ in {task[‘id’]}”
                )

    return tasks


def order_workflow_tasks(
    tasks: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    completed: set[str] = set()
    ordered: list[dict[str, Any]] = []

    while len(ordered) < len(tasks):
        progressed = False

        for task in tasks:
            task_id = task[“id”]

            if task_id in completed:
                continue

            dependencies = set(task.get(“depends_on”, []))

            if dependencies.issubset(completed):
                ordered.append(task)
                completed.add(task_id)
                progressed = True

        if not progressed:
            raise AgentError(
                “Workflow contains a dependency cycle.”
            )

    return ordered


# =============================================================================
# REPOSITORY INVENTORY
# =============================================================================

def iter_repository_files(root: Path):
    count = 0

    for current, directories, filenames in os.walk(
        root,
        followlinks=False,
    ):
        base = Path(current)

        directories[:] = sorted(
            directory
            for directory in directories
            if directory not in SKIP_DIRECTORIES
            and not (base / directory).is_symlink()
        )

        for filename in sorted(filenames):
            path = base / filename

            if path.is_symlink():
                continue

            try:
                if not path.is_file():
                    continue
            except OSError:
                continue

            yield path

            count += 1

            if count >= MAX_INVENTORY_FILES:
                return


def build_inventory(root: Path) -> dict[str, Any]:
    files: list[str] = []
    extensions: dict[str, int] = {}

    for path in iter_repository_files(root):
        relative = path.relative_to(root).as_posix()
        files.append(relative)

        extension = path.suffix.lower() or “[no extension]”
        extensions[extension] = extensions.get(extension, 0) + 1

    return {
        “file_count”: len(files),
        “files”: files,
        “extensions”: dict(sorted(extensions.items())),
        “limit_reached”: len(files) >= MAX_INVENTORY_FILES,
    }


# =============================================================================
# FILE GENERATION
# =============================================================================

def render_page(relative: str) -> bytes:
    title = Path(relative).stem.replace(“-“, “ “).replace(“_”, “ “).title()

    content = f”””<!doctype html>
<html lang=“en-IN”>
<head>
  <meta charset=“utf-8”>
  <meta name=“viewport” content=“width=device-width, initial-scale=1”>
  <meta name=“theme-color” content=“#142B52”>
  <meta name=“description” content=“{title} | MedOrbits medical education and career guidance.”>
  <title>{title} | MedOrbits</title>
  <link rel=“manifest” href=“/manifest.json”>
  <link rel=“stylesheet” href=“/assets/css/main.css”>
</head>
<body>
  <header class=“site-header”>
    <a class=“brand” href=“/“ aria-label=“MedOrbits home”>MedOrbits</a>
    <nav aria-label=“Main navigation”>
      <a href=“/“>Home</a>
      <a href=“/pages/courses.html”>Courses</a>
      <a href=“/pages/colleges.html”>Colleges</a>
      <a href=“/pages/contact.html”>Contact</a>
    </nav>
  </header>

  <main id=“main-content”>
    <section class=“page-hero”>
      <p class=“eyebrow”>MedOrbits</p>
      <h1>{title}</h1>
      <p>
        Explore medical education, admissions information,
        student services and career guidance.
      </p>
    </section>

    <section class=“page-content” aria-label=“{title} content”>
      <!— TODO: Add reviewed and verified MedOrbits page content. —>
    </section>
  </main>

  <footer class=“site-footer”>
    <p>&copy; {dt.datetime.now(dt.timezone.utc).year} MedOrbits. All rights reserved.</p>
  </footer>
</body>
</html>
“””

    return content.encode(“utf-8”)


def render_python_module(relative: str) -> bytes:
    module_name = Path(relative).stem

    content = f’’’”””
MedOrbits {module_name.replace(“_”, “ “).title()} Module.

Generated scaffold.
Add reviewed business logic and tests before production use.
“””

from __future__ import annotations

from typing import Any


def process(data: dict[str, Any]) -> dict[str, Any]:
    “””
    Validate and process an admission-related request.

    This is an interface scaffold, not a complete admissions engine.
    “””

    if not isinstance(data, dict):
        raise TypeError(“data must be a dictionary”)

    return {{
        “status”: “not_implemented”,
        “module”: “{module_name}”,
        “message”: “Implement and test the required business rules.”,
    }}
‘’’

    return content.encode(“utf-8”)


def render_javascript_module(relative: str) -> bytes:
    module_name = Path(relative).stem

    content = f’’’/**
 * MedOrbits {module_name.replace(“_”, “ “).title()} Module.
 *
 * Generated scaffold.
 * Add reviewed business logic and tests before production use.
 */

“use strict”;

/**
 * Search the supplied in-memory collection.
 *
 * This scaffold does not connect to a database or external service.
 *
 * @param {{Array<object>}} records
 * @param {{string}} query
 * @returns {{Array<object>}}
 */
export function search(records, query) {{
  if (!Array.isArray(records)) {{
    throw new TypeError(“records must be an array”);
  }}

  if (typeof query !== “string”) {{
    throw new TypeError(“query must be a string”);
  }}

  const normalizedQuery = query.trim().toLocaleLowerCase();

  if (!normalizedQuery) {{
    return [];
  }}

  return records.filter((record) => {{
    if (
      record === null ||
      typeof record !== “object” ||
      Array.isArray(record)
    ) {{
      return false;
    }}

    return Object.values(record).some((value) =>
      String(value ?? “”)
        .toLocaleLowerCase()
        .includes(normalizedQuery)
    );
  }});
}}
‘’’

    return content.encode(“utf-8”)


def render_generated_file(
    relative: str,
    category: str,
) -> bytes:
    if category == “page”:
        payload = render_page(relative)
    elif category == “python”:
        payload = render_python_module(relative)
    elif category == “javascript”:
        payload = render_javascript_module(relative)
    else:
        raise AgentError(
            f”Unsupported generation category: {category}”
        )

    if len(payload) > MAX_GENERATED_FILE_BYTES:
        raise AgentError(
            f”Generated file exceeds size limit: {relative}”
        )

    return payload


# =============================================================================
# BACKUPS AND ATOMIC WRITES
# =============================================================================

def backup_file(
    root: Path,
    target: Path,
    operation: str,
) -> Path:
    target = target.resolve(strict=True)
    ensure_regular_file(target)

    try:
        relative = target.relative_to(root)
    except ValueError as exc:
        raise AgentError(
            “Cannot back up a file outside the repository.”
        ) from exc

    stamp = dt.datetime.now(
        dt.timezone.utc
    ).strftime(“%Y%m%dT%H%M%S-%fZ”)

    backup_relative = (
        Path(BACKUP_DIRECTORY)
        / operation
        / stamp
        / relative
    )

    backup = safe_target(
        root,
        backup_relative.as_posix(),
    )

    backup.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    backup = safe_target(
        root,
        backup_relative.as_posix(),
    )

    if backup.exists():
        raise AgentError(
            f”Backup destination already exists: {backup}”
        )

    shutil.copy2(target, backup)

    return backup


def atomic_write(
    root: Path,
    relative: str,
    payload: bytes,
) -> None:
    target = safe_target(root, relative)

    target.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    target = safe_target(root, relative)

    if target.exists():
        ensure_regular_file(target)

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=“.medorbits-agent-“,
        suffix=“.tmp”,
        dir=str(target.parent),
    )

    temporary = Path(temporary_name)

    try:
        with os.fdopen(descriptor, “wb”) as stream:
            stream.write(payload)
            stream.flush()
            os.fsync(stream.fileno())

        target = safe_target(root, relative)

        if target.exists():
            ensure_regular_file(target)

        os.replace(temporary, target)

    except Exception:
        temporary.unlink(missing_ok=True)
        raise


# =============================================================================
# AUTOMATION PLAN
# =============================================================================

def build_operations(
    root: Path,
    plan: dict[str, Any],
    force: bool,
    allow_delete: bool,
) -> list[dict[str, Any]]:
    operations: list[dict[str, Any]] = []

    categories = (
        (“pages”, “page”),
        (“python_modules”, “python”),
        (“javascript_modules”, “javascript”),
    )

    for field, category in categories:
        for relative in plan[field]:
            target = safe_target(root, relative)

            if target.exists():
                ensure_regular_file(target)

                action = “REPLACE” if force else “SKIP”
            else:
                action = “CREATE”

            operations.append({
                “path”: relative,
                “category”: category,
                “action”: action,
                “payload”: render_generated_file(
                    relative,
                    category,
                ),
            })

    for relative in plan[“delete_files”]:
        target = safe_target(root, relative)

        if not target.exists():
            action = “DELETE_MISSING”
        else:
            ensure_regular_file(target)
            action = “DELETE” if allow_delete else “DELETE_REQUIRES_APPROVAL”

        operations.append({
            “path”: relative,
            “category”: “delete”,
            “action”: action,
            “payload”: None,
        })

    return operations


def print_plan(operations: list[dict[str, Any]]) -> None:
    print(“\nAUTOMATION PLAN”)
    print(“=“ * 75)

    for operation in operations:
        action = operation[“action”]
        relative = operation[“path”]

        payload = operation.get(“payload”)
        size = len(payload) if payload is not None else 0

        suffix = f” ({size} bytes)” if size else “”

        print(f”{action:28} {relative}{suffix}”)

    print(“=“ * 75)

    print(
        f”{len(operations)} planned operation(s).”
    )


def apply_operations(
    root: Path,
    operations: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], bool]:
    results: list[dict[str, Any]] = []
    has_errors = False

    for operation in operations:
        relative = operation[“path”]
        action = operation[“action”]

        try:
            target = safe_target(root, relative)

            if action == “SKIP”:
                results.append({
                    “path”: relative,
                    “action”: action,
                    “status”: “skipped”,
                    “message”: “Existing file preserved.”,
                })

                print(f”SKIP     {relative}”)
                continue

            if action in {
                “DELETE_REQUIRES_APPROVAL”,
                “DELETE_MISSING”,
            }:
                status = (
                    “approval_required”
                    if action == “DELETE_REQUIRES_APPROVAL”
                    else “missing”
                )

                results.append({
                    “path”: relative,
                    “action”: action,
                    “status”: status,
                    “message”: (
                        “Deletion requires —allow-delete.”
                        if status == “approval_required”
                        else “Deletion target does not exist.”
                    ),
                })

                print(f”{action:28} {relative}”)
                continue

            if action == “CREATE”:
                if target.exists():
                    raise AgentError(
                        “Creation target appeared after planning.”
                    )

                atomic_write(
                    root,
                    relative,
                    operation[“payload”],
                )

                results.append({
                    “path”: relative,
                    “action”: action,
                    “status”: “created”,
                    “message”: “File created.”,
                })

                print(f”CREATE   {relative}”)
                continue

            if action == “REPLACE”:
                if not target.exists():
                    raise AgentError(
                        “Replacement target disappeared after planning.”
                    )

                backup = backup_file(
                    root,
                    target,
                    “replaced”,
                )

                atomic_write(
                    root,
                    relative,
                    operation[“payload”],
                )

                results.append({
                    “path”: relative,
                    “action”: action,
                    “status”: “replaced”,
                    “backup”: backup.relative_to(root).as_posix(),
                    “message”: “File replaced after backup.”,
                })

                print(f”REPLACE  {relative}”)
                continue

            if action == “DELETE”:
                if not target.exists():
                    raise AgentError(
                        “Deletion target disappeared after planning.”
                    )

                backup = backup_file(
                    root,
                    target,
                    “deleted”,
                )

                # Revalidate before deletion.
                target = safe_target(root, relative)
                ensure_regular_file(target)
                target.unlink()

                results.append({
                    “path”: relative,
                    “action”: action,
                    “status”: “deleted”,
                    “backup”: backup.relative_to(root).as_posix(),
                    “message”: “File deleted after backup.”,
                })

                print(f”DELETE   {relative}”)
                continue

            raise AgentError(
                f”Unknown planned action: {action}”
            )

        except Exception as exc:
            has_errors = True

            results.append({
                “path”: relative,
                “action”: action,
                “status”: “failed”,
                “message”: str(exc),
            })

            print_error(
                f”{relative}: {exc}”
            )

    return results, has_errors


# =============================================================================
# VALIDATION
# =============================================================================

def validate_repository(root: Path) -> dict[str, Any]:
    errors: list[str] = []
    warnings: list[str] = []

    counts = {
        “json”: 0,
        “python”: 0,
    }

    for path in iter_repository_files(root):
        relative = path.relative_to(root).as_posix()

        try:
            if path.stat().st_size > MAX_GENERATED_FILE_BYTES:
                warnings.append(
                    f”Large file skipped: {relative}”
                )
                continue

            suffix = path.suffix.lower()

            if suffix == “.json”:
                counts[“json”] += 1

                try:
                    parse_json(
                        path.read_text(encoding=“utf-8”),
                        relative,
                    )
                except Exception as exc:
                    errors.append(
                        f”JSON {relative}: {exc}”
                    )

            elif suffix == “.py”:
                counts[“python”] += 1

                try:
                    ast.parse(
                        path.read_text(encoding=“utf-8”),
                        filename=relative,
                    )
                except (
                    OSError,
                    UnicodeError,
                    SyntaxError,
                    ValueError,
                    RecursionError,
                ) as exc:
                    errors.append(
                        f”PYTHON {relative}: {exc}”
                    )

        except OSError as exc:
            warnings.append(
                f”READ {relative}: {exc}”
            )

    return {
        “counts”: counts,
        “errors”: errors,
        “warnings”: warnings,
        “valid”: not errors,
    }


# =============================================================================
# AGENT EXECUTION
# =============================================================================

class MedOrbitsAgent:
    def __init__(self, root: Path):
        self.root = root
        self.started_at = timestamp()
        self.results: list[dict[str, Any]] = []
        self.errors: list[str] = []
        self.warnings: list[str] = []

    def record(
        self,
        task: str,
        status: str,
        message: str,
    ) -> None:
        self.results.append({
            “task”: task,
            “status”: status,
            “message”: message,
            “timestamp”: timestamp(),
        })

    def save_report(
        self,
        status: str,
        package: dict[str, Any] | None = None,
        plan: dict[str, Any] | None = None,
        operations: list[dict[str, Any]] | None = None,
        inventory: dict[str, Any] | None = None,
        missing_scripts: list[dict[str, str]] | None = None,
        validation: dict[str, Any] | None = None,
    ) -> None:
        report = {
            “agent”: “MedOrbits Local Agent”,
            “agent_version”: VERSION,
            “project”: “medorbits”,
            “status”: status,
            “started_at”: self.started_at,
            “completed_at”: timestamp(),
            “repository_root”: str(self.root),
            “package”: {
                “name”: package.get(“name”),
                “version”: package.get(“version”),
            } if package else None,
            “plan”: plan,
            “operations”: [
                {
                    key: value
                    for key, value in operation.items()
                    if key != “payload”
                }
                for operation in (operations or [])
            ],
            “inventory”: {
                “file_count”: inventory.get(“file_count”, 0),
                “extensions”: inventory.get(“extensions”, {}),
                “limit_reached”: inventory.get(
                    “limit_reached”,
                    False,
                ),
            } if inventory else None,
            “missing_package_script_targets”: missing_scripts or [],
            “validation”: validation,
            “task_results”: self.results,
            “errors”: self.errors,
            “warnings”: self.warnings,
        }

        report_path = safe_target(
            self.root,
            f”{REPORT_DIRECTORY}/start-report.json”,
        )

        log_path = safe_target(
            self.root,
            f”{LOG_DIRECTORY}/start.log.jsonl”,
        )

        write_json_atomic(report_path, report)
        append_jsonl(log_path, self.results)

    def start(
        self,
        apply: bool = False,
        force: bool = False,
        allow_delete: bool = False,
    ) -> int:
        print(“=“ * 72)
        print(f”MEDORBITS LOCAL AGENT {VERSION}”)
        print(“=“ * 72)
        print(f”Repository: {self.root}”)
        print(f”Mode: {‘APPLY’ if apply else ‘DRY RUN’}”)
        print(f”Force replacement: {force}”)
        print(f”Deletion authorized: {allow_delete}”)
        print()

        package = None
        plan = None
        operations: list[dict[str, Any]] = []
        inventory_data = None
        missing_scripts: list[dict[str, str]] = []
        validation = None

        try:
            package = validate_package(self.root)

            self.record(
                “package-validation”,
                “success”,
                f”Validated MedOrbits {package[‘version’]}.”,
            )

            print(
                f”OK       package.json ({package[‘version’]})”
            )

            workflow = load_workflow(self.root)
            workflow_tasks = validate_workflow(workflow)
            ordered_tasks = order_workflow_tasks(workflow_tasks)

            self.record(
                “workflow-validation”,
                “success”,
                f”{len(ordered_tasks)} workflow tasks validated.”,
            )

            print(
                f”OK       {WORKFLOW_FILE} “
                f”({len(ordered_tasks)} tasks)”
            )

            plan = load_plan(self.root)

            total_plan_items = sum(
                len(plan[field])
                for field in (
                    “pages”,
                    “python_modules”,
                    “javascript_modules”,
                    “delete_files”,
                )
            )

            self.record(
                “plan-validation”,
                “success”,
                f”{total_plan_items} plan entries validated.”,
            )

            print(
                f”OK       {PLAN_FILE} “
                f”({total_plan_items} entries)”
            )

            inventory_data = build_inventory(self.root)

            self.record(
                “repository-inventory”,
                “success”,
                f”{inventory_data[‘file_count’]} files inspected.”,
            )

            print(
                f”OK       Repository inventory: “
                f”{inventory_data[‘file_count’]} files”
            )

            missing_scripts = inspect_package_scripts(
                self.root,
                package,
            )

            if missing_scripts:
                self.warnings.extend(
                    f”Missing target for npm script “
                    f”{item[‘script’]}: {item[‘target’]}”
                    for item in missing_scripts
                )

                print(
                    f”WARN     {len(missing_scripts)} “
                    “package script target(s) are missing.”
                )

            validation = validate_repository(self.root)

            for error in validation[“errors”]:
                self.errors.append(error)

            for warning in validation[“warnings”]:
                self.warnings.append(warning)

            self.record(
                “repository-validation”,
                “success” if validation[“valid”] else “failed”,
                (
                    “JSON and Python syntax validation completed.”
                    if validation[“valid”]
                    else “Repository validation found errors.”
                ),
            )

            if not validation[“valid”]:
                raise AgentError(
                    “Repository validation failed. Review the report.”
                )

            operations = build_operations(
                self.root,
                plan,
                force=force,
                allow_delete=allow_delete,
            )

            print_plan(operations)

            if not apply:
                self.record(
                    “automation-plan”,
                    “success”,
                    “Dry-run completed. No project files changed.”,
                )

                status = “planned”

            else:
                results, has_errors = apply_operations(
                    self.root,
                    operations,
                )

                for result in results:
                    self.results.append({
                        “task”: result[“path”],
                        “status”: result[“status”],
                        “message”: result[“message”],
                        “timestamp”: timestamp(),
                        “action”: result[“action”],
                        “backup”: result.get(“backup”),
                    })

                if has_errors:
                    self.errors.append(
                        “One or more automation operations failed.”
                    )

                self.record(
                    “automation-apply”,
                    “failed” if has_errors else “success”,
                    “Automation operations finished.”,
                )

                status = (
                    “completed_with_errors”
                    if has_errors
                    else “completed”
                )

            self.save_report(
                status=status,
                package=package,
                plan=plan,
                operations=operations,
                inventory=inventory_data,
                missing_scripts=missing_scripts,
                validation=validation,
            )

            print()
            print(“=“ * 72)
            print(f”STATUS: {status.upper()}”)
            print(
                “REPORT: “
                f”{REPORT_DIRECTORY}/start-report.json”
            )
            print(
                “LOG:    “
                f”{LOG_DIRECTORY}/start.log.jsonl”
            )
            print(“=“ * 72)

            return 1 if status == “completed_with_errors” else 0

        except Exception as exc:
            self.errors.append(str(exc))

            self.record(
                “startup”,
                “failed”,
                str(exc),
            )

            try:
                self.save_report(
                    status=“failed”,
                    package=package,
                    plan=plan,
                    operations=operations,
                    inventory=inventory_data,
                    missing_scripts=missing_scripts,
                    validation=validation,
                )
            except Exception as report_exc:
                print_error(
                    f”Could not save failure report: {report_exc}”
                )

            print_error(str(exc))
            return 1


# =============================================================================
# STATUS AND INVENTORY COMMANDS
# =============================================================================

def command_status(root: Path) -> int:
    print(f”MedOrbits Local Agent {VERSION}”)
    print(f”Repository: {root}”)
    print(f”Python: {sys.version.split()[0]}”)
    print(f”PyYAML: {‘available’ if yaml else ‘missing’}”)

    for relative in (
        “package.json”,
        “manifest.json”,
        “scripts/autobot-plan.json”,
        “local-agent/agent.py”,
        “local-agent/workflows/start.yml”,
        “pages”,
        “src/modules”,
    ):
        path = root / relative

        print(
            f”{‘FOUND’ if path.exists() else ‘MISSING’:8} {relative}”
        )

    return 0


def command_inventory(root: Path) -> int:
    inventory = build_inventory(root)

    for relative in inventory[“files”]:
        print(relative)

    print(
        f”\n{inventory[‘file_count’]} file(s) listed.”
    )

    if inventory[“limit_reached”]:
        print(
            “WARNING: Inventory limit reached; listing may be incomplete.”
        )

    return 0


def command_validate(root: Path) -> int:
    package = validate_package(root)
    plan = load_plan(root)
    workflow = load_workflow(root)
    tasks = validate_workflow(workflow)
    ordered = order_workflow_tasks(tasks)
    result = validate_repository(root)

    print(f”Package: {package[‘name’]} {package[‘version’]}”)
    print(f”Plan entries: {sum(len(plan[key]) for key in (‘pages’, ‘python_modules’, ‘javascript_modules’, ‘delete_files’))}”)
    print(f”Workflow tasks: {len(ordered)}”)
    print(f”Repository valid: {result[‘valid’]}”)

    for error in result[“errors”]:
        print_error(error)

    for warning in result[“warnings”]:
        print(f”WARN: {warning}”)

    return 0 if result[“valid”] else 1


# =============================================================================
# CLI
# =============================================================================

def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog=“agent.py”,
        description=“MedOrbits Local Agent”,
        allow_abbrev=False,
    )

    parser.add_argument(
        “—root”,
        default=“.”,
        help=“MedOrbits repository root.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits Local Agent {VERSION}”,
    )

    subparsers = parser.add_subparsers(
        dest=“command”,
        required=True,
    )

    start = subparsers.add_parser(
        “start”,
        help=“Load and execute the MedOrbits startup workflow.”,
    )

    start.add_argument(
        “—apply”,
        action=“store_true”,
        help=“Apply approved file-generation operations.”,
    )

    start.add_argument(
        “—force”,
        action=“store_true”,
        help=“Back up and replace existing generated files.”,
    )

    start.add_argument(
        “—allow-delete”,
        action=“store_true”,
        help=“Authorize deletion of exact files in delete_files.”,
    )

    subparsers.add_parser(
        “plan”,
        help=“Preview the automation plan without changing files.”,
    )

    subparsers.add_parser(
        “status”,
        help=“Show agent and project status.”,
    )

    subparsers.add_parser(
        “validate”,
        help=“Validate package, workflow, plan and repository.”,
    )

    subparsers.add_parser(
        “inventory”,
        help=“List repository files.”,
    )

    return parser


def main(argv: list[str] | None = None) -> int:
    if sys.version_info < MIN_PYTHON:
        print_error(
            “Python 3.12 or newer is required.”
        )
        return 2

    parser = build_parser()
    args = parser.parse_args(argv)

    try:
        root = safe_root(args.root)

        if args.command == “status”:
            return command_status(root)

        if args.command == “inventory”:
            return command_inventory(root)

        if args.command == “validate”:
            return command_validate(root)

        if args.command == “plan”:
            package = validate_package(root)
            workflow = load_workflow(root)
            tasks = order_workflow_tasks(
                validate_workflow(workflow)
            )
            plan = load_plan(root)

            operations = build_operations(
                root,
                plan,
                force=False,
                allow_delete=False,
            )

            print(f”MedOrbits {package[‘version’]}”)
            print(f”Workflow tasks: {len(tasks)}”)
            print_plan(operations)

            print(
                “\nDry-run only. No files were changed.”
            )

            return 0

        if args.command == “start”:
            agent = MedOrbitsAgent(root)

            return agent.start(
                apply=args.apply,
                force=args.force,
                allow_delete=args.allow_delete,
            )

        parser.error(“Unsupported command.”)

    except (
        AgentError,
        OSError,
        ValueError,
        RuntimeError,
    ) as exc:
        print_error(str(exc))
        return 2

    return 2


if __name__ == “__main__”:
    raise SystemExit(main())
