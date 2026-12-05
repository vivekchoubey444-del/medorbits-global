
#!/usr/bin/env python3
"""
MedOrbits Local Agent
=====================

File: /local-agent/agent.py
Version: 1.2.0

Purpose:
    Safe repository manager for inspecting, validating, cataloguing, and
    generating files from an explicit JSON specification.

Python:
    3.10+

Dependencies:
    Python standard library only.

Safety:
    - Read-only inspection by default.
    - No shell execution, network access, package installation, or deployment.
    - File generation requires an explicit command.
    - Existing files are skipped unless —force is supplied.
    - Replacements are backed up under .local-agent/backups/.
    - Repository paths and symlinks are checked before file operations.
    - Generated files are written atomically, one file at a time.
"""

from __future__ import annotations

import argparse
import ast
import datetime
import html
import json
import os
import re
import shutil
import sys
import tempfile

from pathlib import Path, PureWindowsPath
from typing import Any
from urllib.parse import urlsplit


VERSION = "1.2.0"

MAX_SPEC_BYTES = 2_000_000
MAX_FILES_PER_SPEC = 500
MAX_FILE_BYTES = 5_000_000
MAX_INVENTORY_FILES = 100_000

SKIP = {
    ".git",
    ".hg",
    ".svn",
    "node_modules",
    "vendor",
    ".venv",
    "venv",
    "__pycache__",
    "dist",
    "build",
    ".next",
    ".local-agent",
    "coverage",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".tox",
    ".nox",
}

KINDS = {
    "text",
    "json",
    "html",
    "css",
    "js",
    "python",
    "markdown",
    "env",
}

SENSITIVE_NAMES = {
    ".env",
    ".npmrc",
    ".pypirc",
    ".netrc",
    "credentials.json",
    "secrets.json",
    "service-account.json",
    "id_rsa",
    "id_ed25519",
    "id_ecdsa",
    "known_hosts",
}

TEXT_EXTENSIONS = {
    ".json",
    ".py",
    ".html",
    ".htm",
    ".js",
    ".cjs",
    ".mjs",
    ".css",
    ".md",
    ".txt",
    ".yml",
    ".yaml",
    ".toml",
    ".xml",
    ".svg",
    ".sh",
}


class AgentError(ValueError):
    """Raised when an agent operation is invalid or unsafe."""


# ==============================================================================
# PATH SAFETY
# ==============================================================================

def safe_root(value: str | Path) -> Path:
    """Resolve and validate the repository root."""

    try:
        path = Path(value).expanduser().resolve(strict=True)
    except (OSError, RuntimeError) as exc:
        raise AgentError(f"Cannot resolve repository root: {exc}") from exc

    if not path.is_dir():
        raise AgentError(f"Not a repository directory: {path}")

    return path


def validate_relative_path(relative: str) -> Path:
    """Validate a portable repository-relative path."""

    if not isinstance(relative, str) or not relative.strip():
        raise AgentError("A non-empty relative path is required.")

    if "\x00" in relative:
        raise AgentError("Null characters are not allowed in paths.")

    if "\\" in relative:
        raise AgentError(
            f"Use forward slashes in repository paths: {relative}"
        )

    candidate = Path(relative)
    windows_candidate = PureWindowsPath(relative)

    if candidate.is_absolute() or windows_candidate.is_absolute():
        raise AgentError(f"Absolute paths are not allowed: {relative}")

    if windows_candidate.drive:
        raise AgentError(f"Drive-qualified paths are not allowed: {relative}")

    if ".." in candidate.parts:
        raise AgentError(
            f"Parent-directory traversal is not allowed: {relative}"
        )

    if not candidate.parts:
        raise AgentError("A valid file path is required.")

    return candidate


