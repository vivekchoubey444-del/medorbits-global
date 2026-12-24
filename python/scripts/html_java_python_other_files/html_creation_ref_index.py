#!/usr/bin/env python3
"""
MedOrbits HTML / JavaScript / Python / Shell Repository Automation
=================================================================

File:
    python/scripts/html_java_python_other_files/html_creation_ref_index.py

Purpose:
    1. Discover repository HTML pages and their index.html references.
    2. Inspect related HTML, CSS, JavaScript, Python, shell, JSON and
       configuration files.
    3. Ask an OpenAI-compatible API to identify and generate necessary
       repository updates.
    4. Validate generated code before applying changes.
    5. Track automation runs and support daily / every-two-day schedules.
    6. Optionally publish changes to a dedicated Git automation branch.

Python:
    3.12+

Environment:
    OPENAI_API_KEY
    OPENAI_BASE_URL       Optional; defaults to OpenAI API.
    OPENAI_MODEL          Required; select an available model.

Examples:
    python python/scripts/html_java_python_other_files/html_creation_ref_index.py --scan

    python python/scripts/html_java_python_other_files/html_creation_ref_index.py --plan

    python python/scripts/html_java_python_other_files/html_creation_ref_index.py --apply

    python python/scripts/html_java_python_other_files/html_creation_ref_index.py --apply --push

    python python/scripts/html_java_python_other_files/html_creation_ref_index.py --schedule daily --apply

    python python/scripts/html_java_python_other_files/html_creation_ref_index.py --schedule every-2-days --apply

Notes:
    - The script never pushes directly to main or master.
    - Publishing requires an explicit --push argument.
    - AI-generated files are validated before being applied.
    - Repository paths are resolved and checked before file operations.
    - Existing user changes are not silently overwritten.
"""

from __future__ import annotations

import argparse
import ast
import hashlib
import html.parser
import json
import logging
import os
import re
import shutil
import subprocess
import sys
import time

from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


# ============================================================
# VERSION AND CONFIGURATION
# ============================================================

SCRIPT_NAME = "html_creation_ref_index"
SCRIPT_VERSION = "1.0.0"
MINIMUM_PYTHON = (3, 12)

DEFAULT_MODEL = os.getenv("OPENAI_MODEL", "")
DEFAULT_BASE_URL = os.getenv(
    "OPENAI_BASE_URL",
    "https://api.openai.com/v1",
).rstrip("/")

DEFAULT_INTERVALS = {
    "daily": 1,
    "every-2-days": 2,
}

AUTOMATION_DIRECTORY = Path(".automation/html-creation")
STATE_FILE = AUTOMATION_DIRECTORY / "state.json"
REPORT_DIRECTORY = AUTOMATION_DIRECTORY / "reports"

MAX_CONTEXT_FILES = 100
MAX_CONTEXT_FILE_BYTES = 120_000
MAX_TOTAL_CONTEXT_BYTES = 1_500_000
MAX_GENERATED_FILE_BYTES = 1_000_000
MAX_AI_RESPONSE_BYTES = 5_000_000

ALLOWED_EXTENSIONS = {
    ".html",
    ".htm",
    ".css",
    ".js",
    ".mjs",
    ".cjs",
    ".json",
    ".jsonc",
    ".py",
    ".sh",
    ".bash",
    ".yml",
    ".yaml",
    ".toml",
    ".md",
    ".txt",
    ".xml",
    ".svg",
    ".sql",
    ".ts",
    ".tsx",
    ".jsx",
    ".vue",
    ".php",
    ".java",
    ".go",
    ".rs",
    ".properties",
    ".env.example",
}

IGNORED_DIRECTORIES = {
    ".git",
    ".hg",
    ".svn",
    ".idea",
    ".vscode",
    ".next",
    ".nuxt",
    ".cache",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    "__pycache__",
    "node_modules",
    "bower_components",
    "vendor",
    "dist",
    "build",
    "coverage",
    "venv",
    ".venv",
    "env",
    ".tox",
    ".turbo",
    ".parcel-cache",
    "target",
    "bin",
    "obj",
    ".automation",
}

IGNORED_FILES = {
    ".env",
    ".env.local",
    ".env.production",
    ".env.development",
    "id_rsa",
    "id_ed25519",
    "known_hosts",
    "authorized_keys",
}

SENSITIVE_PATH_PARTS = {
    ".medorbits-local-agent",
    "secrets",
    "credentials",
    "private",
    "certificates",
    "certs",
    "keys",
    "uploads",
    "storage",
    "backups",
    "database-dumps",
}

PROTECTED_ROOT_FILES = {
    ".git",
}

ALLOWED_AUTOMATION_BRANCH_PREFIX = "automation/html-refresh-"

LOG = logging.getLogger(SCRIPT_NAME)


# ============================================================
# DATA STRUCTURES
# ============================================================

@dataclass
class RepositoryFile:
    path: str
    extension: str
    size: int
    modified_at: float
    sha256: str


@dataclass
class GeneratedFile:
    path: str
    content: str
    reason: str
    action: str = "update"


