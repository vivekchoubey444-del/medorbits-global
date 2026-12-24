#!/usr/bin/env python3

# =============================================================================
# MEDORBITS LOCAL AGENT
# File: local-agent/agent.py
# Version: 3.0.0
#
# Purpose:
#     Automated, workflow-driven repository validation, inventory,
#     controlled file generation, backup, reporting, and task execution.
#
# Runtime:
#     Python >= 3.12
#
# Dependency:
#     PyYAML >= 6.0
#
# COMMANDS
#     python local-agent/agent.py status
#     python local-agent/agent.py validate
#     python local-agent/agent.py inventory
#     python local-agent/agent.py plan
#     python local-agent/agent.py start
#     python local-agent/agent.py start —apply
#     python local-agent/agent.py start —apply —yes
#     python local-agent/agent.py start —apply —force —yes
#     python local-agent/agent.py start —apply —allow-delete —yes
#
# SAFETY
#     - Repository-relative paths only.
#     - No arbitrary shell execution.
#     - No network access.
#     - No package installation.
#     - No Git commit, push, or deployment.
#     - Only registered workflow handlers can execute.
#     - File generation is controlled by autobot-plan.json.
#     - Existing files are preserved unless —force is specified.
#     - Deletion requires —allow-delete.
#     - Existing files are backed up before replacement or deletion.
#     - Dry-run is the default.
# =============================================================================

from __future__ import annotations

import argparse
import ast
import datetime as dt
import hashlib
import json
import os
import re
import shutil
import stat
import sys
import tempfile

from pathlib import Path, PureWindowsPath
from typing import Any, Callable

try:
    import yaml
except ImportError:
    yaml = None


# =============================================================================
# CONFIGURATION
# =============================================================================

VERSION = “3.0.0”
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
MAX_LOG_BYTES = 20_000_000

SKIP_DIRECTORIES = {
    “.git”, “.hg”, “.svn”, “.venv”, “venv”,
    “node_modules”, “vendor”, “__pycache__”,
    “dist”, “build”, “.next”, “.nuxt”,
    “.pytest_cache”, “.mypy_cache”, “.ruff_cache”,
    “.tox”, “.nox”, “.cache”, “.turbo”,
    “.local-agent”, “.medorbits-local-agent”,
    “coverage”, “storage”, “logs”,
}

SENSITIVE_NAMES = {
    “.env”, “.npmrc”, “.pypirc”, “.netrc”,
    “credentials.json”, “credential.json”,
    “secrets.json”, “secret.json”,
    “service-account.json”, “known_hosts”,
    “id_rsa”, “id_ed25519”, “id_ecdsa”,
}

SENSITIVE_SUFFIXES = {
    “.pem”, “.key”, “.p12”, “.pfx”,
    “.keystore”, “.jks”,
}