def safe_target(root: Path, relative: str) -> Path:
    """
    Resolve a repository-relative path.

    Reject traversal, symlinks in the path, and paths escaping the root.
    """

    candidate = validate_relative_path(relative)

    try:
        resolved_root = root.resolve(strict=True)
        output = (resolved_root / candidate).resolve(strict=False)
    except (OSError, RuntimeError) as exc:
        raise AgentError(f"Cannot resolve target path: {exc}") from exc

    try:
        output.relative_to(resolved_root)
    except ValueError as exc:
        raise AgentError(
            f"Path escapes repository root: {relative}"
        ) from exc

    current = resolved_root

    for part in candidate.parts:
        current = current / part

        if current.is_symlink():
            raise AgentError(
                f"Symbolic-link paths are not allowed: {relative}"
            )

    return output


# ==============================================================================
# SENSITIVE FILE DETECTION
# ==============================================================================

def is_sensitive(path: Path) -> bool:
    """Identify common secret and credential filenames."""

    name = path.name.lower()

    if name in SENSITIVE_NAMES:
        return True

    if name.startswith(".env"):
        return True

    if name.startswith("service-account") and name.endswith(".json"):
        return True

    if name.endswith((
        ".pem",
        ".key",
        ".p12",
        ".pfx",
        ".keystore",
    )):
        return True

    return False


# ==============================================================================
# SPECIFICATION LOADING
# ==============================================================================

def load_spec(path: Path) -> dict[str, Any]:
    """Load and validate a bounded JSON generation specification."""

    if not path.is_file():
        raise AgentError(f"Specification file not found: {path}")

    try:
        if path.stat().st_size > MAX_SPEC_BYTES:
            raise AgentError(
                "Specification exceeds the maximum allowed size."
            )

        raw = path.read_text(encoding="utf-8")
        data = json.loads(raw)

    except AgentError:
        raise

    except (
        OSError,
        UnicodeError,
        json.JSONDecodeError,
        RecursionError,
    ) as exc:
        raise AgentError(
            f"Could not read valid JSON specification: {exc}"
        ) from exc

    if not isinstance(data, dict):
        raise AgentError("Specification must be a JSON object.")

    entries = data.get("files")

    if not isinstance(entries, list):
        raise AgentError(
            "Specification must contain a files array."
        )

    if len(entries) > MAX_FILES_PER_SPEC:
        raise AgentError(
            f"Specification exceeds {MAX_FILES_PER_SPEC} file entries."
        )

    seen: set[str] = set()

    for item in entries:
        if not isinstance(item, dict):
            raise AgentError(
                "Every specification entry must be an object."
            )

        relative = item.get("path")

        if not isinstance(relative, str):
            raise AgentError(
                "Every entry needs a non-empty string path."
            )

        validate_relative_path(relative)

        key = relative.casefold()

        if key in seen:
            raise AgentError(
                f"Duplicate path in specification: {relative}"
            )

        seen.add(key)

        kind = item.get("kind", "text")

        if not isinstance(kind, str) or kind.lower() not in KINDS:
            raise AgentError(
                f"Unsupported file kind for {relative}: {kind}"
            )

        if "content" in item and not isinstance(item["content"], str):
            raise AgentError(
                f"content must be a string: {relative}"
            )

    return data


# ==============================================================================
# HTML ASSET VALIDATION
# ==============================================================================

def validate_asset_reference(value: Any, field: str, relative: str) -> str:
    """
    Accept local asset references only.

    Generated HTML must not introduce javascript:, data:, or external
    URLs through its stylesheet and script references.
    """

    if not isinstance(value, str) or not value.strip():
        raise AgentError(
            f"HTML {field} must be a non-empty local path: {relative}"
        )

    value = value.strip()

    if any(ord(char) < 32 for char in value):
        raise AgentError(
            f"Control characters are not allowed in HTML {field}."
        )

    if "\\" in value:
        raise AgentError(
            f"Backslashes are not allowed in HTML {field}."
        )

    parsed = urlsplit(value)

    if parsed.scheme or parsed.netloc:
        raise AgentError(
            f"External URLs are not allowed in generated HTML {field}."
        )

    if value.startswith("//"):
        raise AgentError(
            f"Protocol-relative URLs are not allowed in HTML {field}."
        )

    if ".." in Path(parsed.path).parts:
        raise AgentError(
            f"Parent-directory traversal is not allowed in HTML {field}."
        )

    return value