@dataclass
class ValidationResult:
    valid: bool
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)


@dataclass
class RunResult:
    status: str
    scanned_files: int = 0
    discovered_pages: int = 0
    generated_files: int = 0
    applied_files: int = 0
    skipped_files: int = 0
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    report_path: str | None = None


# ============================================================
# LOGGING
# ============================================================

def configure_logging(verbose: bool = False) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)s | %(levelname)s | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )


# ============================================================
# GENERAL UTILITIES
# ============================================================

def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def iso_now() -> str:
    return utc_now().isoformat()


def sha256_text(content: str) -> str:
    return hashlib.sha256(
        content.encode("utf-8")
    ).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open("rb") as file_handle:
        for chunk in iter(
            lambda: file_handle.read(1024 * 1024),
            b"",
        ):
            digest.update(chunk)

    return digest.hexdigest()


def run_command(
    command: list[str],
    cwd: Path,
    timeout: int = 60,
) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        command,
        cwd=cwd,
        capture_output=True,
        text=True,
        timeout=timeout,
        check=False,
        shell=False,
    )


def is_inside_repository(path: Path, root: Path) -> bool:
    try:
        path.resolve().relative_to(root.resolve())
        return True
    except ValueError:
        return False


def normalize_relative_path(value: str) -> str:
    return value.replace("\\", "/").strip()


def is_sensitive_path(relative_path: str) -> bool:
    parts = {
        part.lower()
        for part in Path(relative_path).parts
    }

    if parts.intersection(SENSITIVE_PATH_PARTS):
        return True

    filename = Path(relative_path).name.lower()

    if filename in IGNORED_FILES:
        return True

    if filename.startswith(".env") and filename != ".env.example":
        return True

    return False


def is_allowed_extension(relative_path: str) -> bool:
    name = Path(relative_path).name.lower()

    if name == ".env.example":
        return True

    return Path(relative_path).suffix.lower() in ALLOWED_EXTENSIONS


def safe_relative_path(
    relative_path: str,
    root: Path,
) -> Path:
    normalized = normalize_relative_path(relative_path)

    if not normalized:
        raise ValueError("Empty file path.")

    candidate = Path(normalized)

    if candidate.is_absolute():
        raise ValueError("Absolute paths are not allowed.")

    if ".." in candidate.parts:
        raise ValueError("Parent-directory traversal is not allowed.")

    if any(part in PROTECTED_ROOT_FILES for part in candidate.parts):
        raise ValueError("Protected repository paths are not allowed.")

    if is_sensitive_path(normalized):
        raise ValueError("Sensitive paths cannot be modified.")

    if not is_allowed_extension(normalized):
        raise ValueError(
            f"Unsupported file extension: {candidate.suffix}"
        )

    resolved = (root / candidate).resolve()

    if not is_inside_repository(resolved, root):
        raise ValueError("Path escapes repository root.")

    return resolved


# ============================================================
# REPOSITORY DISCOVERY
# ============================================================

def find_repository_root(start: Path | None = None) -> Path:
    current = (start or Path.cwd()).resolve()

    for candidate in (current, *current.parents):
        if (candidate / ".git").exists():
            return candidate

    raise RuntimeError(
        "Git repository root was not found. "
        "Run this script from inside the repository."
    )


def discover_repository_files(root: Path) -> list[RepositoryFile]:
    discovered: list[RepositoryFile] = []

    for directory, directory_names, filenames in os.walk(
        root,
        followlinks=False,
    ):
        directory_path = Path(directory)

        directory_names[:] = [
            name
            for name in directory_names
            if name not in IGNORED_DIRECTORIES
            and not (directory_path / name).is_symlink()
        ]

        for filename in filenames:
            file_path = directory_path / filename

            if file_path.is_symlink() or not file_path.is_file():
                continue

            try:
                relative = file_path.relative_to(root).as_posix()
                stat = file_path.stat()
            except OSError:
                continue

            if is_sensitive_path(relative):
                continue

            if not is_allowed_extension(relative):
                continue

            if stat.st_size > MAX_CONTEXT_FILE_BYTES:
                LOG.debug("Skipping oversized context file: %s", relative)
                continue

            try:
                digest = sha256_file(file_path)
            except OSError:
                continue

            discovered.append(
                RepositoryFile(
                    path=relative,
                    extension=file_path.suffix.lower(),
                    size=stat.st_size,
                    modified_at=stat.st_mtime,
                    sha256=digest,
                )
            )

            if len(discovered) >= 20_000:
                LOG.warning("Repository file discovery limit reached.")
                return discovered

    return sorted(discovered, key=lambda item: item.path.lower())


def discover_html_pages(
    root: Path,
    repository_files: list[RepositoryFile],
) -> list[str]:
    pages = []

    for item in repository_files:
        if item.extension not in {".html", ".htm"}:
            continue

        if Path(item.path).name.lower() == "index.html":
            pages.append(item.path)

    if not pages:
        LOG.warning("No index.html pages were discovered.")

    return sorted(pages)


# ============================================================
# HTML REFERENCE EXTRACTION
# ============================================================