PLAN_FIELDS = {
    “version”,
    “project”,
    “pages”,
    “python_modules”,
    “javascript_modules”,
    “delete_files”,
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


# =============================================================================
# ERRORS AND UTILITIES
# =============================================================================

class AgentError(Exception):
    “””Raised when an agent operation is invalid or unsafe.”””


def timestamp() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat()


def print_error(message: str) -> None:
    print(f”ERROR: {message}”, file=sys.stderr)


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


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
            json.dump(data, stream, ensure_ascii=False, indent=2)
            stream.write(“\n”)
            stream.flush()
            os.fsync(stream.fileno())

        os.replace(temporary, path)

    except Exception:
        temporary.unlink(missing_ok=True)
        raise


def append_jsonl(path: Path, records: list[dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)

    existing_size = path.stat().st_size if path.exists() else 0

    incoming_size = sum(
        len(json.dumps(record, ensure_ascii=False).encode(“utf-8”)) + 1
        for record in records
    )

    if existing_size + incoming_size > MAX_LOG_BYTES:
        raise AgentError(“Execution log exceeds its configured size limit.”)

    with path.open(“a”, encoding=“utf-8”) as stream:
        for record in records:
            stream.write(json.dumps(record, ensure_ascii=False) + “\n”)


# =============================================================================
# REPOSITORY PATH SECURITY
# =============================================================================

def safe_root(value: str | Path) -> Path:
    try:
        root = Path(value).expanduser().resolve(strict=True)
    except (OSError, RuntimeError) as exc:
        raise AgentError(f”Cannot resolve repository root: {exc}”) from exc

    if not root.is_dir():
        raise AgentError(f”Not a repository directory: {root}”)

    return root


def validate_relative_path(relative: str) -> Path:
    if not isinstance(relative, str) or not relative.strip():
        raise AgentError(“A non-empty relative path is required.”)

    if “\x00” in relative:
        raise AgentError(“Null characters are prohibited in paths.”)

    if “\\” in relative:
        raise AgentError(f”Use forward slashes in paths: {relative}”)

    if relative.startswith(“/“):
        raise AgentError(f”Absolute paths are prohibited: {relative}”)

    windows_path = PureWindowsPath(relative)

    if windows_path.is_absolute() or windows_path.drive:
        raise AgentError(f”Drive-qualified paths are prohibited: {relative}”)

    parts = relative.split(“/“)

    if any(part in {“”, “.”, “..”} for part in parts):
        raise AgentError(f”Invalid path component: {relative}”)

    return Path(*parts)


def safe_target(root: Path, relative: str) -> Path:
    candidate = validate_relative_path(relative)
    resolved_root = root.resolve(strict=True)

    current = resolved_root

    for part in candidate.parts:
        current = current / part

        if current.is_symlink():
            raise AgentError(f”Symbolic-link path prohibited: {relative}”)

    output = current.resolve(strict=False)

    try:
        output.relative_to(resolved_root)
    except ValueError as exc:
        raise AgentError(f”Path escapes repository root: {relative}”) from exc

    return output


def ensure_regular_file(path: Path) -> None:
    try:
        metadata = path.lstat()
    except OSError as exc:
        raise AgentError(f”Cannot inspect {path}: {exc}”) from exc

    if stat.S_ISLNK(metadata.st_mode):
        raise AgentError(f”Symbolic links are prohibited: {path}”)

    if not stat.S_ISREG(metadata.st_mode):
        raise AgentError(f”Not a regular file: {path}”)


def is_sensitive(path: Path) -> bool:
    name = path.name.lower()

    if name in SENSITIVE_NAMES:
        return True

    if name.startswith(“.env”):
        return True

    if name.startswith(“service-account”) and name.endswith(“.json”):
        return True

    return path.suffix.lower() in SENSITIVE_SUFFIXES


def ensure_allowed_target(relative: str, category: str) -> None:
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
        raise AgentError(f”Path not permitted for {category}: {relative}”)

    if is_sensitive(path):
        raise AgentError(f”Sensitive paths cannot be automated: {relative}”)


# =============================================================================
# STRICT JSON
# =============================================================================

def reject_duplicate_json_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise AgentError(f”Duplicate JSON key: {key}”)

        result[key] = value

    return result


def reject_json_constant(value: str) -> None:
    raise AgentError(f”Non-standard JSON constant prohibited: {value}”)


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
        raise AgentError(f”Invalid JSON in {source}: {exc}”) from exc


def load_json_file(root: Path, relative: str) -> Any:
    path = safe_target(root, relative)

    if not path.is_file():
        raise AgentError(f”Required file not found: {relative}”)

    ensure_regular_file(path)

    if path.stat().st_size > MAX_JSON_BYTES:
        raise AgentError(f”JSON exceeds size limit: {relative}”)

    try:
        raw = path.read_text(encoding=“utf-8”)
    except (OSError, UnicodeError) as exc:
        raise AgentError(f”Cannot read {relative}: {exc}”) from exc

    return parse_json(raw, relative)


# =============================================================================
# PACKAGE VALIDATION
# =============================================================================

def validate_package(root: Path) -> dict[str, Any]:
    package = load_json_file(root, PACKAGE_FILE)

    if not isinstance(package, dict):
        raise AgentError(“package.json must contain a JSON object.”)

    required = {“name”, “version”, “type”, “scripts”, “engines”}
    missing = sorted(required - set(package))

    if missing:
        raise AgentError(
            “package.json missing fields: “ + “, “.join(missing)
        )

    if package[“name”] != “medorbits”:
        raise AgentError(“Expected package name ‘medorbits’.”)

    version = package[“version”]

    if not isinstance(version, str) or not re.fullmatch(
        r”\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?”,
        version,
    ):
        raise AgentError(“Invalid package version.”)

    if package[“type”] != “module”:
        raise AgentError(“Package type must be ‘module’.”)

    if not isinstance(package[“scripts”], dict):
        raise AgentError(“package.json scripts must be an object.”)

    if not isinstance(package[“engines”], dict):
        raise AgentError(“package.json engines must be an object.”)

    return package


# =============================================================================
# AUTOMATION PLAN
# =============================================================================

def validate_string_list(
    plan: dict[str, Any],
    field: str,
    category: str,
) -> list[str]:
    values = plan.get(field, [])

    if not isinstance(values, list):
        raise AgentError(f”Plan field ‘{field}’ must be an array.”)

    if len(values) > MAX_FILES_PER_PLAN:
        raise AgentError(f”Plan field ‘{field}’ exceeds its limit.”)

    seen: set[str] = set()

    for value in values:
        if not isinstance(value, str):
            raise AgentError(f”Invalid entry in plan field ‘{field}’.”)

        ensure_allowed_target(value, category)

        key = value.casefold()

        if key in seen:
            raise AgentError(f”Duplicate plan path: {value}”)

        seen.add(key)

    return values


def load_plan(root: Path) -> dict[str, Any]:
    plan = load_json_file(root, PLAN_FILE)

    if not isinstance(plan, dict):
        raise AgentError(“Automation plan must be a JSON object.”)

    unknown = set(plan) - PLAN_FIELDS

    if unknown:
        raise AgentError(
            “Unknown plan fields: “ + “, “.join(sorted(unknown))
        )

    if plan.get(“project”) != “medorbits”:
        raise AgentError(“Plan project must be ‘medorbits’.”)

    version = plan.get(“version”, “1.0.0”)

    if not isinstance(version, str):
        raise AgentError(“Plan version must be a string.”)

    result = {
        “version”: version,
        “project”: “medorbits”,
        “pages”: validate_string_list(plan, “pages”, “page”),
        “python_modules”: validate_string_list(
            plan, “python_modules”, “python”
        ),
        “javascript_modules”: validate_string_list(
            plan, “javascript_modules”, “javascript”
        ),
        “delete_files”: validate_string_list(
            plan, “delete_files”, “delete”
        ),
    }

    all_paths = [
        path
        for field in (
            “pages”,
            “python_modules”,
            “javascript_modules”,
            “delete_files”,
        )
        for path in result[field]
    ]

    normalized = [path.casefold() for path in all_paths]

    if len(normalized) != len(set(normalized)):
        raise AgentError(“A path appears in multiple plan categories.”)

    return result


# =============================================================================
# WORKFLOW
# =============================================================================

def load_workflow(root: Path) -> dict[str, Any]:
    if yaml is None:
        raise AgentError(
            “PyYAML is required. Install with: “
            “python -m pip install ‘PyYAML>=6.0’”
        )

    path = safe_target(root, WORKFLOW_FILE)

    if not path.is_file():
        raise AgentError(f”Workflow not found: {WORKFLOW_FILE}”)

    ensure_regular_file(path)

    if path.stat().st_size > MAX_WORKFLOW_BYTES:
        raise AgentError(“Workflow exceeds its size limit.”)

    try:
        data = yaml.safe_load(path.read_text(encoding=“utf-8”))
    except (OSError, UnicodeError, yaml.YAMLError) as exc:
        raise AgentError(f”Cannot load workflow: {exc}”) from exc

    if not isinstance(data, dict):
        raise AgentError(“Workflow must contain a YAML mapping.”)

    return data


def validate_workflow(
    workflow: dict[str, Any],
) -> list[dict[str, Any]]:
    metadata = workflow.get(“workflow”)

    if not isinstance(metadata, dict):
        raise AgentError(“Workflow configuration is missing.”)

    if metadata.get(“enabled”) is not True:
        raise AgentError(“Startup workflow is disabled.”)

    tasks = metadata.get(“tasks”)

    if not isinstance(tasks, list) or not tasks:
        raise AgentError(“Workflow requires a non-empty tasks array.”)

    if len(tasks) > MAX_FILES_PER_PLAN:
        raise AgentError(“Workflow contains too many tasks.”)

    seen: set[str] = set()

    for task in tasks:
        if not isinstance(task, dict):
            raise AgentError(“Every workflow task must be an object.”)

        task_id = task.get(“id”)
        handler = task.get(“handler”)
        dependencies = task.get(“depends_on”, [])

        if not isinstance(task_id, str) or not task_id.strip():
            raise AgentError(“Every workflow task requires an ID.”)

        if task_id in seen:
            raise AgentError(f”Duplicate workflow task: {task_id}”)

        seen.add(task_id)

        if handler not in ALLOWED_HANDLERS:
            raise AgentError(f”Handler not allowlisted: {handler}”)

        if not isinstance(dependencies, list):
            raise AgentError(f”Invalid dependencies: {task_id}”)

        if not all(isinstance(item, str) for item in dependencies):
            raise AgentError(f”Invalid dependency values: {task_id}”)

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
    ordered: list[dict[str, Any]] = []
    completed: set[str] = set()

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
            raise AgentError(“Workflow contains a dependency cycle.”)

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
# REPOSITORY VALIDATION
# =============================================================================

def validate_repository(root: Path) -> dict[str, Any]:
    errors: list[str] = []
    warnings: list[str] = []

    counts = {“json”: 0, “python”: 0}

    for path in iter_repository_files(root):
        relative = path.relative_to(root).as_posix()

        try:
            if path.stat().st_size > MAX_GENERATED_FILE_BYTES:
                warnings.append(f”Large file skipped: {relative}”)
                continue

            suffix = path.suffix.lower()

            if suffix == “.json”:
                counts[“json”] += 1

                try:
                    parse_json(path.read_text(encoding=“utf-8”), relative)
                except Exception as exc:
                    errors.append(f”JSON {relative}: {exc}”)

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
                    errors.append(f”PYTHON {relative}: {exc}”)

        except OSError as exc:
            warnings.append(f”READ {relative}: {exc}”)

    return {
        “counts”: counts,
        “errors”: errors,
        “warnings”: warnings,
        “valid”: not errors,
    }


# =============================================================================
# FILE GENERATORS
# =============================================================================

def render_page(relative: str) -> bytes:
    title = Path(relative).stem.replace(“-“, “ “).replace(“_”, “ “).title()

    html = f”””<!doctype html>
<html lang=“en-IN”>
<head>
  <meta charset=“utf-8”>
  <meta name=“viewport” content=“width=device-width, initial-scale=1”>
  <meta name=“description” content=“{title} | MedOrbits”>
  <meta name=“theme-color” content=“#162d25”>
  <title>{title} | MedOrbits</title>
  <link rel=“stylesheet” href=“/assets/css/main.css”>
</head>
<body>
  <header class=“site-header”>
    <a class=“brand” href=“/“>MedOrbits</a>
    <nav aria-label=“Main navigation”>
      <a href=“/“>Home</a>
      <a href=“/pages/courses.html”>Courses</a>
      <a href=“/pages/contact.html”>Contact</a>
    </nav>
  </header>

  <main id=“main-content”>
    <section class=“page-hero”>
      <p class=“eyebrow”>MEDORBITS</p>
      <h1>{title}</h1>
      <p>Medical education, admissions and career guidance.</p>
    </section>

    <section class=“page-content”>
      <!— TODO: Add reviewed and verified page content. —>
    </section>
  </main>

  <footer class=“site-footer”>
    <p>&copy; {dt.datetime.now(dt.timezone.utc).year} MedOrbits.</p>
  </footer>
</body>
</html>
“””

    return html.encode(“utf-8”)


def render_python_module(relative: str) -> bytes:
    module_name = Path(relative).stem

    source = f’’’”””
MedOrbits {module_name.replace(“_”, “ “).title()} module.

Generated scaffold. Implement and test business logic before production use.
“””

from __future__ import annotations

from typing import Any


def process(data: dict[str, Any]) -> dict[str, Any]:
    “””Validate and process a module request.”””
    if not isinstance(data, dict):
        raise TypeError(“data must be a dictionary”)

    return {{
        “status”: “not_implemented”,
        “module”: “{module_name}”,
        “message”: “Implement and test the required business rules.”,
    }}
‘’’

    return source.encode(“utf-8”)


def render_javascript_module(relative: str) -> bytes:
    module_name = Path(relative).stem

    source = f’’’/**
 * MedOrbits {module_name.replace(“_”, “ “).title()} module.
 *
 * Generated scaffold. Review and test before production use.
 */

“use strict”;

/**
 * Search an in-memory collection.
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

  const normalized = query.trim().toLocaleLowerCase();

  if (!normalized) return [];

  return records.filter((record) => {{
    if (
      record === null ||
      typeof record !== “object” ||
      Array.isArray(record)
    ) {{
      return false;
    }}

    return Object.values(record).some((value) =>
      String(value ?? “”).toLocaleLowerCase().includes(normalized)
    );
  }});
}}
‘’’

    return source.encode(“utf-8”)


def render_generated_file(relative: str, category: str) -> bytes:
    generators: dict[str, Callable[[str], bytes]] = {
        “page”: render_page,
        “python”: render_python_module,
        “javascript”: render_javascript_module,
    }

    generator = generators.get(category)

    if generator is None:
        raise AgentError(f”Unsupported generator: {category}”)

    payload = generator(relative)

    if len(payload) > MAX_GENERATED_FILE_BYTES:
        raise AgentError(f”Generated file exceeds size limit: {relative}”)

    return payload


# =============================================================================
# BACKUPS AND ATOMIC FILE OPERATIONS
# =============================================================================

def backup_file(root: Path, target: Path, operation: str) -> Path:
    ensure_regular_file(target)

    try:
        relative = target.relative_to(root)
    except ValueError as exc:
        raise AgentError(“Cannot back up files outside the repository.”) from exc

    stamp = dt.datetime.now(dt.timezone.utc).strftime(
        “%Y%m%dT%H%M%S-%fZ”
    )

    backup_relative = (
        Path(BACKUP_DIRECTORY) / operation / stamp / relative
    )

    backup = safe_target(root, backup_relative.as_posix())
    backup.parent.mkdir(parents=True, exist_ok=True)

    backup = safe_target(root, backup_relative.as_posix())

    if backup.exists():
        raise AgentError(f”Backup destination exists: {backup}”)

    shutil.copy2(target, backup)

    return backup


def atomic_write(root: Path, relative: str, payload: bytes) -> None:
    target = safe_target(root, relative)

    target.parent.mkdir(parents=True, exist_ok=True)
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
# TASK PREPARATION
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

            payload = render_generated_file(relative, category)

            operations.append({
                “path”: relative,
                “category”: category,
                “action”: action,
                “payload”: payload,
                “sha256”: sha256_bytes(payload),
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
            “sha256”: None,
        })

    return operations


def print_plan(operations: list[dict[str, Any]]) -> None:
    print(“\nAUTOMATION PLAN”)
    print(“=“ * 78)

    for operation in operations:
        payload = operation.get(“payload”)
        size = len(payload) if payload is not None else 0

        suffix = f” ({size} bytes)” if size else “”

        print(
            f”{operation[‘action’]:28} “
            f”{operation[‘path’]}{suffix}”
        )

    print(“=“ * 78)
    print(f”{len(operations)} operation(s).”)


# =============================================================================
# TASK EXECUTION
# =============================================================================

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

            if action == “DELETE_MISSING”:
                results.append({
                    “path”: relative,
                    “action”: action,
                    “status”: “missing”,
                    “message”: “Deletion target does not exist.”,
                })
                continue

            if action == “DELETE_REQUIRES_APPROVAL”:
                results.append({
                    “path”: relative,
                    “action”: action,
                    “status”: “approval_required”,
                    “message”: “Use —allow-delete to authorize deletion.”,
                })
                continue

            if action == “CREATE”:
                if target.exists():
                    raise AgentError(
                        “Creation target appeared after planning.”
                    )

                atomic_write(root, relative, operation[“payload”])

                results.append({
                    “path”: relative,
                    “action”: action,
                    “status”: “created”,
                    “sha256”: operation[“sha256”],
                    “message”: “File created.”,
                })

                print(f”CREATE   {relative}”)
                continue

            if action == “REPLACE”:
                if not target.exists():
                    raise AgentError(
                        “Replacement target disappeared after planning.”
                    )

                backup = backup_file(root, target, “replaced”)

                atomic_write(root, relative, operation[“payload”])

                results.append({
                    “path”: relative,
                    “action”: action,
                    “status”: “replaced”,
                    “backup”: backup.relative_to(root).as_posix(),
                    “sha256”: operation[“sha256”],
                    “message”: “File replaced after backup.”,
                })

                print(f”REPLACE  {relative}”)
                continue

            if action == “DELETE”:
                if not target.exists():
                    raise AgentError(
                        “Deletion target disappeared after planning.”
                    )

                backup = backup_file(root, target, “deleted”)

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

            raise AgentError(f”Unknown operation: {action}”)

        except Exception as exc:
            has_errors = True

            results.append({
                “path”: relative,
                “action”: action,
                “status”: “failed”,
                “message”: str(exc),
            })

            print_error(f”{relative}: {exc}”)

    return results, has_errors


# =============================================================================
# WORKFLOW HANDLER REGISTRY
# =============================================================================

class MedOrbitsAgent:
    def __init__(
        self,
        root: Path,
        apply: bool = False,
        force: bool = False,
        allow_delete: bool = False,
    ):
        self.root = root
        self.apply = apply
        self.force = force
        self.allow_delete = allow_delete

        self.started_at = timestamp()

        self.package: dict[str, Any] | None = None
        self.plan: dict[str, Any] | None = None
        self.workflow: dict[str, Any] | None = None
        self.inventory: dict[str, Any] | None = None
        self.validation: dict[str, Any] | None = None

        self.operations: list[dict[str, Any]] = []
        self.results: list[dict[str, Any]] = []
        self.errors: list[str] = []
        self.warnings: list[str] = []

        self.handler_registry: dict[
            str,
            Callable[[], None],
        ] = {}

        self.register_handlers()

    def register_handlers(self) -> None:
        self.handler_registry = {
            “config.validate”: self.handle_config_validate,
            “repository.resolve_root”: self.handle_resolve_root,
            “handlers.register”: self.handle_register,
            “repository.inventory”: self.handle_inventory,
            “workflow.validate”: self.handle_workflow_validate,
            “tasks.prepare”: self.handle_tasks_prepare,
            “tasks.execute”: self.handle_tasks_execute,
            “reports.write”: self.handle_reports_write,
            “logs.write”: self.handle_logs_write,
        }

    def record(
        self,
        task: str,
        status: str,
        message: str,
        **extra: Any,
    ) -> None:
        self.results.append({
            “task”: task,
            “status”: status,
            “message”: message,
            “timestamp”: timestamp(),
            **extra,
        })

    def handle_resolve_root(self) -> None:
        self.root = safe_root(self.root)
        self.record(
            “repository.resolve_root”,
            “success”,
            “Repository root resolved.”,
        )

    def handle_register(self) -> None:
        if set(self.handler_registry) != ALLOWED_HANDLERS:
            raise AgentError(“Handler registry does not match allowlist.”)

        self.record(
            “handlers.register”,
            “success”,
            f”{len(self.handler_registry)} handlers registered.”,
        )

    def handle_config_validate(self) -> None:
        self.package = validate_package(self.root)

        self.record(
            “config.validate”,
            “success”,
            f”Validated MedOrbits {self.package[‘version’]}.”,
        )

    def handle_inventory(self) -> None:
        self.inventory = build_inventory(self.root)

        self.record(
            “repository.inventory”,
            “success”,
            f”{self.inventory[‘file_count’]} files inventoried.”,
        )

    def handle_workflow_validate(self) -> None:
        if self.workflow is None:
            self.workflow = load_workflow(self.root)

        tasks = validate_workflow(self.workflow)
        order_workflow_tasks(tasks)

        self.record(
            “workflow.validate”,
            “success”,
            f”{len(tasks)} workflow tasks validated.”,
        )

    def handle_tasks_prepare(self) -> None:
        self.plan = load_plan(self.root)

        self.validation = validate_repository(self.root)

        if not self.validation[“valid”]:
            raise AgentError(
                “Repository validation failed. Review the errors.”
            )

        self.warnings.extend(self.validation[“warnings”])

        self.operations = build_operations(
            self.root,
            self.plan,
            force=self.force,
            allow_delete=self.allow_delete,
        )

        self.record(
            “tasks.prepare”,
            “success”,
            f”{len(self.operations)} file operations prepared.”,
        )

        print_plan(self.operations)

    def handle_tasks_execute(self) -> None:
        if not self.apply:
            self.record(
                “tasks.execute”,
                “planned”,
                “Dry-run: no project files changed.”,
            )
            return

        results, has_errors = apply_operations(
            self.root,
            self.operations,
        )

        self.results.extend({
            “task”: result[“path”],
            “status”: result[“status”],
            “message”: result[“message”],
            “timestamp”: timestamp(),
            “action”: result[“action”],
            “backup”: result.get(“backup”),
            “sha256”: result.get(“sha256”),
        } for result in results)

        if has_errors:
            raise AgentError(“One or more file operations failed.”)

        self.record(
            “tasks.execute”,
            “success”,
            “All eligible operations completed.”,
        )

    def report_path(self) -> Path:
        return safe_target(
            self.root,
            f”{REPORT_DIRECTORY}/start-report.json”,
        )

    def log_path(self) -> Path:
        return safe_target(
            self.root,
            f”{LOG_DIRECTORY}/start.log.jsonl”,
        )

    def build_report(self, status: str) -> dict[str, Any]:
        return {
            “agent”: “MedOrbits Local Agent”,
            “agent_version”: VERSION,
            “project”: “medorbits”,
            “status”: status,
            “mode”: “apply” if self.apply else “dry-run”,
            “started_at”: self.started_at,
            “completed_at”: timestamp(),
            “repository_root”: str(self.root),
            “package”: {
                “name”: self.package.get(“name”),
                “version”: self.package.get(“version”),
            } if self.package else None,
            “plan”: self.plan,
            “operations”: [
                {
                    key: value
                    for key, value in operation.items()
                    if key != “payload”
                }
                for operation in self.operations
            ],
            “inventory”: {
                “file_count”: self.inventory.get(“file_count”, 0),
                “extensions”: self.inventory.get(“extensions”, {}),
                “limit_reached”: self.inventory.get(
                    “limit_reached”, False
                ),
            } if self.inventory else None,
            “validation”: self.validation,
            “task_results”: self.results,
            “errors”: self.errors,
            “warnings”: self.warnings,
        }

    def handle_reports_write(self) -> None:
        status = “failed” if self.errors else (
            “completed” if self.apply else “planned”
        )

        write_json_atomic(
            self.report_path(),
            self.build_report(status),
        )

        self.record(
            “reports.write”,
            “success”,
            “Execution report written.”,
        )

    def handle_logs_write(self) -> None:
        append_jsonl(self.log_path(), self.results)

        self.record(
            “logs.write”,
            “success”,
            “Execution log updated.”,
        )

    def run_handler(self, handler: str) -> None:
        callback = self.handler_registry.get(handler)

        if callback is None:
            raise AgentError(f”Unregistered handler: {handler}”)

        callback()

    def execute_workflow(self) -> int:
        print(“=“ * 76)
        print(f”MEDORBITS LOCAL AGENT {VERSION}”)
        print(“=“ * 76)
        print(f”Repository: {self.root}”)
        print(f”Mode: {‘APPLY’ if self.apply else ‘DRY RUN’}”)
        print(f”Force replacement: {self.force}”)
        print(f”Deletion authorized: {self.allow_delete}”)
        print()

        try:
            self.workflow = load_workflow(self.root)

            tasks = order_workflow_tasks(
                validate_workflow(self.workflow)
            )

            completed: set[str] = set()

            for task in tasks:
                task_id = task[“id”]
                handler = task[“handler”]
                dependencies = task.get(“depends_on”, [])

                if not set(dependencies).issubset(completed):
                    raise AgentError(
                        f”Dependencies not completed for {task_id}.”
                    )

                print(f”RUN      {task_id} [{handler}]”)

                try:
                    self.run_handler(handler)
                except Exception as exc:
                    self.errors.append(f”{task_id}: {exc}”)

                    self.record(
                        task_id,
                        “failed”,
                        str(exc),
                    )

                    print_error(f”{task_id}: {exc}”)

                    # Stop tasks that depend on failed work.
                    # Independent workflow tasks can continue.
                    continue

                completed.add(task_id)

            failed_ids = {
                item[“task”]
                for item in self.results
                if item[“status”] == “failed”
            }

            if self.errors:
                status = “completed_with_errors”
            else:
                status = “completed” if self.apply else “planned”

            # Ensure a final report exists even when a handler fails.
            try:
                write_json_atomic(
                    self.report_path(),
                    self.build_report(status),
                )

                append_jsonl(self.log_path(), self.results)

            except Exception as exc:
                print_error(f”Final reporting failed: {exc}”)
                self.errors.append(f”Final reporting: {exc}”)
                status = “completed_with_errors”

            print()
            print(“=“ * 76)
            print(f”STATUS: {status.upper()}”)
            print(f”REPORT: {REPORT_DIRECTORY}/start-report.json”)
            print(f”LOG:    {LOG_DIRECTORY}/start.log.jsonl”)
            print(f”ERRORS: {len(self.errors)}”)
            print(f”WARNINGS: {len(self.warnings)}”)
            print(“=“ * 76)

            return 1 if self.errors else 0

        except Exception as exc:
            self.errors.append(str(exc))
            print_error(str(exc))
            return 1


# =============================================================================
# COMMANDS
# =============================================================================

def command_status(root: Path) -> int:
    print(f”MedOrbits Local Agent {VERSION}”)
    print(f”Repository: {root}”)
    print(f”Python: {sys.version.split()[0]}”)
    print(f”PyYAML: {‘available’ if yaml else ‘missing’}”)

    for relative in (
        “package.json”,
        “scripts/autobot-plan.json”,
        “local-agent/agent.py”,
        “local-agent/workflows/start.yml”,
        “pages”,
        “src/modules”,
    ):
        path = safe_target(root, relative)

        print(
            f”{‘FOUND’ if path.exists() else ‘MISSING’:8} {relative}”
        )

    return 0


def command_inventory(root: Path) -> int:
    inventory = build_inventory(root)

    for relative in inventory[“files”]:
        print(relative)

    print(f”\n{inventory[‘file_count’]} file(s) listed.”)

    if inventory[“limit_reached”]:
        print(“WARNING: Inventory limit reached.”)

    return 0


def command_validate(root: Path) -> int:
    package = validate_package(root)
    plan = load_plan(root)
    workflow = load_workflow(root)

    tasks = order_workflow_tasks(
        validate_workflow(workflow)
    )

    validation = validate_repository(root)

    print(f”Package: {package[‘name’]} {package[‘version’]}”)
    print(f”Workflow tasks: {len(tasks)}”)

    print(
        “Plan entries: “
        f”{sum(len(plan[key]) for key in PLAN_FIELDS if key in plan and isinstance(plan[key], list))}”
    )

    print(f”Repository valid: {validation[‘valid’]}”)

    for error in validation[“errors”]:
        print_error(error)

    for warning in validation[“warnings”]:
        print(f”WARN: {warning}”)

    return 0 if validation[“valid”] else 1


def command_plan(root: Path) -> int:
    package = validate_package(root)
    plan = load_plan(root)

    operations = build_operations(
        root,
        plan,
        force=False,
        allow_delete=False,
    )

    print(f”MedOrbits {package[‘version’]}”)
    print_plan(operations)
    print(“\nDry-run only. No files were changed.”)

    return 0


# =============================================================================
# CLI
# =============================================================================

def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog=“agent.py”,
        description=“MedOrbits automated repository agent”,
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
        help=“Execute the configured workflow.”,
    )

    start.add_argument(
        “—apply”,
        action=“store_true”,
        help=“Apply eligible file operations.”,
    )

    start.add_argument(
        “—yes”,
        action=“store_true”,
        help=“Allow unattended execution with —apply.”,
    )

    start.add_argument(
        “—force”,
        action=“store_true”,
        help=“Back up and replace existing generated files.”,
    )

    start.add_argument(
        “—allow-delete”,
        action=“store_true”,
        help=“Authorize deletion of exact plan-listed files.”,
    )

    subparsers.add_parser(“plan”, help=“Preview planned operations.”)
    subparsers.add_parser(“status”, help=“Show agent status.”)
    subparsers.add_parser(“validate”, help=“Validate project configuration.”)
    subparsers.add_parser(“inventory”, help=“Inventory repository files.”)

    return parser


def main(argv: list[str] | None = None) -> int:
    if sys.version_info < MIN_PYTHON:
        print_error(“Python 3.12 or newer is required.”)
        return 2

    parser = build_parser()
    args = parser.parse_args(argv)

    if args.command == “start”:
        if args.yes and not args.apply:
            parser.error(“—yes requires —apply.”)

        if args.force and not args.apply:
            parser.error(“—force requires —apply.”)

        if args.allow_delete and not args.apply:
            parser.error(“—allow-delete requires —apply.”)

    try:
        root = safe_root(args.root)

        if args.command == “status”:
            return command_status(root)

        if args.command == “inventory”:
            return command_inventory(root)

        if args.command == “validate”:
            return command_validate(root)

        if args.command == “plan”:
            return command_plan(root)

        if args.command == “start”:
            if args.apply and not args.yes:
                print(
                    “WARNING: Apply mode changes eligible project files.”
                )
                print(“Backups are created for replacements and deletions.”)

                confirmation = input(
                    “Type APPLY to continue: “
                ).strip()

                if confirmation != “APPLY”:
                    print(“Cancelled. No files changed.”)
                    return 0

            agent = MedOrbitsAgent(
                root=root,
                apply=args.apply,
                force=args.force,
                allow_delete=args.allow_delete,
            )

            return agent.execute_workflow()

    except (AgentError, OSError, ValueError, RuntimeError) as exc:
        print_error(str(exc))
        return 2

    return 2


if __name__ == “__main__”:
    raise SystemExit(main())
