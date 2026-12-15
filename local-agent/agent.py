#!/usr/bin/env python3
“””
MedOrbits Local Agent
=====================

File: /local-agent/agent.py
Version: 1.4.0

Purpose:
    Inspect, validate, catalogue and generate repository files.
    Load and execute the MedOrbits Local Agent startup workflow.

Runtime:
    Python >= 3.12

Dependency:
    PyYAML >= 6.0

Startup:
    python local-agent/agent.py start

Safety:
    - Repository-root confinement.
    - No arbitrary shell execution.
    - No network access.
    - No automatic package installation.
    - No deployment or Git operations.
    - Startup only performs inspection and writes local reports/logs.
    - File generation requires an explicit command.
    - Existing files are skipped unless —force is supplied.
    - Replacements are backed up before writing.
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


VERSION = “1.4.0”
MIN_PYTHON = (3, 12)

MAX_SPEC_BYTES = 2_000_000
MAX_FILE_BYTES = 5_000_000
MAX_FILES_PER_SPEC = 500
MAX_INVENTORY_FILES = 100_000

WORKFLOW_RELATIVE = “local-agent/workflows/start.yml”
AGENT_RELATIVE = “local-agent/agent.py”

SKIP = {
    “.git”,
    “.hg”,
    “.svn”,
    “node_modules”,
    “vendor”,
    “.venv”,
    “venv”,
    “__pycache__”,
    “dist”,
    “build”,
    “.next”,
    “.nuxt”,
    “.local-agent”,
    “.medorbits-local-agent”,
    “coverage”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “.tox”,
    “.nox”,
    “.cache”,
    “.turbo”,
}

KINDS = {
    “text”,
    “json”,
    “html”,
    “css”,
    “js”,
    “python”,
    “markdown”,
    “env”,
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


class AgentError(Exception):
    “””Raised for invalid or unsafe agent operations.”””


# =============================================================================
# GENERAL UTILITIES
# =============================================================================

def utc_now() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat()


def json_default(value: Any) -> str:
    return str(value)


def write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)

    temporary = path.with_name(path.name + “.tmp”)

    payload = json.dumps(
        data,
        ensure_ascii=False,
        indent=2,
        default=json_default,
    ) + “\n”

    temporary.write_text(payload, encoding=“utf-8”)
    os.replace(temporary, path)


def safe_root(value: str | Path) -> Path:
    try:
        root = Path(value).expanduser().resolve(strict=True)
    except (OSError, RuntimeError) as exc:
        raise AgentError(f”Cannot resolve repository root: {exc}”) from exc

    if not root.is_dir():
        raise AgentError(f”Not a directory: {root}”)

    return root


def validate_relative_path(relative: str) -> Path:
    if not isinstance(relative, str) or not relative.strip():
        raise AgentError(“A non-empty relative path is required.”)

    if “\x00” in relative or “\\” in relative:
        raise AgentError(f”Invalid repository path: {relative}”)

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
        raise AgentError(f”Path escapes repository: {relative}”) from exc

    return output


def ensure_regular_file(path: Path) -> None:
    try:
        metadata = path.lstat()
    except OSError as exc:
        raise AgentError(f”Cannot inspect file {path}: {exc}”) from exc

    if stat.S_ISLNK(metadata.st_mode):
        raise AgentError(f”Symbolic links are prohibited: {path}”)

    if not stat.S_ISREG(metadata.st_mode):
        raise AgentError(f”Not a regular file: {path}”)


def is_sensitive(path: Path) -> bool:
    name = path.name.lower()

    return (
        name in SENSITIVE_NAMES
        or name.startswith(“.env”)
        or (
            name.startswith(“service-account”)
            and name.endswith(“.json”)
        )
        or path.suffix.lower() in SENSITIVE_SUFFIXES
    )


# =============================================================================
# YAML WORKFLOW LOADER
# =============================================================================

