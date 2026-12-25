#!/usr/bin/env python3
"""
MedOrbits Global -- Repository Automation Orchestrator
=====================================================

File:
    /python/scripts/automation/medorbits_auto.py

Version:
    4.0.0

Requires:
    Python 3.12+

Purpose:
    Coordinate repository inspection, README-guided file generation,
    source validation, structural audits, test/workflow inspection,
    reporting, continuous monitoring, and explicitly authorized Git actions.

Safety model:
    - Inspection and validation are the default operations.
    - Repository paths are resolved and confined to the selected root.
    - Symlinks are not followed during discovery.
    - .medorbits-local-agent/ is excluded from discovery and operations.
    - README instructions are treated as untrusted input.
    - File creation requires --apply.
    - Existing-file replacement requires --allow-overwrite.
    - Deletion requires --allow-delete and an explicit deletion manifest.
    - Git commits require --commit.
    - Git pushes require --push and --allow-git-push.
    - No automatic deployment, database migration, merge, or privilege escalation.
    - Generated reports are written outside the scanned source tree when possible.

README file-generation convention:

    <!-- medorbits:auto-file path="relative/path/file.py" mode="create" -->
    ```python
    # Complete file contents go here.
    ```
    <!-- /medorbits:auto-file -->

Only explicitly marked blocks are eligible for generation. Ordinary README
code examples are never treated as file-generation instructions.

Deletion manifest convention:

    .medorbits-auto-delete.json

    {
      "version": 1,
      "files": [
        "relative/path/obsolete-file.txt"
      ]
    }

The deletion manifest is inert unless --apply --allow-delete are both supplied.

This program does not execute arbitrary README commands, scripts discovered
in the repository, or generated source files.
"""

from __future__ import annotations

import argparse
import ast
import csv
import datetime as dt
import hashlib
import json
import logging
import os
import platform
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import time
import traceback
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Iterable, Sequence
from urllib.parse import unquote, urlsplit
from html.parser import HTMLParser


APP_NAME = "MedOrbits Auto"
APP_VERSION = "4.0.0"
MIN_PYTHON = (3, 12)

AGENT_DIR_NAME = ".medorbits-local-agent"
DELETE_MANIFEST_NAME = ".medorbits-auto-delete.json"

DEFAULT_EXCLUDED_DIRS = {
    ".git",
    ".hg",
    ".svn",
    ".venv",
    "venv",
    "env",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".tox",
    "node_modules",
    "dist",
    "build",
    "coverage",
    ".next",
    ".nuxt",
    ".turbo",
    ".cache",
    AGENT_DIR_NAME,
}

SOURCE_EXTENSIONS = {
    ".py",
    ".js",
    ".mjs",
    ".cjs",
    ".json",
    ".jsonc",
    ".html",
    ".htm",
    ".css",
    ".ts",
    ".tsx",
    ".jsx",
    ".yaml",
    ".yml",
}

README_FILE_MARKER = re.compile(
    r'<!--\s*medorbits:auto-file\s+'
    r'path="(?P<path>[^"]+)"\s+'
    r'mode="(?P<mode>create|replace)"\s*-->'
    r'\s*```(?P<language>[A-Za-z0-9_+-]*)\s*\n'
    r'(?P<content>.*?)'
    r'\n```\s*'
    r'<!--\s*/medorbits:auto-file\s*-->',
    re.DOTALL | re.IGNORECASE,
)

SECRET_PATTERNS = [
    re.compile(
        r"(?i)(api[_-]?key|secret|password|token|authorization)"
        r"(\s*[:=]\s*)([\"']?)[^\s\"',;}]+"
    ),
    re.compile(
        r"(?i)(-----BEGIN [A-Z ]*PRIVATE KEY-----)"
        r".*?(-----END [A-Z ]*PRIVATE KEY-----)",
        re.DOTALL,
    ),
]

STOP_REQUESTED = False


@dataclass
class Finding:
    category: str
    severity: str
    path: str
    message: str
    line: int | None = None
    details: dict[str, Any] = field(default_factory=dict)


@dataclass
class FileProposal:
    path: str
    mode: str
    language: str
    content: str
    source_readme: str


@dataclass
class RunResult:
    run_id: str
    started_at: str
    completed_at: str | None = None
    status: str = "running"
    repository_root: str = ""
    files_scanned: int = 0
    readmes_scanned: int = 0
    references_scanned: int = 0
    findings: list[Finding] = field(default_factory=list)
    proposals: list[FileProposal] = field(default_factory=list)
    actions: list[dict[str, Any]] = field(default_factory=list)
    validation: dict[str, Any] = field(default_factory=dict)
    git: dict[str, Any] = field(default_factory=dict)
    errors: list[str] = field(default_factory=list)


def utc_now() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat().replace("+00:00", "Z")


def make_run_id() -> str:
    stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    return f"medorbits-{stamp}-{os.getpid()}"


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def redact_secrets(value: str) -> str:
    result = value
    for pattern in SECRET_PATTERNS:
        result = pattern.sub(
            lambda match: (
                match.group(1)
                + (match.group(2) if match.lastindex and match.lastindex >= 2 else "")
                + "[REDACTED]"
            ),
            result,
        )
    return result


