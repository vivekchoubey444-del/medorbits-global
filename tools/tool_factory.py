
#!/usr/bin/env python3
“””
MedOrbits Tool Factory
======================

File: tools/tool_factory.py
Version: 3.1.0

Purpose:
    Initialize, scaffold, and statically audit MedOrbits repository tools.

Requirements:
    Python 3.10+
    Python standard library only

Examples:
    python tools/tool_factory.py —init
    python tools/tool_factory.py —init —apply
    python tools/tool_factory.py —audit —report
    python tools/tool_factory.py —audit —strict
    python tools/tool_factory.py —recommend
    python tools/tool_factory.py —scaffold validate_json
    python tools/tool_factory.py —scaffold validate_json —apply

Safety:
    - Dry-run is the default.
    - Existing files are never overwritten or deleted.
    - Python files are parsed, never imported or executed.
    - Symlinked paths are rejected.
    - Files are created exclusively.
    - Uses only the Python standard library.
    - No dependency installation, network requests, or deployment.
“””

from __future__ import annotations

import argparse
import ast
from datetime import datetime, timezone
import json
import keyword
import os
from pathlib import Path
import re
import stat
import sys
from typing import Any

VERSION = “3.1.0”

MAX_AUDIT_FILE_SIZE = 5 * 1024 * 1024
DEFAULT_MAX_FILES = 5000

IGNORED_DIRS = {
    “.git”,
    “.venv”,
    “venv”,
    “__pycache__”,
    “node_modules”,
    “dist”,
    “build”,
    “coverage”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “.tox”,
    “.next”,
    “.nuxt”,
    “.cache”,
    “.turbo”,
    “vendor”,
}

CATALOG = [
    {
        “name”: “repository_health”,
        “priority”: “high”,
        “purpose”: “Check repository structure and consistency.”,
    },
    {
        “name”: “validate_json”,
        “priority”: “high”,
        “purpose”: “Validate JSON files and optional schemas.”,
    },
    {
        “name”: “validate_html”,
        “priority”: “high”,
        “purpose”: “Check HTML structure, metadata, and references.”,
    },
    {
        “name”: “check_internal_links”,
        “priority”: “high”,
        “purpose”: “Find broken local links.”,
    },
    {
        “name”: “asset_reference_audit”,
        “priority”: “high”,
        “purpose”: “Find missing CSS, JavaScript, image, and font assets.”,
    },
    {
        “name”: “security_audit”,
        “priority”: “high”,
        “purpose”: “Flag suspicious patterns for manual review.”,
    },
    {
        “name”: “accessibility_audit”,
        “priority”: “medium”,
        “purpose”: “Flag common accessibility issues.”,
    },
    {
        “name”: “seo_audit”,
        “priority”: “medium”,
        “purpose”: “Check titles, descriptions, headings, and canonical metadata.”,
    },
    {
        “name”: “i18n_audit”,
        “priority”: “medium”,
        “purpose”: “Check translation-key consistency.”,
    },
    {
        “name”: “data_catalog_builder”,
        “priority”: “medium”,
        “purpose”: “Catalog JSON files and their top-level keys.”,
    },
    {
        “name”: “documentation_builder”,
        “priority”: “medium”,
        “purpose”: “Build a local documentation index.”,
    },
    {
        “name”: “dependency_inventory”,
        “priority”: “medium”,
        “purpose”: “Inventory dependencies without installing packages.”,
    },
    {
        “name”: “release_readiness”,
        “priority”: “medium”,
        “purpose”: “Check release documentation, tests, and workflows.”,
    },
    {
        “name”: “backup_manifest”,
        “priority”: “medium”,
        “purpose”: “Create checksums for selected repository files.”,
    },
    {
        “name”: “test_inventory”,
        “priority”: “medium”,
        “purpose”: “List tests and summarize test functions.”,
    },
]

README = “””# MedOrbits Repository Tools

## Tool Factory