# ==============================================================================
# FILE RENDERING
# ==============================================================================

def render(item: dict[str, Any]) -> bytes:
    """Render one specification item into bounded UTF-8 bytes."""

    relative = item["path"]
    kind = item.get("kind", "text")

    if not isinstance(kind, str):
        raise AgentError(f"Invalid kind for {relative}")

    kind = kind.lower()

    if kind not in KINDS:
        raise AgentError(f"Unsupported kind: {kind}")

    if kind == "json":
        if "data" not in item:
            raise AgentError(
                f"JSON entry needs a data field: {relative}"
            )

        try:
            content = json.dumps(
                item["data"],
                ensure_ascii=False,
                indent=2,
                allow_nan=False,
            ) + "\n"
        except (TypeError, ValueError) as exc:
            raise AgentError(
                f"Cannot serialize JSON for {relative}: {exc}"
            ) from exc

    elif "content" in item:
        content = item["content"]

    elif kind == "html":
        data = item.get("data", {})

        if not isinstance(data, dict):
            raise AgentError(
                f"HTML data must be an object: {relative}"
            )

        title_value = data.get(
            "title",
            Path(relative).stem.replace("-", " ").title(),
        )

        description_value = data.get(
            "description",
            "Education and career guidance from MedOrbits.",
        )

        title = html.escape(str(title_value), quote=True)
        description = html.escape(
            str(description_value),
            quote=True,
        )

        css = validate_asset_reference(
            data.get("css", "/assets/css/main.css"),
            "css",
            relative,
        )

        js = validate_asset_reference(
            data.get("js", "/assets/js/main.js"),
            "js",
            relative,
        )

        css = html.escape(css, quote=True)
        js = html.escape(js, quote=True)

        content = (
            "<!doctype html>\n"
            '<html lang="en">\n'
            "<head>\n"
            '  <meta charset="utf-8">\n'
            '  <meta name="viewport" content="width=device-width, initial-scale=1">\n'
            f'  <meta name="description" content="{description}">\n'
            f"  <title>{title}</title>\n"
            f'  <link rel="stylesheet" href="{css}">\n'
            "</head>\n"
            "<body>\n"
            f"  <main><h1>{title}</h1></main>\n"
            f'  <script src="{js}" defer></script>\n'
            "</body>\n"
            "</html>\n"
        )

    else:
        templates = {
            "text": "",
            "markdown": (
                f"# {Path(relative).stem.replace('-', ' ').title()}\n\n"
            ),
            "python": (
                '"""Generated Python module."""\n'
                "from __future__ import annotations\n\n"
                "def main() -> int:\n"
                "    return 0\n\n"
                'if __name__ == "__main__":\n'
                "    raise SystemExit(main())\n"
            ),
            "js": '"use strict";\n',
            "css": (
                "/* Generated stylesheet */\n"
                ":root {\n"
                "  color-scheme: dark;\n"
                "}\n"
            ),
            "env": (
                "# Template only; never commit secrets.\n"
            ),
        }

        content = templates[kind]

    try:
        raw = content.encode("utf-8")
    except UnicodeEncodeError as exc:
        raise AgentError(
            f"Cannot encode generated file: {relative}"
        ) from exc

    if len(raw) > MAX_FILE_BYTES:
        raise AgentError(
            f"Generated output exceeds size limit: {relative}"
        )

    return raw


# ==============================================================================
# ATOMIC FILE WRITING
# ==============================================================================