def load_workflow(root: Path) -> dict[str, Any]:
    if yaml is None:
        raise AgentError(
            “PyYAML is required to load start.yml. “
            “Install it using: python -m pip install PyYAML”
        )

    path = safe_target(root, WORKFLOW_RELATIVE)

    if not path.is_file():
        raise AgentError(
            f”Startup workflow not found: {WORKFLOW_RELATIVE}”
        )

    ensure_regular_file(path)

    if path.stat().st_size > MAX_SPEC_BYTES:
        raise AgentError(“Workflow file exceeds the permitted size.”)

    try:
        raw = path.read_text(encoding=“utf-8”)
        data = yaml.safe_load(raw)
    except (OSError, UnicodeError, yaml.YAMLError) as exc:
        raise AgentError(f”Cannot parse startup workflow: {exc}”) from exc

    if not isinstance(data, dict):
        raise AgentError(“Workflow root must be a YAML object.”)

    return data


def validate_workflow_structure(
    workflow: dict[str, Any],
) -> list[dict[str, Any]]:
    metadata = workflow.get(“workflow”)

    if not isinstance(metadata, dict):
        raise AgentError(“Missing workflow configuration object.”)

    if metadata.get(“enabled”) is not True:
        raise AgentError(“The startup workflow is disabled.”)

    tasks = metadata.get(“tasks”)

    if not isinstance(tasks, list) or not tasks:
        raise AgentError(“Workflow must contain a non-empty tasks list.”)

    if len(tasks) > MAX_FILES_PER_SPEC:
        raise AgentError(“Workflow contains too many tasks.”)

    seen: set[str] = set()

    for task in tasks:
        if not isinstance(task, dict):
            raise AgentError(“Every workflow task must be an object.”)

        task_id = task.get(“id”)
        handler = task.get(“handler”)
        dependencies = task.get(“depends_on”, [])

        if not isinstance(task_id, str) or not task_id.strip():
            raise AgentError(“Every task requires a valid id.”)

        if task_id in seen:
            raise AgentError(f”Duplicate workflow task: {task_id}”)

        seen.add(task_id)

        if handler not in ALLOWED_HANDLERS:
            raise AgentError(
                f”Handler is not allowlisted: {handler}”
            )

        if not isinstance(dependencies, list):
            raise AgentError(
                f”Dependencies must be a list: {task_id}”
            )

        if not all(isinstance(item, str) for item in dependencies):
            raise AgentError(
                f”Invalid dependency declaration: {task_id}”
            )

    for task in tasks:
        for dependency in task.get(“depends_on”, []):
            if dependency not in seen:
                raise AgentError(
                    f”Unknown dependency {dependency} in {task[‘id’]}”
                )

    return tasks


def topological_order(tasks: list[dict[str, Any]]) -> list[dict[str, Any]]:
    task_map = {task[“id”]: task for task in tasks}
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