def log_setup(verbose: bool = False) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)sZ %(levelname)s %(message)s",
        datefmt="%Y-%m-%dT%H:%M:%S",
    )


def request_stop(_signum: int, _frame: Any) -> None:
    global STOP_REQUESTED
    STOP_REQUESTED = True
    logging.warning("Shutdown requested; finishing the current operation.")


def is_inside(path: Path, root: Path) -> bool:
    try:
        path.resolve(strict=False).relative_to(root.resolve(strict=True))
        return True
    except (ValueError, OSError, RuntimeError):
        return False


def safe_relative_path(raw_path: str) -> Path:
    """
    Validate a repository-relative path without accepting traversal,
    absolute paths, Windows drive paths, or the agent-managed directory.
    """
    if not isinstance(raw_path, str) or not raw_path.strip():
        raise ValueError("Path must be a non-empty string.")

    normalized = raw_path.replace("\\", "/").strip()

    if normalized.startswith("/") or re.match(r"^[A-Za-z]:", normalized):
        raise ValueError("Absolute paths are not permitted.")

    parts = [part for part in normalized.split("/") if part not in ("", ".")]

    if not parts:
        raise ValueError("Path does not identify a file.")

    if any(part == ".." for part in parts):
        raise ValueError("Parent-directory traversal is not permitted.")

    if any(part == AGENT_DIR_NAME for part in parts):
        raise ValueError("Agent-managed storage is excluded.")

    if "\x00" in normalized:
        raise ValueError("NUL bytes are not permitted in paths.")

    return Path(*parts)


def resolve_repo_path(root: Path, relative: str, allow_missing: bool = True) -> Path:
    rel = safe_relative_path(relative)
    candidate = root / rel

    # Reject symlinks in every existing path component.
    current = root
    for part in rel.parts:
        current = current / part
        if current.is_symlink():
            raise ValueError(f"Symlink path component is not permitted: {relative}")

    resolved = candidate.resolve(strict=not allow_missing)

    if not is_inside(resolved, root):
        raise ValueError(f"Path escapes repository root: {relative}")

    return resolved


def discover_repository(start: Path) -> Path:
    start = start.resolve()

    if start.is_file():
        start = start.parent

    for candidate in (start, *start.parents):
        if (candidate / ".git").exists():
            return candidate.resolve()

    for marker in ("pyproject.toml", "package.json", ".medorbits-root"):
        for candidate in (start, *start.parents):
            if (candidate / marker).is_file():
                return candidate.resolve()

    raise RuntimeError(
        "Repository root could not be identified. Run from inside the repository "
        "or pass --root."
    )


def should_skip_directory(path: Path, root: Path) -> bool:
    name = path.name
    if name in DEFAULT_EXCLUDED_DIRS:
        return True
    if name == AGENT_DIR_NAME:
        return True
    if not is_inside(path, root):
        return True
    return False


def walk_repository(root: Path) -> Iterable[Path]:
    """
    Deterministic, non-symlink-following repository traversal.
    The .medorbits-local-agent tree is never entered.
    """
    for current, dirs, files in os.walk(root, topdown=True, followlinks=False):
        current_path = Path(current)

        safe_dirs: list[str] = []
        for name in sorted(dirs):
            child = current_path / name
            if child.is_symlink():
                continue
            if should_skip_directory(child, root):
                continue
            safe_dirs.append(name)

        dirs[:] = safe_dirs

        for name in sorted(files):
            path = current_path / name
            if path.is_symlink() or not is_inside(path, root):
                continue
            if path.name == AGENT_DIR_NAME:
                continue
            yield path


def relative_to_root(path: Path, root: Path) -> str:
    return path.relative_to(root).as_posix()


def read_text_safely(path: Path, max_bytes: int = 8 * 1024 * 1024) -> str:
    size = path.stat().st_size
    if size > max_bytes:
        raise ValueError(f"File exceeds read limit ({size} bytes).")
    data = path.read_bytes()
    if b"\x00" in data:
        raise ValueError("Binary or NUL-containing file is not parsed as text.")
    return data.decode("utf-8-sig")


def write_atomic(path: Path, content: bytes, root: Path) -> None:
    if not is_inside(path, root):
        raise ValueError(f"Write target escapes repository: {path}")

    if path.is_symlink():
        raise ValueError(f"Refusing to write through symlink: {path}")

    path.parent.mkdir(parents=True, exist_ok=True)

    if not is_inside(path.parent, root):
        raise ValueError(f"Parent directory escapes repository: {path.parent}")

    fd, temporary_name = tempfile.mkstemp(
        prefix=f".{path.name}.medorbits-",
        suffix=".tmp",
        dir=str(path.parent),
    )
    temporary = Path(temporary_name)

    try:
        with os.fdopen(fd, "wb") as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        if path.exists() and path.is_symlink():
            raise ValueError("Destination became a symlink during write.")

        os.replace(temporary, path)
    finally:
        try:
            temporary.unlink(missing_ok=True)
        except OSError:
            logging.exception("Could not remove temporary file: %s", temporary)


