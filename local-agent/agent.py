#!/usr/bin/env python3
“””
MedOrbits Local Agent
=====================

File: /local-agent/agent.py
Version: 1.3.0

Purpose:
    Safe repository manager for inspecting, validating, cataloguing,
    and generating files from an explicit JSON specification.

Runtime:
    Python 3.12+

Dependencies:
    Python standard library only.

Safety:
    - Read-only inspection by default.
    - No shell execution, network access, package installation, or deployment.
    - File generation requires an explicit command.
    - Existing files are skipped unless —force is supplied.
    - Replacements are backed up under .local-agent/backups/.
    - Repository paths and symbolic links are checked before file operations.
    - Generated files are written atomically, one file at a time.
    - All specification entries are validated before generation begins.

Important:
    Multi-file generation is not a transactional operation. If a later write
    fails, earlier successful writes remain in place. Their replacement
    backups are retained.
“””

from __future__ import annotations

import argparse
import ast
import datetime as dt
import html
import json
import os
import re
import shutil
import stat
import sys
import tempfile

from pathlib import Path, PureWindowsPath
from typing import Any
from urllib.parse import urlsplit


# ==============================================================================
# METADATA AND LIMITS
# ==============================================================================

VERSION = “1.3.0”

MIN_PYTHON = (3, 12)

MAX_SPEC_BYTES = 2_000_000
MAX_FILES_PER_SPEC = 500
MAX_FILE_BYTES = 5_000_000
MAX_INVENTORY_FILES = 100_000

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

HTML_REFERENCE_PATTERN = re.compile(
    r”””(?:src|href)\s*=\s*([‘”])(.*?)\1”””,
    re.IGNORECASE,
)


# ==============================================================================
# EXCEPTIONS
# ==============================================================================

class AgentError(ValueError):
    “””Raised when an agent operation is invalid or unsafe.”””


# ==============================================================================
# JSON UTILITIES
# ==============================================================================

def reject_duplicate_json_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    “””Reject duplicate object keys during JSON parsing.”””

    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise AgentError(
                f”Duplicate JSON object key: {key}”
            )

        result[key] = value

    return result


def reject_json_constant(value: str) -> None:
    “””Reject non-standard JSON constants such as NaN and Infinity.”””

    raise AgentError(
        f”Non-standard JSON constant is not permitted: {value}”
    )


def parse_json_text(raw: str, source: str) -> Any:
    “””Parse strict JSON and reject duplicate keys and non-standard values.”””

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


# ==============================================================================
# PATH SAFETY
# ==============================================================================

def safe_root(value: str | Path) -> Path:
    “””Resolve and validate the repository root.”””

    try:
        root = Path(value).expanduser().resolve(strict=True)

    except (OSError, RuntimeError) as exc:
        raise AgentError(
            f”Cannot resolve repository root: {exc}”
        ) from exc

    if not root.is_dir():
        raise AgentError(
            f”Not a repository directory: {root}”
        )

    return root


def validate_relative_path(relative: str) -> Path:
    “””Validate a portable repository-relative file path.”””

    if not isinstance(relative, str) or not relative.strip():
        raise AgentError(
            “A non-empty relative path is required.”
        )

    if “\x00” in relative:
        raise AgentError(
            “Null characters are not allowed in paths.”
        )

    if “\\” in relative:
        raise AgentError(
            f”Use forward slashes in repository paths: {relative}”
        )

    if relative.startswith(“/“):
        raise AgentError(
            f”Absolute paths are not allowed: {relative}”
        )

    windows_candidate = PureWindowsPath(relative)

    if windows_candidate.is_absolute() or windows_candidate.drive:
        raise AgentError(
            f”Absolute or drive-qualified paths are not allowed: {relative}”
        )

    parts = relative.split(“/“)

    if any(part in {“”, “.”, “..”} for part in parts):
        raise AgentError(
            f”Invalid or traversing path component: {relative}”
        )

    candidate = Path(*parts)

    if candidate.is_absolute() or not candidate.parts:
        raise AgentError(
            f”Invalid repository-relative path: {relative}”
        )

    return candidate