def iter_files(root: Path):
    yielded = 0

    for current, directories, filenames in os.walk(
        root,
        followlinks=False,
    ):
        base = Path(current)

        directories[:] = sorted(
            name
            for name in directories
            if name not in SKIP
            and not (base / name).is_symlink()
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

            yielded += 1

            if yielded >= MAX_INVENTORY_FILES:
                return


def collect_inventory(root: Path) -> dict[str, Any]:
    files: list[str] = []
    extensions: dict[str, int] = {}

    for path in iter_files(root):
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
# STARTUP WORKFLOW ENGINE
# =============================================================================

class LocalAgent:
    def __init__(self, root: Path):
        self.root = root
        self.started_at = utc_now()
        self.workflow: dict[str, Any] = {}
        self.tasks: list[dict[str, Any]] = []
        self.inventory: dict[str, Any] = {}
        self.registered_handlers: set[str] = set()
        self.results: list[dict[str, Any]] = []
        self.errors: list[str] = []
        self.warnings: list[str] = []

        self.state = {
            “agent”: “MedOrbits Local Agent”,
            “version”: VERSION,
            “status”: “initialized”,
            “repository_root”: str(root),
            “started_at”: self.started_at,
        }

    def log_result(
        self,
        task_id: str,
        handler: str,
        status: str,
        message: str,
    ) -> None:
        self.results.append({
            “task_id”: task_id,
            “handler”: handler,
            “status”: status,
            “message”: message,
            “timestamp”: utc_now(),
        })

    def handle_config_validate(self, task: dict[str, Any]) -> str:
        agent_path = safe_target(self.root, AGENT_RELATIVE)

        if not agent_path.is_file():
            raise AgentError(“Agent entrypoint does not exist.”)

        ensure_regular_file(agent_path)

        if sys.version_info < MIN_PYTHON:
            raise AgentError(“Python 3.12 or newer is required.”)

        return “Agent entrypoint and Python runtime validated.”

    def handle_repository_resolve_root(
        self,
        task: dict[str, Any],
    ) -> str:
        resolved = self.root.resolve(strict=True)

        if not resolved.is_dir():
            raise AgentError(“Repository root is not a directory.”)

        return f”Repository root verified: {resolved}”

    def handle_handlers_register(
        self,
        task: dict[str, Any],
    ) -> str:
        self.registered_handlers = set(ALLOWED_HANDLERS)

        return (
            f”{len(self.registered_handlers)} approved handlers registered.”
        )

    def handle_repository_inventory(
        self,
        task: dict[str, Any],
    ) -> str:
        self.inventory = collect_inventory(self.root)

        return (
            f”{self.inventory[‘file_count’]} repository files inventoried.”
        )

    def handle_workflow_validate(
        self,
        task: dict[str, Any],
    ) -> str:
        self.tasks = validate_workflow_structure(self.workflow)

        return (
            f”Workflow validated: {len(self.tasks)} task definitions.”
        )

    def handle_tasks_prepare(
        self,
        task: dict[str, Any],
    ) -> str:
        self.tasks = topological_order(self.tasks)

        return (
            f”Execution plan prepared: {len(self.tasks)} ordered tasks.”
        )

    def handle_tasks_execute(
        self,
        task: dict[str, Any],
    ) -> str:
        return “Task execution coordinator reached.”

    def dispatch(
        self,
        task: dict[str, Any],
    ) -> str:
        handler = task[“handler”]

        if handler not in self.registered_handlers:
            raise AgentError(
                f”Handler has not been registered: {handler}”
            )

        if handler in {“reports.write”, “logs.write”}:
            return “Deferred until workflow completion.”

        method_name = “handle_” + handler.replace(“.”, “_”)
        method = getattr(self, method_name, None)

        if method is None:
            raise AgentError(
                f”No implementation exists for handler: {handler}”
            )

        return method(task)

    def execute(self) -> int:
        self.workflow = load_workflow(self.root)

        metadata = self.workflow[“workflow”]

        if metadata.get(“version”) is None:
            raise AgentError(“Workflow version is missing.”)

        self.tasks = validate_workflow_structure(self.workflow)

        ordered_tasks = topological_order(self.tasks)

        self.state[“workflow_id”] = metadata.get(“id”)
        self.state[“workflow_version”] = metadata.get(“version”)
        self.state[“status”] = “running”

        print(f”MedOrbits Local Agent {VERSION}”)
        print(f”Repository: {self.root}”)
        print(f”Workflow: {metadata.get(‘name’, ‘Unnamed workflow’)}”)
        print(“-“ * 65)

        task_results: dict[str, str] = {}

        for task in ordered_tasks:
            task_id = task[“id”]
            handler = task[“handler”]

            dependencies = task.get(“depends_on”, [])

            failed_dependencies = [
                dependency
                for dependency in dependencies
                if task_results.get(dependency) != “success”
            ]

            if failed_dependencies:
                message = (
                    “Skipped because dependencies failed: “
                    + “, “.join(failed_dependencies)
                )

                task_results[task_id] = “skipped”
                self.log_result(
                    task_id,
                    handler,
                    “skipped”,
                    message,
                )

                print(f”SKIP  {task_id}: {message}”)
                continue

            try:
                message = self.dispatch(task)

                task_results[task_id] = “success”

                self.log_result(
                    task_id,
                    handler,
                    “success”,
                    message,
                )

                print(f”OK    {task_id}: {message}”)

            except Exception as exc:
                task_results[task_id] = “failed”
                message = str(exc)

                self.errors.append(
                    f”{task_id}: {message}”
                )

                self.log_result(
                    task_id,
                    handler,
                    “failed”,
                    message,
                )

                print(
                    f”FAIL  {task_id}: {message}”,
                    file=sys.stderr,
                )

                if task.get(“required”, False):
                    self.state[“status”] = “failed”
                    self.save_outputs()
                    return 1

        self.state[“completed_at”] = utc_now()

        failed = any(
            result[“status”] == “failed”
            for result in self.results
        )

        skipped = any(
            result[“status”] == “skipped”
            for result in self.results
        )

        if failed:
            self.state[“status”] = “completed_with_errors”
        elif skipped:
            self.state[“status”] = “completed_with_errors”
        else:
            self.state[“status”] = “completed”

        self.save_outputs()

        print(“-“ * 65)
        print(f”Startup status: {self.state[‘status’]}”)
        print(f”Tasks recorded: {len(self.results)}”)
        print(f”Errors: {len(self.errors)}”)

        print(
            “Report: .medorbits-local-agent/reports/start-report.json”
        )
        print(
            “Log:    .medorbits-local-agent/logs/start.log.jsonl”
        )

        return 1 if failed else 0

    def save_outputs(self) -> None:
        output_root = self.root / “.medorbits-local-agent”

        report = {
            **self.state,
            “task_results”: self.results,
            “errors”: self.errors,
            “warnings”: self.warnings,
            “inventory_summary”: {
                “file_count”: self.inventory.get(“file_count”, 0),
                “extensions”: self.inventory.get(“extensions”, {}),
                “limit_reached”: self.inventory.get(
                    “limit_reached”,
                    False,
                ),
            },
        }

        report_path = (
            output_root / “reports” / “start-report.json”
        )

        log_path = (
            output_root / “logs” / “start.log.jsonl”
        )

        try:
            write_json(report_path, report)

            log_path.parent.mkdir(
                parents=True,
                exist_ok=True,
            )

            with log_path.open(“a”, encoding=“utf-8”) as stream:
                for result in self.results:
                    stream.write(
                        json.dumps(result, ensure_ascii=False) + “\n”
                    )

        except OSError as exc:
            print(
                f”WARNING: Could not write startup outputs: {exc}”,
                file=sys.stderr,
            )


# =============================================================================
# JSON SPECIFICATION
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


def parse_json(raw: str, source: str) -> Any:
    try:
        return json.loads(
            raw,
            object_pairs_hook=reject_duplicate_json_keys,
            parse_constant=lambda value: (
                (_ for _ in ()).throw(
                    AgentError(f”Invalid JSON constant: {value}”)
                )
            ),
        )
    except (json.JSONDecodeError, RecursionError, AgentError) as exc:
        raise AgentError(f”Invalid JSON in {source}: {exc}”) from exc


def load_spec(path: Path) -> dict[str, Any]:
    ensure_regular_file(path)

    if path.stat().st_size > MAX_SPEC_BYTES:
        raise AgentError(“Specification exceeds permitted size.”)

    try:
        raw = path.read_text(encoding=“utf-8”)
    except (OSError, UnicodeError) as exc:
        raise AgentError(f”Cannot read specification: {exc}”) from exc

    data = parse_json(raw, str(path))

    if not isinstance(data, dict):
        raise AgentError(“Specification must be a JSON object.”)

    entries = data.get(“files”)

    if not isinstance(entries, list):
        raise AgentError(“Specification must contain a files array.”)

    if len(entries) > MAX_FILES_PER_SPEC:
        raise AgentError(“Too many files in specification.”)

    seen: set[str] = set()

    for index, item in enumerate(entries, start=1):
        if not isinstance(item, dict):
            raise AgentError(f”Entry {index} must be an object.”)

        relative = item.get(“path”)

        validate_relative_path(relative)

        if relative.casefold() in seen:
            raise AgentError(f”Duplicate specification path: {relative}”)

        seen.add(relative.casefold())

        kind = item.get(“kind”, “text”)

        if not isinstance(kind, str) or kind.lower() not in KINDS:
            raise AgentError(f”Unsupported file kind: {kind}”)

        if “content” in item and not isinstance(item[“content”], str):
            raise AgentError(f”Content must be a string: {relative}”)

    return data


def render(item: dict[str, Any]) -> bytes:
    relative = item[“path”]
    kind = item.get(“kind”, “text”).lower()

    if kind == “json”:
        if “data” not in item:
            raise AgentError(f”JSON entry requires data: {relative}”)

        content = json.dumps(
            item[“data”],
            ensure_ascii=False,
            indent=2,
            allow_nan=False,
        ) + “\n”

    elif “content” in item:
        content = item[“content”]

    elif kind == “python”:
        content = (
            ‘”””Generated Python module.”””\n’
            “from __future__ import annotations\n\n”
            “def main() -> int:\n”
            “    return 0\n\n”
            ‘if __name__ == “__main__”:\n’
            “    raise SystemExit(main())\n”
        )

    elif kind == “js”:
        content = ‘”use strict”;\n’

    elif kind == “css”:
        content = “/* Generated stylesheet */\n”

    elif kind == “markdown”:
        content = f”# {Path(relative).stem.replace(‘-‘, ‘ ‘).title()}\n\n”

    elif kind == “html”:
        title = Path(relative).stem.replace(“-“, “ “).title()
        content = (
            “<!doctype html>\n”
            ‘<html lang=“en”>\n’
            “<head>\n”
            ‘  <meta charset=“utf-8”>\n’
            ‘  <meta name=“viewport” content=“width=device-width, initial-scale=1”>\n’
            f”  <title>{title}</title>\n”
            “</head>\n”
            “<body>\n”
            f”  <main><h1>{title}</h1></main>\n”
            “</body>\n”
            “</html>\n”
        )

    elif kind == “env”:
        content = “# Template only. Do not commit secrets.\n”

    else:
        content = “”

    payload = content.encode(“utf-8”)

    if len(payload) > MAX_FILE_BYTES:
        raise AgentError(f”Generated file too large: {relative}”)

    return payload


def atomic_write(root: Path, relative: str, payload: bytes) -> None:
    target = safe_target(root, relative)

    target.parent.mkdir(parents=True, exist_ok=True)

    target = safe_target(root, relative)

    if target.exists():
        ensure_regular_file(target)

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=“.local-agent-“,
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


def backup_existing(root: Path, target: Path) -> Path:
    target = target.resolve(strict=True)
    ensure_regular_file(target)

    relative = target.relative_to(root)

    stamp = dt.datetime.now(
        dt.timezone.utc
    ).strftime(“%Y%m%dT%H%M%S-%fZ”)

    backup_relative = (
        Path(“.local-agent”)
        / “backups”
        / stamp
        / relative
    )

    backup = safe_target(root, backup_relative.as_posix())
    backup.parent.mkdir(parents=True, exist_ok=True)

    backup = safe_target(root, backup_relative.as_posix())

    if backup.exists():
        raise AgentError(f”Backup already exists: {backup}”)

    shutil.copy2(target, backup)

    return backup


def generate(
    root: Path,
    specfile: Path,
    apply: bool,
    force: bool,
) -> int:
    spec = load_spec(specfile)

    plan: list[tuple[str, bytes, str]] = []
    errors: list[str] = []

    for item in spec[“files”]:
        relative = item[“path”]

        try:
            target = safe_target(root, relative)

            if is_sensitive(target):
                raise AgentError(“Sensitive file path prohibited.”)

            payload = render(item)

            if target.exists():
                ensure_regular_file(target)
                action = “REPLACE” if force else “SKIP”
            else:
                action = “CREATE”

            plan.append((relative, payload, action))

        except Exception as exc:
            errors.append(f”{relative}: {exc}”)

    if errors:
        for error in errors:
            print(f”ERROR {error}”, file=sys.stderr)

        raise AgentError(“Generation cancelled; preflight failed.”)

    if not apply:
        for relative, payload, action in plan:
            print(f”{action} {relative} ({len(payload)} bytes)”)

        print(“Dry-run complete. No files were written.”)
        return 0

    written = 0
    skipped = 0
    backups = 0

    for relative, payload, action in plan:
        target = safe_target(root, relative)

        if action == “SKIP”:
            print(f”SKIP {relative}”)
            skipped += 1
            continue

        if action == “CREATE” and target.exists():
            raise AgentError(
                f”Creation target appeared during generation: {relative}”
            )

        if action == “REPLACE”:
            backup = backup_existing(root, target)
            backups += 1
            print(f”BACKUP {backup.relative_to(root)}”)

        atomic_write(root, relative, payload)

        print(f”{action} {relative}”)
        written += 1

    print(
        f”Generation completed: {written} written, “
        f”{skipped} skipped, {backups} backups.”
    )

    return 0


# =============================================================================
# REPOSITORY VALIDATION
# =============================================================================

def validate(root: Path) -> int:
    errors: list[str] = []
    warnings: list[str] = []

    counts = {
        “json”: 0,
        “python”: 0,
    }

    for path in iter_files(root):
        relative = path.relative_to(root).as_posix()

        try:
            if path.stat().st_size > MAX_FILE_BYTES:
                warnings.append(f”Large file skipped: {relative}”)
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
                    errors.append(f”JSON {relative}: {exc}”)

            elif suffix == “.py”:
                counts[“python”] += 1

                try:
                    ast.parse(
                        path.read_text(encoding=“utf-8”),
                        filename=relative,
                    )
                except Exception as exc:
                    errors.append(f”PYTHON {relative}: {exc}”)

        except OSError as exc:
            warnings.append(f”READ {relative}: {exc}”)

    print(json.dumps(counts, indent=2))

    for error in errors:
        print(f”ERROR {error}”)

    for warning in warnings:
        print(f”WARN {warning}”)

    print(f”{len(errors)} error(s), {len(warnings)} warning(s).”)

    return 1 if errors else 0


# =============================================================================
# STATUS AND INVENTORY
# =============================================================================

def status(root: Path) -> int:
    print(f”MedOrbits Local Agent {VERSION}”)
    print(f”Repository: {root}”)

    for relative in (
        “package.json”,
        “server.js”,
        “manifest.json”,
        “local-agent/agent.py”,
        “local-agent/workflows/start.yml”,
        “local-agent/config”,
        “local-agent/core”,
        “local-agent/services”,
        “local-agent/tests”,
    ):
        path = root / relative

        print(
            f”{‘FOUND’ if path.exists() else ‘MISSING’}  {relative}”
        )

    print(f”Python: {sys.version.split()[0]}”)
    print(f”PyYAML: {‘available’ if yaml else ‘not installed’}”)

    return 0


def inventory(root: Path) -> int:
    result = collect_inventory(root)

    for relative in result[“files”]:
        print(relative)

    print(f”\n{result[‘file_count’]} file(s) listed.”)

    if result[“limit_reached”]:
        print(“WARNING: Inventory limit reached.”)

    return 0


# =============================================================================
# COMMAND LINE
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
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits Local Agent {VERSION}”,
    )

    commands = parser.add_subparsers(
        dest=“cmd”,
        required=True,
    )

    commands.add_parser(“start”, help=“Load and execute start.yml.”)
    commands.add_parser(“status”, help=“Show agent and repository status.”)
    commands.add_parser(“validate”, help=“Validate JSON and Python files.”)
    commands.add_parser(“inventory”, help=“List repository files.”)

    plan = commands.add_parser(“plan”, help=“Preview file generation.”)
    plan.add_argument(“—spec”, required=True)

    create = commands.add_parser(“create”, help=“Generate files.”)
    create.add_argument(“—spec”, required=True)
    create.add_argument(“—dry-run”, action=“store_true”)
    create.add_argument(“—force”, action=“store_true”)

    scaffold = commands.add_parser(
        “scaffold”,
        help=“Generate scaffold files.”,
    )
    scaffold.add_argument(“—spec”, required=True)
    scaffold.add_argument(“—apply”, action=“store_true”)
    scaffold.add_argument(“—force”, action=“store_true”)

    return parser