```bash
python tools/tool_factory.py —init
python tools/tool_factory.py —init —apply
python tools/tool_factory.py —audit —report
python tools/tool_factory.py —audit —strict
python tools/tool_factory.py —recommend
python tools/tool_factory.py —scaffold validate_json —description “Validate JSON files”
python tools/tool_factory.py —scaffold validate_json —apply
```

Dry-run is the default.

Existing files are never overwritten or deleted.

Generated tools are scaffolds. They must be implemented, reviewed,
and tested before production use.

See `TOOLING_GUIDE.md`.
“””

GUIDE = “””# MedOrbits Tools Development Guide

## Architecture

- Use lowercase `snake_case` filenames.
- Give each tool one primary responsibility.
- Keep reusable logic separate from CLI entry points.
- Document inputs, outputs, dependencies, and exit codes.

## Safety

- Default to read-only or dry-run behavior.
- Never overwrite or delete repository files automatically.
- Validate paths and reject symlinks when writing files.
- Never execute discovered repository scripts during static audits.
- Do not print secrets.
- Do not install packages or deploy automatically.
- Treat heuristic security findings as indicators for manual review.

## Quality

- Use `argparse` for command-line interfaces.
- Expose a `main()` function.
- Return meaningful exit codes.
- Test malformed input, missing files, Unicode paths, permissions,
  output collisions, and dry-run behavior.
- Test on supported Python and Node.js versions.

## MedOrbits Content

Verify admissions deadlines, fees, eligibility, cutoffs, rankings,
and legal facts before publication.
“””


def utc_now() -> str:
    “””Return an ISO-8601 UTC timestamp.”””
    return datetime.now(timezone.utc).isoformat()


def absolute_path(path: Path | str) -> Path:
    “””Return an absolute lexical path without resolving symlinks.”””
    return Path(os.path.abspath(os.path.expanduser(os.fspath(path))))


def has_symlink_component(path: Path) -> bool:
    “””Detect an existing symlink in any component of an absolute path.”””
    path = absolute_path(path)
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


def is_within(path: Path, root: Path) -> bool:
    “””Check lexical containment without following symlinks.”””
    path = absolute_path(path)
    root = absolute_path(root)

    try:
        path.relative_to(root)
        return True
    except ValueError:
        return False


def safe_components(path: Path, root: Path) -> bool:
    “””Reject paths outside the repository or containing symlinks.”””
    path = absolute_path(path)
    root = absolute_path(root)

    if not is_within(path, root):
        return False

    if has_symlink_component(root):
        return False

    try:
        root_mode = root.lstat().st_mode
    except OSError:
        return False

    if not stat.S_ISDIR(root_mode):
        return False

    return not has_symlink_component(path)


def safe_name(value: str) -> str:
    “””Convert a requested name into a valid Python identifier.”””
    value = re.sub(
        r”_+”,
        “_”,
        re.sub(r”[^a-z0-9_]+”, “_”, value.strip().lower()),
    ).strip(“_”)

    if not value:
        raise ValueError(“Tool name must contain letters or numbers.”)

    if value[0].isdigit():
        value = “tool_” + value

    if keyword.iskeyword(value):
        value += “_tool”

    if not value.isidentifier():
        raise ValueError(“Tool name is not a valid Python identifier.”)

    return value


def make_scaffold(name: str, description: str) -> str:
    “””Generate and syntax-check a Python tool scaffold.”””
    title = name.replace(“_”, “ “).title()

    source = f’’’#!/usr/bin/env python3
“””
{title}

MedOrbits repository utility.

This file is a scaffold. Implement and test before production use.
“””

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

VERSION = “1.0.0”
TOOL_NAME = {name!r}
DESCRIPTION = {description.strip()!r}


