#!/usr/bin/env python3

from __future__ import annotations

import argparse
import ast
import hashlib
import json
import keyword
import os
import re
import shutil
import stat
import sys
import tempfile

from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


VERSION = “4.0.0”
TOOL_NAME = “MedOrbits Repository Tool Factory”

MAX_FILE_SIZE = 10 * 1024 * 1024
DEFAULT_MAX_FILES = 10000
MAX_FILES_LIMIT = 200000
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
    “.idea”,
    “.vscode”,
}

TEXT_EXTENSIONS = {
    “.py”,
    “.js”,
    “.jsx”,
    “.ts”,
    “.tsx”,
    “.mjs”,
    “.cjs”,
    “.html”,
    “.htm”,
    “.css”,
    “.scss”,
    “.sass”,
    “.json”,
    “.md”,
    “.yml”,
    “.yaml”,
    “.toml”,
    “.txt”,
    “.xml”,
    “.sql”,
    “.sh”,
    “.bat”,
    “.ps1”,
    “.env”,
    “.gitignore”,
}

SOURCE_EXTENSIONS = {
    “.py”,
    “.js”,
    “.jsx”,
    “.ts”,
    “.tsx”,
    “.mjs”,
    “.cjs”,
}

REPORT_PATH = Path(“repository-reports”) / “tool-factory-report.json”
README_PATH = Path(“tools”) / “README.md”
CATALOG_PATH = Path(“tools”) / “tool-catalog.json”


CATALOG = [
    {
        “name”: “repository_health”,
        “priority”: “high”,
        “purpose”: “Inspect repository structure and consistency.”,
    },
    {
        “name”: “python_audit”,
        “priority”: “high”,
        “purpose”: “Parse Python files and inventory their structure.”,
    },
    {
        “name”: “json_audit”,
        “priority”: “high”,
        “purpose”: “Validate JSON syntax and detect duplicate keys.”,
    },
    {
        “name”: “dependency_inventory”,
        “priority”: “high”,
        “purpose”: “Inventory Node.js and Python dependency manifests.”,
    },
    {
        “name”: “security_review”,
        “priority”: “high”,
        “purpose”: “Identify suspicious source patterns for manual review.”,
    },
    {
        “name”: “todo_inventory”,
        “priority”: “medium”,
        “purpose”: “Find TODO, FIXME, XXX, and HACK markers.”,
    },
    {
        “name”: “documentation_audit”,
        “priority”: “medium”,
        “purpose”: “Inventory documentation files.”,
    },
    {
        “name”: “test_inventory”,
        “priority”: “medium”,
        “purpose”: “Inventory test files and test functions.”,
    },
    {
        “name”: “backup_manifest”,
        “priority”: “medium”,
        “purpose”: “Generate SHA-256 checksums for repository files.”,
    },
    {
        “name”: “data_catalog_builder”,
        “priority”: “medium”,
        “purpose”: “Catalog JSON files and their top-level structure.”,
    },
    {
        “name”: “release_readiness”,
        “priority”: “medium”,
        “purpose”: “Inventory workflows, tests, documentation, and manifests.”,
    },
]


README_LINES = [
    “# MedOrbits Repository Tools”,
    “”,
    “Repository maintenance and validation utilities.”,
    “”,
    “## Tool Factory”,
    “”,
    “```bash”,
    “python tools/tool_factory.py —init”,
    “python tools/tool_factory.py —init —force”,
    “python tools/tool_factory.py —audit”,
    “python tools/tool_factory.py —audit —strict —report”,
    “python tools/tool_factory.py —inventory”,
    “python tools/tool_factory.py —recommend”,
    “python tools/tool_factory.py —scaffold validate_json”,
    “python tools/tool_factory.py —scaffold validate_json —force”,
    “```”,
    “”,
    “## Features”,
    “”,
    “- Python syntax validation using AST.”,
    “- Python class, function, import, and complexity inventory.”,
    “- JSON validation and duplicate-key detection.”,
    “- Dependency manifest inventory.”,
    “- TODO, FIXME, XXX, and HACK discovery.”,
    “- Test file inventory.”,
    “- Repository file statistics.”,
    “- SHA-256 file checksums.”,
    “- Optional JSON audit reports.”,
    “”,
    “## Runtime”,
    “”,
    “- Python 3.10 or newer.”,
    “- Python standard library only.”,
    “”,
    “## Generated files”,
    “”,
    “- `tools/README.md`”,
    “- `tools/tool-catalog.json`”,
    “- `tools/<tool_name>.py`”,
    “- `repository-reports/tool-factory-report.json`”,
    “”,
    “## File replacement”,
    “”,
    “Operations run immediately.”,
    “Use `—force` to replace an existing generated output.”,
    “Existing repository source files are not automatically rewritten.”,
    “”,
]