class HTMLReferenceParser(html.parser.HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.references: set[str] = set()

    def handle_starttag(
        self,
        tag: str,
        attrs: list[tuple[str, str | None]],
    ) -> None:
        attributes = dict(attrs)

        for attribute in ("src", "href", "poster"):
            value = attributes.get(attribute)

            if not value:
                continue

            value = value.strip()

            if (
                value.startswith("#")
                or value.startswith("http://")
                or value.startswith("https://")
                or value.startswith("//")
                or value.startswith("data:")
                or value.startswith("mailto:")
                or value.startswith("tel:")
                or value.startswith("javascript:")
            ):
                continue

            value = value.split("?", 1)[0].split("#", 1)[0]

            if value:
                self.references.add(value)


def extract_html_references(content: str) -> set[str]:
    parser = HTMLReferenceParser()

    try:
        parser.feed(content)
        parser.close()
    except Exception:
        return set()

    return parser.references


def resolve_html_reference(
    root: Path,
    html_path: str,
    reference: str,
) -> str | None:
    base = Path(html_path).parent
    candidate = (root / base / reference).resolve()

    if not is_inside_repository(candidate, root):
        return None

    if not candidate.is_file():
        return None

    return candidate.relative_to(root).as_posix()


# ============================================================
# CONTEXT COLLECTION
# ============================================================

def read_context_file(path: Path) -> str | None:
    try:
        if path.stat().st_size > MAX_CONTEXT_FILE_BYTES:
            return None

        return path.read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError):
        return None


def collect_page_context(
    root: Path,
    page_path: str,
    repository_files: list[RepositoryFile],
) -> dict[str, str]:
    context: dict[str, str] = {}
    total_bytes = 0

    page_file = root / page_path
    page_content = read_context_file(page_file)

    if page_content is not None:
        context[page_path] = page_content
        total_bytes += len(page_content.encode("utf-8"))

    references = extract_html_references(page_content or "")

    related_paths: set[str] = set()

    for reference in references:
        resolved = resolve_html_reference(
            root,
            page_path,
            reference,
        )

        if resolved:
            related_paths.add(resolved)

    page_directory = Path(page_path).parent

    # Include files in the same page folder and nearby assets.
    for item in repository_files:
        item_path = Path(item.path)

        if item_path == Path(page_path):
            continue

        same_directory = item_path.parent == page_directory

        related_directory = (
            page_directory in item_path.parents
            and len(item_path.parts) <= len(page_directory.parts) + 3
        )

        if same_directory or related_directory:
            related_paths.add(item.path)

    # Include project manifests and common architecture references.
    important_names = {
        "package.json",
        "pyproject.toml",
        "requirements.txt",
        "vite.config.js",
        "vite.config.ts",
        "webpack.config.js",
        "README.md",
    }

    for item in repository_files:
        if Path(item.path).name in important_names:
            related_paths.add(item.path)

    file_lookup = {
        item.path: item
        for item in repository_files
    }

    for relative in sorted(related_paths):
        if len(context) >= MAX_CONTEXT_FILES:
            break

        item = file_lookup.get(relative)

        if item is None or is_sensitive_path(relative):
            continue

        file_path = root / relative
        content = read_context_file(file_path)

        if content is None:
            continue

        content_size = len(content.encode("utf-8"))

        if total_bytes + content_size > MAX_TOTAL_CONTEXT_BYTES:
            continue

        context[relative] = content
        total_bytes += content_size

    return context


def build_repository_inventory(
    repository_files: list[RepositoryFile],
) -> list[dict[str, Any]]:
    return [
        {
            "path": item.path,
            "extension": item.extension,
            "size": item.size,
            "sha256": item.sha256,
        }
        for item in repository_files
    ]


# ============================================================
# AI GENERATION
# ============================================================

SYSTEM_PROMPT = """
You are the MedOrbits repository engineering automation agent.

Your task is to inspect the supplied repository context and determine whether
HTML pages or their related source files require updates.

Requirements:

1. Treat the existing index.html in each supplied page folder as the primary
   reference for that folder's implementation.
2. Preserve the repository's actual architecture, naming conventions,
   dependencies, routing, design system and coding standards.
3. Inspect references between HTML, CSS, JavaScript, Python, JSON and other
   supplied files before proposing changes.
4. Do not invent routes, APIs, environment variables, dependencies,
   database schemas, credentials, user data or business requirements.
5. Do not replace existing functionality without a clear technical reason.
6. Do not expose secrets or copy credentials into generated files.
7. Do not create duplicate files when an existing appropriate file can be
   updated.
8. Keep code complete and runnable. Do not use TODO placeholders or
   abbreviated implementations.
9. Follow the existing project's conventions. Do not introduce a new
   framework without repository evidence.
10. Make only useful, justified improvements. If no change is needed, return
    an empty files array.
11. If a requirement cannot be established from the supplied context,
    report it as an unresolved question instead of guessing.
12. You may create or update HTML, CSS, JS, Python, shell, JSON, YAML,
    TOML, SQL, TypeScript and other supplied repository file types.
13. Never modify secrets, credentials, private uploads, backups, Git internals,
    generated build output or agent runtime governance files.

Return ONLY valid JSON. Do not wrap it in Markdown fences.

Required JSON structure:

{
  "summary": "Short description",
  "files": [
    {
      "path": "relative/path/to/file",
      "action": "create",
      "reason": "Why this file is required",
      "content": "Complete file contents"
    }
  ],
  "unresolved_questions": [],
  "warnings": []
}

The action must be either "create" or "update".
Every file must contain complete source code, not a patch or diff.
Use JSON escaping for newlines and special characters.
"""