def main() -> int:
    “””Application entry point.”””
    parser = argparse.ArgumentParser(description=DESCRIPTION)

    parser.add_argument(
        “—root”,
        default=“.”,
        help=“Repository root.”,
    )

    parser.add_argument(
        “—report”,
        action=“store_true”,
        help=“Print a JSON report.”,
    )

    args = parser.parse_args()

    root = Path(args.root).expanduser()

    try:
        root = root.resolve(strict=True)
    except (OSError, RuntimeError) as exc:
        print(
            f”ERROR: Cannot resolve repository root: {{exc}}”,
            file=sys.stderr,
        )
        return 2

    if not root.is_dir():
        print(
            “ERROR: Repository root is not a directory.”,
            file=sys.stderr,
        )
        return 2

    result = {{
        “tool”: TOOL_NAME,
        “version”: VERSION,
        “timestamp”: datetime.now(timezone.utc).isoformat(),
        “repository”: str(root),
        “status”: “scaffold”,
        “implemented”: False,
        “message”: “Implementation and tests are required.”,
    }}

    if args.report:
        print(json.dumps(result, indent=2, ensure_ascii=False))
    else:
        print(result[“message”])
        print(“Repository: “ + str(root))

    return 0


if __name__ == “__main__”:
    raise SystemExit(main())
‘’’

    ast.parse(source, filename=f”{name}.py”)
    return source


def discover_tools(
    tools_dir: Path,
    root: Path,
    limit: int,
) -> tuple[list[Path], bool, list[str]]:
    “””Discover Python files without following symbolic links.”””
    found: list[Path] = []
    errors: list[str] = []
    truncated = False

    try:
        tools_mode = tools_dir.lstat().st_mode
    except FileNotFoundError:
        return found, False, errors
    except OSError as exc:
        return found, False, [f”Cannot inspect tools directory: {exc}”]

    if stat.S_ISLNK(tools_mode) or not stat.S_ISDIR(tools_mode):
        return found, False, [“Tools directory is missing or unsafe.”]

    if not safe_components(tools_dir, root):
        return found, False, [“Tools directory contains an unsafe path.”]

    def on_walk_error(exc: OSError) -> None:
        location = getattr(exc, “filename”, None) or str(tools_dir)
        errors.append(f”Cannot scan {location}: {exc}”)

    for directory, dirs, filenames in os.walk(
        tools_dir,
        followlinks=False,
        onerror=on_walk_error,
    ):
        current = Path(directory)
        kept_dirs: list[str] = []

        for name in sorted(dirs):
            candidate = current / name

            if name in IGNORED_DIRS:
                continue

            try:
                mode = candidate.lstat().st_mode
            except OSError as exc:
                errors.append(f”Cannot inspect directory {candidate}: {exc}”)
                continue

            if stat.S_ISLNK(mode):
                errors.append(
                    “Skipped symlinked directory: “
                    f”{candidate.relative_to(root).as_posix()}”
                )
                continue

            if not stat.S_ISDIR(mode) or not safe_components(candidate, root):
                errors.append(
                    “Skipped unsafe directory: “
                    f”{candidate.relative_to(root).as_posix()}”
                )
                continue

            kept_dirs.append(name)

        dirs[:] = kept_dirs

        for filename in sorted(filenames):
            path = current / filename

            if path.suffix.lower() != “.py” or filename.startswith(“.”):
                continue

            try:
                mode = path.lstat().st_mode
            except OSError as exc:
                errors.append(f”Cannot inspect file {path}: {exc}”)
                continue

            if stat.S_ISLNK(mode):
                errors.append(
                    “Skipped symlinked file: “
                    f”{path.relative_to(root).as_posix()}”
                )
                continue

            if not stat.S_ISREG(mode) or not safe_components(path, root):
                errors.append(
                    “Skipped unsafe file: “
                    f”{path.relative_to(root).as_posix()}”
                )
                continue

            found.append(path)

            if len(found) >= limit:
                truncated = True
                break

        if truncated:
            break

    return sorted(found), truncated, errors