def safe_target(root: Path, relative: str) -> Path:
    “””
    Resolve a repository-relative path.

    Reject:
        - Absolute paths.
        - Parent traversal.
        - Symbolic links in any existing path component.
        - Paths resolving outside the repository root.
    “””

    candidate = validate_relative_path(relative)

    try:
        resolved_root = root.resolve(strict=True)
        unresolved = resolved_root / candidate

        current = resolved_root

        for part in candidate.parts:
            current = current / part

            if current.is_symlink():
                raise AgentError(
                    f”Symbolic-link paths are not allowed: {relative}”
                )

        output = unresolved.resolve(strict=False)

    except AgentError:
        raise

    except (OSError, RuntimeError) as exc:
        raise AgentError(
            f”Cannot resolve target path: {exc}”
        ) from exc

    try:
        output.relative_to(resolved_root)

    except ValueError as exc:
        raise AgentError(
            f”Path escapes repository root: {relative}”
        ) from exc

    return output


def ensure_regular_file(path: Path, description: str) -> None:
    “””Require an existing non-symlink regular file.”””

    try:
        metadata = path.lstat()

    except OSError as exc:
        raise AgentError(
            f”Cannot inspect {description}: {exc}”
        ) from exc

    if stat.S_ISLNK(metadata.st_mode):
        raise AgentError(
            f”Symbolic links are not permitted: {description}”
        )

    if not stat.S_ISREG(metadata.st_mode):
        raise AgentError(
            f”Not a regular file: {description}”
        )


# ==============================================================================
# SENSITIVE FILE DETECTION
# ==============================================================================

def is_sensitive(path: Path) -> bool:
    “””Identify common secret and credential filenames.”””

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

    if path.suffix.lower() in SENSITIVE_SUFFIXES:
        return True

    return False


# ==============================================================================
# SPECIFICATION LOADING
# ==============================================================================

def load_spec(path: Path) -> dict[str, Any]:
    “””Load and validate a bounded JSON generation specification.”””

    try:
        resolved = path.expanduser().resolve(strict=True)

        ensure_regular_file(
            resolved,
            “specification file”,
        )

        size = resolved.stat().st_size

        if size > MAX_SPEC_BYTES:
            raise AgentError(
                f”Specification exceeds {MAX_SPEC_BYTES} bytes.”
            )

        raw = resolved.read_text(encoding=“utf-8”)

    except AgentError:
        raise

    except (OSError, UnicodeError, RuntimeError) as exc:
        raise AgentError(
            f”Could not read specification: {exc}”
        ) from exc

    data = parse_json_text(raw, str(resolved))

    if not isinstance(data, dict):
        raise AgentError(
            “Specification must be a JSON object.”
        )

    entries = data.get(“files”)

    if not isinstance(entries, list):
        raise AgentError(
            “Specification must contain a files array.”
        )

    if len(entries) > MAX_FILES_PER_SPEC:
        raise AgentError(
            f”Specification exceeds {MAX_FILES_PER_SPEC} file entries.”
        )

    seen: set[str] = set()

    for index, item in enumerate(entries, start=1):
        if not isinstance(item, dict):
            raise AgentError(
                f”Specification entry {index} must be an object.”
            )

        relative = item.get(“path”)

        if not isinstance(relative, str):
            raise AgentError(
                f”Entry {index} requires a string path.”
            )

        validate_relative_path(relative)

        normalized = relative.casefold()

        if normalized in seen:
            raise AgentError(
                f”Duplicate path in specification: {relative}”
            )

        seen.add(normalized)

        kind = item.get(“kind”, “text”)

        if (
            not isinstance(kind, str)
            or kind.lower() not in KINDS
        ):
            raise AgentError(
                f”Unsupported file kind for {relative}: {kind}”
            )

        if “content” in item and not isinstance(
            item[“content”],
            str,
        ):
            raise AgentError(
                f”content must be a string: {relative}”
            )

    return data