class FactoryError(Exception):
    pass


class DuplicateJSONKeyError(ValueError):
    pass


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def print_heading(title: str) -> None:
    print()
    print(“=“ * 76)
    print(title)
    print(“=“ * 76)


def relative_path(root: Path, path: Path) -> str:
    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return str(path)


def validate_root(raw_root: Path) -> Path:
    root = raw_root.expanduser()

    if root.is_symlink():
        raise FactoryError(f”Repository root is a symlink: {root}”)

    try:
        root = root.resolve(strict=True)
    except OSError as exc:
        raise FactoryError(f”Cannot resolve repository root: {exc}”) from exc

    if not root.is_dir():
        raise FactoryError(f”Repository root is not a directory: {root}”)

    if not os.access(root, os.R_OK | os.X_OK):
        raise FactoryError(f”Repository root is not accessible: {root}”)

    return root


def validate_relative_path(path: Path) -> None:
    if path.is_absolute():
        raise FactoryError(f”Absolute output path is not permitted: {path}”)

    if not path.parts:
        raise FactoryError(“Empty output path is not permitted.”)

    if any(part in {“..”, “”} for part in path.parts):
        raise FactoryError(f”Unsafe output path: {path}”)


def ensure_no_symlink_path(root: Path, target: Path) -> None:
    try:
        relative = target.relative_to(root)
    except ValueError as exc:
        raise FactoryError(f”Output path escapes repository: {target}”) from exc

    current = root

    for part in relative.parts:
        current = current / part

        if current.is_symlink():
            raise FactoryError(f”Symlinked output path rejected: {current}”)


def atomic_write(
    root: Path,
    relative: Path,
    content: str,
    force: bool = False,
) -> str:
    validate_relative_path(relative)

    target = root / relative
    ensure_no_symlink_path(root, target)

    if target.exists() and not force:
        return f”EXISTS {relative.as_posix()}”

    if target.exists() and not target.is_file():
        raise FactoryError(f”Output is not a regular file: {target}”)

    target.parent.mkdir(parents=True, exist_ok=True)
    ensure_no_symlink_path(root, target)

    temporary_path = None

    try:
        with tempfile.NamedTemporaryFile(
            mode=“w”,
            encoding=“utf-8”,
            newline=“\n”,
            dir=target.parent,
            prefix=“.medorbits-“,
            suffix=“.tmp”,
            delete=False,
        ) as handle:
            temporary_path = Path(handle.name)
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        ensure_no_symlink_path(root, target)

        if target.exists() and not force:
            temporary_path.unlink(missing_ok=True)
            return f”EXISTS {relative.as_posix()}”

        os.replace(temporary_path, target)
        temporary_path = None

        try:
            if hasattr(os, “O_DIRECTORY”):
                descriptor = os.open(
                    target.parent,
                    os.O_RDONLY | os.O_DIRECTORY,
                )
                try:
                    os.fsync(descriptor)
                finally:
                    os.close(descriptor)
        except OSError:
            pass

    except OSError as exc:
        raise FactoryError(f”Cannot write {target}: {exc}”) from exc

    finally:
        if temporary_path is not None:
            try:
                temporary_path.unlink(missing_ok=True)
            except OSError:
                pass

    return f”WRITTEN {relative.as_posix()}”