def extract_json_response(response_text: str) -> dict[str, Any]:
    cleaned = response_text.strip()

    if cleaned.startswith("```"):
        cleaned = re.sub(
            r"^```(?:json)?\s*",
            "",
            cleaned,
            flags=re.IGNORECASE,
        )
        cleaned = re.sub(r"\s*```$", "", cleaned)

    try:
        result = json.loads(cleaned)
    except json.JSONDecodeError:
        start = cleaned.find("{")
        end = cleaned.rfind("}")

        if start < 0 or end <= start:
            raise ValueError("AI response did not contain valid JSON.")

        result = json.loads(cleaned[start:end + 1])

    if not isinstance(result, dict):
        raise ValueError("AI response must be a JSON object.")

    return result


def call_ai_api(
    system_prompt: str,
    user_payload: dict[str, Any],
    timeout: int = 180,
) -> dict[str, Any]:
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    model = os.getenv("OPENAI_MODEL", DEFAULT_MODEL).strip()

    if not api_key:
        raise RuntimeError("OPENAI_API_KEY environment variable is missing.")

    if not model:
        raise RuntimeError("OPENAI_MODEL environment variable is missing.")

    endpoint = f"{DEFAULT_BASE_URL}/chat/completions"

    body = {
        "model": model,
        "temperature": 0.15,
        "response_format": {"type": "json_object"},
        "messages": [
            {
                "role": "system",
                "content": system_prompt,
            },
            {
                "role": "user",
                "content": json.dumps(
                    user_payload,
                    ensure_ascii=False,
                ),
            },
        ],
    }

    request = Request(
        endpoint,
        data=json.dumps(body).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )

    try:
        with urlopen(request, timeout=timeout) as response:
            raw = response.read(MAX_AI_RESPONSE_BYTES + 1)

        if len(raw) > MAX_AI_RESPONSE_BYTES:
            raise RuntimeError("AI response exceeded the configured size limit.")

        api_response = json.loads(raw.decode("utf-8"))

    except HTTPError as exc:
        detail = exc.read(4000).decode("utf-8", errors="replace")
        raise RuntimeError(
            f"AI API HTTP error {exc.code}: {detail}"
        ) from exc

    except URLError as exc:
        raise RuntimeError(
            f"AI API connection failed: {exc.reason}"
        ) from exc

    choices = api_response.get("choices", [])

    if not choices:
        raise RuntimeError("AI API returned no completion choices.")

    message = choices[0].get("message", {})
    content = message.get("content")

    if not isinstance(content, str):
        raise RuntimeError("AI API returned an empty response.")

    return extract_json_response(content)


def generate_updates(
    page_path: str,
    context: dict[str, str],
    inventory: list[dict[str, Any]],
) -> dict[str, Any]:
    payload = {
        "task": (
            "Inspect this page and its related repository files. "
            "Determine whether any justified updates or new files are needed."
        ),
        "page": page_path,
        "repository_inventory": inventory,
        "page_context": context,
        "current_utc": iso_now(),
    }

    return call_ai_api(SYSTEM_PROMPT, payload)


# ============================================================
# GENERATED FILE VALIDATION
# ============================================================

def validate_json(content: str, path: str) -> list[str]:
    errors = []

    try:
        json.loads(content)
    except json.JSONDecodeError as exc:
        errors.append(
            f"{path}: invalid JSON at line {exc.lineno}, column {exc.colno}: "
            f"{exc.msg}"
        )

    return errors


def validate_python(content: str, path: str) -> list[str]:
    try:
        ast.parse(content, filename=path)
        return []
    except SyntaxError as exc:
        return [
            f"{path}: Python syntax error at line {exc.lineno}: {exc.msg}"
        ]


