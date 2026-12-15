#!/usr/bin/env python3
“””
MedOrbits Repository Tool Factory
File: tools/tool_factory.py
Version: 3.6.0
Python: >= 3.10
Dependencies: Python standard library only

Purpose:
    - Initialize repository tool documentation and catalog.
    - Scaffold new Python maintenance tools.
    - Recommend repository automation tools.
    - Audit Python and JSON files.
    - Generate optional audit reports.

Security:
    - Dry-run by default.
    - Existing files are never overwritten.
    - Python files are parsed, never imported or executed.
    - JSON files are validated, never modified.
    - Symlinked output paths are rejected.
    - No network requests or package installations.
“””

from __future__ import annotations

import argparse
import ast
import json
import keyword
import os
import re
import stat
import sys

from datetime import datetime, timezone
from pathlib import Path
from typing import Any


# =============================================================================
# 01. VERSION AND CONFIGURATION
# =============================================================================

VERSION = “3.6.0”

MAX_AUDIT_FILE_SIZE = 5 * 1024 * 1024
DEFAULT_MAX_FILES = 5000
MAX_FILES_LIMIT = 100_000

MAX_TOOL_NAME_LENGTH = 64
MAX_DESCRIPTION_LENGTH = 2000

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
    “.repair-backups”,
    “repository-reports”,
}

REPORT_RELATIVE = (
    Path(“repository-reports”)
    / “tool-factory-report.json”
)

README_RELATIVE = Path(“tools”) / “README.md”

CATALOG_RELATIVE = Path(“tools”) / “tool-catalog.json”


# =============================================================================
# 02. TOOL CATALOG
# =============================================================================