def atomic_write(root: Path, relative: str, payload: bytes) -> None:
    """
    Write one file atomically using a temporary file in its destination
    directory.

    The target is revalidated after parent-directory creation.
    """

    path = safe_target(root, relative)

    path.parent.mkdir(parents=True, exist_ok=True)

    # Revalidate after creating parent directories.
    path = safe_target(root, relative)

    if path.exists() and not path.is_file():
        raise AgentError(
            f"Destination is not a regular file: {relative}"
        )

    fd, temporary = tempfile.mkstemp(
        prefix=".local-agent-",
        dir=str(path.parent),
    )

    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(payload)
            stream.flush()
            os.fsync(stream.fileno())

        # Recheck immediately before publishing the new file.
        path = safe_target(root, relative)

        os.replace(temporary, path)

    except Exception:
        try:
            os.unlink(temporary)
        except OSError:
            pass
        raise


# ==============================================================================
# BACKUP EXISTING FILE
# ==============================================================================

def backup_existing(root: Path, target: Path) -> Path:
    """Back up a regular file before replacing it."""

    relative = target.relative_to(root)

    if target.is_symlink() or not target.is_file():
        raise AgentError(
            f"Refusing to back up a non-regular file: {relative}"
        )

    stamp = datetime.datetime.now().strftime(
        "%Y%m%d-%H%M%S-%f"
    )

    backup_relative = (
        Path(".local-agent")
        / "backups"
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
            f"Backup destination already exists: {backup_relative}"
        )

    if target.is_symlink() or not target.is_file():
        raise AgentError(
            f"Replacement target changed: {relative}"
        )

    shutil.copy2(target, backup)

    return backup


# ==============================================================================
# GENERATION ENGINE
# ==============================================================================

def generate(
    root: Path,
    specfile: Path,
    apply: bool = False,
    force: bool = False,
) -> int:
    """Plan or apply a complete specification after validating every entry."""

    spec = load_spec(specfile)

    plan: list[tuple[str, bytes, str]] = []
    errors: list[str] = []

    # ——————————————————————
    # Phase 1: Validate and render every entry before any write.
    # ——————————————————————

    for item in spec["files"]:
        relative = item["path"]

        try:
            target = safe_target(root, relative)

            if is_sensitive(target):
                raise AgentError(
                    "Refusing to generate a file at a sensitive path."
                )

            payload = render(item)

            if target.exists() and not target.is_file():
                raise AgentError(
                    "Destination exists but is not a regular file."
                )

            if target.exists() and not force:
                action = "SKIP"
            elif target.exists():
                action = "REPLACE"
            else:
                action = "CREATE"

            plan.append((relative, payload, action))

        except (
            AgentError,
            OSError,
            TypeError,
            ValueError,
        ) as exc:
            errors.append(f"ERROR {relative}: {exc}")

    if errors:
        for error in errors:
            print(error, file=sys.stderr)

        print(
            "No writes performed: correct the specification first."
        )
        return 2

    # ——————————————————————
    # Phase 2: Dry-run.
    # ——————————————————————

    if not apply:
        for relative, payload, action in plan:
            if action == "SKIP":
                print(
                    f"SKIP {relative} "
                    "(exists; use —force to replace)"
                )
            else:
                print(
                    f"WOULD_{action} {relative} "
                    f"({len(payload)} bytes)"
                )

        print(f"{len(plan)} item(s); dry-run only.")
        return 0

    # ——————————————————————
    # Phase 3: Revalidate all targets before starting writes.
    # ——————————————————————

    try:
        for relative, _, action in plan:
            target = safe_target(root, relative)

            if action == "REPLACE":
                if not target.is_file() or target.is_symlink():
                    raise AgentError(
                        f"Replacement target changed: {relative}"
                    )

            if action == "CREATE" and target.exists():
                raise AgentError(
                    f"Creation target appeared during execution: {relative}"
                )

    except (AgentError, OSError, ValueError) as exc:
        print(
            f"ERROR before generation: {exc}",
            file=sys.stderr,
        )
        return 2

    # ——————————————————————
    # Phase 4: Apply each file atomically.
    # ——————————————————————

    written = 0
    skipped = 0

    try:
        for relative, payload, action in plan:
            target = safe_target(root, relative)

            if action == "SKIP":
                print(f"SKIP {relative} (already exists)")
                skipped += 1
                continue

            if action == "REPLACE":
                backup = backup_existing(root, target)
                print(
                    f"BACKUP {backup.relative_to(root).as_posix()}"
                )

            atomic_write(root, relative, payload)

            print(f"{action} {relative}")
            written += 1

    except (AgentError, OSError, ValueError) as exc:
        print(
            f"ERROR during generation: {exc}",
            file=sys.stderr,
        )

        print(
            f"Generation stopped. {written} file(s) were written "
            f"and {skipped} file(s) skipped."
        )

        print(
            "Earlier successful writes are not automatically rolled back."
        )

        return 2

    print(
        f"Generation completed: {written} written, "
        f"{skipped} skipped."
    )

    return 0