def add_finding(
    result: RunResult,
    category: str,
    severity: str,
    path: str,
    message: str,
    line: int | None = None,
    **details: Any,
) -> None:
    result.findings.append(
        Finding(
            category=category,
            severity=severity,
            path=path,
            message=redact_secrets(message),
            line=line,
            details=details,
        )
    )


def collect_files(root: Path, result: RunResult) -> list[Path]:
    files = list(walk_repository(root))
    result.files_scanned = len(files)
    result.readmes_scanned = sum(
        1 for item in files if item.name.lower() == "readme.md"
    )
    return files


def inspect_readme_proposals(
    root: Path,
    files: Sequence[Path],
    result: RunResult,
) -> None:
    for readme in files:
        if readme.name.lower() not in {"readme.md", "readme"}:
            continue

        rel_readme = relative_to_root(readme, root)

        try:
            content = read_text_safely(readme)
        except (OSError, UnicodeError, ValueError) as exc:
            add_finding(
                result,
                "readme_read_error",
                "warning",
                rel_readme,
                str(exc),
            )
            continue

        for match in README_FILE_MARKER.finditer(content):
            raw_path = match.group("path")
            mode = match.group("mode").lower()
            language = match.group("language").lower()
            file_content = match.group("content")

            try:
                rel = safe_relative_path(raw_path)
                target = resolve_repo_path(root, rel.as_posix())
            except (ValueError, OSError, RuntimeError) as exc:
                add_finding(
                    result,
                    "unsafe_generation_path",
                    "high",
                    rel_readme,
                    f"Rejected README file declaration: {exc}",
                )
                continue

            proposal = FileProposal(
                path=rel.as_posix(),
                mode=mode,
                language=language,
                content=file_content.rstrip("\r\n") + "\n",
                source_readme=rel_readme,
            )
            result.proposals.append(proposal)

            if target.exists():
                if not target.is_file():
                    add_finding(
                        result,
                        "generation_target_not_file",
                        "high",
                        rel.as_posix(),
                        "Declared generation target exists but is not a regular file.",
                    )
                elif mode == "create":
                    add_finding(
                        result,
                        "generation_target_exists",
                        "informational",
                        rel.as_posix(),
                        "README declares create mode, but the target already exists.",
                    )
                else:
                    add_finding(
                        result,
                        "overwrite_requires_authorization",
                        "warning",
                        rel.as_posix(),
                        "README requests replacement; explicit overwrite authorization is required.",
                    )
            else:
                add_finding(
                    result,
                    "missing_declared_file",
                    "medium",
                    rel.as_posix(),
                    f"File is declared by {rel_readme} but does not exist.",
                )


def validate_json_file(path: Path, root: Path, result: RunResult) -> None:
    rel = relative_to_root(path, root)
    try:
        text = read_text_safely(path)
        json.loads(text)
    except json.JSONDecodeError as exc:
        add_finding(
            result,
            "json_syntax_error",
            "high",
            rel,
            exc.msg,
            line=exc.lineno,
            column=exc.colno,
        )
    except (OSError, UnicodeError, ValueError) as exc:
        add_finding(result, "json_read_error", "high", rel, str(exc))


def validate_python_file(path: Path, root: Path, result: RunResult) -> None:
    rel = relative_to_root(path, root)
    try:
        source = read_text_safely(path)
        ast.parse(source, filename=rel, type_comments=True)
    except SyntaxError as exc:
        add_finding(
            result,
            "python_syntax_error",
            "high",
            rel,
            exc.msg,
            line=exc.lineno,
            offset=exc.offset,
        )
    except (OSError, UnicodeError, ValueError) as exc:
        add_finding(result, "python_read_error", "high", rel, str(exc))


def run_node_check(path: Path, root: Path, result: RunResult) -> None:
    node = shutil.which("node")
    if not node:
        add_finding(
            result,
            "javascript_validator_unavailable",
            "informational",
            relative_to_root(path, root),
            "Node.js is unavailable; JavaScript syntax validation was skipped.",
        )
        return

    try:
        completed = subprocess.run(
            [node, "--check", str(path)],
            cwd=root,
            capture_output=True,
            text=True,
            timeout=30,
            check=False,
        )
        if completed.returncode != 0:
            message = (completed.stderr or completed.stdout).strip()
            add_finding(
                result,
                "javascript_syntax_error",
                "high",
                relative_to_root(path, root),
                message[:8000] or "Node.js syntax check failed.",
            )
    except subprocess.TimeoutExpired:
        add_finding(
            result,
            "javascript_validation_timeout",
            "medium",
            relative_to_root(path, root),
            "Node.js syntax validation exceeded 30 seconds.",
        )
    except OSError as exc:
        add_finding(
            result,
            "javascript_validation_error",
            "medium",
            relative_to_root(path, root),
            str(exc),
        )