CATALOG: list[dict[str, str]] = [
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


# =============================================================================
# 03. GENERATED DOCUMENTATION
# =============================================================================

README = “””# MedOrbits Repository Tools

This directory contains repository maintenance and validation utilities.

## Tool Factory

Run these commands from the repository root:

```bash
python tools/tool_factory.py —init
python tools/tool_factory.py —init —apply

python tools/tool_factory.py —audit
python tools/tool_factory.py —audit —strict
python tools/tool_factory.py —audit —report
python tools/tool_factory.py —audit —report —apply

python tools/tool_factory.py —recommend

python tools/tool_factory.py —scaffold validate_json
python tools/tool_factory.py —scaffold validate_json —apply
python tools/tool_factory.py —scaffold validate_json —description “Validate JSON files”
```

## Safety

- Operations are dry-run by default.
- Use `—apply` to create new files.
- Existing files are never overwritten.
- Python files are parsed, never imported or executed.
- JSON files are validated but never modified.
- Symlinked output paths are rejected.
- No network requests or package installations are performed.
- Reports are created only when explicitly requested.

## Runtime

- Python 3.10 or newer.
- Python standard library only.

## Generated Files

- `tools/README.md`
- `tools/tool-catalog.json`
- `tools/<tool_name>.py`
- `repository-reports/tool-factory-report.json`
“””


# =============================================================================
# 04. EXCEPTIONS AND GENERAL UTILITIES
# =============================================================================

class FactoryError(Exception):
    “””Expected configuration or filesystem error.”””


def utc_now() -> str:
    “””Return an ISO 8601 UTC timestamp.”””
    return datetime.now(timezone.utc).isoformat()


def relative_to_root(root: Path, candidate: Path) -> str:
    “””Return a repository-relative path when possible.”””
    try:
        return candidate.relative_to(root).as_posix()
    except ValueError:
        return str(candidate)


def validate_root(raw_root: Path) -> Path:
    “””Validate and resolve the repository root.”””
    expanded = raw_root.expanduser()

    if expanded.is_symlink():
        raise FactoryError(
            f”Repository root must not be a symlink: {expanded}”
        )

    try:
        if not expanded.exists() or not expanded.is_dir():
            raise FactoryError(
                f”Repository root is not a directory: {expanded}”
            )

        root = expanded.resolve(strict=True)

    except OSError as exc:
        raise FactoryError(
            f”Unable to resolve repository root: {exc}”
        ) from exc

    if not os.access(root, os.R_OK | os.X_OK):
        raise FactoryError(
            f”Repository root is not accessible: {root}”
        )

    return root


def validate_tool_name(name: str) -> str:
    “””Validate a Python tool filename.”””
    if not name:
        raise FactoryError(“Tool name cannot be empty.”)

    if len(name) > MAX_TOOL_NAME_LENGTH:
        raise FactoryError(
            f”Tool name exceeds {MAX_TOOL_NAME_LENGTH} characters.”
        )

    if not re.fullmatch(r”[a-z][a-z0-9_]*”, name):
        raise FactoryError(
            “Tool name must start with a lowercase letter “
            “and contain only lowercase letters, numbers, and underscores.”
        )

    if keyword.iskeyword(name):
        raise FactoryError(
            f”Tool name cannot be a Python keyword: {name}”
        )

    if name in {“tool_factory”, “__init__”, “__main__”}:
        raise FactoryError(
            f”Reserved tool name: {name}”
        )

    return name


def validate_relative_path(relative_path: Path) -> None:
    “””Reject absolute paths and parent-directory traversal.”””
    if relative_path.is_absolute():
        raise FactoryError(
            f”Absolute paths are not permitted: {relative_path}”
        )

    if not relative_path.parts:
        raise FactoryError(
            “An empty relative path is not permitted.”
        )

    if any(part == “..” for part in relative_path.parts):
        raise FactoryError(
            f”Unsafe relative path: {relative_path}”
        )


# =============================================================================
# 05. PATH AND FILESYSTEM VALIDATION
# =============================================================================

def ensure_no_symlink_path(
    root: Path,
    target: Path,
) -> None:
    “””Reject paths outside the repository or containing symlinks.”””
    try:
        relative = target.relative_to(root)
    except ValueError as exc:
        raise FactoryError(
            f”Path escapes repository root: {target}”
        ) from exc

    current = root

    for part in relative.parts:
        current = current / part

        try:
            if current.is_symlink():
                raise FactoryError(
                    f”Symlinked path is not permitted: {current}”
                )
        except OSError as exc:
            raise FactoryError(
                f”Unable to inspect path {current}: {exc}”
            ) from exc


def fsync_directory(directory: Path) -> None:
    “””Synchronize directory metadata where supported.”””
    if not hasattr(os, “O_DIRECTORY”):
        return

    descriptor = None

    try:
        descriptor = os.open(
            directory,
            os.O_RDONLY | os.O_DIRECTORY,
        )
        os.fsync(descriptor)

    except OSError:
        pass

    finally:
        if descriptor is not None:
            os.close(descriptor)


# =============================================================================
# 06. FILE CREATION
# =============================================================================

def create_file(
    root: Path,
    relative_path: Path,
    content: str,
    apply: bool,
) -> str:
    “””Create a new UTF-8 file without overwriting existing files.”””
    validate_relative_path(relative_path)

    target = root / relative_path

    ensure_no_symlink_path(root, target)

    try:
        if target.exists():
            return f”EXISTS {relative_path.as_posix()}”

    except OSError as exc:
        raise FactoryError(
            f”Unable to inspect target {target}: {exc}”
        ) from exc

    if not apply:
        return f”WOULD CREATE {relative_path.as_posix()}”

    try:
        target.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        ensure_no_symlink_path(root, target)

        flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL

        if hasattr(os, “O_NOFOLLOW”):
            flags |= os.O_NOFOLLOW

        descriptor = os.open(
            target,
            flags,
            (
                stat.S_IRUSR
                | stat.S_IWUSR
                | stat.S_IRGRP
                | stat.S_IROTH
            ),
        )

        with os.fdopen(
            descriptor,
            “w”,
            encoding=“utf-8”,
            newline=“\n”,
        ) as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        fsync_directory(target.parent)

    except FileExistsError:
        return f”EXISTS {relative_path.as_posix()}”

    except OSError as exc:
        raise FactoryError(
            f”Unable to create {relative_path}: {exc}”
        ) from exc

    return f”CREATED {relative_path.as_posix()}”


# =============================================================================
# 07. PYTHON TOOL TEMPLATE GENERATOR
# =============================================================================

def make_python_template(
    tool_name: str,
    description: str,
) -> str:
    “””Generate a valid Python maintenance tool.”””
    safe_description = (
        description.strip()
        or “Repository maintenance utility.”
    )

    if len(safe_description) > MAX_DESCRIPTION_LENGTH:
        raise FactoryError(
            f”Description exceeds {MAX_DESCRIPTION_LENGTH} characters.”
        )

    try:
        safe_description.encode(
            “utf-8”,
            errors=“strict”,
        )
    except UnicodeEncodeError as exc:
        raise FactoryError(
            “Description contains invalid Unicode data.”
        ) from exc

    lines = [
        “#!/usr/bin/env python3”,
        ‘”””’,
        tool_name,
        “Generated by MedOrbits Tool Factory.”,
        ‘”””’,
        “”,
        “from __future__ import annotations”,
        “”,
        “import argparse”,
        “import sys”,
        “from pathlib import Path”,
        “”,
        f”DESCRIPTION = {safe_description!r}”,
        “”,
        “”,
        “def parse_args() -> argparse.Namespace:”,
        “    parser = argparse.ArgumentParser(description=DESCRIPTION)”,
        ‘    parser.add_argument(“—root”, type=Path, default=Path.cwd())’,
        “    return parser.parse_args()”,
        “”,
        “”,
        “def main() -> int:”,
        “    args = parse_args()”,
        “    root = args.root.expanduser()”,
        “”,
        “    if root.is_symlink():”,
        ‘        print(“Repository root must not be a symlink.”, file=sys.stderr)’,
        “        return 2”,
        “”,
        “    try:”,
        “        root = root.resolve(strict=True)”,
        “    except OSError as exc:”,
        ‘        print(f”Invalid repository root: {exc}”, file=sys.stderr)’,
        “        return 2”,
        “”,
        “    if not root.is_dir():”,
        ‘        print(f”Not a directory: {root}”, file=sys.stderr)’,
        “        return 2”,
        “”,
        ‘    print(“Tool initialized.”)’,
        “    print(f’Description: {DESCRIPTION}’)”,
        “    print(f’Repository: {root}’)”,
        “    return 0”,
        “”,
        “”,
        ‘if __name__ == “__main__”:’,
        “    raise SystemExit(main())”,
        “”,
    ]

    return “\n”.join(lines)


# =============================================================================
# 08. REPOSITORY FILE DISCOVERY
# =============================================================================

def discover_files(
    root: Path,
    max_files: int,
) -> tuple[list[Path], bool]:
    “””
    Discover regular files without following directory symlinks.

    Returns:
        A sorted file list and an incomplete-scan indicator.
    “””
    found: list[Path] = []

    def on_walk_error(error: OSError) -> None:
        raise FactoryError(
            f”Repository scan failed: {error}”
        ) from error

    for current, directories, filenames in os.walk(
        root,
        topdown=True,
        followlinks=False,
        onerror=on_walk_error,
    ):
        current_path = Path(current)

        safe_directories = []

        for name in directories:
            candidate = current_path / name

            if name in IGNORED_DIRS:
                continue

            if candidate.is_symlink():
                continue

            safe_directories.append(name)

        directories[:] = sorted(safe_directories)

        for filename in sorted(filenames):
            candidate = current_path / filename

            if candidate.is_symlink():
                continue

            if not candidate.is_file():
                continue

            found.append(candidate)

            if len(found) > max_files:
                return sorted(found[:max_files]), True

    return sorted(found), False


# =============================================================================
# 09. FILE READING
# =============================================================================

def read_text_file(path: Path) -> str:
    “””Read a UTF-8 text file with optional BOM support.”””
    try:
        raw = path.read_bytes()
    except OSError as exc:
        raise FactoryError(
            f”Unable to read {path}: {exc}”
        ) from exc

    if len(raw) > MAX_AUDIT_FILE_SIZE:
        raise FactoryError(
            f”File exceeds the {MAX_AUDIT_FILE_SIZE}-byte audit limit.”
        )

    try:
        return raw.decode(“utf-8-sig”)
    except UnicodeDecodeError as exc:
        raise FactoryError(
            f”File is not valid UTF-8: {path}”
        ) from exc


# =============================================================================
# 10. AUDIT ISSUE BUILDER
# =============================================================================

def make_issue(
    severity: str,
    path: Path,
    root: Path,
    message: str,
    line: int | None = None,
) -> dict[str, Any]:
    “””Create a consistent audit finding.”””
    issue: dict[str, Any] = {
        “severity”: severity,
        “path”: relative_to_root(root, path),
        “message”: message,
    }

    if line is not None:
        issue[“line”] = line

    return issue


# =============================================================================
# 11. PYTHON SOURCE AUDIT
# =============================================================================

def audit_python_file(
    path: Path,
    root: Path,
) -> list[dict[str, Any]]:
    “””Parse Python source without importing or executing it.”””
    issues: list[dict[str, Any]] = []

    try:
        source = read_text_file(path)

    except FactoryError as exc:
        issues.append(
            make_issue(
                “error”,
                path,
                root,
                str(exc),
            )
        )
        return issues

    try:
        ast.parse(
            source,
            filename=str(path),
            type_comments=True,
        )

    except SyntaxError as exc:
        issues.append(
            make_issue(
                “error”,
                path,
                root,
                f”Python syntax error: {exc.msg}”,
                exc.lineno,
            )
        )

    except (ValueError, TypeError, MemoryError) as exc:
        issues.append(
            make_issue(
                “error”,
                path,
                root,
                f”Python parsing failed: {exc}”,
            )
        )

    return issues


# =============================================================================
# 12. JSON SOURCE AUDIT
# =============================================================================

def audit_json_file(
    path: Path,
    root: Path,
) -> list[dict[str, Any]]:
    “””Validate JSON syntax without modifying the file.”””
    issues: list[dict[str, Any]] = []

    try:
        source = read_text_file(path)

    except FactoryError as exc:
        issues.append(
            make_issue(
                “error”,
                path,
                root,
                str(exc),
            )
        )
        return issues

    try:
        json.loads(source)

    except json.JSONDecodeError as exc:
        issues.append(
            make_issue(
                “error”,
                path,
                root,
                f”JSON syntax error: {exc.msg}”,
                exc.lineno,
            )
        )

    except (ValueError, RecursionError) as exc:
        issues.append(
            make_issue(
                “error”,
                path,
                root,
                f”JSON validation failed: {exc}”,
            )
        )

    return issues


# =============================================================================
# 13. REPOSITORY AUDIT ENGINE
# =============================================================================

def run_audit(
    root: Path,
    max_files: int,
) -> dict[str, Any]:
    “””Audit discovered Python and JSON files.”””
    files, incomplete = discover_files(
        root,
        max_files,
    )

    python_files = [
        path for path in files
        if path.suffix.lower() == “.py”
    ]

    json_files = [
        path for path in files
        if path.suffix.lower() == “.json”
    ]

    issues: list[dict[str, Any]] = []

    for path in python_files:
        issues.extend(
            audit_python_file(path, root)
        )

    for path in json_files:
        issues.extend(
            audit_json_file(path, root)
        )

    error_count = sum(
        1 for issue in issues
        if issue[“severity”] == “error”
    )

    warning_count = sum(
        1 for issue in issues
        if issue[“severity”] == “warning”
    )

    return {
        “tool”: “MedOrbits Repository Tool Factory”,
        “version”: VERSION,
        “timestamp”: utc_now(),
        “repository”: str(root),
        “scan”: {
            “files_scanned”: len(files),
            “python_files”: len(python_files),
            “json_files”: len(json_files),
            “incomplete”: incomplete,
            “max_files”: max_files,
        },
        “summary”: {
            “total_issues”: len(issues),
            “errors”: error_count,
            “warnings”: warning_count,
            “status”: (
                “FAILED”
                if error_count
                else “PASSED”
            ),
        },
        “issues”: issues,
    }


# =============================================================================
# 14. REPORT GENERATOR
# =============================================================================

def generate_report(
    root: Path,
    report: dict[str, Any],
    apply: bool,
) -> str:
    “””Generate an optional JSON audit report.”””
    content = json.dumps(
        report,
        indent=2,
        ensure_ascii=False,
    ) + “\n”

    return create_file(
        root,
        REPORT_RELATIVE,
        content,
        apply,
    )


# =============================================================================
# 15. INITIALIZATION ENGINE
# =============================================================================

def initialize_repository(
    root: Path,
    apply: bool,
) -> list[str]:
    “””Prepare repository tool documentation and catalog.”””
    catalog_content = json.dumps(
        {
            “name”: “MedOrbits Repository Tools”,
            “version”: VERSION,
            “generated_at”: utc_now(),
            “tools”: CATALOG,
        },
        indent=2,
        ensure_ascii=False,
    ) + “\n”

    results = [
        create_file(
            root,
            README_RELATIVE,
            README,
            apply,
        ),
        create_file(
            root,
            CATALOG_RELATIVE,
            catalog_content,
            apply,
        ),
    ]

    return results


# =============================================================================
# 16. TOOL RECOMMENDATION ENGINE
# =============================================================================

def recommend_tools() -> list[dict[str, str]]:
    “””Return the repository automation tool catalog.”””
    return sorted(
        CATALOG,
        key=lambda item: (
            0 if item[“priority”] == “high” else 1,
            item[“name”],
        ),
    )


# =============================================================================
# 17. TOOL SCAFFOLD ENGINE
# =============================================================================

def scaffold_tool(
    root: Path,
    tool_name: str,
    description: str,
    apply: bool,
) -> str:
    “””Create a new Python maintenance tool.”””
    validated_name = validate_tool_name(tool_name)

    relative_path = (
        Path(“tools”)
        / f”{validated_name}.py”
    )

    content = make_python_template(
        validated_name,
        description,
    )

    return create_file(
        root,
        relative_path,
        content,
        apply,
    )


# =============================================================================
# 18. OUTPUT FORMATTING
# =============================================================================

def print_heading(title: str) -> None:
    “””Print a consistent terminal heading.”””
    print()
    print(“=“ * 72)
    print(title)
    print(“=“ * 72)


def print_results(results: list[str]) -> None:
    “””Print filesystem operation results.”””
    for result in results:
        print(f”[{result.split(‘ ‘, 1)[0]}] {result}”)


def print_audit_summary(
    report: dict[str, Any],
) -> None:
    “””Print audit results.”””
    scan = report[“scan”]
    summary = report[“summary”]

    print_heading(“MEDORBITS REPOSITORY AUDIT”)

    print(f”Repository       : {report[‘repository’]}”)
    print(f”Files scanned    : {scan[‘files_scanned’]}”)
    print(f”Python files     : {scan[‘python_files’]}”)
    print(f”JSON files       : {scan[‘json_files’]}”)
    print(f”Errors           : {summary[‘errors’]}”)
    print(f”Warnings         : {summary[‘warnings’]}”)
    print(f”Total issues     : {summary[‘total_issues’]}”)
    print(f”Scan complete    : {not scan[‘incomplete’]}”)
    print(f”Status           : {summary[‘status’]}”)

    if scan[“incomplete”]:
        print(
            “WARNING: Maximum file limit reached. “
            “The audit may be incomplete.”
        )

    if report[“issues”]:
        print_heading(“AUDIT FINDINGS”)

        for issue in report[“issues”]:
            location = issue[“path”]

            if “line” in issue:
                location += f”:{issue[‘line’]}”

            print(
                f”[{issue[‘severity’].upper()}] “
                f”{location} - {issue[‘message’]}”
            )


def print_recommendations() -> None:
    “””Print recommended automation tools.”””
    print_heading(“MEDORBITS AUTOMATION RECOMMENDATIONS”)

    for index, item in enumerate(
        recommend_tools(),
        start=1,
    ):
        print(
            f”{index:02d}. {item[‘name’]} “
            f”[{item[‘priority’].upper()}]”
        )
        print(f”    {item[‘purpose’]}”)


# =============================================================================
# 19. ARGUMENT PARSER
# =============================================================================

def parse_args() -> argparse.Namespace:
    “””Parse command-line arguments.”””
    parser = argparse.ArgumentParser(
        prog=“tool_factory”,
        description=(
            “MedOrbits repository maintenance and “
            “automation tool factory.”
        ),
    )

    modes = parser.add_mutually_exclusive_group(
        required=True
    )

    modes.add_argument(
        “—init”,
        action=“store_true”,
        help=“Initialize repository tool documentation and catalog.”,
    )

    modes.add_argument(
        “—audit”,
        action=“store_true”,
        help=“Audit Python and JSON files.”,
    )

    modes.add_argument(
        “—recommend”,
        action=“store_true”,
        help=“Display recommended repository automation tools.”,
    )

    modes.add_argument(
        “—scaffold”,
        metavar=“TOOL_NAME”,
        help=“Generate a new Python maintenance tool.”,
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=Path.cwd(),
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—apply”,
        action=“store_true”,
        help=“Apply file creation operations.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Return a failure exit code when audit errors exist.”,
    )

    parser.add_argument(
        “—report”,
        action=“store_true”,
        help=“Generate an optional JSON audit report.”,
    )

    parser.add_argument(
        “—description”,
        default=“Repository maintenance utility.”,
        help=“Description for a generated Python tool.”,
    )

    parser.add_argument(
        “—max-files”,
        type=int,
        default=DEFAULT_MAX_FILES,
        help=“Maximum repository files to inspect.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {VERSION}”,
    )

    args = parser.parse_args()

    if not 1 <= args.max_files <= MAX_FILES_LIMIT:
        parser.error(
            f”—max-files must be between 1 and {MAX_FILES_LIMIT}.”
        )

    if args.report and not args.audit:
        parser.error(“—report can only be used with —audit.”)

    if args.strict and not args.audit:
        parser.error(“—strict can only be used with —audit.”)

    if args.description and len(args.description) > MAX_DESCRIPTION_LENGTH:
        parser.error(
            f”—description cannot exceed {MAX_DESCRIPTION_LENGTH} characters.”
        )

    return args


# =============================================================================
# 20. MAIN APPLICATION
# =============================================================================

def main() -> int:
    “””Run the selected Tool Factory operation.”””
    try:
        args = parse_args()

        root = validate_root(args.root)

        print_heading(
            f”MEDORBITS TOOL FACTORY v{VERSION}”
        )

        print(f”Repository: {root}”)
        print(f”Mode      : “, end=“”)

        if args.init:
            print(“INITIALIZATION”)

            results = initialize_repository(
                root,
                args.apply,
            )

            print_results(results)

        elif args.scaffold:
            print(“TOOL SCAFFOLDING”)

            result = scaffold_tool(
                root,
                args.scaffold,
                args.description,
                args.apply,
            )

            print_results([result])

        elif args.recommend:
            print(“RECOMMENDATIONS”)

            print_recommendations()

        elif args.audit:
            print(“REPOSITORY AUDIT”)

            report = run_audit(
                root,
                args.max_files,
            )

            print_audit_summary(report)

            if args.report:
                print_heading(“AUDIT REPORT”)

                result = generate_report(
                    root,
                    report,
                    args.apply,
                )

                print_results([result])

                if not args.apply:
                    print(
                        “Use —apply to create the report file.”
                    )

            if args.strict and report[“summary”][“errors”] > 0:
                return 1

            if report[“scan”][“incomplete”] and args.strict:
                return 1

        return 0

    except FactoryError as exc:
        print(
            f”ERROR: {exc}”,
            file=sys.stderr,
        )
        return 2

    except KeyboardInterrupt:
        print(
            “\nOperation cancelled.”,
            file=sys.stderr,
        )
        return 130

    except OSError as exc:
        print(
            f”FILESYSTEM ERROR: {exc}”,
            file=sys.stderr,
        )
        return 2


# =============================================================================
# 21. ENTRY POINT
# =============================================================================

if __name__ == “__main__”:
    raise SystemExit(main())