# ==============================================================================
# HTML ASSET VALIDATION
# ==============================================================================

def validate_asset_reference(
    value: Any,
    field: str,
    relative: str,
) -> str:
    “””Accept local asset references only.”””

    if not isinstance(value, str) or not value.strip():
        raise AgentError(
            f”HTML {field} must be a non-empty local path: {relative}”
        )

    value = value.strip()

    if any(ord(char) < 32 for char in value):
        raise AgentError(
            f”Control characters are not allowed in HTML {field}.”
        )

    if “\\” in value:
        raise AgentError(
            f”Backslashes are not allowed in HTML {field}.”
        )

    parsed = urlsplit(value)

    if parsed.scheme or parsed.netloc:
        raise AgentError(
            f”External URLs are not allowed in generated HTML {field}.”
        )

    if value.startswith(“//“):
        raise AgentError(
            f”Protocol-relative URLs are not allowed in HTML {field}.”
        )

    if “..” in Path(parsed.path).parts:
        raise AgentError(
            f”Parent-directory traversal is not allowed in HTML {field}.”
        )

    return value


# ==============================================================================
# FILE RENDERING
# ==============================================================================

def render(item: dict[str, Any]) -> bytes:
    “””Render one specification entry into bounded UTF-8 bytes.”””

    relative = item[“path”]
    kind = item.get(“kind”, “text”)

    if not isinstance(kind, str):
        raise AgentError(
            f”Invalid kind for {relative}.”
        )

    kind = kind.lower()

    if kind not in KINDS:
        raise AgentError(
            f”Unsupported kind: {kind}”
        )

    if kind == “json”:
        if “data” not in item:
            raise AgentError(
                f”JSON entry needs a data field: {relative}”
            )

        try:
            content = json.dumps(
                item[“data”],
                ensure_ascii=False,
                indent=2,
                allow_nan=False,
            ) + “\n”

        except (TypeError, ValueError, RecursionError) as exc:
            raise AgentError(
                f”Cannot serialize JSON for {relative}: {exc}”
            ) from exc

    elif “content” in item:
        content = item[“content”]

    elif kind == “html”:
        data = item.get(“data”, {})

        if not isinstance(data, dict):
            raise AgentError(
                f”HTML data must be an object: {relative}”
            )

        title_value = data.get(
            “title”,
            Path(relative).stem.replace(“-“, “ “).title(),
        )

        description_value = data.get(
            “description”,
            “Education and career guidance from MedOrbits.”,
        )

        title = html.escape(
            str(title_value),
            quote=True,
        )

        description = html.escape(
            str(description_value),
            quote=True,
        )

        css = validate_asset_reference(
            data.get(“css”, “/assets/css/main.css”),
            “css”,
            relative,
        )

        js = validate_asset_reference(
            data.get(“js”, “/assets/js/main.js”),
            “js”,
            relative,
        )

        css = html.escape(css, quote=True)
        js = html.escape(js, quote=True)

        content = (
            “<!doctype html>\n”
            ‘<html lang=“en”>\n’
            “<head>\n”
            ‘  <meta charset=“utf-8”>\n’
            ‘  <meta name=“viewport” content=“width=device-width, initial-scale=1”>\n’
            f’  <meta name=“description” content=“{description}”>\n’
            f”  <title>{title}</title>\n”
            f’  <link rel=“stylesheet” href=“{css}”>\n’
            “</head>\n”
            “<body>\n”
            f”  <main><h1>{title}</h1></main>\n”
            f’  <script src=“{js}” defer></script>\n’
            “</body>\n”
            “</html>\n”
        )

    else:
        templates = {
            “text”: “”,
            “markdown”: (
                f”# {Path(relative).stem.replace(‘-‘, ‘ ‘).title()}\n\n”
            ),
            “python”: (
                ‘”””Generated Python module.”””\n’
                “from __future__ import annotations\n\n”
                “def main() -> int:\n”
                “    return 0\n\n”
                ‘if __name__ == “__main__”:\n’
                “    raise SystemExit(main())\n”
            ),
            “js”: (
                ‘”use strict”;\n’
            ),
            “css”: (
                “/* Generated stylesheet */\n”
                “:root {\n”
                “  color-scheme: light dark;\n”
                “}\n”
            ),
            “env”: (
                “# Template only; never commit secrets.\n”
            ),
        }

        content = templates[kind]

    try:
        payload = content.encode(“utf-8”)

    except UnicodeEncodeError as exc:
        raise AgentError(
            f”Cannot encode generated file: {relative}”
        ) from exc

    if len(payload) > MAX_FILE_BYTES:
        raise AgentError(
            f”Generated output exceeds {MAX_FILE_BYTES} bytes: {relative}”
        )

    return payload


# ==============================================================================
# ATOMIC FILE WRITING
# ==============================================================================

def atomic_write(
    root: Path,
    relative: str,
    payload: bytes,
) -> None:
    “””
    Write a file atomically using a temporary file in its destination directory.

    The destination is revalidated before publishing the temporary file.
    “””

    path = safe_target(root, relative)

    path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    path = safe_target(root, relative)

    if path.exists():
        ensure_regular_file(
            path,
            relative,
        )

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=“.local-agent-“,
        dir=str(path.parent),
    )

    temporary = Path(temporary_name)

    try:
        with os.fdopen(descriptor, “wb”) as stream:
            stream.write(payload)
            stream.flush()
            os.fsync(stream.fileno())

        # Revalidate the destination immediately before replacement.
        path = safe_target(root, relative)

        if path.exists():
            ensure_regular_file(
                path,
                relative,
            )

        os.replace(
            temporary,
            path,
        )

    except Exception:
        try:
            temporary.unlink(missing_ok=True)
        except OSError:
            pass

        raise