def validate_schema_if_available(
    path: Path,
    root: Path,
    result: RunResult,
    json_documents: dict[str, Any],
) -> None:
    rel = relative_to_root(path, root)
    document = json_documents.get(rel)
    if not isinstance(document, dict):
        return

    schema_uri = document.get("$schema")
    if not isinstance(schema_uri, str):
        return

    try:
        import jsonschema  # type: ignore
    except ImportError:
        add_finding(
            result,
            "json_schema_validator_unavailable",
            "informational",
            rel,
            "Install jsonschema to perform JSON Schema meta-validation.",
        )
        return

    try:
        validator_cls = jsonschema.validators.validator_for(document)
        validator_cls.check_schema(document)
    except Exception as exc:
        add_finding(
            result,
            "json_schema_invalid",
            "high",
            rel,
            str(exc)[:8000],
        )


def validate_source_files(
    root: Path,
    files: Sequence[Path],
    result: RunResult,
) -> None:
    json_documents: dict[str, Any] = {}

    for path in files:
        suffix = path.suffix.lower()

        if suffix == ".py":
            validate_python_file(path, root, result)

        elif suffix == ".json":
            rel = relative_to_root(path, root)
            try:
                document = json.loads(read_text_safely(path))
                json_documents[rel] = document
            except json.JSONDecodeError as exc:
                add_finding(
                    result,
                    "json_syntax_error",
                    "high",
                    rel,
                    exc.msg,
                    line=exc.lineno,
                    column=exc.colno,
                )
            except (OSError, UnicodeError, ValueError) as exc:
                add_finding(result, "json_read_error", "high", rel, str(exc))

        elif suffix in {".js", ".mjs", ".cjs"}:
            run_node_check(path, root, result)

        elif suffix in {".jsonc"}:
            add_finding(
                result,
                "jsonc_validation_skipped",
                "informational",
                relative_to_root(path, root),
                "JSONC requires a JSONC-aware parser and was not parsed as strict JSON.",
            )

    for path in files:
        if path.name.endswith(".schema.json") or path.name.endswith(".schema.jsonc"):
            validate_schema_if_available(
                path,
                root,
                result,
                json_documents,
            )


class HTMLReferenceParser(HTMLParser):
    REFERENCE_ATTRIBUTES = {
        "href",
        "src",
        "poster",
        "action",
        "formaction",
        "data",
    }

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.references: list[tuple[str, str, int]] = []

    def handle_starttag(
        self,
        tag: str,
        attrs: list[tuple[str, str | None]],
    ) -> None:
        for key, value in attrs:
            if key.lower() in self.REFERENCE_ATTRIBUTES and value:
                self.references.append(
                    (f"{tag.lower()}@{key.lower()}", value.strip(), self.getpos()[0])
                )

    def handle_startendtag(
        self,
        tag: str,
        attrs: list[tuple[str, str | None]],
    ) -> None:
        self.handle_starttag(tag, attrs)


def validate_local_html_references(
    root: Path,
    files: Sequence[Path],
    result: RunResult,
) -> None:
    for source in files:
        if source.suffix.lower() not in {".html", ".htm"}:
            continue

        rel_source = relative_to_root(source, root)

        try:
            content = read_text_safely(source)
            parser = HTMLReferenceParser()
            parser.feed(content)
            parser.close()
        except Exception as exc:
            add_finding(
                result,
                "html_parse_error",
                "medium",
                rel_source,
                str(exc)[:4000],
            )
            continue

        for ref_type, raw_value, line in parser.references:
            result.references_scanned += 1
            value = raw_value.strip()

            if not value:
                continue

            parsed = urlsplit(value)

            if parsed.scheme or value.startswith("//"):
                # External URLs and non-file schemes are not fetched here.
                continue

            if value.startswith("#") or value.startswith("data:"):
                continue

            path_part = unquote(parsed.path)
            if not path_part:
                continue

            if "\\" in path_part or "\x00" in path_part:
                add_finding(
                    result,
                    "invalid_local_reference",
                    "high",
                    rel_source,
                    f"Invalid local reference {value!r} ({ref_type}).",
                    line=line,
                )
                continue

            try:
                base = source.parent
                target = (base / path_part).resolve(strict=False)
                if not is_inside(target, root):
                    add_finding(
                        result,
                        "reference_outside_repository",
                        "critical",
                        rel_source,
                        f"Reference escapes repository boundary: {value!r}.",
                        line=line,
                    )
                    continue

                # Reject symlink components in the referenced path.
                relative_target = target.relative_to(root)
                current = root
                symlink_found = False
                for part in relative_target.parts:
                    current = current / part
                    if current.is_symlink():
                        symlink_found = True
                        break

                if symlink_found:
                    add_finding(
                        result,
                        "symlink_reference_blocked",
                        "high",
                        rel_source,
                        f"Reference resolves through a symlink: {value!r}.",
                        line=line,
                    )
                elif not target.exists():
                    add_finding(
                        result,
                        "missing_local_reference",
                        "high",
                        rel_source,
                        f"Missing local target {value!r} ({ref_type}).",
                        line=line,
                        target=relative_target.as_posix(),
                    )

            except (OSError, ValueError, RuntimeError) as exc:
                add_finding(
                    result,
                    "reference_resolution_error",
                    "medium",
                    rel_source,
                    f"Could not safely resolve {value!r}: {exc}",
                    line=line,
                )