# ==============================================================================
# REPOSITORY INVENTORY
# ==============================================================================

def iter_files(root: Path):
    """Yield regular files while excluding generated and dependency directories."""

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

            if path.is_symlink() or not path.is_file():
                continue

            yield path

            yielded += 1

            if yielded >= MAX_INVENTORY_FILES:
                return


def inventory(root: Path) -> int:
    """Print repository-relative file paths."""

    count = 0

    for path in iter_files(root):
        print(path.relative_to(root).as_posix())
        count += 1

    print(
        f"\n{count} file(s) listed.",
        file=sys.stderr,
    )

    return 0


# ==============================================================================
# REPOSITORY VALIDATION
# ==============================================================================

def validate(root: Path) -> int:
    """Validate JSON/Python syntax and check relative HTML references."""

    errors: list[str] = []
    warnings: list[str] = []

    counts = {
        "JSON": 0,
        "Python": 0,
        "HTML": 0,
    }

    reference_pattern = re.compile(
        r"""(?:src|href)\s*=\s*['"]([^'"]+)['"]""",
        re.IGNORECASE,
    )

    scanned = 0

    for path in iter_files(root):
        scanned += 1

        try:
            if path.stat().st_size > MAX_FILE_BYTES:
                continue

            relative = path.relative_to(root).as_posix()
            suffix = path.suffix.lower()

            if suffix == ".json":
                counts["JSON"] += 1

                try:
                    json.loads(
                        path.read_text(encoding="utf-8")
                    )

                except (
                    OSError,
                    UnicodeError,
                    json.JSONDecodeError,
                    RecursionError,
                ) as exc:
                    errors.append(
                        f"JSON {relative}: {exc}"
                    )

            elif suffix == ".py":
                counts["Python"] += 1

                try:
                    ast.parse(
                        path.read_text(encoding="utf-8"),
                        filename=relative,
                    )

                except (
                    OSError,
                    UnicodeError,
                    SyntaxError,
                    ValueError,
                ) as exc:
                    errors.append(
                        f"PYTHON {relative}: {exc}"
                    )

            elif suffix in {".html", ".htm"}:
                counts["HTML"] += 1

                try:
                    body = path.read_text(encoding="utf-8")

                except (OSError, UnicodeError) as exc:
                    warnings.append(
                        f"READ {relative}: {exc}"
                    )
                    continue

                for reference in reference_pattern.findall(body):
                    lower_reference = reference.lower()

                    if lower_reference.startswith("javascript:"):
                        warnings.append(
                            f"Potential javascript URL in {relative}: "
                            f"{reference[:100]}"
                        )
                        continue

                    if reference.startswith((
                        "http:",
                        "https:",
                        "//",
                        "data:",
                        "mailto:",
                        "tel:",
                        "#",
                    )):
                        continue

                    local = (
                        reference
                        .split("?", 1)[0]
                        .split("#", 1)[0]
                    )

                    if not local:
                        continue

                    if "\\" in local:
                        warnings.append(
                            f"Backslash in HTML reference in {relative}: "
                            f"{reference}"
                        )
                        continue

                    local_path = Path(local)

                    if ".." in local_path.parts:
                        warnings.append(
                            f"Parent traversal in HTML reference "
                            f"{relative}: {reference}"
                        )
                        continue

                    target = (
                        root / local.lstrip("/")
                        if local.startswith("/")
                        else path.parent / local
                    )

                    try:
                        resolved = target.resolve(strict=False)
                        resolved.relative_to(root)

                    except (ValueError, OSError, RuntimeError):
                        warnings.append(
                            f"Reference escapes repository in "
                            f"{relative}: {reference}"
                        )
                        continue

                    if not target.exists():
                        warnings.append(
                            f"Missing reference in {relative}: {reference}"
                        )

        except OSError as exc:
            warnings.append(
                f"READ {path}: {exc}"
            )

    if scanned >= MAX_INVENTORY_FILES:
        warnings.append(
            f"Inventory reached the {MAX_INVENTORY_FILES}-file limit."
        )

    print("Counts:", json.dumps(counts))

    for error in errors:
        print("ERROR", error)

    for warning in warnings:
        print("WARN", warning)

    print(
        f"{len(errors)} error(s), {len(warnings)} warning(s)"
    )

    return 1 if errors else 0