# ==============================================================================
# BACKUP EXISTING FILE
# ==============================================================================

def backup_existing(
    root: Path,
    target: Path,
) -> Path:
    “””Back up an existing regular file before replacement.”””

    target = target.resolve(strict=True)

    try:
        relative = target.relative_to(root)

    except ValueError as exc:
        raise AgentError(
            “Backup target is outside the repository.”
        ) from exc

    ensure_regular_file(
        target,
        relative.as_posix(),
    )

    stamp = dt.datetime.now(
        dt.timezone.utc
    ).strftime(“%Y%m%dT%H%M%S-%fZ”)

    backup_relative = (
        Path(“.local-agent”)
        / “backups”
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
            f”Backup destination already exists: {backup_relative}”
        )

    ensure_regular_file(
        target,
        relative.as_posix(),
    )

    try:
        shutil.copy2(
            target,
            backup,
        )

    except OSError as exc:
        raise AgentError(
            f”Could not back up {relative}: {exc}”
        ) from exc

    return backup


# ==============================================================================
# GENERATION PLANNING
# ==============================================================================

def build_generation_plan(
    root: Path,
    spec: dict[str, Any],
    force: bool,
) -> list[tuple[str, bytes, str]]:
    “””Validate and render every entry without writing files.”””

    plan: list[tuple[str, bytes, str]] = []
    errors: list[str] = []

    for item in spec[“files”]:
        relative = item[“path”]

        try:
            target = safe_target(
                root,
                relative,
            )

            if is_sensitive(target):
                raise AgentError(
                    “Refusing to generate a file at a sensitive path.”
                )

            payload = render(item)

            if target.exists():
                ensure_regular_file(
                    target,
                    relative,
                )

                action = “REPLACE” if force else “SKIP”

            else:
                action = “CREATE”

            plan.append(
                (relative, payload, action)
            )

        except (
            AgentError,
            OSError,
            TypeError,
            ValueError,
            RuntimeError,
        ) as exc:
            errors.append(
                f”ERROR {relative}: {exc}”
            )

    if errors:
        for message in errors:
            print(
                message,
                file=sys.stderr,
            )

        raise AgentError(
            “No writes performed: correct the specification first.”
        )

    return plan