def inspect_tests_and_workflows(
    root: Path,
    files: Sequence[Path],
    result: RunResult,
) -> None:
    test_files = [
        path for path in files
        if (
            path.name.startswith("test_")
            or path.name.endswith("_test.py")
            or path.name.endswith(".test.js")
            or path.name.endswith(".spec.js")
            or path.name.endswith(".test.ts")
            or path.name.endswith(".spec.ts")
        )
    ]

    python_sources = [
        path for path in files
        if path.suffix.lower() == ".py"
        and "test" not in path.name.lower()
        and "scripts" not in path.parts
    ]

    if python_sources and not test_files:
        add_finding(
            result,
            "test_suite_not_detected",
            "medium",
            ".",
            "Python source files were found, but no recognizable test files were detected.",
        )

    workflow_dir = root / ".github" / "workflows"
    if workflow_dir.exists() and workflow_dir.is_dir():
        workflow_files = [
            path for path in workflow_dir.iterdir()
            if path.is_file() and path.suffix.lower() in {".yml", ".yaml"}
        ]
        if not workflow_files:
            add_finding(
                result,
                "workflow_directory_empty",
                "low",
                ".github/workflows",
                "Workflow directory exists but contains no YAML workflow files.",
            )
    else:
        add_finding(
            result,
            "github_actions_not_detected",
            "informational",
            ".github/workflows",
            "GitHub Actions workflow directory was not detected.",
        )


def inspect_project_structure(root: Path, files: Sequence[Path], result: RunResult) -> None:
    directories = {
        path.relative_to(root).parts[0]
        for path in files
        if path != root
    }

    expected_python_script_dirs = {
        "Status",
        "automation",
        "html-pages",
        "maintenance",
        "migrations",
        "reporting",
        "repository",
        "validators",
        "auditing",
        "diagnostics",
        "ai",
        "backup",
        "data",
        "deployment",
    }

    scripts_root = root / "python" / "scripts"
    if scripts_root.is_dir():
        actual = {
            item.name for item in scripts_root.iterdir()
            if item.is_dir() and not item.is_symlink()
            and item.name != AGENT_DIR_NAME
        }
        for missing in sorted(expected_python_script_dirs - actual):
            add_finding(
                result,
                "expected_directory_missing",
                "informational",
                f"python/scripts/{missing}",
                "Expected canonical MedOrbits scripts directory was not detected.",
            )

        if (scripts_root / "main").exists():
            add_finding(
                result,
                "noncanonical_scripts_directory",
                "medium",
                "python/scripts/main",
                "The canonical python/scripts architecture does not use a main/ directory.",
            )

    if "package.json" in {path.name for path in files}:
        package_path = root / "package.json"
        try:
            package = json.loads(read_text_safely(package_path))
            scripts = package.get("scripts", {}) if isinstance(package, dict) else {}
            if not isinstance(scripts, dict):
                add_finding(
                    result,
                    "invalid_package_scripts",
                    "medium",
                    "package.json",
                    "The package.json scripts property is not an object.",
                )
        except Exception:
            pass


def backup_existing_file(path: Path, root: Path, backup_root: Path) -> Path:
    relative = path.relative_to(root)
    backup = backup_root / relative
    backup.parent.mkdir(parents=True, exist_ok=True)

    if backup.exists():
        raise FileExistsError(f"Backup already exists: {backup}")

    shutil.copy2(path, backup)
    if sha256_bytes(path.read_bytes()) != sha256_bytes(backup.read_bytes()):
        backup.unlink(missing_ok=True)
        raise IOError(f"Backup verification failed: {path}")

    return backup


def apply_file_proposals(
    root: Path,
    result: RunResult,
    args: argparse.Namespace,
    backup_root: Path,
) -> None:
    if not args.apply:
        return

    for proposal in result.proposals:
        try:
            target = resolve_repo_path(root, proposal.path)
            exists = target.exists()

            if exists and proposal.mode == "create":
                result.actions.append({
                    "action": "skipped",
                    "path": proposal.path,
                    "reason": "create mode does not replace existing files",
                })
                continue

            if exists and not args.allow_overwrite:
                result.actions.append({
                    "action": "blocked",
                    "path": proposal.path,
                    "reason": "existing-file replacement requires --allow-overwrite",
                })
                continue

            if exists:
                if not target.is_file():
                    raise ValueError("Existing target is not a regular file.")
                backup = backup_existing_file(target, root, backup_root)
                result.actions.append({
                    "action": "backup_created",
                    "path": proposal.path,
                    "backup": str(backup),
                })

            write_atomic(
                target,
                proposal.content.encode("utf-8"),
                root,
            )

            result.actions.append({
                "action": "created" if not exists else "replaced",
                "path": proposal.path,
                "source_readme": proposal.source_readme,
                "sha256": sha256_bytes(target.read_bytes()),
            })

        except Exception as exc:
            result.errors.append(
                f"File proposal failed for {proposal.path}: {redact_secrets(str(exc))}"
            )
            result.actions.append({
                "action": "failed",
                "path": proposal.path,
                "reason": redact_secrets(str(exc)),
            })