def main(argv: list[str] | None = None) -> int:
    if sys.version_info < MIN_PYTHON:
        print(
            “ERROR: Python 3.12 or newer is required.”,
            file=sys.stderr,
        )
        return 2

    parser = build_parser()
    args = parser.parse_args(argv)

    try:
        root = safe_root(args.root)

        if args.cmd == “start”:
            return LocalAgent(root).execute()

        if args.cmd == “status”:
            return status(root)

        if args.cmd == “validate”:
            return validate(root)

        if args.cmd == “inventory”:
            return inventory(root)

        specfile = Path(args.spec).expanduser().resolve(strict=True)
        ensure_regular_file(specfile)

        if args.cmd == “plan”:
            return generate(
                root,
                specfile,
                apply=False,
                force=False,
            )

        if args.cmd == “create”:
            return generate(
                root,
                specfile,
                apply=not args.dry_run,
                force=args.force,
            )

        if args.cmd == “scaffold”:
            return generate(
                root,
                specfile,
                apply=args.apply,
                force=args.force,
            )

        parser.error(“Unsupported command.”)

    except (AgentError, OSError, ValueError, RuntimeError) as exc:
        print(f”ERROR: {exc}”, file=sys.stderr)
        return 2

    return 2


if __name__ == “__main__”:
    raise SystemExit(main())