def read_text(path: Path) -> str:
    try:
        raw = path.read_bytes()
    except OSError as exc:
        raise FactoryError(f”Cannot read {path}: {exc}”) from exc

    if len(raw) > MAX_FILE_SIZE:
        raise FactoryError(
            f”File exceeds {MAX_FILE_SIZE} bytes: {path}”
        )

    try:
        return raw.decode(“utf-8-sig”)
    except UnicodeDecodeError as exc:
        raise FactoryError(f”Invalid UTF-8 file: {path}”) from exc


def discover_files(
    root: Path,
    max_files: int,
) -> tuple[list[Path], bool]:
    found: list[Path] = []

    def on_error(error: OSError) -> None:
        raise FactoryError(f”Repository traversal failed: {error}”) from error

    for current, directories, filenames in os.walk(
        root,
        topdown=True,
        followlinks=False,
        onerror=on_error,
    ):
        current_path = Path(current)

        directories[:] = sorted(
            name
            for name in directories
            if name not in IGNORED_DIRS
            and not (current_path / name).is_symlink()
        )

        for filename in sorted(filenames):
            candidate = current_path / filename

            if candidate.is_symlink() or not candidate.is_file():
                continue

            found.append(candidate)

            if len(found) > max_files:
                return found[:max_files], True

    return sorted(found), False