def load_deletion_manifest(root: Path) -> list[str]:
    manifest = root / DELETE_MANIFEST_NAME

    if not manifest.exists():
        return []

    if manifest.is_symlink() or not manifest.is_file():
        raise ValueError("Deletion manifest must be a regular, non-symlink file.")

    data = json.loads(read_text_safely(manifest))
    if not isinstance(data, dict) or data.get("version") != 1:
        raise ValueError("Deletion manifest has an unsupported format.")

    files = data.get("files")
    if not isinstance(files, list) or not all(isinstance(x, str) for x in files):
        raise ValueError("Deletion manifest files must be an array of paths.")

    normalized = [safe_relative_path(item).as_posix() for item in files]
    if len(normalized) != len(set(normalized)):
        raise ValueError("Deletion manifest contains duplicate paths.")

    return normalized


def apply_deletions(
    root: Path,
    result: RunResult,
    args: argparse.Namespace,
    backup_root: Path,
) -> None:
    if not (args.apply and args.allow_delete):
        return

    try:
        targets = load_deletion_manifest(root)
    except Exception as exc:
        result.errors.append(f"Deletion manifest rejected: {exc}")
        return

    for relative in targets:
        try:
            target = resolve_repo_path(root, relative, allow_missing=False)
            if not target.is_file():
                raise ValueError("Deletion target is not a regular file.")

            backup = backup_existing_file(target, root, backup_root)
            target.unlink()

            result.actions.append({
                "action": "deleted",
                "path": relative,
                "backup": str(backup),
                "backup_sha256": sha256_bytes(backup.read_bytes()),
            })
        except FileNotFoundError:
            result.actions.append({
                "action": "skipped",
                "path": relative,
                "reason": "target does not exist",
            })
        except Exception as exc:
            result.errors.append(f"Deletion blocked for {relative}: {exc}")


def git_command(root: Path, arguments: Sequence[str], timeout: int = 60) -> subprocess.CompletedProcess[str]:
    git = shutil.which("git")
    if not git:
        raise RuntimeError("Git executable was not found.")

    return subprocess.run(
        [git, *arguments],
        cwd=root,
        capture_output=True,
        text=True,
        timeout=timeout,
        check=False,
    )


def inspect_git(root: Path, result: RunResult) -> None:
    if not (root / ".git").exists():
        result.git = {"available": False, "reason": "Git repository not detected."}
        return

    try:
        branch = git_command(root, ["branch", "--show-current"])
        status = git_command(root, ["status", "--short"])
        remote = git_command(root, ["remote", "-v"])

        result.git = {
            "available": True,
            "branch": branch.stdout.strip() if branch.returncode == 0 else None,
            "working_tree_dirty": bool(status.stdout.strip()),
            "status": status.stdout.splitlines(),
            "remotes": remote.stdout.splitlines(),
        }
    except Exception as exc:
        result.git = {"available": True, "error": str(exc)}


def perform_git_actions(root: Path, result: RunResult, args: argparse.Namespace) -> None:
    if not args.commit and not args.push:
        return

    if args.push and not args.commit:
        result.errors.append("--push requires --commit in the same run.")
        return

    if args.push and not args.allow_git_push:
        result.errors.append("--push requires --allow-git-push.")
        return

    if not args.apply:
        result.errors.append("Git actions require --apply.")
        return

    if not (root / ".git").exists():
        result.errors.append("Git actions requested outside a Git repository.")
        return

    if args.commit:
        message = args.commit_message.strip()
        if not message:
            result.errors.append("A non-empty --commit-message is required.")
            return

        add_result = git_command(root, ["add", "--all"])
        if add_result.returncode != 0:
            result.errors.append(
                f"git add failed: {redact_secrets(add_result.stderr.strip())}"
            )
            return

        diff_result = git_command(root, ["diff", "--cached", "--quiet"])
        if diff_result.returncode == 0:
            result.actions.append({
                "action": "commit_skipped",
                "reason": "No staged changes.",
            })
        else:
            commit_result = git_command(root, ["commit", "-m", message])
            if commit_result.returncode != 0:
                result.errors.append(
                    f"git commit failed: {redact_secrets(commit_result.stderr.strip())}"
                )
                return
            result.actions.append({
                "action": "committed",
                "message": message,
            })

    if args.push:
        # Push only the currently checked-out branch to its configured upstream.
        branch = git_command(root, ["branch", "--show-current"])
        if branch.returncode != 0 or not branch.stdout.strip():
            result.errors.append("Cannot determine current branch; push blocked.")
            return

        upstream = git_command(
            root,
            ["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"],
        )
        if upstream.returncode != 0 or not upstream.stdout.strip():
            result.errors.append(
                "No configured upstream branch; push blocked rather than guessing a remote."
            )
            return

        push_result = git_command(root, ["push"])
        if push_result.returncode != 0:
            result.errors.append(
                f"git push failed: {redact_secrets(push_result.stderr.strip())}"
            )
            return

        result.actions.append({
            "action": "pushed",
            "branch": branch.stdout.strip(),
            "upstream": upstream.stdout.strip(),
        })


