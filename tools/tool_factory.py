#!/usr/bin/env python3
“””
MedOrbits Repository Tool Factory
File: tools/tool_factory.py
Version: 3.3.0
Python: >= 3.10
Dependencies: Python standard library only

Dry-run-first initialization, scaffolding, recommendations, and static auditing.
Python files are parsed, never imported or executed. Existing files are never
overwritten. No network requests or dependency installation are performed.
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

VERSION = “3.3.0”
MAX_AUDIT_FILE_SIZE = 5 * 1024 * 1024
DEFAULT_MAX_FILES = 5000

IGNORED_DIRS = {
    “.git”, “.venv”, “venv”, “__pycache__”, “node_modules”, “dist”,
    “build”, “coverage”, “.pytest_cache”, “.mypy_cache”, “.ruff_cache”,
    “.tox”, “.next”, “.nuxt”, “.cache”, “.turbo”, “vendor”,
    “.repair-backups”, “repository-reports”,
}

CATALOG = [
    {“name”: “repository_health”, “priority”: “high”, “purpose”: “Check repository structure and consistency.”},
    {“name”: “validate_json”, “priority”: “high”, “purpose”: “Validate JSON files and optional schemas.”},
    {“name”: “validate_html”, “priority”: “high”, “purpose”: “Check HTML structure, metadata, and references.”},
    {“name”: “check_internal_links”, “priority”: “high”, “purpose”: “Find broken local links.”},
    {“name”: “asset_reference_audit”, “priority”: “high”, “purpose”: “Find missing CSS, JavaScript, image, and font assets.”},
    {“name”: “security_audit”, “priority”: “high”, “purpose”: “Flag suspicious patterns for manual review.”},
    {“name”: “accessibility_audit”, “priority”: “medium”, “purpose”: “Flag common accessibility issues.”},
    {“name”: “seo_audit”, “priority”: “medium”, “purpose”: “Check titles, descriptions, headings, and canonical metadata.”},
    {“name”: “i18n_audit”, “priority”: “medium”, “purpose”: “Check translation-key consistency.”},
    {“name”: “data_catalog_builder”, “priority”: “medium”, “purpose”: “Catalog JSON files and their top-level keys.”},
    {“name”: “documentation_builder”, “priority”: “medium”, “purpose”: “Build a local documentation index.”},
    {“name”: “dependency_inventory”, “priority”: “medium”, “purpose”: “Inventory dependencies without installing packages.”},
    {“name”: “release_readiness”, “priority”: “medium”, “purpose”: “Check release documentation, tests, and workflows.”},
    {“name”: “backup_manifest”, “priority”: “medium”, “purpose”: “Create checksums for selected repository files.”},
    {“name”: “test_inventory”, “priority”: “medium”, “purpose”: “List tests and summarize test functions.”},
]

README = “””# MedOrbits Repository Tools

This directory contains repository maintenance and validation utilities.

## Tool Factory

```bash
python tools/tool_factory.py —init
python tools/tool_factory.py —init —apply
python tools/tool_factory.py —audit —report
python tools/tool_factory.py —audit —strict
python tools/tool_factory.py —recommend
python tools/tool_factory.py —scaffold validate_json
python tools/tool_factory.py —scaffold validate_json —description “Validate JSON files”
python tools/tool_factory.py —scaffold validate_json —apply
```

The factory never imports or executes discovered Python files. Existing files
are not overwritten.
“””

REPORT_RELATIVE = Path(“repository-reports”) / “tool-factory-report.json”


class FactoryError(Exception):
    “””Expected configuration or filesystem error.”””


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def relative_to_root(root: Path, candidate: Path) -> str:
    try:
        return candidate.relative_to(root).as_posix()
    except ValueError:
        return str(candidate)


def validate_root(raw_root: Path) -> Path:
    expanded = raw_root.expanduser()
    if expanded.is_symlink():
        raise FactoryError(f”Repository root must not be a symlink: {expanded}”)
    if not expanded.exists() or not expanded.is_dir():
        raise FactoryError(f”Repository root is not a directory: {expanded}”)
    root = expanded.resolve(strict=True)
    if not os.access(root, os.R_OK | os.X_OK):
        raise FactoryError(f”Repository root is not accessible: {root}”)
    return root


def ensure_no_symlink_path(root: Path, target: Path) -> None:
    try:
        relative = target.relative_to(root)
    except ValueError as exc:
        raise FactoryError(f”Path escapes repository root: {target}”) from exc

    current = root
    for part in relative.parts:
        current = current / part
        if current.is_symlink():
            raise FactoryError(f”Symlinked path is not permitted: {current}”)