# ==============================================================================
# STATUS
# ==============================================================================

def status(root: Path) -> int:
    """Print repository and local-agent status without modifying files."""

    print(f"MedOrbits Local Agent {VERSION}")
    print(f"Root: {root}")

    for name in (
        "package.json",
        "requirements.txt",
        "pyproject.toml",
        "server.js",
        "index.html",
        "pages",
        "assets",
        "tools",
        "api",
        "tests",
        "local-agent",
    ):
        if (root / name).exists():
            print("FOUND", name)

    print("Mode: safe")
    print(
        "No network, installs, deployment, shell tasks, "
        "or Git mutations."
    )

    return 0


# ==============================================================================
# CLI
# ==============================================================================

def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "MedOrbits Local Agent — safe repository utility."
        )
    )

    parser.add_argument(
        "—root",
        default=".",
        help="Repository root directory (default: current directory).",
    )

    parser.add_argument(
        "—version",
        action="version",
        version=f"MedOrbits Local Agent {VERSION}",
    )

    subparsers = parser.add_subparsers(
        dest="cmd",
        required=True,
    )

    subparsers.add_parser(
        "status",
        help="Show repository status.",
    )

    subparsers.add_parser(
        "validate",
        help="Validate JSON, Python, and HTML references.",
    )

    subparsers.add_parser(
        "inventory",
        help="List repository files.",
    )

    for command in ("plan", "create", "scaffold"):
        subparser = subparsers.add_parser(command)

        subparser.add_argument(
            "—spec",
            required=True,
            help="Path to the JSON generation specification.",
        )

        if command == "create":
            subparser.add_argument(
                "—dry-run",
                action="store_true",
                help="Preview only; do not write files.",
            )

            subparser.add_argument(
                "—force",
                action="store_true",
                help="Back up and replace existing files.",
            )

        elif command == "scaffold":
            subparser.add_argument(
                "—apply",
                action="store_true",
                help="Apply the scaffold. Default is preview only.",
            )

            subparser.add_argument(
                "—force",
                action="store_true",
                help="Back up and replace existing files.",
            )

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    try:
        root = safe_root(args.root)

        if args.cmd == "status":
            return status(root)

        if args.cmd == "validate":
            return validate(root)

        if args.cmd == "inventory":
            return inventory(root)

        specfile = Path(args.spec).expanduser().resolve(strict=True)

        if not specfile.is_file():
            raise AgentError(
                f"Specification is not a regular file: {specfile}"
            )

        if args.cmd == "plan":
            return generate(
                root,
                specfile,
                apply=False,
            )

        if args.cmd == "create":
            return generate(
                root,
                specfile,
                apply=not args.dry_run,
                force=args.force,
            )

        if args.cmd == "scaffold":
            return generate(
                root,
                specfile,
                apply=args.apply,
                force=args.force,
            )

    except (
        AgentError,
        OSError,
        ValueError,
        RuntimeError,
    ) as exc:
        print(
            f"ERROR: {exc}",
            file=sys.stderr,
        )
        return 2

    return 2


if __name__ == "__main__":
    raise SystemExit(main())