def severity_totals(findings: Sequence[Finding]) -> dict[str, int]:
    names = ["critical", "high", "medium", "low", "informational"]
    totals = {name: 0 for name in names}

    for finding in findings:
        if finding.severity in totals:
            totals[finding.severity] += 1

    return totals


def build_report(result: RunResult, root: Path) -> dict[str, Any]:
    return {
        "schema_version": "1.0.0",
        "report_type": "medorbits_automation_run",
        "report_id": result.run_id,
        "generated_at": utc_now(),
        "repository": {
            "root": str(root),
            "name": root.name,
        },
        "execution": {
            "status": result.status,
            "started_at": result.started_at,
            "completed_at": result.completed_at,
            "files_scanned": result.files_scanned,
            "readmes_scanned": result.readmes_scanned,
            "references_scanned": result.references_scanned,
            "python_version": platform.python_version(),
            "platform": platform.platform(),
        },
        "summary": {
            "findings": len(result.findings),
            "severity_counts": severity_totals(result.findings),
            "proposals": len(result.proposals),
            "actions": len(result.actions),
            "errors": len(result.errors),
        },
        "findings": [asdict(item) for item in result.findings],
        "proposals": [
            {
                "path": item.path,
                "mode": item.mode,
                "language": item.language,
                "source_readme": item.source_readme,
                "content_sha256": sha256_bytes(item.content.encode("utf-8")),
            }
            for item in result.proposals
        ],
        "actions": result.actions,
        "validation": result.validation,
        "git": result.git,
        "errors": [redact_secrets(item) for item in result.errors],
        "integrity": {
            "source_files_modified_by_inspection": False,
            "automatic_repairs": False,
            "report_checksum_algorithm": "SHA-256",
        },
        "metadata": {
            "generator": "medorbits_auto.py",
            "generator_version": APP_VERSION,
            "classification": "internal",
            "read_only_analysis": True,
        },
    }


def write_reports(
    report: dict[str, Any],
    output_dir: Path,
    root: Path,
) -> tuple[Path, Path]:
    output_dir.mkdir(parents=True, exist_ok=True)

    if output_dir.exists() and output_dir.is_symlink():
        raise ValueError("Report output directory cannot be a symlink.")

    report_path = output_dir / f"{report['report_id']}.json"
    csv_path = output_dir / f"{report['report_id']}.csv"

    payload = json.dumps(
        report,
        indent=2,
        ensure_ascii=False,
        sort_keys=True,
    ).encode("utf-8") + b"\n"

    if is_inside(output_dir.resolve(), root):
        # Reports inside the repository are allowed only when explicitly selected.
        logging.warning("Reports are being written inside the repository.")

    report_path.parent.mkdir(parents=True, exist_ok=True)
    fd, temp_name = tempfile.mkstemp(
        prefix=f".{report_path.name}.",
        suffix=".tmp",
        dir=str(report_path.parent),
    )
    temp = Path(temp_name)

    try:
        with os.fdopen(fd, "wb") as handle:
            handle.write(payload)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temp, report_path)
    finally:
        temp.unlink(missing_ok=True)

    with csv_path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(
            handle,
            fieldnames=[
                "severity",
                "category",
                "path",
                "line",
                "message",
            ],
        )
        writer.writeheader()
        for item in report["findings"]:
            writer.writerow({
                "severity": item["severity"],
                "category": item["category"],
                "path": item["path"],
                "line": item["line"],
                "message": item["message"],
            })

    return report_path, csv_path


def execute_single_run(args: argparse.Namespace) -> int:
    root = (
        Path(args.root).expanduser().resolve()
        if args.root
        else discover_repository(Path.cwd())
    )

    if not root.is_dir():
        raise RuntimeError(f"Repository root is not a directory: {root}")

    if root.name == AGENT_DIR_NAME or AGENT_DIR_NAME in root.parts:
        raise RuntimeError("Agent-managed storage cannot be selected as repository root.")

    result = RunResult(
        run_id=make_run_id(),
        started_at=utc_now(),
        repository_root=str(root),
    )

    logging.info("Starting %s v%s", APP_NAME, APP_VERSION)
    logging.info("Repository: %s", root)

    files = collect_files(root, result)
    logging.info("Discovered %d repository files.", len(files))

    inspect_readme_proposals(root, files, result)
    validate_source_files(root, files, result)
    validate_local_html_references(root, files, result)
    inspect_tests_and_workflows(root, files, result)
    inspect_project_structure(root, files, result)
    inspect_git(root, result)

    result.validation = {
        "python_ast": "performed",
        "json": "performed",
        "javascript": "performed_if_node_available",
        "json_schema": "performed_if_jsonschema_available",
        "html_local_references": "static_local_reference_check",
        "external_url_fetching": "not_performed",
        "yaml_semantic_validation": "not_performed",
        "database_migrations": "not_performed",
        "deployment": "not_performed",
    }

    timestamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    backup_root = Path(args.backup_dir).expanduser().resolve() if args.backup_dir else (
        Path(tempfile.gettempdir()) / "medorbits-auto-backups" / timestamp
    )

    if args.apply:
        backup_root.mkdir(parents=True, exist_ok=True)
        apply_file_proposals(root, result, args, backup_root)
        apply_deletions(root, result, args, backup_root)

    perform_git_actions(root, result, args)

    if result.errors:
        result.status = "completed_with_errors"
    elif any(item.severity in {"critical", "high"} for item in result.findings):
        result.status = "completed_with_warnings"
    else:
        result.status = "completed"

    result.completed_at = utc_now()
    report = build_report(result, root)

    output_dir = (
        Path(args.report_dir).expanduser().resolve()
        if args.report_dir
        else Path(tempfile.gettempdir()) / "medorbits-auto-reports"
    )

    report_path, csv_path = write_reports(report, output_dir, root)

    logging.info("Run status: %s", result.status)
    logging.info("Findings: %d", len(result.findings))
    logging.info("README file proposals: %d", len(result.proposals))
    logging.info("Actions: %d", len(result.actions))
    logging.info("JSON report: %s", report_path)
    logging.info("CSV report: %s", csv_path)

    if result.errors:
        for error in result.errors:
            logging.error("%s", error)

    if args.fail_on_findings and result.findings:
        return 2

    if result.errors:
        return 1

    return 0