def validate_javascript(
    content: str,
    path: str,
) -> tuple[list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []

    node = shutil.which("node")

    if not node:
        warnings.append(
            f"{path}: Node.js is unavailable; JavaScript syntax was not checked."
        )
        return errors, warnings

    temporary_file = None

    try:
        import tempfile

        with tempfile.NamedTemporaryFile(
            mode="w",
            suffix=Path(path).suffix or ".js",
            encoding="utf-8",
            delete=False,
        ) as handle:
            handle.write(content)
            temporary_file = Path(handle.name)

        result = subprocess.run(
            [node, "--check", str(temporary_file)],
            capture_output=True,
            text=True,
            timeout=30,
            check=False,
            shell=False,
        )

        if result.returncode != 0:
            errors.append(
                f"{path}: JavaScript syntax validation failed: "
                f"{result.stderr.strip() or result.stdout.strip()}"
            )

    except (OSError, subprocess.TimeoutExpired) as exc:
        warnings.append(
            f"{path}: JavaScript validation could not complete: {exc}"
        )

    finally:
        if temporary_file:
            temporary_file.unlink(missing_ok=True)

    return errors, warnings


def validate_shell(
    content: str,
    path: str,
) -> tuple[list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []

    bash = shutil.which("bash")

    if not bash:
        warnings.append(
            f"{path}: bash is unavailable; shell syntax was not checked."
        )
        return errors, warnings

    import tempfile

    temporary_file = None

    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            suffix=".sh",
            encoding="utf-8",
            delete=False,
        ) as handle:
            handle.write(content)
            temporary_file = Path(handle.name)

        result = subprocess.run(
            [bash, "-n", str(temporary_file)],
            capture_output=True,
            text=True,
            timeout=30,
            check=False,
            shell=False,
        )

        if result.returncode != 0:
            errors.append(
                f"{path}: shell syntax validation failed: "
                f"{result.stderr.strip()}"
            )

    except (OSError, subprocess.TimeoutExpired) as exc:
        warnings.append(
            f"{path}: shell validation could not complete: {exc}"
        )

    finally:
        if temporary_file:
            temporary_file.unlink(missing_ok=True)

    return errors, warnings


def validate_html(content: str, path: str) -> list[str]:
    errors = []

    try:
        parser = HTMLReferenceParser()
        parser.feed(content)
        parser.close()
    except Exception as exc:
        errors.append(f"{path}: HTML parser error: {exc}")

    if not content.strip():
        errors.append(f"{path}: HTML file is empty.")

    return errors


def validate_generated_file(
    generated: GeneratedFile,
) -> ValidationResult:
    errors: list[str] = []
    warnings: list[str] = []

    if not isinstance(generated.content, str):
        return ValidationResult(
            valid=False,
            errors=[f"{generated.path}: content must be text."],
        )

    if not generated.content.strip():
        errors.append(f"{generated.path}: generated file is empty.")

    if len(generated.content.encode("utf-8")) > MAX_GENERATED_FILE_BYTES:
        errors.append(
            f"{generated.path}: generated file exceeds the size limit."
        )

    extension = Path(generated.path).suffix.lower()

    if extension == ".json":
        errors.extend(
            validate_json(generated.content, generated.path)
        )

    elif extension == ".py":
        errors.extend(
            validate_python(generated.content, generated.path)
        )

    elif extension in {".js", ".mjs", ".cjs"}:
        js_errors, js_warnings = validate_javascript(
            generated.content,
            generated.path,
        )
        errors.extend(js_errors)
        warnings.extend(js_warnings)

    elif extension in {".sh", ".bash"}:
        shell_errors, shell_warnings = validate_shell(
            generated.content,
            generated.path,
        )
        errors.extend(shell_errors)
        warnings.extend(shell_warnings)

    elif extension in {".html", ".htm"}:
        errors.extend(
            validate_html(generated.content, generated.path)
        )

    return ValidationResult(
        valid=not errors,
        errors=errors,
        warnings=warnings,
    )


# ============================================================
# AI RESPONSE NORMALIZATION
# ============================================================

def normalize_generated_files(
    response: dict[str, Any],
) -> list[GeneratedFile]:
    raw_files = response.get("files", [])

    if not isinstance(raw_files, list):
        raise ValueError("AI response 'files' must be an array.")

    generated: list[GeneratedFile] = []
    seen_paths: set[str] = set()

    for item in raw_files:
        if not isinstance(item, dict):
            raise ValueError("Generated file entry must be an object.")

        path = item.get("path")
        content = item.get("content")
        action = item.get("action", "update")
        reason = item.get("reason", "")

        if not isinstance(path, str):
            raise ValueError("Generated file path must be a string.")

        if not isinstance(content, str):
            raise ValueError(
                f"Generated content must be a string: {path}"
            )

        if action not in {"create", "update"}:
            raise ValueError(
                f"Invalid generated action for {path}: {action}"
            )

        normalized = normalize_relative_path(path)

        if normalized in seen_paths:
            raise ValueError(
                f"AI returned the same path more than once: {normalized}"
            )

        seen_paths.add(normalized)

        generated.append(
            GeneratedFile(
                path=normalized,
                content=content,
                reason=str(reason),
                action=action,
            )
        )

    return generated


# ============================================================
# CHANGE REVIEW AND CONFLICT DETECTION
# ============================================================

def verify_file_action(
    root: Path,
    generated: GeneratedFile,
) -> tuple[bool, str]:
    try:
        destination = safe_relative_path(generated.path, root)
    except ValueError as exc:
        return False, str(exc)

    if destination.exists():
        if not destination.is_file():
            return False, "Destination exists but is not a regular file."

        if generated.action == "create":
            return False, "AI requested creation of an existing file."

    elif generated.action == "update":
        return False, "AI requested updating a file that does not exist."

    parent = destination.parent

    if parent.exists() and parent.is_symlink():
        return False, "Destination directory is a symbolic link."

    return True, "OK"


def detect_existing_git_changes(root: Path) -> list[str]:
    try:
        result = run_command(
            ["git", "status", "--porcelain"],
            cwd=root,
        )
    except (OSError, subprocess.TimeoutExpired):
        return ["Git status could not be inspected."]

    if result.returncode != 0:
        return ["Git status command failed."]

    return [
        line
        for line in result.stdout.splitlines()
        if line.strip()
    ]


def verify_no_user_changes(root: Path) -> None:
    changes = detect_existing_git_changes(root)

    if changes:
        preview = "\n".join(changes[:20])

        raise RuntimeError(
            "Repository has existing uncommitted changes. "
            "Commit or otherwise resolve them before applying automation.\n"
            + preview
        )


# ============================================================
# GIT BRANCH MANAGEMENT
# ============================================================

def git_branch_name(root: Path) -> str:
    result = run_command(
        ["git", "branch", "--show-current"],
        cwd=root,
    )

    if result.returncode != 0:
        raise RuntimeError("Unable to determine current Git branch.")

    return result.stdout.strip()


def ensure_automation_branch(root: Path) -> str:
    current = git_branch_name(root)

    if current.startswith(ALLOWED_AUTOMATION_BRANCH_PREFIX):
        return current

    if current in {"main", "master"}:
        verify_no_user_changes(root)

        branch = (
            ALLOWED_AUTOMATION_BRANCH_PREFIX
            + utc_now().strftime("%Y%m%d-%H%M%S")
        )

        result = run_command(
            ["git", "switch", "-c", branch],
            cwd=root,
        )

        if result.returncode != 0:
            raise RuntimeError(
                "Could not create automation branch: "
                + result.stderr.strip()
            )

        LOG.info("Created automation branch: %s", branch)
        return branch

    raise RuntimeError(
        f"Refusing to modify branch '{current}'. "
        "Switch to main/master to create an automation branch, "
        "or use an existing automation/html-refresh-* branch."
    )


def commit_and_push(root: Path, branch: str) -> None:
    if branch in {"main", "master"}:
        raise RuntimeError("Direct publishing to main/master is prohibited.")

    if not branch.startswith(ALLOWED_AUTOMATION_BRANCH_PREFIX):
        raise RuntimeError("Publishing is restricted to automation branches.")

    run_command(
        ["git", "add", "--all"],
        cwd=root,
    )

    status = run_command(
        ["git", "status", "--porcelain"],
        cwd=root,
    )

    if status.returncode != 0:
        raise RuntimeError("Could not inspect staged changes.")

    if not status.stdout.strip():
        LOG.info("No Git changes to publish.")
        return

    commit = run_command(
        [
            "git",
            "commit",
            "-m",
            "chore(automation): refresh HTML and related source files",
        ],
        cwd=root,
        timeout=120,
    )

    if commit.returncode != 0:
        raise RuntimeError(
            "Git commit failed: " + commit.stderr.strip()
        )

    push = run_command(
        ["git", "push", "-u", "origin", branch],
        cwd=root,
        timeout=180,
    )

    if push.returncode != 0:
        raise RuntimeError(
            "Git push failed: " + push.stderr.strip()
        )

    LOG.info("Published automation branch: %s", branch)


# ============================================================
# SCHEDULING AND STATE
# ============================================================

def load_state(root: Path) -> dict[str, Any]:
    state_path = root / STATE_FILE

    if not state_path.exists():
        return {
            "version": 1,
            "last_run": None,
            "last_successful_run": None,
            "runs": [],
        }

    try:
        data = json.loads(state_path.read_text(encoding="utf-8"))

        if not isinstance(data, dict):
            raise ValueError("State file must contain a JSON object.")

        data.setdefault("runs", [])
        return data

    except (OSError, json.JSONDecodeError, ValueError) as exc:
        raise RuntimeError(
            f"Automation state file is invalid: {exc}"
        ) from exc


def save_state(root: Path, state: dict[str, Any]) -> None:
    state_path = root / STATE_FILE
    state_path.parent.mkdir(parents=True, exist_ok=True)

    temporary_path = state_path.with_suffix(".tmp")

    temporary_path.write_text(
        json.dumps(state, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )

    temporary_path.replace(state_path)


def is_schedule_due(
    state: dict[str, Any],
    schedule: str,
    force: bool,
) -> bool:
    if force:
        return True

    if schedule not in DEFAULT_INTERVALS:
        raise ValueError(f"Unsupported schedule: {schedule}")

    last_run = state.get("last_successful_run")

    if not last_run:
        return True

    try:
        previous = datetime.fromisoformat(last_run)

        if previous.tzinfo is None:
            previous = previous.replace(tzinfo=timezone.utc)

    except ValueError:
        LOG.warning("Invalid previous run timestamp; running now.")
        return True

    interval = timedelta(days=DEFAULT_INTERVALS[schedule])

    return utc_now() - previous >= interval


# ============================================================
# REPORTING
# ============================================================

def write_report(
    root: Path,
    result: RunResult,
    extra: dict[str, Any] | None = None,
) -> str:
    report_directory = root / REPORT_DIRECTORY
    report_directory.mkdir(parents=True, exist_ok=True)

    timestamp = utc_now().strftime("%Y%m%d-%H%M%S")
    report_path = report_directory / f"run-{timestamp}.json"

    payload = {
        "script": SCRIPT_NAME,
        "version": SCRIPT_VERSION,
        "generated_at": iso_now(),
        "result": {
            "status": result.status,
            "scanned_files": result.scanned_files,
            "discovered_pages": result.discovered_pages,
            "generated_files": result.generated_files,
            "applied_files": result.applied_files,
            "skipped_files": result.skipped_files,
            "errors": result.errors,
            "warnings": result.warnings,
        },
        "details": extra or {},
    }

    report_path.write_text(
        json.dumps(payload, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )

    result.report_path = report_path.relative_to(root).as_posix()

    return result.report_path


def print_summary(result: RunResult) -> None:
    print()
    print("=" * 64)
    print("MEDORBITS HTML AND SOURCE AUTOMATION")
    print("=" * 64)
    print(f"Status:             {result.status}")
    print(f"Scanned files:      {result.scanned_files}")
    print(f"HTML pages:         {result.discovered_pages}")
    print(f"Generated files:    {result.generated_files}")
    print(f"Applied files:      {result.applied_files}")
    print(f"Skipped files:      {result.skipped_files}")
    print(f"Errors:             {len(result.errors)}")
    print(f"Warnings:           {len(result.warnings)}")

    if result.report_path:
        print(f"Report:             {result.report_path}")

    for warning in result.warnings:
        print(f"WARNING: {warning}")

    for error in result.errors:
        print(f"ERROR: {error}")

    print("=" * 64)


# ============================================================
# FILE APPLICATION
# ============================================================

def apply_generated_files(
    root: Path,
    generated_files: list[GeneratedFile],
) -> tuple[int, int, list[str]]:
    applied = 0
    skipped = 0
    errors: list[str] = []

    for generated in generated_files:
        valid, reason = verify_file_action(root, generated)

        if not valid:
            skipped += 1
            errors.append(f"{generated.path}: {reason}")
            continue

        validation = validate_generated_file(generated)

        if not validation.valid:
            skipped += 1
            errors.extend(validation.errors)
            continue

        LOG.info(
            "Applying %s: %s",
            generated.action,
            generated.path,
        )

        try:
            destination = safe_relative_path(generated.path, root)

            destination.parent.mkdir(
                parents=True,
                exist_ok=True,
            )

            # Recheck after directory creation.
            destination = safe_relative_path(generated.path, root)

            if destination.exists() and destination.is_symlink():
                raise RuntimeError("Refusing to overwrite a symbolic link.")

            destination.write_text(
                generated.content,
                encoding="utf-8",
                newline="\n",
            )

            applied += 1

        except (OSError, ValueError, RuntimeError) as exc:
            skipped += 1
            errors.append(f"{generated.path}: {exc}")

    return applied, skipped, errors


# ============================================================
# MAIN AUTOMATION WORKFLOW
# ============================================================

def execute_automation(
    root: Path,
    schedule: str,
    force: bool,
    apply_changes: bool,
    push_changes: bool,
) -> RunResult:
    result = RunResult(status="starting")
    details: dict[str, Any] = {
        "pages": [],
        "generated": [],
        "unresolved_questions": [],
        "ai_warnings": [],
    }

    state = load_state(root)

    if not is_schedule_due(state, schedule, force):
        result.status = "not_due"
        LOG.info("Automation is not due yet.")
        write_report(root, result, details)
        return result

    repository_files = discover_repository_files(root)
    pages = discover_html_pages(root, repository_files)

    result.scanned_files = len(repository_files)
    result.discovered_pages = len(pages)

    inventory = build_repository_inventory(repository_files)

    all_generated: list[GeneratedFile] = []

    for index, page_path in enumerate(pages, start=1):
        LOG.info(
            "Inspecting page %s/%s: %s",
            index,
            len(pages),
            page_path,
        )

        try:
            context = collect_page_context(
                root,
                page_path,
                repository_files,
            )

            if not context:
                result.warnings.append(
                    f"No usable context found for {page_path}."
                )
                continue

            response = generate_updates(
                page_path,
                context,
                inventory,
            )

            generated = normalize_generated_files(response)

            details["pages"].append({
                "page": page_path,
                "summary": response.get("summary", ""),
                "generated_count": len(generated),
            })

            details["unresolved_questions"].extend(
                response.get("unresolved_questions", [])
            )

            details["ai_warnings"].extend(
                response.get("warnings", [])
            )

            for item in generated:
                # Prevent multiple pages from proposing conflicting
                # versions of the same destination.
                if any(
                    existing.path == item.path
                    for existing in all_generated
                ):
                    result.errors.append(
                        f"Duplicate generated destination: {item.path}"
                    )
                    continue

                all_generated.append(item)

        except Exception as exc:
            message = f"{page_path}: {exc}"
            result.errors.append(message)
            LOG.exception("Page processing failed: %s", page_path)

    result.generated_files = len(all_generated)

    # Validate every generated file before any write operation.
    validated_files: list[GeneratedFile] = []

    for generated in all_generated:
        valid, reason = verify_file_action(root, generated)

        if not valid:
            result.skipped_files += 1
            result.errors.append(f"{generated.path}: {reason}")
            continue

        validation = validate_generated_file(generated)

        result.warnings.extend(validation.warnings)

        if not validation.valid:
            result.skipped_files += 1
            result.errors.extend(validation.errors)
            continue

        validated_files.append(generated)

    details["generated"] = [
        {
            "path": item.path,
            "action": item.action,
            "reason": item.reason,
            "sha256": sha256_text(item.content),
        }
        for item in validated_files
    ]

    if not apply_changes:
        result.status = (
            "plan_ready" if not result.errors else "plan_with_errors"
        )

        write_report(root, result, details)
        return result

    if validated_files:
        verify_no_user_changes(root)
        branch = ensure_automation_branch(root)
        details["git_branch"] = branch

        applied, skipped, errors = apply_generated_files(
            root,
            validated_files,
        )

        result.applied_files += applied
        result.skipped_files += skipped
        result.errors.extend(errors)

        # Verify the final changed files remain inside the repository.
        for generated in validated_files:
            try:
                safe_relative_path(generated.path, root)
            except ValueError as exc:
                result.errors.append(
                    f"Post-write path validation failed: {generated.path}: {exc}"
                )

        if push_changes and not result.errors:
            commit_and_push(root, branch)

    elif push_changes:
        LOG.info("No generated files to publish.")

    result.status = (
        "completed"
        if not result.errors
        else "completed_with_errors"
    )

    state["last_run"] = iso_now()

    if not result.errors:
        state["last_successful_run"] = iso_now()

    state.setdefault("runs", []).append({
        "timestamp": iso_now(),
        "status": result.status,
        "schedule": schedule,
        "scanned_files": result.scanned_files,
        "discovered_pages": result.discovered_pages,
        "generated_files": result.generated_files,
        "applied_files": result.applied_files,
    })

    # Retain a bounded run history.
    state["runs"] = state["runs"][-100:]

    save_state(root, state)
    write_report(root, result, details)

    return result


# ============================================================
# CLI
# ============================================================

def build_argument_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "Inspect and maintain MedOrbits HTML pages and related "
            "repository source files."
        )
    )

    parser.add_argument(
        "--root",
        type=Path,
        default=None,
        help="Repository root. Defaults to automatic Git-root discovery.",
    )

    parser.add_argument(
        "--schedule",
        choices=["daily", "every-2-days"],
        default="daily",
        help="Automation frequency. Default: daily.",
    )

    parser.add_argument(
        "--scan",
        action="store_true",
        help="Discover repository files and index.html pages only.",
    )

    parser.add_argument(
        "--plan",
        action="store_true",
        help="Generate and validate a plan without writing source files.",
    )

    parser.add_argument(
        "--apply",
        action="store_true",
        help="Apply validated generated files.",
    )

    parser.add_argument(
        "--push",
        action="store_true",
        help="Commit and push changes to an automation branch.",
    )

    parser.add_argument(
        "--force",
        action="store_true",
        help="Run now even if the configured schedule is not due.",
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable debug logging.",
    )

    return parser


def main() -> int:
    if sys.version_info < MINIMUM_PYTHON:
        print(
            f"Python {MINIMUM_PYTHON[0]}.{MINIMUM_PYTHON[1]} "
            "or newer is required.",
            file=sys.stderr,
        )
        return 2

    parser = build_argument_parser()
    args = parser.parse_args()

    configure_logging(args.verbose)

    try:
        root = (
            args.root.resolve()
            if args.root
            else find_repository_root()
        )

        if not root.is_dir():
            raise RuntimeError(f"Repository root is not a directory: {root}")

        if not (root / ".git").exists():
            raise RuntimeError(
                "The selected root does not contain a Git repository."
            )

        if args.push and not args.apply:
            raise RuntimeError("--push requires --apply.")

        if args.scan:
            files = discover_repository_files(root)
            pages = discover_html_pages(root, files)

            print(f"Repository: {root}")
            print(f"Files discovered: {len(files)}")
            print(f"index.html pages: {len(pages)}")

            for page in pages:
                print(f"  - {page}")

            return 0

        apply_changes = args.apply
        push_changes = args.push

        if not args.apply and not args.plan:
            LOG.info(
                "No --apply specified. Running in planning mode."
            )

        result = execute_automation(
            root=root,
            schedule=args.schedule,
            force=args.force,
            apply_changes=apply_changes,
            push_changes=push_changes,
        )

        print_summary(result)

        if result.errors:
            return 1

        return 0

    except KeyboardInterrupt:
        LOG.warning("Automation interrupted.")
        return 130

    except Exception as exc:
        LOG.exception("Automation failed: %s", exc)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