# ==============================================================================
# GENERATION ENGINE
# ==============================================================================

def generate(
    root: Path,
    specfile: Path,
    apply: bool = False,
    force: bool = False,
) -> int:
    “””Plan or apply a validated generation specification.”””

    spec = load_spec(specfile)

    plan = build_generation_plan(
        root,
        spec,
        force,
    )

    # —————————————————————————
    # Phase 1: Dry-run
    # —————————————————————————

    if not apply:
        for relative, payload, action in plan:
            if action == “SKIP”:
                print(
                    f”SKIP {relative} “
                    “(exists; use —force to replace)”
                )
            else:
                print(
                    f”WOULD_{action} {relative} “
                    f”({len(payload)} bytes)”
                )

        print(
            f”{len(plan)} item(s); dry-run only.”
        )

        return 0

    # —————————————————————————
    # Phase 2: Preflight
    # —————————————————————————

    try:
        for relative, _, action in plan:
            target = safe_target(
                root,
                relative,
            )

            if action == “REPLACE”:
                ensure_regular_file(
                    target,
                    relative,
                )

            elif action == “CREATE” and target.exists():
                raise AgentError(
                    f”Creation target appeared during preflight: {relative}”
                )

    except (
        AgentError,
        OSError,
        RuntimeError,
    ) as exc:
        print(
            f”ERROR before generation: {exc}”,
            file=sys.stderr,
        )

        return 2

    # —————————————————————————
    # Phase 3: Apply
    # —————————————————————————

    written = 0
    skipped = 0
    backups = 0

    try:
        for relative, payload, action in plan:
            target = safe_target(
                root,
                relative,
            )

            # Recheck the original action immediately before writing.
            if action == “SKIP”:
                if target.exists():
                    print(
                        f”SKIP {relative} (already exists)”
                    )

                    skipped += 1
                    continue

                # If the file disappeared after planning, do not silently
                # change the original plan.
                raise AgentError(
                    f”Skip target disappeared during generation: {relative}”
                )

            if action == “CREATE”:
                if target.exists():
                    raise AgentError(
                        f”Creation target appeared during generation: {relative}”
                    )

            elif action == “REPLACE”:
                ensure_regular_file(
                    target,
                    relative,
                )

                backup = backup_existing(
                    root,
                    target,
                )

                backups += 1

                print(
                    f”BACKUP {backup.relative_to(root).as_posix()}”
                )

            atomic_write(
                root,
                relative,
                payload,
            )

            print(
                f”{action} {relative}”
            )

            written += 1

    except (
        AgentError,
        OSError,
        ValueError,
        RuntimeError,
    ) as exc:
        print(
            f”ERROR during generation: {exc}”,
            file=sys.stderr,
        )

        print(
            f”Generation stopped. {written} file(s) written, “
            f”{skipped} skipped, {backups} backup(s) created.”
        )

        print(
            “Earlier successful writes are not automatically rolled back.”
        )

        return 2

    print(
        f”Generation completed: {written} written, “
        f”{skipped} skipped, {backups} backup(s) created.”
    )

    return 0


# ==============================================================================
# REPOSITORY INVENTORY
# ==============================================================================