def parse_args(argv: Sequence[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog="medorbits_auto.py",
        description="MedOrbits repository automation and validation orchestrator.",
    )

    parser.add_argument("--root", help="Repository root; auto-detected by default.")
    parser.add_argument("--apply", action="store_true", help="Apply explicitly declared file operations.")
    parser.add_argument(
        "--allow-overwrite",
        action="store_true",
        help="Permit replacement of existing README-declared files.",
    )
    parser.add_argument(
        "--allow-delete",
        action="store_true",
        help="Permit deletion entries in .medorbits-auto-delete.json.",
    )
    parser.add_argument(
        "--backup-dir",
        help="Backup directory for replaced or deleted files.",
    )
    parser.add_argument(
        "--report-dir",
        help="Report output directory; defaults to the system temporary directory.",
    )
    parser.add_argument(
        "--fail-on-findings",
        action="store_true",
        help="Return exit code 2 when findings are present.",
    )
    parser.add_argument("--commit", action="store_true", help="Create a Git commit after applying changes.")
    parser.add_argument(
        "--commit-message",
        default="chore: automated MedOrbits repository maintenance",
        help="Commit message used with --commit.",
    )
    parser.add_argument("--push", action="store_true", help="Push the committed branch to its configured upstream.")
    parser.add_argument(
        "--allow-git-push",
        action="store_true",
        help="Explicitly authorize the Git push operation.",
    )
    parser.add_argument(
        "--continuous",
        action="store_true",
        help="Repeat safe inspection and validation until interrupted.",
    )
    parser.add_argument(
        "--interval",
        type=int,
        default=900,
        help="Continuous-mode interval in seconds; minimum 60, default 900.",
    )
    parser.add_argument("--verbose", action="store_true", help="Enable debug logging.")

    args = parser.parse_args(argv)

    if sys.version_info < MIN_PYTHON:
        parser.error("Python 3.12 or newer is required.")

    if args.allow_overwrite and not args.apply:
        parser.error("--allow-overwrite requires --apply.")

    if args.allow_delete and not args.apply:
        parser.error("--allow-delete requires --apply.")

    if args.commit and not args.apply:
        parser.error("--commit requires --apply.")

    if args.push and not args.commit:
        parser.error("--push requires --commit.")

    if args.push and not args.allow_git_push:
        parser.error("--push requires --allow-git-push.")

    if args.continuous and args.interval < 60:
        parser.error("--interval must be at least 60 seconds.")

    if args.continuous and (
        args.apply or args.allow_overwrite or args.allow_delete
        or args.commit or args.push
    ):
        parser.error(
            "Continuous mode is inspection-only. Run authorized changes as a separate invocation."
        )

    return args


def main(argv: Sequence[str] | None = None) -> int:
    args = parse_args(argv)
    log_setup(args.verbose)

    signal.signal(signal.SIGINT, request_stop)
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, request_stop)

    if not args.continuous:
        try:
            return execute_single_run(args)
        except Exception as exc:
            logging.error("%s", redact_secrets(str(exc)))
            if args.verbose:
                logging.debug(traceback.format_exc())
            return 1

    logging.info(
        "Continuous inspection enabled; interval=%d seconds.",
        args.interval,
    )

    exit_code = 0
    while not STOP_REQUESTED:
        try:
            exit_code = execute_single_run(args)
        except Exception as exc:
            logging.error("Automation cycle failed: %s", redact_secrets(str(exc)))
            if args.verbose:
                logging.debug(traceback.format_exc())
            exit_code = 1

        if STOP_REQUESTED:
            break

        logging.info("Next inspection cycle in %d seconds.", args.interval)

        remaining = args.interval
        while remaining > 0 and not STOP_REQUESTED:
            time.sleep(min(1, remaining))
            remaining -= 1

    logging.info("Continuous automation stopped safely.")
    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