def create_file(root: Path, relative_path: Path, content: str, apply: bool) -> str:
    target = root / relative_path
    ensure_no_symlink_path(root, target)

    if target.exists():
        return f”EXISTS  {relative_path.as_posix()}”
    if not apply:
        return f”WOULD CREATE  {relative_path.as_posix()}”

    target.parent.mkdir(parents=True, exist_ok=True)
    ensure_no_symlink_path(root, target)

    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL
    if hasattr(os, “O_NOFOLLOW”):
        flags |= os.O_NOFOLLOW

    descriptor = os.open(
        target,
        flags,
        stat.S_IRUSR | stat.S_IWUSR | stat.S_IRGRP | stat.S_IROTH,
    )
    with os.fdopen(descriptor, “w”, encoding=“utf-8”, newline=“\n”) as handle:
        handle.write(content)
        handle.flush()
        os.fsync(handle.fileno())

    return f”CREATED  {relative_path.as_posix()}”


def make_python_template(tool_name: str, description: str) -> str:
    lines = [
        “#!/usr/bin/env python3”,
        ‘”””’,
        tool_name,
        “”,
        description.replace(chr(34) * 3, chr(39) * 3),
        f”Generated by MedOrbits Tool Factory {VERSION}.”,
        ‘”””’,
        “”,
        “from __future__ import annotations”,
        “”,
        “import argparse”,
        “import sys”,
        “from pathlib import Path”,
        “”,
        “”,
        “def parse_args() -> argparse.Namespace:”,
        “    parser = argparse.ArgumentParser(description=“ + repr(description) + “)”,
        ‘    parser.add_argument(“—root”, type=Path, default=Path.cwd())’,
        ‘    return parser.parse_args()’,
        “”,
        “”,
        “def main() -> int:”,
        “    args = parse_args()”,
        “    root = args.root.expanduser().resolve()”,
        “    if not root.is_dir():”,
        ‘        print(f”Invalid repository root: {root}”, file=sys.stderr)’,
        “        return 2”,
        f”    print({tool_name!r})”,
        ‘    print(f”Repository: {root}”)’,
        “    return 0”,
        “”,
        “”,
        ‘if __name__ == “__main__”:’,
        “    raise SystemExit(main())”,
        “”,
    ]
    return “\n”.join(lines)


def discover_files(root: Path, max_files: int) -> tuple[list[Path], bool]:
    found: list[Path] = []
    for current, directories, filenames in os.walk(root, followlinks=False):
        current_path = Path(current)
        directories[:] = [
            name for name in directories
            if name not in IGNORED_DIRS and not (current_path / name).is_symlink()
        ]
        for filename in filenames:
            candidate = current_path / filename
            if candidate.is_symlink() or not candidate.is_file():
                continue
            found.append(candidate)
            if len(found) >= max_files:
                return sorted(found), True
    return sorted(found), False


def audit_python(path: Path, root: Path) -> list[dict[str, Any]]:
    try:
        if path.stat().st_size > MAX_AUDIT_FILE_SIZE:
            return [{“severity”: “warning”, “file”: relative_to_root(root, path),
                     “message”: “Python file exceeds audit size limit.”}]
        source = path.read_text(encoding=“utf-8”)
        ast.parse(source, filename=str(path), type_comments=True)
    except UnicodeDecodeError as exc:
        return [{“severity”: “error”, “file”: relative_to_root(root, path),
                 “message”: f”Python source is not valid UTF-8: {exc}”}]
    except SyntaxError as exc:
        return [{“severity”: “error”, “file”: relative_to_root(root, path),
                 “line”: exc.lineno, “message”: f”Python syntax error: {exc.msg}”}]
    except OSError as exc:
        return [{“severity”: “error”, “file”: relative_to_root(root, path),
                 “message”: f”Unable to inspect file: {exc}”}]
    return []


def audit_json(path: Path, root: Path) -> list[dict[str, Any]]:
    try:
        if path.stat().st_size > MAX_AUDIT_FILE_SIZE:
            return [{“severity”: “warning”, “file”: relative_to_root(root, path),
                     “message”: “JSON file exceeds audit size limit.”}]
        with path.open(“r”, encoding=“utf-8-sig”) as handle:
            json.load(handle)
    except json.JSONDecodeError as exc:
        return [{“severity”: “error”, “file”: relative_to_root(root, path),
                 “line”: exc.lineno, “message”: f”Invalid JSON: {exc.msg}”}]
    except (UnicodeDecodeError, OSError) as exc:
        return [{“severity”: “error”, “file”: relative_to_root(root, path),
                 “message”: f”Unable to inspect JSON: {exc}”}]
    return []


def run_audit(root: Path, max_files: int) -> dict[str, Any]:
    files, incomplete = discover_files(root, max_files)
    issues: list[dict[str, Any]] = []
    python_count = 0
    json_count = 0

    for path in files:
        if path.suffix.lower() in {“.py”, “.pyi”}:
            python_count += 1
            issues.extend(audit_python(path, root))
        elif path.suffix.lower() == “.json”:
            json_count += 1
            issues.extend(audit_json(path, root))

    if incomplete:
        issues.append({
            “severity”: “warning”,
            “message”: f”Scan reached the configured file limit ({max_files}); results may be incomplete.”,
        })

    return {
        “version”: VERSION,
        “startedAt”: utc_now(),
        “repository”: str(root),
        “filesScanned”: len(files),
        “pythonFiles”: python_count,
        “jsonFiles”: json_count,
        “scanIncomplete”: incomplete,
        “issues”: issues,
        “errors”: sum(item[“severity”] == “error” for item in issues),
        “warnings”: sum(item[“severity”] == “warning” for item in issues),
    }