def iter_files(root: Path):
    “””Yield regular repository files without following symbolic links.”””

    yielded = 0

    for current, directories, names in os.walk(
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

        for name in sorted(names):
            path = base / name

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


def inventory(root: Path) -> int:
    “””Print repository-relative file paths.”””

    count = 0

    for path in iter_files(root):
        print(
            path.relative_to(root).as_posix()
        )

        count += 1

    print(
        f”\n{count} file(s) listed.”,
        file=sys.stderr,
    )

    if count >= MAX_INVENTORY_FILES:
        print(
            “WARNING: Inventory limit reached; listing may be incomplete.”,
            file=sys.stderr,
        )

    return 0


# ==============================================================================
# HTML REFERENCE VALIDATION
# ==============================================================================

def validate_html_references(
    root: Path,
    html_file: Path,
    body: str,
    warnings: list[str],
) -> None:
    “””Check basic local src and href references in HTML.”””

    relative = html_file.relative_to(root).as_posix()

    for match in HTML_REFERENCE_PATTERN.finditer(body):
        reference = match.group(2).strip()

        if not reference:
            continue

        if any(ord(char) < 32 for char in reference):
            warnings.append(
                f”Control character in HTML reference: {relative}”
            )
            continue

        try:
            parsed = urlsplit(reference)

        except ValueError:
            warnings.append(
                f”Invalid HTML reference in {relative}: {reference[:120]}”
            )
            continue

        if parsed.scheme or parsed.netloc:
            if parsed.scheme.lower() in {
                “javascript”,
                “vbscript”,
            }:
                warnings.append(
                    f”Unsafe URL scheme in {relative}: {reference[:120]}”
                )

            continue

        if reference.startswith(“#”):
            continue

        if reference.startswith(“//“):
            continue

        local = parsed.path

        if not local:
            continue

        if “\\” in local:
            warnings.append(
                f”Backslash in HTML reference in {relative}: {reference[:120]}”
            )
            continue

        try:
            candidate = validate_relative_path(
                local.lstrip(“/“)
            )

            if local.startswith(“/“):
                target = root / candidate
            else:
                target = html_file.parent / candidate

            resolved = target.resolve(strict=False)
            resolved.relative_to(root)

        except (AgentError, ValueError, OSError, RuntimeError):
            warnings.append(
                f”Invalid or escaping HTML reference in “
                f”{relative}: {reference[:120]}”
            )
            continue

        if not target.exists():
            warnings.append(
                f”Missing reference in {relative}: {reference[:120]}”
            )


# ==============================================================================
# REPOSITORY VALIDATION
# ==============================================================================

def validate(root: Path) -> int:
    “””
    Validate JSON and Python syntax and inspect basic HTML references.

    Oversized files are reported as warnings rather than silently ignored.
    “””

    errors: list[str] = []
    warnings: list[str] = []

    counts = {
        “JSON”: 0,
        “Python”: 0,
        “HTML”: 0,
    }

    scanned = 0

    for path in iter_files(root):
        scanned += 1

        try:
            metadata = path.stat()

            if metadata.st_size > MAX_FILE_BYTES:
                warnings.append(
                    f”SIZE {path.relative_to(root).as_posix()}: “
                    f”file exceeds {MAX_FILE_BYTES} bytes; skipped.”
                )
                continue

            relative = path.relative_to(root).as_posix()
            suffix = path.suffix.lower()

            if suffix == “.json”:
                counts[“JSON”] += 1

                try:
                    raw = path.read_text(encoding=“utf-8”)
                    parse_json_text(raw, relative)

                except (
                    AgentError,
                    OSError,
                    UnicodeError,
                    ValueError,
                ) as exc:
                    errors.append(
                        f”JSON {relative}: {exc}”
                    )

            elif suffix == “.py”:
                counts[“Python”] += 1

                try:
                    source = path.read_text(encoding=“utf-8”)

                    ast.parse(
                        source,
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

            elif suffix in {“.html”, “.htm”}:
                counts[“HTML”] += 1

                try:
                    body = path.read_text(encoding=“utf-8”)

                except (OSError, UnicodeError) as exc:
                    errors.append(
                        f”HTML {relative}: cannot read file: {exc}”
                    )
                    continue

                validate_html_references(
                    root,
                    path,
                    body,
                    warnings,
                )

        except OSError as exc:
            warnings.append(
                f”READ {path}: {exc}”
            )

    if scanned >= MAX_INVENTORY_FILES:
        warnings.append(
            f”Inventory reached the {MAX_INVENTORY_FILES}-file limit.”
        )

    print(
        “Counts:”,
        json.dumps(counts, sort_keys=True),
    )

    for message in errors:
        print(
            “ERROR”,
            message,
        )

    for message in warnings:
        print(
            “WARN”,
            message,
        )

    print(
        f”{len(errors)} error(s), {len(warnings)} warning(s).”
    )

    return 1 if errors else 0


# ==============================================================================
# STATUS
# ==============================================================================

def status(root: Path) -> int:
    “””Print repository and local-agent status without modifying files.”””

    print(
        f”MedOrbits Local Agent {VERSION}”
    )

    print(
        f”Root: {root}”
    )

    for name in (
        “package.json”,
        “requirements.txt”,
        “pyproject.toml”,
        “server.js”,
        “index.html”,
        “pages”,
        “assets”,
        “tools”,
        “api”,
        “tests”,
        “local-agent”,
    ):
        if (root / name).exists():
            print(
                “FOUND”,
                name,
            )

    print(
        “Mode: safe”
    )

    print(
        “No network, installations, deployment, shell tasks, “
        “or Git mutations.”
    )

    return 0


# ==============================================================================
# CLI
# ==============================================================================

def build_parser() -> argparse.ArgumentParser:
    “””Build the command-line interface.”””

    parser = argparse.ArgumentParser(
        prog=“agent.py”,
        description=(
            “MedOrbits Local Agent — safe repository utility.”
        ),
        allow_abbrev=False,
    )

    parser.add_argument(
        “—root”,
        default=“.”,
        help=“Repository root directory (default: current directory).”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits Local Agent {VERSION}”,
    )

    subparsers = parser.add_subparsers(
        dest=“cmd”,
        required=True,
    )

    subparsers.add_parser(
        “status”,
        help=“Show repository status.”,
    )

    subparsers.add_parser(
        “validate”,
        help=“Validate JSON, Python, and HTML references.”,
    )

    subparsers.add_parser(
        “inventory”,
        help=“List repository files.”,
    )

    plan_parser = subparsers.add_parser(
        “plan”,
        help=“Preview a generation specification.”,
    )

    plan_parser.add_argument(
        “—spec”,
        required=True,
        help=“Path to the JSON generation specification.”,
    )

    create_parser = subparsers.add_parser(
        “create”,
        help=“Generate files from a specification.”,
    )

    create_parser.add_argument(
        “—spec”,
        required=True,
        help=“Path to the JSON generation specification.”,
    )

    create_parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Preview only; do not write files.”,
    )

    create_parser.add_argument(
        “—force”,
        action=“store_true”,
        help=“Back up and replace existing files.”,
    )

    scaffold_parser = subparsers.add_parser(
        “scaffold”,
        help=“Create a scaffold from a specification.”,
    )

    scaffold_parser.add_argument(
        “—spec”,
        required=True,
        help=“Path to the JSON generation specification.”,
    )

    scaffold_parser.add_argument(
        “—apply”,
        action=“store_true”,
        help=“Apply the scaffold. Default is preview only.”,
    )

    scaffold_parser.add_argument(
        “—force”,
        action=“store_true”,
        help=“Back up and replace existing files.”,
    )

    return parser


# ==============================================================================
# MAIN
# ==============================================================================

def main(argv: list[str] | None = None) -> int:
    “””Application entry point.”””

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

        if args.cmd == “status”:
            return status(root)

        if args.cmd == “validate”:
            return validate(root)

        if args.cmd == “inventory”:
            return inventory(root)

        specfile = Path(args.spec).expanduser()

        try:
            specfile = specfile.resolve(strict=True)

        except (OSError, RuntimeError) as exc:
            raise AgentError(
                f”Specification file cannot be resolved: {exc}”
            ) from exc

        ensure_regular_file(
            specfile,
            “specification file”,
        )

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

        parser.error(
            f”Unsupported command: {args.cmd}”
        )

    except (
        AgentError,
        OSError,
        ValueError,
        RuntimeError,
    ) as exc:
        print(
            f”ERROR: {exc}”,
            file=sys.stderr,
        )

        return 2

    return 2


if __name__ == “__main__”:
    raise SystemExit(main())