def duplicate_key_checker(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise DuplicateJSONKeyError(
                f”Duplicate JSON object key: {key}”
            )
        result[key] = value

    return result


def audit_json(path: Path, root: Path) -> list[dict[str, Any]]:
    issues = []

    try:
        source = read_text(path)
        data = json.loads(
            source,
            object_pairs_hook=duplicate_key_checker,
        )

        if not isinstance(data, (dict, list)):
            issues.append({
                “severity”: “warning”,
                “path”: relative_path(root, path),
                “message”: “JSON root is neither an object nor an array.”,
            })

    except json.JSONDecodeError as exc:
        issues.append({
            “severity”: “error”,
            “path”: relative_path(root, path),
            “line”: exc.lineno,
            “column”: exc.colno,
            “message”: f”JSON syntax error: {exc.msg}”,
        })

    except DuplicateJSONKeyError as exc:
        issues.append({
            “severity”: “error”,
            “path”: relative_path(root, path),
            “message”: str(exc),
        })

    except (FactoryError, RecursionError, ValueError) as exc:
        issues.append({
            “severity”: “error”,
            “path”: relative_path(root, path),
            “message”: str(exc),
        })

    return issues


def audit_python(path: Path, root: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    issues = []

    metrics = {
        “path”: relative_path(root, path),
        “lines”: 0,
        “classes”: 0,
        “functions”: 0,
        “async_functions”: 0,
        “imports”: 0,
        “branches”: 0,
    }

    try:
        source = read_text(path)
        metrics[“lines”] = len(source.splitlines())

        tree = ast.parse(
            source,
            filename=str(path),
            type_comments=True,
        )

    except SyntaxError as exc:
        issues.append({
            “severity”: “error”,
            “path”: relative_path(root, path),
            “line”: exc.lineno,
            “message”: f”Python syntax error: {exc.msg}”,
        })
        return issues, metrics

    except (FactoryError, ValueError, TypeError, MemoryError) as exc:
        issues.append({
            “severity”: “error”,
            “path”: relative_path(root, path),
            “message”: f”Python parsing error: {exc}”,
        })
        return issues, metrics

    for node in ast.walk(tree):
        if isinstance(node, ast.ClassDef):
            metrics[“classes”] += 1

        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            metrics[“functions”] += 1

            if isinstance(node, ast.AsyncFunctionDef):
                metrics[“async_functions”] += 1

        elif isinstance(node, (ast.Import, ast.ImportFrom)):
            metrics[“imports”] += 1

        elif isinstance(
            node,
            (
                ast.If,
                ast.For,
                ast.AsyncFor,
                ast.While,
                ast.Try,
                ast.ExceptHandler,
                ast.IfExp,
                ast.Match,
            ),
        ):
            metrics[“branches”] += 1

    return issues, metrics


def scan_todos(files: list[Path], root: Path) -> list[dict[str, Any]]:
    results = []
    pattern = re.compile(r”\b(TODO|FIXME|XXX|HACK)\b”, re.IGNORECASE)

    for path in files:
        if path.suffix.lower() not in TEXT_EXTENSIONS:
            continue

        try:
            source = read_text(path)
        except FactoryError:
            continue

        for line_number, line in enumerate(source.splitlines(), start=1):
            match = pattern.search(line)

            if match:
                results.append({
                    “path”: relative_path(root, path),
                    “line”: line_number,
                    “marker”: match.group(1).upper(),
                    “text”: line.strip()[:300],
                })

    return results


def dependency_inventory(files: list[Path], root: Path) -> dict[str, Any]:
    manifests = []

    for path in files:
        name = path.name.lower()

        if name == “package.json”:
            try:
                data = json.loads(read_text(path))
            except (FactoryError, json.JSONDecodeError):
                continue

            groups = (
                “dependencies”,
                “devDependencies”,
                “peerDependencies”,
                “optionalDependencies”,
            )

            dependencies = {}

            for group in groups:
                values = data.get(group, {})
                if isinstance(values, dict):
                    dependencies[group] = values

            manifests.append({
                “path”: relative_path(root, path),
                “type”: “npm”,
                “name”: data.get(“name”),
                “version”: data.get(“version”),
                “dependencies”: dependencies,
                “dependency_count”: sum(
                    len(value) for value in dependencies.values()
                ),
            })

        elif name.startswith(“requirements”) and name.endswith(“.txt”):
            try:
                lines = read_text(path).splitlines()
            except FactoryError:
                continue

            entries = [
                line.strip()
                for line in lines
                if line.strip()
                and not line.strip().startswith(“#”)
                and not line.strip().startswith(“-“)
            ]

            manifests.append({
                “path”: relative_path(root, path),
                “type”: “pip-requirements”,
                “dependency_count”: len(entries),
                “dependencies”: entries,
            })

        elif name == “pyproject.toml”:
            manifests.append({
                “path”: relative_path(root, path),
                “type”: “python-project”,
                “note”: “Manifest found; TOML dependency extraction is not enabled.”,
            })

    return {
        “manifest_count”: len(manifests),
        “manifests”: manifests,
    }


def file_inventory(files: list[Path], root: Path) -> dict[str, Any]:
    extensions = Counter()
    total_bytes = 0
    test_files = []
    documentation_files = []
    workflow_files = []
    checksums = []

    for path in files:
        extension = path.suffix.lower() or “[no extension]”
        extensions[extension] += 1

        try:
            size = path.stat().st_size
        except OSError:
            size = 0

        total_bytes += size

        name = path.name.lower()
        relative = relative_path(root, path)

        if (
            name.startswith(“test_”)
            or name.endswith(“_test.py”)
            or “/tests/“ in f”/{relative}/“
        ):
            test_files.append(relative)

        if (
            extension in {“.md”, “.rst”}
            or name in {“readme”, “readme.md”}
        ):
            documentation_files.append(relative)

        if “.github/workflows/“ in relative:
            workflow_files.append(relative)

        if size <= MAX_FILE_SIZE:
            try:
                digest = hashlib.sha256(path.read_bytes()).hexdigest()
                checksums.append({
                    “path”: relative,
                    “sha256”: digest,
                    “size”: size,
                })
            except OSError:
                pass

    return {
        “file_count”: len(files),
        “total_bytes”: total_bytes,
        “extensions”: dict(extensions.most_common()),
        “test_files”: sorted(test_files),
        “documentation_files”: sorted(documentation_files),
        “workflow_files”: sorted(workflow_files),
        “checksums”: checksums,
    }


def run_inventory(root: Path, max_files: int) -> dict[str, Any]:
    files, incomplete = discover_files(root, max_files)

    python_files = [
        path for path in files
        if path.suffix.lower() == “.py”
    ]

    json_files = [
        path for path in files
        if path.suffix.lower() == “.json”
    ]

    python_metrics = []
    python_issues = []

    for path in python_files:
        issues, metrics = audit_python(path, root)
        python_issues.extend(issues)
        python_metrics.append(metrics)

    json_issues = []

    for path in json_files:
        json_issues.extend(audit_json(path, root))

    inventory = file_inventory(files, root)

    return {
        “tool”: TOOL_NAME,
        “version”: VERSION,
        “timestamp”: utc_now(),
        “repository”: str(root),
        “scan”: {
            “incomplete”: incomplete,
            “max_files”: max_files,
        },
        “files”: inventory,
        “python”: {
            “file_count”: len(python_files),
            “class_count”: sum(x[“classes”] for x in python_metrics),
            “function_count”: sum(x[“functions”] for x in python_metrics),
            “async_function_count”: sum(
                x[“async_functions”] for x in python_metrics
            ),
            “import_count”: sum(x[“imports”] for x in python_metrics),
            “branch_count”: sum(x[“branches”] for x in python_metrics),
            “metrics”: python_metrics,
            “issues”: python_issues,
        },
        “json”: {
            “file_count”: len(json_files),
            “issues”: json_issues,
        },
        “dependencies”: dependency_inventory(files, root),
        “todos”: scan_todos(files, root),
        “summary”: {
            “errors”: len(python_issues) + len(json_issues),
            “todo_count”: len(scan_todos(files, root)),
            “status”: (
                “FAILED”
                if python_issues or json_issues
                else “PASSED”
            ),
        },
    }


def make_python_template(name: str, description: str) -> str:
    if not re.fullmatch(r”[a-z][a-z0-9_]*”, name):
        raise FactoryError(
            “Tool name must use lowercase letters, numbers, and underscores.”
        )

    if keyword.iskeyword(name):
        raise FactoryError(f”Python keyword is not a valid tool name: {name}”)

    if name in {“tool_factory”, “__init__”, “__main__”}:
        raise FactoryError(f”Reserved tool name: {name}”)

    if len(name) > MAX_TOOL_NAME_LENGTH:
        raise FactoryError(“Tool name is too long.”)

    description = description.strip() or “Repository maintenance utility.”

    if len(description) > MAX_DESCRIPTION_LENGTH:
        raise FactoryError(“Tool description is too long.”)

    lines = [
        “#!/usr/bin/env python3”,
        “”,
        “from __future__ import annotations”,
        “”,
        “import argparse”,
        “import sys”,
        “from pathlib import Path”,
        “”,
        f”TOOL_NAME = {name!r}”,
        f”DESCRIPTION = {description!r}”,
        “”,
        “”,
        “def parse_args() -> argparse.Namespace:”,
        “    parser = argparse.ArgumentParser(description=DESCRIPTION)”,
        “    parser.add_argument(‘—root’, type=Path, default=Path.cwd())”,
        “    return parser.parse_args()”,
        “”,
        “”,
        “def main() -> int:”,
        “    args = parse_args()”,
        “    root = args.root.expanduser()”,
        “”,
        “    if root.is_symlink():”,
        “        print(‘Repository root cannot be a symlink.’, file=sys.stderr)”,
        “        return 2”,
        “”,
        “    try:”,
        “        root = root.resolve(strict=True)”,
        “    except OSError as exc:”,
        “        print(f’Invalid repository root: {exc}’, file=sys.stderr)”,
        “        return 2”,
        “”,
        “    if not root.is_dir():”,
        “        print(f’Not a directory: {root}’, file=sys.stderr)”,
        “        return 2”,
        “”,
        “    print(f’{TOOL_NAME} started.’)”,
        “    print(f’Description: {DESCRIPTION}’)”,
        “    print(f’Repository: {root}’)”,
        “    return 0”,
        “”,
        “”,
        “if __name__ == ‘__main__’:”,
        “    raise SystemExit(main())”,
        “”,
    ]

    return “\n”.join(lines)


def initialize(root: Path, force: bool) -> list[str]:
    catalog = {
        “name”: TOOL_NAME,
        “version”: VERSION,
        “generated_at”: utc_now(),
        “tools”: CATALOG,
    }

    results = [
        atomic_write(
            root,
            README_PATH,
            “\n”.join(README_LINES),
            force,
        ),
        atomic_write(
            root,
            CATALOG_PATH,
            json.dumps(catalog, indent=2, ensure_ascii=False) + “\n”,
            force,
        ),
    ]

    return results


def scaffold(
    root: Path,
    name: str,
    description: str,
    force: bool,
) -> str:
    content = make_python_template(name, description)

    return atomic_write(
        root,
        Path(“tools”) / f”{name}.py”,
        content,
        force,
    )


def write_report(
    root: Path,
    report: dict[str, Any],
    force: bool,
) -> str:
    content = json.dumps(
        report,
        indent=2,
        ensure_ascii=False,
    ) + “\n”

    return atomic_write(
        root,
        REPORT_PATH,
        content,
        force,
    )


def print_inventory(report: dict[str, Any]) -> None:
    files = report[“files”]
    python = report[“python”]
    dependencies = report[“dependencies”]
    summary = report[“summary”]

    print_heading(“MEDORBITS REPOSITORY INVENTORY”)

    print(f”Repository              : {report[‘repository’]}”)
    print(f”Files                   : {files[‘file_count’]}”)
    print(f”Total size              : {files[‘total_bytes’]:,} bytes”)
    print(f”Python files            : {python[‘file_count’]}”)
    print(f”Python classes          : {python[‘class_count’]}”)
    print(f”Python functions        : {python[‘function_count’]}”)
    print(f”Async functions         : {python[‘async_function_count’]}”)
    print(f”Python imports          : {python[‘import_count’]}”)
    print(f”Branch nodes            : {python[‘branch_count’]}”)
    print(f”JSON files              : {report[‘json’][‘file_count’]}”)
    print(f”Dependency manifests    : {dependencies[‘manifest_count’]}”)
    print(f”TODO/FIXME markers      : {summary[‘todo_count’]}”)
    print(f”Test files              : {len(files[‘test_files’])}”)
    print(f”Documentation files     : {len(files[‘documentation_files’])}”)
    print(f”GitHub workflow files   : {len(files[‘workflow_files’])}”)
    print(f”Audit errors            : {summary[‘errors’]}”)
    print(f”Audit status            : {summary[‘status’]}”)

    if report[“scan”][“incomplete”]:
        print(“WARNING: File scan reached the configured limit.”)

    print_heading(“FILE EXTENSIONS”)

    for extension, count in files[“extensions”].items():
        print(f”{extension:18} {count}”)

    print_heading(“DEPENDENCY MANIFESTS”)

    for manifest in dependencies[“manifests”]:
        print(
            f”{manifest[‘type’]:18} “
            f”{manifest[‘path’]}”
        )

    print_heading(“AUDIT ISSUES”)

    issues = (
        python[“issues”]
        + report[“json”][“issues”]
    )

    if not issues:
        print(“No Python or JSON syntax issues found.”)

    for issue in issues:
        location = issue[“path”]

        if “line” in issue:
            location += f”:{issue[‘line’]}”

        print(
            f”[{issue[‘severity’].upper()}] “
            f”{location}: {issue[‘message’]}”
        )

    print_heading(“TODO / FIXME INVENTORY”)

    for item in report[“todos”][:200]:
        print(
            f”[{item[‘marker’]}] “
            f”{item[‘path’]}:{item[‘line’]} - {item[‘text’]}”
        )

    if len(report[“todos”]) > 200:
        print(“Additional TODO entries omitted from terminal output.”)


def print_recommendations() -> None:
    print_heading(“MEDORBITS AUTOMATION CATALOG”)

    for index, item in enumerate(CATALOG, start=1):
        print(
            f”{index:02d}. {item[‘name’]} “
            f”[{item[‘priority’].upper()}]”
        )
        print(f”    {item[‘purpose’]}”)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog=“tool_factory”,
        description=TOOL_NAME,
    )

    modes = parser.add_mutually_exclusive_group(required=True)

    modes.add_argument(
        “—init”,
        action=“store_true”,
        help=“Create repository documentation and tool catalog.”,
    )

    modes.add_argument(
        “—audit”,
        action=“store_true”,
        help=“Audit Python and JSON files.”,
    )

    modes.add_argument(
        “—inventory”,
        action=“store_true”,
        help=“Generate a detailed repository inventory.”,
    )

    modes.add_argument(
        “—recommend”,
        action=“store_true”,
        help=“Display automation recommendations.”,
    )

    modes.add_argument(
        “—scaffold”,
        metavar=“TOOL_NAME”,
        help=“Generate a Python maintenance tool.”,
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=Path.cwd(),
        help=“Repository root.”,
    )

    parser.add_argument(
        “—force”,
        action=“store_true”,
        help=“Replace existing generated output files.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Return exit code 1 when audit errors exist.”,
    )

    parser.add_argument(
        “—report”,
        action=“store_true”,
        help=“Write a JSON report after auditing.”,
    )

    parser.add_argument(
        “—description”,
        default=“Repository maintenance utility.”,
        help=“Description for a generated tool.”,
    )

    parser.add_argument(
        “—max-files”,
        type=int,
        default=DEFAULT_MAX_FILES,
        help=“Maximum files to inspect.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=VERSION,
    )

    args = parser.parse_args()

    if not 1 <= args.max_files <= MAX_FILES_LIMIT:
        parser.error(
            f”—max-files must be between 1 and {MAX_FILES_LIMIT}.”
        )

    if args.report and not (args.audit or args.inventory):
        parser.error(“—report requires —audit or —inventory.”)

    if args.strict and not (args.audit or args.inventory):
        parser.error(“—strict requires —audit or —inventory.”)

    if len(args.description) > MAX_DESCRIPTION_LENGTH:
        parser.error(“Description is too long.”)

    return args


def main() -> int:
    try:
        args = parse_args()
        root = validate_root(args.root)

        print_heading(f”{TOOL_NAME} v{VERSION}”)
        print(f”Repository: {root}”)

        if args.init:
            print(“Operation: INITIALIZATION”)

            for result in initialize(root, args.force):
                print(f”[{result}]”)

        elif args.scaffold:
            print(“Operation: TOOL SCAFFOLDING”)

            result = scaffold(
                root,
                args.scaffold,
                args.description,
                args.force,
            )

            print(f”[{result}]”)

        elif args.recommend:
            print_recommendations()

        elif args.audit or args.inventory:
            print(“Operation: REPOSITORY ANALYSIS”)

            report = run_inventory(
                root,
                args.max_files,
            )

            print_inventory(report)

            if args.report:
                print_heading(“REPORT GENERATION”)

                result = write_report(
                    root,
                    report,
                    args.force,
                )

                print(f”[{result}]”)

            if args.strict:
                if report[“summary”][“errors”] > 0:
                    return 1

                if report[“scan”][“incomplete”]:
                    return 1

        return 0

    except FactoryError as exc:
        print(f”ERROR: {exc}”, file=sys.stderr)
        return 2

    except KeyboardInterrupt:
        print(“\nOperation interrupted.”, file=sys.stderr)
        return 130

    except OSError as exc:
        print(f”SYSTEM ERROR: {exc}”, file=sys.stderr)
        return 2


if __name__ == “__main__”:
    raise SystemExit(main())