def read_python_source(path: Path) -> str:
    “””Read a bounded regular Python file without following a final symlink.”””
    flags = os.O_RDONLY

    if hasattr(os, “O_NOFOLLOW”):
        flags |= os.O_NOFOLLOW

    descriptor = os.open(path, flags)

    try:
        file_stat = os.fstat(descriptor)

        if not stat.S_ISREG(file_stat.st_mode):
            raise ValueError(“Not a regular file.”)

        if file_stat.st_size > MAX_AUDIT_FILE_SIZE:
            raise ValueError(“File exceeds audit size limit.”)

        chunks: list[bytes] = []
        total = 0

        while True:
            remaining = MAX_AUDIT_FILE_SIZE + 1 - total

            if remaining <= 0:
                raise ValueError(“File exceeds audit size limit.”)

            chunk = os.read(descriptor, min(65536, remaining))

            if not chunk:
                break

            chunks.append(chunk)
            total += len(chunk)

            if total > MAX_AUDIT_FILE_SIZE:
                raise ValueError(“File exceeds audit size limit.”)

        return b””.join(chunks).decode(“utf-8-sig”)

    finally:
        os.close(descriptor)


def audit_file(path: Path, root: Path) -> dict[str, Any]:
    “””Statically inspect a Python file without importing or executing it.”””
    result: dict[str, Any] = {
        “file”: path.relative_to(root).as_posix(),
        “bytes”: 0,
        “syntax_valid”: None,
        “has_docstring”: False,
        “has_main”: False,
        “has_cli_parser”: False,
        “has_entry_point”: False,
        “imports”: [],
        “findings”: [],
    }

    if not safe_components(path, root):
        result[“findings”].append(
            “Unsafe path: outside repository or contains a symlink.”
        )
        return result

    try:
        file_stat = path.lstat()

        if not stat.S_ISREG(file_stat.st_mode):
            result[“findings”].append(“Not a regular non-symlink file.”)
            return result

        result[“bytes”] = file_stat.st_size
        source = read_python_source(path)

    except (OSError, UnicodeError, ValueError) as exc:
        result[“findings”].append(f”Cannot safely read file: {exc}”)
        return result

    if not source.strip():
        result[“findings”].append(“Empty Python file.”)
        return result

    try:
        tree = ast.parse(source, filename=result[“file”])
        result[“syntax_valid”] = True
    except SyntaxError as exc:
        result[“syntax_valid”] = False
        result[“findings”].append(
            f”Syntax error at line {exc.lineno}: {exc.msg}”
        )
        return result

    result[“has_docstring”] = bool(ast.get_docstring(tree))

    if not result[“has_docstring”]:
        result[“findings”].append(“Missing module docstring.”)

    function_names = {
        node.name
        for node in ast.walk(tree)
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef))
    }

    result[“has_main”] = “main” in function_names

    if not result[“has_main”]:
        result[“findings”].append(“No main() function found.”)

    imports: set[str] = set()

    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            imports.update(alias.name.split(“.”)[0] for alias in node.names)

        elif isinstance(node, ast.ImportFrom) and node.module:
            imports.add(node.module.split(“.”)[0])

    result[“imports”] = sorted(imports)
    result[“has_cli_parser”] = “argparse” in imports

    if not result[“has_cli_parser”]:
        result[“findings”].append(
            “No argparse import found; review whether CLI arguments are required.”
        )

    result[“has_entry_point”] = any(
        isinstance(node, ast.If)
        and isinstance(node.test, ast.Compare)
        and isinstance(node.test.left, ast.Name)
        and node.test.left.id == “__name__”
        and len(node.test.ops) == 1
        and isinstance(node.test.ops[0], ast.Eq)
        and len(node.test.comparators) == 1
        and isinstance(node.test.comparators[0], ast.Constant)
        and node.test.comparators[0].value == “__main__”
        for node in ast.walk(tree)
    )

    if not result[“has_entry_point”]:
        result[“findings”].append(“Missing standard __main__ entry point.”)

    suspicious_patterns = {
        “Dynamic code execution pattern”: r”\b(?:eval|exec)\s*\(“,
        “Subprocess execution pattern”: (
            r”\bsubprocess\.(?:run|Popen|call|check_call|check_output)\s*\(“
        ),
        “Shell command pattern”: r”\bos\.system\s*\(“,
        “Potential network access”: (
            r”\b(?:requests\.(?:get|post|put|delete)|urlopen)\s*\(“
        ),
        “Potential embedded secret”: (
            r”””(?i)\b(?:api[_-]?key|secret|password|access[_-]?token)”””
            r”””\s*=\s*[“’][^”’]{8,}[“’]”””
        ),
    }

    for label, pattern in suspicious_patterns.items():
        if re.search(pattern, source):
            result[“findings”].append(
                label + “: manual review recommended.”
            )

    return result


def build_registry(
    existing: list[Path],
    root: Path,
    planned_names: set[str],
) -> dict[str, Any]:
    “””Build a registry distinguishing existing and planned tools.”””
    entries: list[dict[str, str]] = []
    seen_paths: set[str] = set()

    for path in existing:
        relative = path.relative_to(root).as_posix()

        entries.append(
            {
                “name”: path.stem,
                “path”: relative,
                “type”: “python”,
                “status”: “existing”,
                “managed_by”: “manual_or_tool_factory”,
            }
        )

        seen_paths.add(relative)

    for name in sorted(planned_names):
        relative = f”tools/{name}.py”

        if relative in seen_paths:
            continue

        entries.append(
            {
                “name”: name,
                “path”: relative,
                “type”: “python”,
                “status”: “planned”,
                “managed_by”: “tool_factory_scaffold”,
            }
        )

    entries.sort(key=lambda item: (item[“name”], item[“path”]))

    return {
        “registry_version”: 3,
        “generated_at”: utc_now(),
        “repository”: “MedOrbits”,
        “tools”: entries,
        “note”: (
            “Planned entries are not confirmed to exist until “
            “the corresponding scaffold has been created.”
        ),
    }


def create_exclusive(
    path: Path,
    content: str,
    root: Path,
    executable: bool = False,
) -> tuple[str, str]:
    “””Create a file exclusively without overwriting an existing entry.”””
    path = absolute_path(path)
    root = absolute_path(root)

    if not safe_components(path, root):
        return “rejected”, “Path is outside the repository or contains a symlink.”

    descriptor: int | None = None
    created = False

    try:
        parent = path.parent

        if not safe_components(parent, root):
            return “rejected”, “Parent directory is unsafe.”

        flags = os.O_RDONLY

        if hasattr(os, “O_DIRECTORY”):
            flags |= os.O_DIRECTORY

        if hasattr(os, “O_NOFOLLOW”):
            flags |= os.O_NOFOLLOW

        parent_fd = os.open(parent, flags)

        try:
            parent_stat = os.fstat(parent_fd)

            if not stat.S_ISDIR(parent_stat.st_mode):
                return “rejected”, “Parent path is not a directory.”

            file_flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL

            if hasattr(os, “O_NOFOLLOW”):
                file_flags |= os.O_NOFOLLOW

            mode = 0o755 if executable else 0o644

            descriptor = os.open(
                path.name,
                file_flags,
                mode,
                dir_fd=parent_fd,
            )
            created = True

            with os.fdopen(
                descriptor,
                “w”,
                encoding=“utf-8”,
                newline=“\n”,
            ) as handle:
                descriptor = None
                handle.write(content)
                handle.flush()
                os.fsync(handle.fileno())

            os.fsync(parent_fd)

        finally:
            os.close(parent_fd)

        return “created”, “Created successfully.”

    except FileExistsError:
        return “skipped”, “Existing filesystem entry preserved.”

    except OSError as exc:
        if created:
            return “error”, f”File creation may be incomplete: {exc}”
        return “error”, str(exc)

    finally:
        if descriptor is not None:
            os.close(descriptor)


def main() -> int:
    parser = argparse.ArgumentParser(
        description=(
            “Initialize, scaffold, and statically audit “
            “MedOrbits repository tools.”
        )
    )

    parser.add_argument(
        “—root”,
        default=“.”,
        help=“Repository root.”,
    )

    parser.add_argument(
        “—init”,
        action=“store_true”,
        help=“Prepare README, guide, template, and registry.”,
    )

    parser.add_argument(
        “—audit”,
        action=“store_true”,
        help=“Audit Python tools without executing them.”,
    )

    parser.add_argument(
        “—recommend”,
        action=“store_true”,
        help=“Display recommended future tools.”,
    )

    parser.add_argument(
        “—scaffold”,
        metavar=“NAME”,
        help=“Generate a Python tool scaffold.”,
    )

    parser.add_argument(
        “—description”,
        default=“A MedOrbits repository utility.”,
        help=“Description for the generated scaffold.”,
    )

    parser.add_argument(
        “—apply”,
        action=“store_true”,
        help=“Create missing files. Default is dry-run.”,
    )

    parser.add_argument(
        “—report”,
        action=“store_true”,
        help=“Output a machine-readable JSON report.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Return failure when audit findings or scan errors occur.”,
    )

    parser.add_argument(
        “—max-files”,
        type=int,
        default=DEFAULT_MAX_FILES,
        help=“Maximum Python files to inspect.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits Tool Factory {VERSION}”,
    )

    args = parser.parse_args()

    if args.max_files < 1:
        parser.error(“—max-files must be at least 1”)

    if not args.description.strip():
        parser.error(“—description must not be empty”)

    if not (args.init or args.audit or args.recommend or args.scaffold):
        parser.print_help()
        return 0

    try:
        supplied_root = absolute_path(args.root)

        if has_symlink_component(supplied_root):
            print(
                “ERROR: Repository root contains a symlink.”,
                file=sys.stderr,
            )
            return 2

        root_stat = supplied_root.lstat()

        if not stat.S_ISDIR(root_stat.st_mode):
            print(
                “ERROR: Repository root is not a directory.”,
                file=sys.stderr,
            )
            return 2

        root = supplied_root.resolve(strict=True)

    except (OSError, RuntimeError, ValueError) as exc:
        print(
            f”ERROR: Invalid repository root: {exc}”,
            file=sys.stderr,
        )
        return 2

    tools_dir = root / “tools”

    try:
        tools_mode = tools_dir.lstat().st_mode
    except FileNotFoundError:
        tools_mode = None
    except OSError as exc:
        print(f”ERROR: Cannot inspect tools path: {exc}”, file=sys.stderr)
        return 2

    if tools_mode is not None:
        if stat.S_ISLNK(tools_mode) or not stat.S_ISDIR(tools_mode):
            print(
                “ERROR: tools path is not a safe directory.”,
                file=sys.stderr,
            )
            return 2

    if not safe_components(tools_dir, root):
        print(
            “ERROR: tools path is outside root or contains a symlink.”,
            file=sys.stderr,
        )
        return 2

    existing, truncated, scan_errors = discover_tools(
        tools_dir,
        root,
        args.max_files,
    )

    audits = (
        [audit_file(path, root) for path in existing]
        if args.audit
        else []
    )

    planned: dict[Path, tuple[str, bool]] = {}
    planned_names: set[str] = set()

    if args.init:
        planned[tools_dir / “README.md”] = (README, False)
        planned[tools_dir / “TOOLING_GUIDE.md”] = (GUIDE, False)

        planned[tools_dir / “templates” / “tool_template.py”] = (
            make_scaffold(
                “example_tool”,
                “Example starter utility. Replace this description with the actual task.”,
            ),
            True,
        )

        planned_names.add(“example_tool”)

    if args.scaffold:
        try:
            name = safe_name(args.scaffold)
        except ValueError as exc:
            parser.error(str(exc))

        scaffold_path = tools_dir / f”{name}.py”

        planned[scaffold_path] = (
            make_scaffold(name, args.description),
            True,
        )

        planned_names.add(name)

    if args.init:
        registry = build_registry(
            existing,
            root,
            planned_names,
        )

        planned[tools_dir / “tool_registry.json”] = (
            json.dumps(
                registry,
                indent=2,
                ensure_ascii=False,
            )
            + “\n”,
            False,
        )

    actions: list[dict[str, Any]] = []

    for path, (body, executable) in planned.items():
        relative = path.relative_to(root).as_posix()

        if not safe_components(path, root):
            actions.append(
                {
                    “path”: relative,
                    “status”: “rejected”,
                    “reason”: “Path is outside repository or contains a symlink.”,
                }
            )
            continue

        try:
            existing_mode = path.lstat().st_mode
        except FileNotFoundError:
            existing_mode = None
        except OSError as exc:
            actions.append(
                {
                    “path”: relative,
                    “status”: “error”,
                    “message”: f”Cannot inspect target: {exc}”,
                }
            )
            continue

        if existing_mode is not None:
            actions.append(
                {
                    “path”: relative,
                    “status”: “skipped”,
                    “reason”: “Existing filesystem entry preserved.”,
                }
            )
            continue

        if not args.apply:
            actions.append(
                {
                    “path”: relative,
                    “status”: “would_create”,
                    “bytes”: len(body.encode(“utf-8”)),
                }
            )
            continue

        status, message = create_exclusive(
            path,
            body,
            root,
            executable,
        )

        actions.append(
            {
                “path”: relative,
                “status”: status,
                “message”: message,
                “bytes”: (
                    len(body.encode(“utf-8”))
                    if status == “created”
                    else 0
                ),
            }
        )

    flagged = [
        item for item in audits
        if item[“findings”]
    ]

    syntax_errors = sum(
        item[“syntax_valid”] is False
        for item in audits
    )

    action_errors = any(
        item[“status”] in {“error”, “rejected”}
        for item in actions
    )

    report = {
        “tool”: “MedOrbits Tool Factory”,
        “version”: VERSION,
        “timestamp”: utc_now(),
        “repository”: str(root),
        “mode”: “apply” if args.apply else “dry-run”,
        “existing_python_tools”: len(existing),
        “audit_truncated”: truncated,
        “scan_errors”: scan_errors,
        “actions”: actions,
        “audit”: {
            “requested”: args.audit,
            “files_analyzed”: len(audits),
            “files_with_findings”: len(flagged),
            “syntax_errors”: syntax_errors,
            “results”: audits,
        },
        “recommendations”: CATALOG if args.recommend else [],
        “safety”: {
            “existing_files_overwritten”: False,
            “files_deleted”: False,
            “repository_tools_executed”: False,
            “static_audit_only”: True,
        },
    }

    if args.report:
        print(
            json.dumps(
                report,
                indent=2,
                ensure_ascii=False,
            )
        )

    else:
        print(f”MedOrbits Tool Factory v{VERSION}”)
        print(f”Repository: {root}”)
        print(f”Mode: {‘APPLY’ if args.apply else ‘DRY RUN’}”)

        print(
            f”Python tools discovered: {len(existing)}”
            + (“ (discovery limit reached)” if truncated else “”)
        )

        if scan_errors:
            print(f”\nScan warnings/errors: {len(scan_errors)}”)

            for scan_error in scan_errors:
                print(f”  - {scan_error}”)

        if actions:
            print(“\nFile actions:”)

            for action in actions:
                print(
                    f”  {action[‘status’].upper():12} “
                    f”{action[‘path’]}”
                )

                if action.get(“reason”):
                    print(“               “ + action[“reason”])

                if action.get(“message”):
                    print(“               “ + action[“message”])

        if args.audit:
            print(
                f”\nStatic audit: {len(audits)} files; “
                f”{len(flagged)} with findings; “
                f”{syntax_errors} syntax errors.”
            )

            for item in flagged:
                print(f”\n  {item[‘file’]}”)

                for finding in item[“findings”]:
                    print(“    - “ + finding)

        if args.recommend:
            print(“\nRecommended tools:”)

            for item in CATALOG:
                print(
                    f”  [{item[‘priority’].upper():6}] “
                    f”{item[‘name’]}: {item[‘purpose’]}”
                )

        if not args.apply and actions:
            print(
                “\nDRY RUN: no files were created. “
                “Add —apply to create missing files.”
            )

        print(“\nExisting files are never overwritten or deleted.”)

    if action_errors:
        return 2

    if args.strict and (flagged or truncated or scan_errors):
        return 1

    return 0


if __name__ == “__main__”:
    raise SystemExit(main())