def print_catalog() -> None:
    print(“MEDORBIT REPOSITORY TOOL RECOMMENDATIONS”)
    print(“=“ * 72)
    for item in CATALOG:
        print(f”[{item[‘priority’].upper():6}] {item[‘name’]}”)
        print(f”         {item[‘purpose’]}”)


def initialize(root: Path, apply: bool) -> int:
    print(f”Mode: {‘APPLY’ if apply else ‘DRY RUN’}”)
    catalog = json.dumps(
        {“version”: VERSION, “tools”: CATALOG},
        indent=2,
        ensure_ascii=False,
    ) + “\n”
    print(create_file(root, Path(“tools/README.md”), README, apply))
    print(create_file(root, Path(“tools/tool-catalog.json”), catalog, apply))
    return 0


def scaffold(root: Path, name: str, description: str, apply: bool) -> int:
    if not re.fullmatch(r”[a-z][a-z0-9_]{1,63}”, name):
        raise FactoryError(
            “Tool name must start with a lowercase letter and contain only “
            “lowercase letters, digits, and underscores (2-64 characters).”
        )
    if keyword.iskeyword(name):
        raise FactoryError(f”Tool name is a Python keyword: {name}”)

    relative_path = Path(“tools”) / f”{name}.py”
    print(f”Mode: {‘APPLY’ if apply else ‘DRY RUN’}”)
    print(create_file(root, relative_path, make_python_template(name, description), apply))
    return 0


def write_report(root: Path, report: dict[str, Any]) -> str:
    report_path = root / REPORT_RELATIVE
    return create_file(
        root,
        REPORT_RELATIVE,
        json.dumps(report, indent=2, ensure_ascii=False) + “\n”,
        True,
    )


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=“Initialize, scaffold, recommend, and audit MedOrbits repository tools.”
    )
    parser.add_argument(“—root”, type=Path, default=Path(__file__).resolve().parents[2],
                        help=“Repository root directory.”)
    modes = parser.add_mutually_exclusive_group(required=True)
    modes.add_argument(“—init”, action=“store_true”, help=“Initialize tool documentation and catalog.”)
    modes.add_argument(“—audit”, action=“store_true”, help=“Audit Python and JSON files.”)
    modes.add_argument(“—recommend”, action=“store_true”, help=“Print recommended repository tools.”)
    modes.add_argument(“—scaffold”, metavar=“NAME”, help=“Create a Python tool template.”)
    parser.add_argument(“—description”, default=“Repository maintenance utility.”)
    parser.add_argument(“—apply”, action=“store_true”,
                        help=“Write new files. Without this option, operations are dry-run.”)
    parser.add_argument(“—report”, action=“store_true”,
                        help=“Write the audit report; requires —apply.”)
    parser.add_argument(“—strict”, action=“store_true”,
                        help=“Return exit code 1 for warnings as well as errors.”)
    parser.add_argument(“—max-files”, type=int, default=DEFAULT_MAX_FILES)
    parser.add_argument(“—version”, action=“version”, version=f”%(prog)s {VERSION}”)
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    root = validate_root(args.root)

    if not 1 <= args.max_files <= 100_000:
        raise FactoryError(“—max-files must be between 1 and 100000.”)

    if args.init:
        return initialize(root, args.apply)

    if args.recommend:
        print_catalog()
        return 0

    if args.scaffold:
        return scaffold(root, args.scaffold, args.description, args.apply)

    if args.audit:
        report = run_audit(root, args.max_files)
        report[“finishedAt”] = utc_now()

        print(“MEDORBIT REPOSITORY AUDIT”)
        print(“=“ * 72)
        print(f”Files scanned : {report[‘filesScanned’]}”)
        print(f”Python files  : {report[‘pythonFiles’]}”)
        print(f”JSON files    : {report[‘jsonFiles’]}”)
        print(f”Errors        : {report[‘errors’]}”)
        print(f”Warnings      : {report[‘warnings’]}”)
        print(f”Incomplete    : {report[‘scanIncomplete’]}”)

        for issue in report[“issues”]:
            location = issue.get(“file”, “<repository>”)
            line = f”:{issue[‘line’]}” if issue.get(“line”) else “”
            print(f”{issue[‘severity’].upper()}: {location}{line}: {issue[‘message’]}”)

        if args.report:
            if not args.apply:
                print(“REPORT DRY RUN: use —apply with —report to write the report.”)
            else:
                print(write_report(root, report))

        if report[“errors”] or report[“scanIncomplete”]:
            return 1
        if args.strict and report[“warnings”]:
            return 1
        return 0

    return 2


if __name__ == “__main__”:
    try:
        raise SystemExit(main())
    except FactoryError as exc:
        print(f”ERROR: {exc}”, file=sys.stderr)
        raise SystemExit(2)
    except KeyboardInterrupt:
        print(“Interrupted.”, file=sys.stderr)
        raise SystemExit(2)
